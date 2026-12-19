package main

import (
	"bufio"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"os/signal"
	"path/filepath"
	"regexp"
	"runtime"
	"strconv"
	"strings"
	"syscall"
	"time"
)

type Report struct {
	Phase string `json:"phase"`
	Down  uint64 `json:"down"`
	Up    uint64 `json:"up"`
	Error string `json:"error,omitempty"`
}

var errLost = errors.New("Connection ended. Internet traffic may now use your normal network.")
var errStart = errors.New("Couldn’t start the VPN. Check the Mac approval prompt, then try again.")
var errApproval = errors.New("The administrator request was canceled. No connection was made.")
var errHandshake = errors.New("No secure response. Check the VPS, TCP port and provider firewall, or try another network.")
var errRoutes = errors.New("The Mac didn’t route traffic through this VPN. Turn off any other VPN and try again.")
var stagePattern = regexp.MustCompile(`^/private/var/run/meridian\.[A-Za-z0-9]{10}$`)
var sockPattern = regexp.MustCompile(`^/private/tmp/meridian-[0-9]+/link$`)

func fileSHA(path string) (string, error) {
	f, err := os.Open(path)
	if err != nil {
		return "", err
	}
	defer f.Close()
	sum := sha256.New()
	if _, err = io.Copy(sum, f); err != nil {
		return "", err
	}
	return hex.EncodeToString(sum.Sum(nil)), nil
}

// Authorize a single session. Copy into a fresh root-owned directory and
// check both digests after copying. All paths are quoted and no keys are
// included in the command. No daemon, login item or sudo rule is installed.
func authorize(ctx context.Context, socket string) error {
	if runtime.GOOS != "darwin" || os.Getuid() == 0 || !sockPattern.MatchString(socket) {
		return errStart
	}
	self, err := os.Executable()
	if err != nil {
		return errStart
	}
	vpn := filepath.Join(filepath.Dir(self), "openvpn")
	coreHash, e1 := fileSHA(self)
	vpnHash, e2 := fileSHA(vpn)
	if e1 != nil || e2 != nil {
		return errStart
	}
	cmd := fmt.Sprintf(`set -eu
umask 077
PATH=/usr/bin:/bin:/usr/sbin:/sbin
export PATH
d=$(/usr/bin/mktemp -d /private/var/run/meridian.XXXXXXXXXX)
trap '/bin/rm -f "$d/MeridianCore" "$d/openvpn"; /bin/rmdir "$d"' EXIT
/usr/bin/install -m 700 %s "$d/MeridianCore"
/usr/bin/install -m 700 %s "$d/openvpn"
[ "$(/usr/bin/shasum -a 256 "$d/MeridianCore" | /usr/bin/cut -c1-64)" = %s ]
[ "$(/usr/bin/shasum -a 256 "$d/openvpn" | /usr/bin/cut -c1-64)" = %s ]
cd "$d"
/usr/bin/env -i HOME=/var/root PATH=/usr/bin:/bin:/usr/sbin:/sbin LC_ALL=C "$d/MeridianCore" session %d %s </dev/null >/dev/null 2>&1 &
trap - EXIT
`, quote(self), quote(vpn), coreHash, vpnHash, os.Getuid(), quote(socket))
	apple := "on run argv\n do shell script (item 1 of argv) with administrator privileges\nend run"
	out, err := exec.CommandContext(ctx, "/usr/bin/osascript", "-e", apple, "--", cmd).CombinedOutput()
	if err != nil {
		if strings.Contains(string(out), "-128") || ctx.Err() != nil {
			return errApproval
		}
		return errStart
	}
	return nil
}

