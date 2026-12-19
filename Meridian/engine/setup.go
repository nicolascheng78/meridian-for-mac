package main

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

type SSH struct {
	User     string `json:"user"`
	Port     int    `json:"sshPort"`
	Identity string `json:"identity,omitempty"`
	Guided   bool   `json:"guided,omitempty"`
}

type installJob struct {
	SSH        SSH
	Location   Location
	Installer  string
	Inspection bool
}

type terminalResult struct {
	OK     bool
	Checks string
}

func (s SSH) validate(l Location) error {
	if err := validateLocation(l); err != nil {
		return err
	}
	if !userPattern.MatchString(s.User) {
		return errors.New("Enter the Linux username your VPS provider gave you.")
	}
	if s.Port < 1 || s.Port > 65535 || s.Port == l.Port {
		return errors.New("SSH and VPN must use different ports between 1 and 65535.")
	}
	if s.Guided && s.Identity == "" {
		return errors.New("Choose a private key file or use Terminal to sign in.")
	}
	if s.Identity != "" {
		info, err := os.Stat(s.Identity)
		if !filepath.IsAbs(s.Identity) || err != nil || !info.Mode().IsRegular() || strings.ContainsAny(s.Identity, "\r\n%\x00") {
			return errors.New("Use a regular private key file or choose the default SSH key.")
		}
	}
	return nil
}

func (s SSH) args(l Location) []string {
	a := []string{"-F", "/dev/null", "-T", "-o", "StrictHostKeyChecking=ask", "-o", "UpdateHostKeys=no", "-o", "ClearAllForwardings=yes", "-o", "ForwardAgent=no", "-o", "ConnectTimeout=15", "-o", "ServerAliveInterval=20", "-o", "ServerAliveCountMax=3", "-p", strconv.Itoa(s.Port)}
	if s.Identity != "" {
		a = append(a, "-o", "IdentitiesOnly=yes", "-i", s.Identity)
	}
	if s.Guided {
		// Ask only about the server identity. Passwords and encrypted key
		// passphrases are always handled by the user's own SSH in Terminal.
		a = append(a, "-o", "PreferredAuthentications=publickey", "-o", "PasswordAuthentication=no", "-o", "KbdInteractiveAuthentication=no", "-o", "NumberOfPasswordPrompts=0", "-o", "FingerprintHash=sha256", "-o", "VisualHostKey=no")
	}
	remote := "/bin/bash -s"
	if s.User != "root" {
		remote = "/usr/bin/sudo -n /bin/bash -s"
	}
	return append(a, "--", s.User+"@"+l.Host, remote)
}

// Use a private socket for the server payload. Neither credentials nor the
// install script are written to a Terminal command or exposed in argv.
func provision(ctx context.Context, p Profile, s SSH) error {
	if s.Guided {
		return errors.New("Choose a setup method again.")
	}
	if err := s.validate(p.Location); err != nil {
		return err
	}
	script, err := p.installer()
	if err != nil {
		return err
	}
	return terminalExchange(ctx, p, s, script, nil)
}

func terminalExchange(ctx context.Context, p Profile, s SSH, script string, checkOutput *string) error {
	r, err := privateSocket()
	if err != nil {
		return errors.New("Couldn’t prepare a private setup session.")
	}
	defer r.close()
	self, err := os.Executable()
	if err != nil {
		return err
	}
	file := filepath.Join(r.dir, "Set up Meridian.command")
	if checkOutput != nil {
		file = filepath.Join(r.dir, "Check Meridian.command")
	}
	launch := "#!/bin/sh\nexec " + quote(self) + " setup " + quote(r.path) + "\n"
	if err = os.WriteFile(file, []byte(launch), 0700); err != nil {
		return errors.New("Couldn’t prepare Terminal.")
	}
	if err = exec.CommandContext(ctx, "/usr/bin/open", "-b", "com.apple.Terminal", file).Run(); err != nil {
		return errors.New("Terminal didn’t open. Allow Terminal to open the setup command, then retry.")
	}
	c, err := r.accept(ctx, os.Getuid(), 2*time.Minute)
	if err != nil {
		return errors.New("Terminal didn’t start setup. Reopen Meridian and retry.")
	}
	defer c.Close()
	stop := context.AfterFunc(ctx, func() { c.Close() })
	defer stop()
	c.SetDeadline(time.Now().Add(20 * time.Minute))
	if err = json.NewEncoder(c).Encode(installJob{s, p.Location, script, checkOutput != nil}); err != nil {
		return errors.New("The setup window closed before SSH started.")
	}
	var result terminalResult
	if json.NewDecoder(io.LimitReader(c, 16*1024)).Decode(&result) != nil || !result.OK {
		if checkOutput != nil {
			return errCheckServer
		}
		return errors.New("Setup didn’t finish. Check Terminal for the SSH or server error, then retry with this saved entry.")
	}
	if checkOutput != nil {
		*checkOutput = result.Checks
	}
	return nil
}

