// MeridianCore runs without privileges except for the explicitly authorized
// "session" subcommand. The WebKit process has no direct filesystem interface.
package main

import (
	"bufio"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"os/signal"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
	"time"
)

type Action struct {
	Type        string   `json:"type"`
	ID          string   `json:"id"`
	Location    Location `json:"location"`
	SSH         SSH      `json:"ssh"`
	Question    string   `json:"question"`
	Key         string   `json:"key"`
	Fingerprint string   `json:"fingerprint"`
	Token       string   `json:"token"`
}
type Snapshot struct {
	Kind      string         `json:"kind"`
	Locations []Location     `json:"locations"`
	SetupID   string         `json:"setupId"`
	Progress  *SetupProgress `json:"progress,omitempty"`
	Active    string         `json:"active"`
	Started   int64          `json:"started"`
	Checking  bool           `json:"checking"`
	Exit      *Exit          `json:"exit,omitempty"`
	Report
}
type work struct {
	id     string
	ctx    context.Context
	cancel context.CancelFunc
	done   chan struct{}
}

func newWork(parent context.Context, id string) *work {
	ctx, cancel := context.WithCancel(parent)
	return &work{id, ctx, cancel, make(chan struct{})}
}

type App struct {
	vault                      *Vault
	ctx                        context.Context
	changes                    chan func()
	session, setup, ask, check *work
	confirmHost                chan string
	checkingMac                bool
	safety                     *SafetyReport
	inspection, review         *work
	state                      Snapshot
	chat                       []Message
	send                       func(any)
}

func (a *App) change(f func()) {
	select {
	case a.changes <- f:
	case <-a.ctx.Done():
	}
}
func (a *App) flush() {
	a.state.Locations = []Location{}
	for _, p := range a.vault.items {
		a.state.Locations = append(a.state.Locations, p.Location)
	}
	a.send(a.state)
}
func (a *App) info(kind, text string) {
	a.send(map[string]string{"kind": kind, "text": text})
}
func (a *App) requireIdle() error {
	if a.inspection != nil {
		return errors.New("Wait for the server safety check to finish.")
	}
	if a.session != nil {
		return errors.New("Disconnect before changing servers.")
	}
	if a.setup != nil {
		return errors.New("Finish the setup in Terminal first.")
	}
	return nil
}

func (a *App) startSetup(p Profile, s SSH) error {
	if err := a.requireIdle(); err != nil {
		return err
	}
	if p.Ready {
		return errors.New("This server is already set up.")
	}
	if err := s.validate(p.Location); err != nil {
		return err
	}
	p.SetupUser, p.SetupPort = s.User, s.Port
	if err := a.vault.change(p, false); err != nil {
		return err
	}
	w := newWork(a.ctx, p.ID)
	a.setup = w
	a.state.SetupID = p.ID
	a.state.Error = ""
	var approved chan string
	if s.Guided {
		approved = make(chan string, 1)
		a.confirmHost = approved
		a.state.Progress = &SetupProgress{Step: "contact"}
	}
	a.flush()
	go func() {
		defer close(w.done)
		var err error
		if s.Guided {
			err = provisionGuided(w.ctx, p, s, approved, func(progress SetupProgress) {
				a.change(func() {
					if a.setup == w && w.ctx.Err() == nil {
						a.state.Progress = &progress
						a.flush()
					}
				})
			})
		} else {
			err = provision(w.ctx, p, s)
		}
		a.change(func() {
			if a.setup != w {
				return
			}
			a.setup = nil
			a.state.SetupID = ""
			a.confirmHost = nil
			a.state.Progress = nil
			w.cancel()
			if err == nil {
				p.Ready = true
				// Keep the non-secret SSH username and port in the encrypted
				// list for future read-only checks. No key path is persisted.
				p.ServerCert = nil
				p.ServerKey = nil
				err = a.vault.change(p, false)
			}
			if err != nil {
				a.state.Error = err.Error()
			}
			a.flush()
			if err == nil {
				a.send(map[string]string{"kind": "installed", "id": p.ID})
			}
		})
	}()
	return nil
}

func (a *App) startConnect(p Profile) error {
	if err := a.requireIdle(); err != nil {
		return err
	}
	if !p.Ready {
		return errors.New("Finish setting up this server first.")
	}
	if err := p.Secrets.validate(); err != nil {
		return err
	}
	w := newWork(a.ctx, p.ID)
	a.session = w
	a.state.Active = p.ID
	a.state.Report = Report{Phase: "authorizing"}
	a.state.Exit = nil
	a.state.Started = 0
	a.flush()
	go func() {
		defer close(w.done)
		err := connect(w.ctx, p.Secrets, func(m Report) {
			a.change(func() {
				if a.session != w || w.ctx.Err() != nil {
					return
				}
				a.state.Report = m
				if m.Phase == "connected" && a.state.Started == 0 {
					a.state.Started = time.Now().Unix()
				}
				a.flush()
			})
		})
		a.change(func() {
			if a.session != w {
				return
			}
			if a.check != nil {
				a.check.cancel()
				a.check = nil
			}
			a.state.Active = ""
			a.state.Started = 0
			a.state.Exit = nil
			a.state.Checking = false
			a.state.Report = Report{Phase: "idle"}
			if err != nil && (w.ctx.Err() == nil || (!errors.Is(err, errApproval) && !errors.Is(err, errStart) && !errors.Is(err, errHandshake))) {
				a.state.Error = err.Error()
			}
			w.cancel()
			a.session = nil
			a.flush()
		})
	}()
	return nil
}

