package main

import (
	"context"
	"errors"
	"io"
	"net"
	"net/http"
	"net/netip"
	"strings"
	"time"
)

type Exit struct {
	Address      string `json:"address"`
	Country      string `json:"country"`
	IPMatch      bool   `json:"ipMatch"`
	CountryMatch bool   `json:"countryMatch"`
}

var exitErr = errors.New("The exit check couldn’t reach Cloudflare. Your VPN may still be connected.")

func checkExit(ctx context.Context, l Location) (Exit, error) {
	// This VPS has one client. Bind to the actual tunnel address so a late
	// request does not fall back to the normal interface during disconnect.
	ifs, e := net.InterfaceAddrs()
	if e != nil {
		return Exit{}, exitErr
	}
	var source net.IP
	network := netip.MustParsePrefix("10.83.71.0/24")
	for _, addr := range ifs {
		prefix, e := netip.ParsePrefix(addr.String())
		if e == nil && network.Contains(prefix.Addr()) {
			source = net.IP(prefix.Addr().AsSlice())
			break
		}
	}
	if source == nil {
		return Exit{}, exitErr
	}
	client := newHTTP(12 * time.Second)
	d := net.Dialer{LocalAddr: &net.TCPAddr{IP: source}, Timeout: 8 * time.Second}
	client.Transport.(*http.Transport).DialContext = func(ctx context.Context, _, address string) (net.Conn, error) {
		return d.DialContext(ctx, "tcp4", address)
	}
	req, e := http.NewRequestWithContext(ctx, http.MethodGet, "https://www.cloudflare.com/cdn-cgi/trace", nil)
	if e != nil {
		return Exit{}, exitErr
	}
	req.Header.Set("Cache-Control", "no-store")
	resp, e := client.Do(req)
	if e != nil {
		return Exit{}, exitErr
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return Exit{}, exitErr
	}
	data, e := io.ReadAll(io.LimitReader(resp.Body, 8192))
	if e != nil {
		return Exit{}, exitErr
	}
	return parseExit(string(data), l)
}
func parseExit(s string, l Location) (Exit, error) {
	var x Exit
	for _, line := range strings.Split(s, "\n") {
		key, value, _ := strings.Cut(strings.TrimSpace(line), "=")
		if key == "ip" {
			x.Address = value
		}
		if key == "loc" {
			x.Country = value
		}
	}
	ip, e := netip.ParseAddr(x.Address)
	if e != nil || !ip.Is4() || !isoPattern.MatchString(x.Country) {
		return Exit{}, exitErr
	}
	x.IPMatch = x.Address == l.Host
	x.CountryMatch = x.Country == l.Country
	return x, nil
}
