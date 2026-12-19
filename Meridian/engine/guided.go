package main

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"regexp"
	"strings"
	"time"
)

// Guided mode delegates all key handling to /usr/bin/ssh. The only
// challenge this process can answer is a SHA-256 *host* fingerprint. The
// user must explicitly approve the very fingerprint displayed by SSH.
const hostPromptEnv = "MERIDIAN_HOST_CHECK"

type SetupProgress struct {
	Step        string `json:"step"`
	Algorithm   string `json:"algorithm,omitempty"`
	Fingerprint string `json:"fingerprint,omitempty"`
}

var keyLine = regexp.MustCompile(`(?m)^(ED25519|ECDSA|RSA) key fingerprint is (SHA256:[A-Za-z0-9+/]{43})\.\r?$`)
var keyHash = regexp.MustCompile(`^SHA256:[A-Za-z0-9+/]{43}$`)
var canceledSetup = errors.New("Setup stopped. If you want to finish later, choose Continue setup on the same server.")
var failedSetup = errors.New("Setup didn’t finish. Check your provider’s server console or retry with Terminal for details.")

func parseHostQuestion(prompt string) (SetupProgress, bool) {
	if len(prompt) > 16384 || !strings.HasPrefix(prompt, "The authenticity of host '") ||
		!strings.Contains(prompt, "Are you sure you want to continue connecting") {
		return SetupProgress{}, false
	}
	m := keyLine.FindAllStringSubmatch(prompt, 2)
	if len(m) != 1 {
		return SetupProgress{}, false
	}
	return SetupProgress{Step: "verify", Algorithm: m[0][1], Fingerprint: m[0][2]}, true
}

func answerHostPrompt(path, prompt string) bool {
	challenge, ok := parseHostQuestion(prompt)
	if !ok {
		return false
	}
	c, err := dialLocal(path, os.Getuid())
	if err != nil {
		return false
	}
	defer c.Close()
	c.SetDeadline(time.Now().Add(6 * time.Minute))
	if err = json.NewEncoder(c).Encode(challenge); err != nil {
		return false
	}
	var reply string
	return json.NewDecoder(io.LimitReader(c, 256)).Decode(&reply) == nil && reply == challenge.Fingerprint
}

func (p SetupProgress) validChallenge() bool {
	return p.Step == "verify" && (p.Algorithm == "ED25519" || p.Algorithm == "ECDSA" || p.Algorithm == "RSA") && keyHash.MatchString(p.Fingerprint)
}

func hostConfirmation(ctx context.Context, r *rendezvous, approved <-chan string, update func(SetupProgress)) {
	c, err := r.accept(ctx, os.Getuid(), time.Minute)
	if err != nil {
		return
	}
	defer c.Close()
	c.SetReadDeadline(time.Now().Add(5 * time.Second))
	var request SetupProgress
	if json.NewDecoder(io.LimitReader(c, 1024)).Decode(&request) != nil || !request.validChallenge() {
		return
	}
	update(request)
	timer := time.NewTimer(5 * time.Minute)
	defer timer.Stop()
	select {
	case <-ctx.Done():
	case <-timer.C:
	case answer := <-approved:
		if answer == request.Fingerprint && ctx.Err() == nil {
			c.SetWriteDeadline(time.Now().Add(3 * time.Second))
			json.NewEncoder(c).Encode(answer)
		}
	}
}

func provisionGuided(ctx context.Context, p Profile, s SSH, approved <-chan string, update func(SetupProgress)) error {
	if !s.Guided || os.Geteuid() == 0 {
		return failedSetup
	}
	if err := s.validate(p.Location); err != nil {
		return err
	}
	installer, err := p.installer()
	if err != nil {
		return err
	}
	return guidedCommand(ctx, s.args(p.Location), installer, approved, update)
}

// Keep only a small, transient tail of the diagnostics for classification.
// No SSH transcript is persisted or forwarded to the UI or assistant.
type errorTail struct{ bytes []byte }

func (b *errorTail) Write(p []byte) (int, error) {
	const limit = 32 << 10
	n := len(p)
	if n >= limit {
		b.bytes = append(b.bytes[:0], p[n-limit:]...)
	} else {
		if len(b.bytes)+n > limit {
			b.bytes = b.bytes[len(b.bytes)+n-limit:]
		}
		b.bytes = append(b.bytes, p...)
	}
	return n, nil
}

func guidedCommand(parent context.Context, args []string, script string, approved <-chan string, update func(SetupProgress)) error {
	self, err := os.Executable()
	if err != nil {
		return failedSetup
	}
	// When run from a Go test, the test executable is not the shipping SSH
	// helper. Integration tests use the same command via runGuided below.
	return runGuided(parent, self, args, script, approved, update)
}