func (a *App) checkNow() error {
	p, ok := a.vault.find(a.state.Active)
	if !ok || a.session == nil || a.state.Phase != "connected" {
		return errors.New("Connect first to check the exit country.")
	}
	if a.check != nil {
		return nil
	}
	w := newWork(a.session.ctx, p.ID)
	a.check = w
	a.state.Checking = true
	a.state.Exit = nil
	a.flush()
	go func() {
		defer close(w.done)
		x, err := checkExit(w.ctx, p.Location)
		a.change(func() {
			if w != a.check {
				return
			}
			a.check = nil
			a.state.Checking = false
			if w.ctx.Err() == nil {
				if err != nil {
					a.info("error", exitErr.Error())
				} else {
					a.state.Exit = &x
				}
			}
			w.cancel()
			a.flush()
		})
	}()
	return nil
}
func (a *App) askNow(q, key string) error {
	if a.ask != nil {
		return errors.New("Wait for the current answer or press Stop.")
	}
	clean, err := cleanQuestion(q)
	if err != nil {
		return err
	}
	if !keyRE.MatchString(key) {
		return errors.New("Save a valid DeepSeek API key first.")
	}
	w := newWork(a.ctx, "chat")
	a.ask = w
	history := append([]Message(nil), a.chat...)
	a.info("question", clean)
	go func() {
		defer close(w.done)
		answer, e := chat(w.ctx, newHTTP(65*time.Second), key, history, clean, func(part string) {
			a.change(func() {
				if a.ask == w {
					a.info("partial", part)
				}
			})
		})
		a.change(func() {
			if a.ask != w {
				return
			}
			w.cancel()
			a.ask = nil
			if e != nil {
				a.info("chatError", e.Error())
				return
			}
			a.chat = append(a.chat, Message{"user", clean}, Message{"assistant", answer})
			if len(a.chat) > 8 {
				a.chat = append([]Message(nil), a.chat[len(a.chat)-8:]...)
			}
			a.info("answer", answer)
		})
	}()
	return nil
}

