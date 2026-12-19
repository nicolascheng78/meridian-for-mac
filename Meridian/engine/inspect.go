package main

import (
	"context"
	"errors"
	"io"
	"os/exec"
	"strings"
	"time"
)

func (s SSH) inspectionArgs(l Location) []string {
	args := s.args(l)
	for i, arg := range args {
		if arg == "StrictHostKeyChecking=ask" {
			args[i] = "StrictHostKeyChecking=yes"
		}
	}
	if s.Guided {
		args = append([]string{"-o", "BatchMode=yes"}, args...)
	}
	return args
}

func runInspectionSSH(parent context.Context, args []string, script string) (string, error) {
	ctx, cancel := context.WithTimeout(parent, 2*time.Minute)
	defer cancel()
	cmd := exec.CommandContext(ctx, "/usr/bin/ssh", args...)
	cmd.Stdin = strings.NewReader(script)
	stderr := new(errorTail)
	cmd.Stderr = stderr
	stdout, e := cmd.StdoutPipe()
	if e != nil || cmd.Start() != nil {
		return "", errCheckServer
	}
	raw, e := io.ReadAll(io.LimitReader(stdout, 8193))
	defer clear(raw)
	if e != nil || len(raw) > 8192 {
		cancel()
	}
	err := cmd.Wait()
	if err != nil || e != nil || ctx.Err() != nil {
		explanation := guidedError(stderr.bytes)
		if explanation == failedSetup {
			return "", errCheckServer
		}
		return "", explanation
	}
	clear(stderr.bytes)
	checked := string(raw)
	if _, err := parseInspection(checked); err != nil {
		return "", err
	}
	return checked, nil
}

func inspectServer(ctx context.Context, p Profile, s SSH) ([]Finding, error) {
	if err := s.validate(p.Location); err != nil {
		return nil, err
	}
	script, err := p.inspectionScript()
	if err != nil {
		return nil, err
	}
	var output string
	if s.Guided {
		output, err = runInspectionSSH(ctx, s.inspectionArgs(p.Location), script)
	} else {
		limited, cancel := context.WithTimeout(ctx, 4*time.Minute)
		defer cancel()
		err = terminalExchange(limited, p, s, script, &output)
	}
	if err != nil {
		return nil, err
	}
	return parseInspection(output)
}

func (a *App) safetyEvent(kind, text string) {
	m := map[string]string{"kind": kind, "text": text}
	if a.safety != nil {
		m["id"] = a.safety.ID
		m["token"] = a.safety.Token
	}
	a.send(m)
}

func (a *App) stopReview() {
	if a.review != nil {
		a.review.cancel()
		a.review = nil
		a.safetyEvent("reviewStopped", "")
	}
}
func (a *App) forgetSafety() {
	a.stopReview()
	if a.inspection != nil {
		a.inspection.cancel()
		a.inspection = nil
	}
	a.safety = nil
}
func (a *App) showReport(p Profile, remote []Finding) {
	a.forgetSafety()
	r := makeReport(p, a.vault.file, remote)
	a.safety = &r
	a.send(r)
}

func (a *App) startInspection(p Profile, c Action) error {
	if a.safety == nil || !a.safety.current(p.ID, c.Token, time.Now()) {
		return errOldReport
	}
	if a.inspection != nil || a.review != nil || a.setup != nil {
		return errors.New("Wait for the current check or setup to finish first.")
	}
	if a.session != nil && (a.session.id != p.ID || a.state.Phase != "connected") {
		return errors.New("Disconnect the current VPN before checking a different server.")
	}
	if err := c.SSH.validate(p.Location); err != nil {
		return err
	}
	w := newWork(a.ctx, p.ID)
	a.inspection = w
	a.safetyEvent("inspectionStarted", "")
	go func() {
		defer close(w.done)
		remote, err := inspectServer(w.ctx, p, c.SSH)
		a.change(func() {
			if a.inspection != w {
				return
			}
			a.inspection = nil
			w.cancel()
			if err != nil {
				a.safetyEvent("inspectionError", err.Error())
				return
			}
			a.showReport(p, remote)
		})
	}()
	return nil
}

func (a *App) reviewSafety(c Action) error {
	if a.safety == nil || !a.safety.current(c.ID, c.Token, time.Now()) {
		return errOldReport
	}
	if a.inspection != nil || a.review != nil {
		return errors.New("Wait for the current review or check to finish.")
	}
	r := *a.safety
	w := newWork(a.ctx, c.ID)
	a.review = w
	go func() {
		defer close(w.done)
		reply, err := r.explain(w.ctx, newHTTP(65*time.Second), c.Key, func(s string) {
			a.change(func() {
				if a.review == w {
					a.safetyEvent("reviewPartial", s)
				}
			})
		})
		a.change(func() {
			if a.review != w {
				return
			}
			a.review = nil
			w.cancel()
			if err != nil {
				a.safetyEvent("reviewError", err.Error())
				return
			}
			a.safetyEvent("reviewDone", reply)
		})
	}()
	return nil
}