func connect(ctx context.Context, t Tunnel, notify func(Report)) error {
	if err := t.validate(); err != nil {
		return err
	}
	r, err := privateSocket()
	if err != nil {
		return errStart
	}
	defer r.close()
	prompt, cancel := context.WithTimeout(ctx, 2*time.Minute)
	defer cancel()
	if err = authorize(prompt, r.path); err != nil {
		return err
	}
	c, err := r.accept(ctx, 0, 12*time.Second)
	if err != nil {
		return errStart
	}
	defer c.Close()
	c.SetWriteDeadline(time.Now().Add(5 * time.Second))
	if json.NewEncoder(c).Encode(t) != nil {
		return errStart
	}
	// Half-close initiates cleanup while leaving a path for confirmation.
	stop := context.AfterFunc(ctx, func() { c.CloseWrite(); c.SetReadDeadline(time.Now().Add(22 * time.Second)) })
	defer stop()
	dec := json.NewDecoder(c)
	for {
		var msg Report
		if ctx.Err() == nil {
			c.SetReadDeadline(time.Now().Add(65 * time.Second))
		}
		if err = dec.Decode(&msg); err != nil {
			return errLost
		}
		if msg.Error != "" {
			return errors.New(msg.Error)
		}
		if msg.Phase == "stopped" {
			return nil
		}
		if ctx.Err() == nil {
			notify(msg)
		}
	}
}

func session(uid int, socket string) error {
	self, e := os.Executable()
	dir := filepath.Dir(self)
	if runtime.GOOS != "darwin" || os.Geteuid() != 0 || uid <= 0 || e != nil || !stagePattern.MatchString(dir) || !sockPattern.MatchString(socket) {
		return errStart
	}
	defer func() {
		os.Chdir("/")
		for _, name := range []string{"stats", "openvpn", "MeridianCore"} {
			os.Remove(filepath.Join(dir, name))
		}
		os.Remove(dir)
	}()
	c, err := dialLocal(socket, uid)
	if err != nil {
		return err
	}
	defer c.Close()
	encoder := json.NewEncoder(c)
	send := func(m Report) error {
		c.SetWriteDeadline(time.Now().Add(6 * time.Second))
		return encoder.Encode(m)
	}
	var t Tunnel
	c.SetReadDeadline(time.Now().Add(10 * time.Second))
	decoder := json.NewDecoder(io.LimitReader(c, 32*1024))
	decoder.DisallowUnknownFields()
	if err = decoder.Decode(&t); err != nil {
		return errStart
	}
	c.SetReadDeadline(time.Time{})
	lock, err := os.OpenFile("/private/var/run/meridian-vpn.lock", os.O_CREATE|os.O_RDWR, 0600)
	if err != nil {
		return errStart
	}
	defer lock.Close()
	if syscall.Flock(int(lock.Fd()), syscall.LOCK_EX|syscall.LOCK_NB) != nil {
		return send(Report{Error: "Another Meridian connection is active. Disconnect it before reconnecting."})
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGHUP, syscall.SIGTERM)
	defer stop()
	go func() { var b [1]byte; c.Read(b[:]); stop() }()
	err = runVPN(ctx, dir, t, send)
	syscall.Flock(int(lock.Fd()), syscall.LOCK_UN)
	result := Report{Phase: "stopped"}
	if err != nil {
		result.Error = err.Error()
	}
	return send(result)
}

type counters struct{ rx, tx uint64 }

func (n *counters) update(text string) {
	for _, line := range strings.Split(text, "\n") {
		name, s, ok := strings.Cut(line, ",")
		if !ok {
			continue
		}
		v, e := strconv.ParseUint(strings.TrimSpace(s), 10, 64)
		if e != nil {
			continue
		}
		if name == "TUN/TAP read bytes" && n.tx < v {
			n.tx = v
		}
		if name == "TUN/TAP write bytes" && n.rx < v {
			n.rx = v
		}
	}
}

