package main

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
	"time"
)

func TestVaultRoundTrip(t *testing.T) {
	dir := t.TempDir()
	k := randomBytes(32)
	v, err := newVault(dir, k)
	if err != nil {
		t.Fatal(err)
	}
	p := fixture(t)
	if err = v.change(p, false); err != nil {
		t.Fatal(err)
	}
	encoded, _ := json.Marshal(p.Secrets.ClientKey)
	disk, err := os.ReadFile(v.file)
	if err != nil {
		t.Fatal(err)
	}
	for _, marker := range [][]byte{encoded, []byte(p.Host), []byte(p.ID), []byte("PRIVATE KEY")} {
		if bytes.Contains(disk, marker) {
			t.Fatal("plaintext in server list")
		}
	}
	info, _ := os.Stat(v.file)
	if info.Mode().Perm() != 0600 {
		t.Fatal("vault file permissions")
	}
	dirinfo, _ := os.Stat(dir)
	if dirinfo.Mode().Perm() != 0700 {
		t.Fatal("vault directory permissions")
	}
	if _, e := newVault(dir, randomBytes(32)); e == nil {
		t.Fatal("accepted wrong key")
	}
	v, err = newVault(dir, k)
	if err != nil {
		t.Fatal(err)
	}
	found, ok := v.find(p.ID)
	if !ok || !reflect.DeepEqual(p, found) {
		t.Fatal("bad roundtrip")
	}
	if e := v.change(p, false); e != nil {
		t.Fatal(e)
	}
	newer, _ := os.ReadFile(v.file)
	if bytes.Equal(newer, disk) {
		t.Error("reused ciphertext")
	}
	newer[len(newer)-1] ^= 1
	if err = os.WriteFile(v.file, newer, 0600); err != nil {
		t.Fatal(err)
	}
	if _, err = newVault(dir, k); err == nil {
		t.Error("tampering not detected")
	}
	unchanged, _ := os.ReadFile(v.file)
	if !bytes.Equal(unchanged, newer) {
		t.Fatal("corrupt vault overwritten")
	}
}

func TestRemoveServer(t *testing.T) {
	key := randomBytes(32)
	d := t.TempDir()
	v, _ := newVault(d, key)
	p := fixture(t)
	if err := v.change(p, false); err != nil {
		t.Fatal(err)
	}
	p.Ready = true
	p.ServerKey = nil
	p.ServerCert = nil
	if err := v.change(p, false); err != nil {
		t.Fatal(err)
	}
	v, e := newVault(d, key)
	if e != nil || len(v.items) != 1 || len(v.items[0].ServerKey) != 0 {
		t.Fatal("pending server private key retained")
	}
	if e = v.change(p, true); e != nil {
		t.Fatal(e)
	}
	again, e := newVault(d, key)
	if e != nil || len(again.items) > 0 {
		t.Fatal("server not removed")
	}
}

func TestViewModelDoesNotLeakSecrets(t *testing.T) {
	p := fixture(t)
	var result []byte
	a := App{vault: &Vault{items: []Profile{p}}, send: func(x any) { result, _ = json.Marshal(x) }}
	a.flush()
	for _, key := range []string{"ClientKey", "ServerCert", "ServerKey", "TLSKey", "ClientCert", "Secrets", "PRIVATE KEY"} {
		if bytes.Contains(result, []byte(key)) {
			t.Error("exposed", key)
		}
	}
	if !bytes.Contains(result, []byte(p.ID)) {
		t.Fatal("empty model")
	}
}

func TestSSHConstruction(t *testing.T) {
	p := fixture(t)
	l := p.Location
	for _, user := range []string{"root;echo", "user@example", "-o", "root\nid", "root foo", "$bad", "a/b", ""} {
		if (SSH{User: user, Port: 22}).validate(l) == nil {
			t.Error("unsafe username", user)
		}
	}
	for _, port := range []int{-1, 0, 443, 65536} {
		if (SSH{User: "ubuntu", Port: port}).validate(l) == nil {
			t.Error("invalid port", port)
		}
	}
	for _, user := range []string{"ubuntu", "root", "admin", "debian"} {
		s := SSH{User: user, Port: 22}
		if err := s.validate(l); err != nil {
			t.Fatal(err)
		}
		args := s.args(l)
		if args[len(args)-2] != user+"@"+l.Host || (strings.Contains(args[len(args)-1], "sudo -n") != (user != "root")) {
			t.Fatal("unexpected ssh request")
		}
		if !strings.Contains(strings.Join(args, " "), "StrictHostKeyChecking=ask") {
			t.Fatal("SSH host verification missing")
		}
	}
	name := filepath.Join(t.TempDir(), "Meridian's Key $(test) [1]")
	if err := os.WriteFile(name, nil, 0600); err != nil {
		t.Fatal(err)
	}
	if err := (SSH{User: "ubuntu", Port: 22, Identity: name}).validate(l); err != nil {
		t.Fatal(err)
	}
	text, e := exec.Command("/bin/sh", "-c", "printf %s "+quote(name)).Output()
	if e != nil || string(text) != name {
		t.Fatal("shell quoting")
	}
}

