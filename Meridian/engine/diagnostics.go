package main

import (
	"os"
	"path/filepath"
	"runtime"
	"strings"
)

type MacCheck struct {
	Kind         string `json:"kind"`
	Keychain     bool   `json:"keychain"`
	VPN          bool   `json:"vpn"`
	Tools        bool   `json:"tools"`
	Network      bool   `json:"network"`
	Applications bool   `json:"applications"`
}

func expectedRuntime(s string) bool {
	return strings.HasPrefix(s, "OpenVPN 2.6.24 ") && strings.Contains(s, "[SSL (OpenSSL)]") && strings.Contains(s, "[AEAD]") && strings.Contains(s, "library versions: OpenSSL 3.5.10 ")
}

// Check locally under the user's ordinary account. No authorization prompt,
// packet to a server, change of settings or access to SSH files.
func checkMac(vaultReady bool) MacCheck {
	result := MacCheck{Kind: "macCheck", Keychain: vaultReady}
	self, err := os.Executable()
	if err != nil || runtime.GOOS != "darwin" || os.Geteuid() == 0 {
		return result
	}
	home, _ := os.UserHomeDir()
	result.Applications = strings.HasPrefix(self, "/Applications/") || (home != "" && strings.HasPrefix(self, filepath.Join(home, "Applications")+"/"))
	result.Tools = true
	for _, path := range []string{"/usr/bin/ssh", "/usr/bin/open", "/usr/bin/osascript", scutil, "/sbin/ifconfig", "/sbin/route", "/usr/bin/shasum", "/usr/bin/mktemp", "/usr/bin/install", "/usr/bin/cut", "/usr/bin/env", "/bin/sh", "/bin/rm", "/bin/rmdir"} {
		info, e := os.Stat(path)
		if e != nil || !info.Mode().IsRegular() || info.Mode().Perm()&0111 == 0 {
			result.Tools = false
		}
	}
	out, e := system("", filepath.Join(filepath.Dir(self), "openvpn"), "--version")
	result.VPN = e == nil && expectedRuntime(out)
	result.Network = primary() != ""
	return result
}