func runVPN(ctx context.Context, dir string, t Tunnel, send func(Report) error) (result error) {
	config, err := t.clientConfig()
	if err != nil {
		return err
	}
	if err = restoreDNS(); err != nil {
		return errors.New("DNS recovery failed. Restart the Mac before connecting.")
	}
	dns := dnsState{id: primary(), saved: map[string]bool{}}
	if dns.id == "" {
		return errors.New("Connect your Mac to Wi-Fi or Ethernet first.")
	}
	if ctx.Err() != nil {
		return nil
	}
	if send(Report{Phase: "connecting"}) != nil {
		return errLost
	}
	stats := filepath.Join(dir, "stats")
	cmd := exec.Command(filepath.Join(dir, "openvpn"), "--dev-node", "utun", "--status", stats, "2", "--config", "stdin")
	cmd.Dir = dir
	cmd.Env = []string{"HOME=/var/root", "PATH=/usr/sbin:/sbin:/usr/bin:/bin", "LC_ALL=C"}
	cmd.Stdin = strings.NewReader(config)
	output, err := cmd.StdoutPipe()
	if err != nil {
		return errStart
	}
	cmd.Stderr = cmd.Stdout
	if err = cmd.Start(); err != nil {
		return errStart
	}
	lines := make(chan string, 64)
	discard := make(chan struct{})
	finished := make(chan struct{})
	go func() {
		sc := bufio.NewScanner(output)
		sc.Buffer(make([]byte, 8192), 128*1024)
		for sc.Scan() {
			select {
			case lines <- sc.Text():
			case <-discard:
			}
		}
		if sc.Err() != nil {
			output.Close()
		}
		close(lines)
		cmd.Wait()
		close(finished)
	}()
	defer func() {
		close(discard)
		cmd.Process.Signal(syscall.SIGTERM)
		select {
		case <-finished:
		case <-time.After(9 * time.Second):
			cmd.Process.Kill()
			<-finished
			result = errors.New("The VPN stopped unexpectedly. Check your network before continuing.")
		}
		if dns.changed {
			if err := restoreDNS(); err != nil {
				result = errors.New("DNS cleanup failed. Restart your Mac to reload network settings.")
			}
		}
	}()
	startTimer := time.NewTimer(36 * time.Second)
	defer startTimer.Stop()
	periodic := time.NewTicker(2 * time.Second)
	defer periodic.Stop()
	var dev string
	var bytes counters
	online := false
	checks := 0
	detail := errHandshake
	for {
		select {
		case <-ctx.Done():
			return nil
		case <-startTimer.C:
			if !online {
				return detail
			}
		case line, ok := <-lines:
			if !ok {
				if online {
					return errLost
				}
				return detail
			}
			switch {
			case strings.Contains(line, "VERIFY ERROR"), strings.Contains(line, "VERIFY X509NAME ERROR"):
				detail = errors.New("Certificate verification failed. Check the server and the date on both devices.")
			case strings.Contains(line, "Cannot open TUN"), strings.Contains(line, "Cannot open utun"), strings.Contains(line, "ifconfig failed"):
				detail = errRoutes
			case strings.Contains(line, "Opened utun device "):
				parts := strings.Fields(line)
				if len(parts) > 0 && utunRE.MatchString(parts[len(parts)-1]) {
					dev = parts[len(parts)-1]
				}
			case strings.Contains(line, "Initialization Sequence Completed With Errors"):
				return errRoutes
			case strings.HasSuffix(strings.TrimSpace(line), "Initialization Sequence Completed"):
				if online || !routesOK(dev) {
					return errRoutes
				}
				if ctx.Err() != nil {
					return nil
				}
				if err = dns.apply(); err != nil {
					return err
				}
				online = true
				startTimer.Stop()
				if send(Report{Phase: "connected"}) != nil {
					return errLost
				}
			}
		case <-periodic.C:
			if !online {
				continue
			}
			checks++
			if checks%6 == 0 && (!routesOK(dev) || !resolverActive() || primary() != dns.id) {
				return errors.New("Network settings changed. Check your internet connection and reconnect.")
			}
			if data, e := os.ReadFile(stats); e == nil {
				bytes.update(string(data))
			}
			if send(Report{Phase: "connected", Down: bytes.rx, Up: bytes.tx}) != nil {
				return errLost
			}
		}
	}
}