func TestPrivateSocketPeerAndCleanup(t *testing.T) {
	r, e := privateSocket()
	if e != nil {
		t.Fatal(e)
	}
	defer r.close()
	st, _ := os.Stat(r.dir)
	if st.Mode().Perm() != 0700 {
		t.Fatal("socket directory accessible")
	}
	ctx, cancel := context.WithTimeout(context.Background(), time.Second*2)
	defer cancel()
	ch := make(chan error, 1)
	go func() {
		c, e := r.accept(ctx, os.Getuid(), time.Second)
		if e == nil {
			defer c.Close()
			_, e = c.Write([]byte("ok"))
		}
		ch <- e
	}()
	c, e := dialLocal(r.path, os.Getuid())
	if e != nil {
		t.Fatal(e)
	}
	defer c.Close()
	if peerIs(c, os.Getuid()+1) {
		t.Fatal("wrong UID accepted")
	}
	data, _ := io.ReadAll(c)
	if string(data) != "ok" {
		t.Fatal("no response")
	}
	if e = <-ch; e != nil {
		t.Fatal(e)
	}
	r.close()
	if _, e = os.Stat(r.dir); !os.IsNotExist(e) {
		t.Fatal("private directory left behind")
	}
}

func TestDNSAndRoutes(t *testing.T) {
	good := "DNS configuration\nresolver #1\n  nameserver[0] : 1.1.1.1\n  nameserver[1] : 1.0.0.1\nresolver #2\n  nameserver[0] : 192.168.1.1\n"
	if !parseDNS(good) {
		t.Error("rejected active tunnel DNS")
	}
	for _, bad := range []string{"", "resolver #1\n nameserver[0] : 1.1.1.10", strings.Replace(good, "1.0.0.1", "192.168.1.2", 1), "nameserver[0] : 1.1.1.1", "resolver #1\nresolver #2\nnameserver[0] : 1.1.1.1"} {
		if parseDNS(bad) {
			t.Error("accepted wrong DNS")
		}
	}
	if !routeUses("route to: 1.1.1.1\n  interface: utun10\n flags: <UP,HOST>", "utun10") {
		t.Fatal("route not detected")
	}
	if routeUses("interface: utun10", "utun1") || routeUses("interface: en0", "en0") {
		t.Error("wrong tunnel accepted")
	}
	id := "30524D81-2F64-4432-83CB-410457A886C7"
	if serviceID("<dictionary> {\n  PrimaryService : "+id+"\n}") != id || serviceID("PrimaryService : /var/log\n") != "" {
		t.Fatal("invalid service ID parsing")
	}
	if !marker("MeridianVPN : Active") || marker("No such key") {
		t.Error("bad restore marker")
	}
}

func TestCountersAndExit(t *testing.T) {
	var c counters
	c.update("TUN/TAP read bytes,486\nTUN/TAP write bytes,3910\nEND\n")
	c.update("TUN/TAP write bytes,3\nTUN/TAP read bytes,abc")
	if c.rx != 3910 || c.tx != 486 {
		t.Fatal("stats", c)
	}
	l := Location{Host: "192.0.2.20", Country: "SG"}
	out, e := parseExit("h=cloudflare.com\nip=192.0.2.20\nloc=SG\n", l)
	if e != nil || !out.IPMatch || !out.CountryMatch {
		t.Error("matching exit")
	}
	out, e = parseExit("ip=192.0.2.10\nloc=ID\n", l)
	if e != nil || out.IPMatch || out.CountryMatch {
		t.Error("incorrect exit")
	}
	if _, e = parseExit("ip=192.0.2.20\nloc=<b>SG</b>", l); e == nil {
		t.Error("malformed exit")
	}
}