func runGuided(parent context.Context, self string, args []string, script string, approved <-chan string, update func(SetupProgress)) error {
	ctx, cancel := context.WithTimeout(parent, 20*time.Minute)
	defer cancel()
	r, err := privateSocket()
	if err != nil {
		return failedSetup
	}
	defer r.close()
	go hostConfirmation(ctx, r, approved, update)
	marker := fmt.Sprintf("MERIDIAN_OK_%x", randomBytes(16))
	cmd := exec.CommandContext(ctx, "/usr/bin/ssh", args...)
	cmd.Env = []string{
		"PATH=/usr/bin:/bin:/usr/sbin:/sbin", "HOME=" + os.Getenv("HOME"),
		"LC_ALL=C", "SSH_ASKPASS_REQUIRE=force", "SSH_ASKPASS=" + self,
		hostPromptEnv + "=" + r.path,
	}
	if sock := os.Getenv("SSH_AUTH_SOCK"); sock != "" {
		cmd.Env = append(cmd.Env, "SSH_AUTH_SOCK="+sock)
	}
	cmd.Stdin = strings.NewReader(script + "\nprintf '%s\\n' " + quote(marker) + "\n")
	stderr := new(errorTail)
	cmd.Stderr = stderr
	stdout, err := cmd.StdoutPipe()
	if err != nil || cmd.Start() != nil {
		return failedSetup
	}
	scanner := bufio.NewScanner(stdout)
	scanner.Buffer(make([]byte, 8192), 512*1024)
	done := false
	for scanner.Scan() {
		switch scanner.Text() {
		case marker:
			done = true
		case "Installing OpenVPN from the system repositories…":
			update(SetupProgress{Step: "install"})
		case "Starting the VPN service…":
			update(SetupProgress{Step: "start"})
		}
	}
	if scanner.Err() != nil {
		cancel()
	}
	err = cmd.Wait()
	if parent.Err() != nil {
		return canceledSetup
	}
	if ctx.Err() == context.DeadlineExceeded {
		return errors.New("Setup took longer than 20 minutes. Check the VPS dashboard, then retry the same saved server.")
	}
	if err == nil && done {
		return nil
	}
	return guidedError(stderr.bytes)
}

func guidedError(raw []byte) error {
	defer clear(raw)
	matches := func(s string) bool { return bytes.Contains(raw, []byte(s)) }
	switch {
	case matches("REMOTE HOST IDENTIFICATION HAS CHANGED"):
		return errors.New("The server’s identity changed. Stop here. Confirm the server and fingerprint with your provider before trying again.")
	case matches("Host key verification failed"):
		return errors.New("SSH couldn’t verify the server. Retry in Terminal and compare its fingerprint with the provider console.")
	case matches("Permission denied"), matches("Load key"), matches("sign_and_send_pubkey"):
		return errors.New("SSH couldn’t use that login. Check the username and private key. If your key needs a passphrase, choose Use Terminal instead.")
	case matches("sudo:"):
		return errors.New("Your login needs administrator rights without a sudo password. Check your provider’s default username or use a new supported image.")
	case matches("Connection refused"), matches("timed out"), matches("No route to host"), matches("Network is unreachable"):
		return errors.New("The Mac couldn’t reach SSH. Check the VPS is running, the public IP and SSH port are correct, and the provider allows your IP.")
	case matches("already in use"):
		return errors.New("The VPN port is busy. Use a fresh VPS that isn’t serving a website. See Help & FAQ for port options.")
	case matches("different Meridian installation"), matches("Existing server configuration"):
		return errors.New("There’s a different installation on this server. No keys were replaced. Use the original Mac entry or a fresh VPS.")
	case matches("enable the TUN device"):
		return errors.New("The provider needs to enable TUN on this VPS. Choose a full virtual machine with TUN support.")
	case matches("active firewall manager"):
		return errors.New("This server has an active firewall manager. Leave the firewall on and use a fresh, dedicated VPS for setup.")
	case matches("Choose a fresh Ubuntu"), matches("full VPS with systemd"):
		return errors.New("Use a fresh Ubuntu 24.04 LTS virtual machine with systemd. Shared hosting and containers are unsuitable.")
	case matches("Could not get lock"), matches("Unable to acquire"), matches("Another installation is in progress"):
		return errors.New("Another installation is running. Wait for system updates to finish, then choose Continue setup.")
	default:
		return failedSetup
	}
}