func runTerminal(path string) error {
	if os.Geteuid() == 0 {
		return errors.New("Run setup as your normal Mac user.")
	}
	c, err := dialLocal(path, os.Getuid())
	if err != nil {
		return errors.New("Setup expired. Please retry in Meridian.")
	}
	defer c.Close()
	var j installJob
	c.SetReadDeadline(time.Now().Add(10 * time.Second))
	if err = json.NewDecoder(io.LimitReader(c, 128*1024)).Decode(&j); err != nil || j.SSH.validate(j.Location) != nil {
		return errors.New("Invalid setup request.")
	}
	c.SetReadDeadline(time.Time{})
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Minute)
	defer cancel()
	go func() { io.Copy(io.Discard, c); cancel() }()
	fmt.Printf("\nMeridian   /   %s   /   %s@%s\n\n", j.Location.Country, j.SSH.User, j.Location.Host)
	if j.Inspection {
		fmt.Println("Read-only VPN safety check. No configuration changes. No AI request.")
		fmt.Println("Sign in through SSH if prompted. An already trusted server identity is required.")
		out, e := runInspectionSSH(ctx, j.SSH.inspectionArgs(j.Location), j.Installer)
		json.NewEncoder(c).Encode(terminalResult{OK: e == nil, Checks: out})
		if e != nil {
			return e
		}
		fmt.Println("Finished. Return to Meridian to review the results.")
		return nil
	}
	fmt.Printf("Install a personal OpenVPN server on TCP %d.\n", j.Location.Port)
	fmt.Println("On first login, compare the SSH fingerprint with your provider’s console.")
	fmt.Println("Your SSH client handles passwords and key passphrases directly.\n ")
	// A success marker guards against a forced SSH command that returns 0
	// without invoking the requested shell.
	marker := fmt.Sprintf("MERIDIAN_OK_%x", randomBytes(16))
	cmd := exec.CommandContext(ctx, "/usr/bin/ssh", j.SSH.args(j.Location)...)
	cmd.Stdin = strings.NewReader(j.Installer + "\nprintf '%s\\n' " + quote(marker) + "\n")
	cmd.Stderr = os.Stderr
	out, err := cmd.StdoutPipe()
	if err != nil {
		return err
	}
	if err = cmd.Start(); err != nil {
		return errors.New("Could not launch the macOS SSH client.")
	}
	scanner := bufio.NewScanner(out)
	scanner.Buffer(make([]byte, 8192), 512*1024)
	done := false
	for scanner.Scan() {
		line := scanner.Text()
		if line == marker {
			done = true
			continue
		}
		// Strip control sequences before displaying output from the remote host.
		fmt.Println(strings.Map(func(r rune) rune {
			if r < 32 || r == 127 || (r >= 128 && r < 160) {
				return -1
			}
			return r
		}, line))
	}
	if scanner.Err() != nil {
		cancel()
	}
	err = cmd.Wait()
	ok := err == nil && done
	json.NewEncoder(c).Encode(terminalResult{OK: ok})
	if !ok {
		return errors.New("Setup failed. Check the login, server requirements and port. Retry from the same saved location in Meridian.")
	}
	fmt.Println("\nReady. Return to Meridian in your menu bar and choose Connect.")
	return nil
}