func (a *App) handle(c Action) error {
	p, exists := a.vault.find(c.ID)
	switch c.Type {
	case "hello":
		a.flush()
	case "safety":
		if !exists || !p.Ready {
			return errors.New("Finish setting up this server before checking it.")
		}
		a.showReport(p, nil)
	case "inspectServer":
		if !exists || !p.Ready {
			return errors.New("Select a saved server to check.")
		}
		if err := a.startInspection(p, c); err != nil {
			a.safetyEvent("inspectionError", err.Error())
		}
	case "cancelInspection":
		if a.inspection != nil && a.inspection.id == c.ID {
			a.inspection.cancel()
			a.inspection = nil
			a.safetyEvent("inspectionError", "Server check stopped. No new results were collected.")
		}
	case "reviewSafety":
		if !exists || !p.Ready {
			return errors.New("Select a saved server to check.")
		}
		if err := a.reviewSafety(c); err != nil {
			a.safetyEvent("reviewError", err.Error())
		}
	case "stopReview":
		a.stopReview()
	case "closeSafety":
		a.forgetSafety()
	case "dismiss":
		a.state.Error = ""
		a.flush()
	case "checkMac":
		if a.checkingMac {
			return nil
		}
		a.checkingMac = true
		unlocked := a.vault != nil
		go func() {
			result := checkMac(unlocked)
			a.change(func() { a.checkingMac = false; a.send(result) })
		}()
	case "confirmHost":
		if a.setup != nil && a.setup.id == c.ID && a.confirmHost != nil && a.state.Progress != nil && a.state.Progress.Step == "verify" && c.Fingerprint != "" && a.state.Progress.Fingerprint == c.Fingerprint {
			select {
			case a.confirmHost <- c.Fingerprint:
				a.state.Progress = &SetupProgress{Step: "authenticate"}
				a.flush()
			default:
			}
		}
	case "cancelSetup":
		if a.setup != nil && a.setup.id == c.ID && a.state.Progress != nil {
			a.state.Progress = &SetupProgress{Step: "stopping"}
			a.flush()
			a.setup.cancel()
		}
	case "add":
		if err := a.requireIdle(); err != nil {
			return err
		}
		l := c.Location
		l.City = strings.TrimSpace(l.City)
		l.Host = strings.TrimSpace(l.Host)
		if err := c.SSH.validate(l); err != nil {
			return err
		}
		for _, v := range a.vault.items {
			if v.Host == l.Host {
				return errors.New("This VPS is already saved. Choose its entry to connect or retry.")
			}
		}
		if len(a.vault.items) >= 64 {
			return errors.New("Remove an unused server first.")
		}
		newProfile, err := generateProfile(l, time.Now())
		if err != nil {
			return errors.New("Couldn’t generate the VPN credentials.")
		}
		return a.startSetup(newProfile, c.SSH)
	case "retry", "connect", "forget", "rename":
		if !exists {
			return errors.New("This server is no longer in the list.")
		}
		switch c.Type {
		case "retry":
			if !p.Ready && c.Location.Port != 0 {
				// The installation ID and keys must remain stable on retries.
				if c.Location.Host != p.Host || c.Location.Port != p.Port {
					return errors.New("Retry uses the same server and VPN port. To change them, remove the pending entry first.")
				}
			}
			return a.startSetup(p, c.SSH)
		case "connect":
			return a.startConnect(p)
		case "forget", "rename":
			if err := a.requireIdle(); err != nil {
				return err
			}
			if c.Type == "rename" {
				p.Country = c.Location.Country
				p.City = strings.TrimSpace(c.Location.City)
				if err := validateLocation(p.Location); err != nil {
					return err
				}
			}
			if err := a.vault.change(p, c.Type == "forget"); err != nil {
				return err
			}
			if a.safety != nil && a.safety.ID == p.ID {
				a.forgetSafety()
			}
			a.state.Error = ""
			a.flush()
		}
	case "disconnect":
		if a.session != nil {
			a.state.Phase = "disconnecting"
			a.state.Exit = nil
			a.flush()
			a.session.cancel()
		}
	case "check":
		return a.checkNow()
	case "ask":
		if err := a.askNow(c.Question, c.Key); err != nil {
			a.info("chatError", err.Error())
		}
	case "stopChat", "clearChat":
		if a.ask != nil {
			a.ask.cancel()
			a.ask = nil
		}
		if c.Type == "clearChat" {
			a.chat = nil
			a.stopReview()
		}
		a.info(c.Type, "")
	default:
		return errors.New("Unknown request.")
	}
	return nil
}

func gui() error {
	if os.Geteuid() == 0 {
		return errors.New("Please launch Meridian as a regular user.")
	}
	home, err := os.UserHomeDir()
	if err != nil {
		return err
	}
	input := bufio.NewScanner(os.Stdin)
	input.Buffer(make([]byte, 1024), 32*1024)
	if !input.Scan() {
		return errVault
	}
	key, e := base64.StdEncoding.DecodeString(input.Text())
	if e != nil {
		return errVault
	}
	v, err := newVault(filepath.Join(home, "Library", "Application Support", "Meridian"), key)
	clear(key)
	out := json.NewEncoder(os.Stdout)
	if err != nil {
		out.Encode(map[string]string{"kind": "fatal", "text": errVault.Error()})
		return err
	}
	ctx, cancel := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM, syscall.SIGHUP)
	defer cancel()
	a := &App{vault: v, ctx: ctx, changes: make(chan func(), 32), state: Snapshot{Kind: "state", Report: Report{Phase: "idle"}}, send: func(x any) {
		if out.Encode(x) != nil {
			cancel()
		}
	}}
	go func() {
		for input.Scan() {
			var c Action
			if json.Unmarshal(input.Bytes(), &c) != nil {
				continue
			}
			a.change(func() {
				if err := a.handle(c); err != nil {
					a.info("error", err.Error())
				}
			})
		}
		cancel()
	}()
	a.flush()
	for {
		select {
		case f := <-a.changes:
			f()
		case <-ctx.Done():
			if a.session != nil {
				a.session.cancel()
				select {
				case <-a.session.done:
				case <-time.After(24 * time.Second):
				}
			}
			return nil
		}
	}
}

func main() {
	args := os.Args[1:]
	var err error
	switch {
	case len(args) == 1 && os.Getenv(hostPromptEnv) != "":
		if !answerHostPrompt(os.Getenv(hostPromptEnv), args[0]) {
			os.Exit(1)
		}
		fmt.Println("yes")
		return
	case len(args) == 1 && args[0] == "gui":
		err = gui()
	case len(args) == 2 && args[0] == "setup":
		err = runTerminal(args[1])
	case len(args) == 3 && args[0] == "session":
		uid, _ := strconv.Atoi(args[1])
		err = session(uid, args[2])
	default:
		err = errors.New("Open Meridian.app from Applications.")
	}
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