type transportFunc func(*http.Request) (*http.Response, error)

func (f transportFunc) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func TestAssistantPrivacyAndResponse(t *testing.T) {
	for _, s := range []string{"", strings.Repeat("a", 1500), "my password is demo123", "sk-notasecret1234", "Here is -----BEGIN PRIVATE KEY-----", "<key>foo", "密码：demo", "API key: anything"} {
		if _, e := cleanQuestion(s); e == nil {
			t.Errorf("should reject unsafe or empty question")
		}
	}
	const key = "sk-qa-mocked-000000"
	stream := ": keep-alive\n\ndata: {\"choices\":[{\"delta\":{\"content\":\"Try \"}}]}\n\ndata: {\"choices\":[{\"delta\":{\"content\":\"Ubuntu.\"},\"finish_reason\":\"stop\"}]}\n\ndata: [DONE]\n"
	client := newHTTP(time.Second)
	client.Transport = transportFunc(func(req *http.Request) (*http.Response, error) {
		if req.URL.String() != chatURL || req.Method != "POST" || req.Header.Get("Authorization") != "Bearer "+key {
			t.Fatal("wrong destination or authorization")
		}
		data, _ := io.ReadAll(req.Body)
		if strings.Contains(string(data), key) || strings.Contains(string(data), "203.0.113.4") {
			t.Fatal("data in request body")
		}
		var c completionRequest
		if e := json.Unmarshal(data, &c); e != nil || !c.Stream || c.MaxTokens > 1000 || c.Model != "deepseek-flash" || c.Thinking["type"] != "disabled" || len(c.Messages) > 10 || c.Messages[0].Role != "system" {
			t.Error("bad request")
		}
		if !strings.Contains(c.Messages[len(c.Messages)-1].Content, "[IP omitted]") {
			t.Error("IPv4 was not filtered")
		}
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(stream))}, nil
	})
	var update string
	result, e := chat(context.Background(), client, key, make([]Message, 14), "My address is 203.0.113.4, what OS should I use?", func(s string) { update = s })
	if e != nil || result != "Try Ubuntu." || update == "" {
		t.Fatal("stream", e, result)
	}
	if _, e = readStream(strings.NewReader("data: {\"choices\":[{\"delta\":{\"content\":\"half\"}}]}\n"), func(string) {}); e == nil {
		t.Fatal("accepted truncated response")
	}
}

func TestAssistantErrorsAndRedirect(t *testing.T) {
	for _, status := range []int{302, 401, 402, 403, 429, 500, 503} {
		t.Run(fmt.Sprint(status), func(t *testing.T) {
			client := newHTTP(time.Second)
			client.Transport = transportFunc(func(req *http.Request) (*http.Response, error) {
				if req.URL.String() != chatURL {
					t.Fatal("followed redirect")
				}
				return &http.Response{StatusCode: status, Header: http.Header{"Location": []string{"https://example.invalid/"}}, Body: io.NopCloser(strings.NewReader("private-provider-diagnostic"))}, nil
			})
			_, e := chat(context.Background(), client, "sk-justatest000", nil, "What is RAM?", func(string) {})
			if e == nil || strings.Contains(e.Error(), "private-provider-diagnostic") {
				t.Error("unexpected diagnostic")
			}
		})
	}
}

func TestStopDuringApproval(t *testing.T) {
	r, e := privateSocket()
	if e != nil {
		t.Fatal(e)
	}
	defer r.close()
	ctx, stop := context.WithCancel(context.Background())
	stop()
	_, e = r.accept(ctx, os.Getuid(), time.Second)
	if e == nil {
		t.Fatal("unexpected connection")
	}
	if _, e = net.DialTimeout("unix", r.path, time.Second/5); e == nil {
		t.Error("listener remained after cancel")
	}
}

func TestLocalCheck(t *testing.T) {
	sample := "OpenVPN 2.6.24 aarch64-apple-darwin [SSL (OpenSSL)] [MH/PKTINFO] [AEAD]\nlibrary versions: OpenSSL 3.5.10 1 Dec 2026\n"
	if !expectedRuntime(sample) || expectedRuntime("") || expectedRuntime(strings.Replace(sample, "[AEAD]", "", 1)) || expectedRuntime(strings.Replace(sample, "3.5.10", "3.5.1", 1)) {
		t.Fatal("runtime identification")
	}
}
