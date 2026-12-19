package main

import (
	"context"
	"errors"
	"os/exec"
	"regexp"
	"strings"
	"time"
)

// The resolver keys live in configd's Dynamic Store only. Nothing is written
// to network preference files. Backups survive a helper crash until cleanup
// or reboot. Restore only keys we still own, never a subsequent DHCP update.
const scutil = "/usr/sbin/scutil"
const savedDNS = "State:/Network/Meridian"
const ownerKey = "MeridianVPN"

var serviceRE = regexp.MustCompile(`(?m)^\s*PrimaryService\s*:\s*([0-9A-Fa-f-]{36})\s*$`)
var utunRE = regexp.MustCompile(`^utun[0-9]{1,5}$`)
var routeRE = regexp.MustCompile(`(?m)^\s*interface:\s+(\S+)\s*$`)

func system(input string, command string, args ...string) (string, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 4*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, command, args...)
	cmd.Stdin = strings.NewReader(input)
	cmd.Env = []string{"PATH=/usr/bin:/bin:/usr/sbin:/sbin", "LC_ALL=C", "HOME=/var/root"}
	out, err := cmd.CombinedOutput()
	if ctx.Err() != nil {
		return "", ctx.Err()
	}
	return string(out), err
}
func sc(script string) (string, error) { return system(script+"\nquit\n", scutil) }
func show(key string) (string, error)  { return sc("show " + key) }
func serviceID(text string) string {
	if m := serviceRE.FindStringSubmatch(text); m != nil {
		return m[1]
	}
	return ""
}
func primary() string               { out, _ := show("State:/Network/Global/IPv4"); return serviceID(out) }
func dnsKey(kind, id string) string { return kind + ":/Network/Service/" + id + "/DNS" }
func marker(s string) bool          { return strings.Contains(s, ownerKey+" : Active") }
func existsKey(s string) bool       { return strings.Contains(s, "<dictionary> {") }

func (d *dnsState) apply() error {
	errDNS := errors.New("Couldn’t set tunnel DNS. Disconnect other VPNs and retry.")
	if d.id == "" {
		return errDNS
	}
	var save, apply strings.Builder
	for _, kind := range []string{"State", "Setup"} {
		key := dnsKey(kind, d.id)
		out, e := show(key)
		if e != nil || marker(out) || (!existsKey(out) && !strings.Contains(strings.ToLower(out), "no such key")) {
			return errDNS
		}
		if existsKey(out) {
			save.WriteString("get " + key + "\nset " + savedDNS + "/" + kind + "\n")
			d.saved[kind] = true
		} else {
			save.WriteString("remove " + savedDNS + "/" + kind + "\n")
		}
		apply.WriteString("d.init\nd.add ServerAddresses * 1.1.1.1 1.0.0.1\nd.add " + ownerKey + " Active\nset " + key + "\n")
	}
	save.WriteString("d.init\nd.add PrimaryService " + d.id + "\nset " + savedDNS + "\n")
	if _, err := sc(save.String()); err != nil {
		return errDNS
	}
	receipt, err := show(savedDNS)
	if err != nil || serviceID(receipt) != d.id {
		return errDNS
	}
	for _, kind := range []string{"State", "Setup"} {
		out, e := show(savedDNS + "/" + kind)
		if e != nil || existsKey(out) != d.saved[kind] {
			return errDNS
		}
	}
	d.changed = true
	if _, err = sc(apply.String()); err != nil {
		return errDNS
	}
	for i := 0; i < 20; i++ {
		if resolverActive() {
			return nil
		}
		time.Sleep(100 * time.Millisecond)
	}
	return errDNS
}

type dnsState struct {
	id      string
	saved   map[string]bool
	changed bool
}

func parseDNS(text string) bool {
	// Check the default unscoped resolver. A split DNS resolver for a
	// specific domain is not sufficient.
	first := strings.SplitN(text, "resolver #2", 2)[0]
	if !strings.Contains(first, "resolver #1") {
		return false
	}
	n := 0
	for _, line := range strings.Split(first, "\n") {
		s := strings.TrimSpace(line)
		if strings.HasPrefix(s, "nameserver[") {
			_, v, ok := strings.Cut(s, ":")
			addr := strings.TrimSpace(v)
			if !ok || (addr != "1.1.1.1" && addr != "1.0.0.1") {
				return false
			}
			n++
		}
	}
	return n > 0
}
func resolverActive() bool {
	out, err := system("", scutil, "--dns")
	return err == nil && parseDNS(out)
}
func restoreDNS() error {
	info, e := show(savedDNS)
	if e != nil {
		return e
	}
	id := serviceID(info)
	if id == "" {
		if existsKey(info) {
			return errors.New("unrecognized restore key")
		}
		return nil
	}
	failed := errors.New("Couldn’t restore DNS. Restart your Mac to reload the saved network settings.")
	for _, kind := range []string{"State", "Setup"} {
		key := dnsKey(kind, id)
		current, err := show(key)
		if err != nil {
			return failed
		}
		if !marker(current) {
			continue
		}
		backup := savedDNS + "/" + kind
		old, err := show(backup)
		if err != nil {
			return failed
		}
		if existsKey(old) {
			_, err = sc("get " + backup + "\nset " + key)
		} else if strings.Contains(strings.ToLower(old), "no such key") {
			_, err = sc("remove " + key)
		} else {
			return failed
		}
		if err != nil {
			return failed
		}
		result, err := show(key)
		if err != nil || marker(result) || existsKey(result) != existsKey(old) {
			return failed
		}
	}
	_, err := sc("remove " + savedDNS + "/State\nremove " + savedDNS + "/Setup\nremove " + savedDNS)
	if err != nil {
		return failed
	}
	return nil
}

func routeUses(text, dev string) bool {
	m := routeRE.FindStringSubmatch(text)
	return utunRE.MatchString(dev) && len(m) == 2 && m[1] == dev
}
func routesOK(dev string) bool {
	for _, address := range []string{"1.1.1.1", "1.0.0.1", "208.67.222.222", "2606:4700:4700::1111", "3000::1"} {
		args := []string{"-n", "get"}
		if strings.Contains(address, ":") {
			args = append(args, "-inet6")
		}
		text, e := system("", "/sbin/route", append(args, address)...)
		if e != nil || !routeUses(text, dev) {
			return false
		}
	}
	return true
}
