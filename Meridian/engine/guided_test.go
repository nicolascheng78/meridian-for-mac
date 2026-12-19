package main

import (
	"bytes"
	"context"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestHostChallenge(t *testing.T) {
	key := "SHA256:" + strings.Repeat("s", 43)
	prompt := "The authenticity of host '198.51.100.4 (198.51.100.4)' can't be established.\nED25519 key fingerprint is " + key + ".\nThis key is not known by any other names.\nAre you sure you want to continue connecting (yes/no/[fingerprint])? "
	p, ok := parseHostQuestion(prompt)
	if !ok || !p.validChallenge() || p.Fingerprint != key || p.Algorithm != "ED25519" {
		t.Fatal("host prompt")
	}
	for _, s := range []string{"Password:", "Enter passphrase for key 'id':", "Host key verification failed", prompt + prompt, strings.Replace(prompt, key, "password", 1), strings.Replace(prompt, "ED25519", "<html>", 1), strings.Repeat(" ", 18000) + prompt} {
		if _, ok := parseHostQuestion(s); ok {
			t.Fatal("unexpected prompt accepted")
		}
	}
	a := &App{vault: &Vault{}, ctx: t.Context(), send: func(any) {}, state: Snapshot{SetupID: "chosen", Progress: &p}, confirmHost: make(chan string, 1)}
	a.setup = newWork(a.ctx, "chosen")
	defer a.setup.cancel()
	for _, c := range []Action{{Type: "confirmHost", ID: "other", Fingerprint: key}, {Type: "confirmHost", ID: "chosen", Fingerprint: "another"}} {
		if err := a.handle(c); err != nil {
			t.Fatal(err)
		}
		if len(a.confirmHost) != 0 {
			t.Fatal("stale confirmation")
		}
	}
	if err := a.handle(Action{Type: "confirmHost", ID: "chosen", Fingerprint: key}); err != nil {
		t.Fatal(err)
	}
	if len(a.confirmHost) != 1 || <-a.confirmHost != key || a.state.Progress.Step != "authenticate" {
		t.Fatal("not confirmed")
	}
	if err := a.handle(Action{Type: "cancelSetup", ID: "chosen"}); err != nil {
		t.Fatal(err)
	}
	if a.setup.ctx.Err() == nil {
		t.Fatal("cancel did not propagate")
	}
}

func TestGuidedPermissions(t *testing.T) {
	p := fixture(t)
	s := SSH{Port: 22, User: "ubuntu", Guided: true}
	if s.validate(p.Location) == nil {
		t.Fatal("missing key")
	}
	s.Identity = filepath.Join(t.TempDir(), "a key.pem")
	if os.WriteFile(s.Identity, []byte("dummy"), 0600) != nil || s.validate(p.Location) != nil {
		t.Fatal("key path")
	}
	args := " " + strings.Join(s.args(p.Location), " ") + " "
	for _, v := range []string{"PreferredAuthentications=publickey", "KbdInteractiveAuthentication=no", "PasswordAuthentication=no", "NumberOfPasswordPrompts=0", "StrictHostKeyChecking=ask", "IdentitiesOnly=yes", "FingerprintHash=sha256"} {
		if !strings.Contains(args, " "+v+" ") {
			t.Fatal("missing SSH setting", v)
		}
	}
	e := &errorTail{}
	e.Write(bytes.Repeat([]byte("A"), 64000))
	e.Write([]byte("Warning! some-secret: Permission denied"))
	err := guidedError(e.bytes)
	if len(e.bytes) > 32<<10 || strings.Contains(err.Error(), "some-secret") || !strings.Contains(err.Error(), "username") || !bytes.Equal(e.bytes, make([]byte, len(e.bytes))) {
		t.Fatal("diagnostic handling")
	}
}

// Only for a disposable guest and a throwaway test account. The test cannot
// connect anywhere other than this VM's loopback-forwarded SSH listener.
func TestGuidedVM(t *testing.T) {
	if os.Getenv("MERIDIAN_VM_SSH") != "test-guest" {
		t.Skip("isolated VM integration only")
	}
	if os.Geteuid() == 0 {
		t.Fatal("use unprivileged fixture account")
	}
	dir := "/home/ubuntu/mrd-qa"
	fp, err := os.ReadFile(dir + "/expected-public-fingerprint")
	if err != nil {
		t.Fatal(err)
	}
	expected := strings.TrimSpace(string(fp))
	if !keyHash.MatchString(expected) {
		t.Fatal("bad pinned fingerprint")
	}
	script, err := os.ReadFile(dir + "/install.sh")
	if err != nil {
		t.Fatal(err)
	}
	s := SSH{Port: 12212, User: "ubuntu", Guided: true, Identity: dir + "/vm key.pem"}
	for _, mode := range []string{"decline", "accept", "repeat"} {
		ctx, cancel := context.WithTimeout(t.Context(), 6*time.Minute)
		approved := make(chan string, 1)
		checked := make(chan bool, 1)
		known := dir + "/known_hosts"
		args := append([]string{"-o", "UserKnownHostsFile=" + known}, s.args(Location{Host: "127.0.0.1"})...)
		err = runGuided(ctx, dir+"/MeridianCore", args, string(script), approved, func(p SetupProgress) {
			t.Logf("SSH test %s, step %s", mode, p.Step)
			if p.Step != "verify" {
				return
			}
			if p.Fingerprint != expected || p.Algorithm != "ED25519" {
				t.Error("unknown guest fingerprint")
				cancel()
				return
			}
			checked <- true
			if mode == "decline" {
				cancel()
				return
			}
			approved <- p.Fingerprint
		})
		cancel()
		if mode == "decline" {
			if !errors.Is(err, canceledSetup) || len(checked) != 1 {
				t.Fatalf("decline failed: %v", err)
			}
			if _, e := os.Stat(known); !os.IsNotExist(e) {
				t.Fatal("trusted a rejected host")
			}
			continue
		}
		if err != nil {
			t.Fatal(err)
		}
		if (mode == "accept") != (len(checked) == 1) {
			t.Fatalf("unexpected prompt count in %s", mode)
		}
	}
}
