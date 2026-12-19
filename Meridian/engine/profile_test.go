package main

import (
	"bytes"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func fixture(t *testing.T) Profile {
	t.Helper()
	// Numeric endpoint is never contacted. Replace with TEST-NET IP in the isolated integration test.
	p, e := generateProfile(Location{Country: "SG", Host: "93.184.216.34", Port: 443}, time.Now())
	if e != nil {
		t.Fatal(e)
	}
	return p
}

func TestEndpoint(t *testing.T) {
	for _, h := range []string{"127.0.0.1", "169.254.169.254", "0.0.0.0", "224.0.0.1", "192.0.2.1", "192.168.0.4", "10.9.8.7", "172.25.1.2", "::1", "1.1.1.1\nup /bin/false", "-oProxyCommand=", "1.1.1.1/32", "1.2.3.04", "100.65.1.2", "0.0.0.4", "255.255.255.255", "localhost", ""} {
		if validEndpoint(h, 443) {
			t.Error("accepted", h)
		}
	}
	if validEndpoint("93.184.216.34", 65536) || validEndpoint("93.184.216.34", -4) || !validEndpoint("93.184.216.34", 443) {
		t.Error("port validation")
	}
}

func TestIsolation(t *testing.T) {
	a, b := fixture(t), fixture(t)
	if a.ID == b.ID || bytes.Equal(a.Secrets.TLSKey, b.Secrets.TLSKey) || bytes.Equal(a.Secrets.CA, b.Secrets.CA) {
		t.Fatal("duplicate credentials")
	}
	for _, bad := range []func(*Tunnel){
		func(t *Tunnel) { t.ClientKey = b.Secrets.ClientKey }, func(t *Tunnel) { t.CA = b.Secrets.CA },
		func(t *Tunnel) { t.ClientCert = a.ServerCert; t.ClientKey = a.ServerKey },
		func(t *Tunnel) { t.Host = "1.1.1.1\nup /bin/sh" }, func(t *Tunnel) { t.Port = 0 }, func(t *Tunnel) { t.TLSKey = t.TLSKey[:100] },
	} {
		s := a.Secrets
		bad(&s)
		if _, err := s.clientConfig(); err == nil {
			t.Error("accepted invalid credentials or endpoint")
		}
	}
	inst, err := a.installer()
	if err != nil {
		t.Fatal(err)
	}
	client, err := a.Secrets.clientConfig()
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(client, encodePEM("PRIVATE KEY", a.ServerKey)) || strings.Contains(inst, encodePEM("PRIVATE KEY", a.Secrets.ClientKey)) {
		t.Fatal("credential crossed boundary")
	}
	for _, name := range []string{"SERVER_KEY", "TLS_KEY", "FIREWALL", "CA", "SERVER_CONFIG", "SERVER_CERT", "PORT", "ID", "UNINSTALL"} {
		if strings.Contains(inst, "@@"+name+"@@") {
			t.Errorf("unexpanded %s", name)
		}
	}
	cmd := exec.Command("bash", "-n")
	cmd.Stdin = strings.NewReader(inst)
	if err := cmd.Run(); err != nil {
		t.Fatal(err)
	}
	a.Ready = true
	if _, err := a.installer(); err == nil {
		t.Error("reinstalled active profile")
	}
}

func TestWriteFixture(t *testing.T) {
	dir := os.Getenv("MERIDIAN_FIXTURE")
	if dir == "" {
		t.Skip("integration only")
	}
	p := fixture(t)
	installer, err := p.installer()
	if err != nil {
		t.Fatal(err)
	}
	client, err := p.Secrets.clientConfig()
	if err != nil {
		t.Fatal(err)
	}
	p.Ready = true
	script, err := p.inspectionScript()
	if err != nil {
		t.Fatal(err)
	}
	if err = os.WriteFile(filepath.Join(dir, "check.sh"), []byte(script), 0600); err != nil {
		t.Fatal(err)
	}
	client = strings.Replace(client, p.Host, "192.0.2.20", 1)
	if err = os.WriteFile(filepath.Join(dir, "install.sh"), []byte(installer), 0600); err != nil {
		t.Fatal(err)
	}
	if err = os.WriteFile(filepath.Join(dir, "client.ovpn"), []byte(client), 0600); err != nil {
		t.Fatal(err)
	}
	other := fixture(t)
	other.Secrets.TLSKey = p.Secrets.TLSKey
	bad, err := other.Secrets.clientConfig()
	if err != nil {
		t.Fatal(err)
	}
	if err = os.WriteFile(filepath.Join(dir, "other.ovpn"), []byte(strings.Replace(bad, other.Host, "192.0.2.20", 1)), 0600); err != nil {
		t.Fatal(err)
	}
}
