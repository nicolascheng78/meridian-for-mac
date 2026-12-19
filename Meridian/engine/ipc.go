package main

import (
	"context"
	"errors"
	"net"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"time"
)

type rendezvous struct {
	dir, path string
	l         *net.UnixListener
}

func privateSocket() (*rendezvous, error) {
	base := "/private/tmp"
	if runtime.GOOS != "darwin" {
		base = os.TempDir()
	}
	d, e := os.MkdirTemp(base, "meridian-")
	if e != nil {
		return nil, e
	}
	r := &rendezvous{dir: d, path: filepath.Join(d, "link")}
	r.l, e = net.ListenUnix("unix", &net.UnixAddr{Name: r.path, Net: "unix"})
	if e != nil {
		os.Remove(d)
		return nil, e
	}
	return r, nil
}

func (r *rendezvous) close() {
	r.l.Close()
	os.Remove(filepath.Join(r.dir, "Set up Meridian.command"))
	os.Remove(filepath.Join(r.dir, "Check Meridian.command"))
	os.Remove(r.dir)
}

func (r *rendezvous) accept(ctx context.Context, uid int, timeout time.Duration) (*net.UnixConn, error) {
	stop := context.AfterFunc(ctx, func() { r.l.Close() })
	defer stop()
	r.l.SetDeadline(time.Now().Add(timeout))
	for {
		c, err := r.l.AcceptUnix()
		if err != nil {
			return nil, err
		}
		if peerIs(c, uid) {
			r.l.Close()
			return c, nil
		}
		c.Close()
	}
}

func peerIs(c *net.UnixConn, uid int) bool {
	raw, err := c.SyscallConn()
	if err != nil {
		return false
	}
	ok := false
	err = raw.Control(func(fd uintptr) { actual, e := socketOwner(int(fd)); ok = e == nil && actual == uid })
	return err == nil && ok
}

func dialLocal(path string, uid int) (*net.UnixConn, error) {
	c, err := net.DialTimeout("unix", path, 5*time.Second)
	if err != nil {
		return nil, err
	}
	u, ok := c.(*net.UnixConn)
	if !ok || !peerIs(u, uid) {
		c.Close()
		return nil, errors.New("unexpected socket owner")
	}
	return u, nil
}

func quote(s string) string { return "'" + strings.ReplaceAll(s, "'", "'\"'\"'") + "'" }
