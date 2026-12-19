package main

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"
)

const chatURL = "https://api.deepseek.com/chat/completions"
const helpContext = `You are the optional support assistant in Meridian, a personal macOS menu bar VPN for beginners. Reply in the user's language. Give short plain text steps using the exact control names below. Ask one question at a time. Never request passwords, IP addresses, API keys, SSH keys, certificates, screenshots with secrets, or raw logs. You cannot see or control the device, perform purchases, run commands, or confirm a live connection. Do not suggest disabling security protections. Stay within Meridian setup, legitimate personal VPN use and basic troubleshooting. Be candid about uncertainty and local rules. Use these facts:
Meridian supports macOS 13+ on Apple silicon and Intel. This personal build has no Apple Developer ID notarization. Only open a trusted, verified copy. Use the menu bar icon. Add server > choose the actual VPS country, public IPv4 and SSH username. Pick Singapore or Indonesia only if your server is there. A separate server is needed per country. A fresh, dedicated Ubuntu 24.04 LTS server is recommended. Ubuntu 26.04 and Debian 12/13 have installer support. No Windows, shared web hosting, NAT-only servers or existing websites. Requires systemd, TUN, root or passwordless sudo, SSH usually TCP 22, and a free inbound TCP 443, or the matching custom TCP port. Use the provider firewall. Do not turn off an existing firewall. Recommended for one person: 1 shared vCPU, 1 GB RAM, 20 GB SSD, 1 TB monthly transfer, 100 Mbps port. 2 GB RAM for headroom. At 5 Mbps streaming uses about 2.25 GB/hour. Check overage and public IPv4 fees.
Set up in Terminal uses the Mac's SSH client. Verify the host fingerprint against the VPS console, enter credentials only in Terminal. The app sends a reviewed script over SSH. Choose SSH key file enables Set up in Meridian. For passwords or a key with a passphrase, use Terminal instead. Verify the host fingerprint against the provider console before continuing. Settings > Check this Mac tests local prerequisites without contacting the network. Safety check checks a saved profile, Check VPS adds read-only SSH checks and Review with DeepSeek lets the user preview a separate report before sending. Normal chat has no access to those reports. Never state a server is safe or advise disabling a working SSH login without testing another sign-in and recovery path. If interrupted, retry the same pending entry. Click Connect, approve the macOS administrator prompt. A live session uses OpenVPN TCP with TLS 1.3, redirects ordinary internet traffic, uses 1.1.1.1 and 1.0.0.1 for DNS and blocks routed IPv6. Check exit asks Cloudflare for the observed IP and country. Country detection can be wrong. Traffic can return to the ordinary connection on disconnect, switch, failure or quit. There is no kill switch. Access to any particular service, region or network is not guaranteed. Removing a location does not cancel a VPS bill. Never suggest changing credentials, deleting a server or reinstalling without explaining data loss. Consult Help & FAQ for detailed instructions.`

type Message struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

type completionRequest struct {
	Model     string            `json:"model"`
	Messages  []Message         `json:"messages"`
	Stream    bool              `json:"stream"`
	MaxTokens int               `json:"max_tokens"`
	Thinking  map[string]string `json:"thinking"`
}

var secretRE = regexp.MustCompile(`(?i)(-----BEGIN|(?:^|\s)sk-[a-z0-9_-]{8,}|(?:^|\s)(ssh-(rsa|ed25519)|ecdsa-sha2-)\s|(?:api.?key|password|passphrase|token|private.?key|密码|密钥)\s*(?:[:=：]|is\s+)\s*\S+|<(/?)(key|cert|tls-crypt)>|authorization:\s*bearer|[A-Za-z0-9+/=_-]{54,})`)
var v4RE = regexp.MustCompile(`\b(?:\d{1,3}\.){3}\d{1,3}\b`)
var keyRE = regexp.MustCompile(`^[A-Za-z0-9._-]{12,256}$`)

func cleanQuestion(s string) (string, error) {
	s = strings.TrimSpace(s)
	if s == "" || utf8.RuneCountInString(s) > 1200 {
		return "", errors.New("Use 1 to 1,200 characters for a question.")
	}
	if secretRE.MatchString(s) {
		return "", errors.New("This looks like a secret. Remove all passwords, keys or tokens before sending.")
	}
	return v4RE.ReplaceAllString(s, "[IP omitted]"), nil
}

func newHTTP(timeout time.Duration) *http.Client {
	return &http.Client{Timeout: timeout, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
		Transport: &http.Transport{Proxy: nil, DisableKeepAlives: true, MaxResponseHeaderBytes: 32 * 1024, TLSHandshakeTimeout: 10 * time.Second}}
}

func chat(ctx context.Context, client *http.Client, key string, history []Message, question string, update func(string)) (string, error) {
	if !keyRE.MatchString(key) {
		return "", errors.New("Add your DeepSeek API key first.")
	}
	q, err := cleanQuestion(question)
	if err != nil {
		return "", err
	}
	if len(history) > 8 {
		history = history[len(history)-8:]
	}
	msgs := []Message{{"system", helpContext}}
	msgs = append(msgs, history...)
	msgs = append(msgs, Message{"user", q})
	return complete(ctx, client, key, msgs, update)
}

func complete(ctx context.Context, client *http.Client, key string, msgs []Message, update func(string)) (string, error) {
	payload, err := json.Marshal(completionRequest{"deepseek-flash", msgs, true, 800, map[string]string{"type": "disabled"}})
	if err != nil {
		return "", errors.New("Couldn’t prepare this question.")
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, chatURL, bytes.NewReader(payload))
	if err != nil {
		return "", errors.New("Couldn’t prepare the request.")
	}
	req.Header.Set("Authorization", "Bearer "+key)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "text/event-stream")
	resp, err := client.Do(req)
	if err != nil {
		return "", errors.New("DeepSeek didn’t respond. Check your internet connection or use the offline FAQ.")
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case 200:
	case 401, 403:
		return "", errors.New("DeepSeek rejected the API key or access. Check your API account and replace the key if needed.")
	case 402:
		return "", errors.New("DeepSeek reports insufficient API credit. Check your balance or use the free offline FAQ.")
	case 429:
		return "", errors.New("DeepSeek is busy or you’ve hit a rate limit. Wait a minute and retry.")
	default:
		return "", errors.New("DeepSeek couldn’t answer this request. Try again later or use the offline FAQ.")
	}
	return readStream(resp.Body, update)
}

func readStream(r io.Reader, update func(string)) (string, error) {
	interrupted := errors.New("DeepSeek’s answer was interrupted. Please retry.")
	scanner := bufio.NewScanner(io.LimitReader(r, 1<<20))
	scanner.Buffer(make([]byte, 8192), 96*1024)
	var reply strings.Builder
	var last time.Time
	done := false
	for scanner.Scan() {
		line := scanner.Text()
		if !strings.HasPrefix(line, "data:") {
			continue
		}
		body := strings.TrimSpace(strings.TrimPrefix(line, "data:"))
		if body == "[DONE]" {
			done = true
			break
		}
		var data struct {
			Choices []struct {
				Delta struct {
					Content string `json:"content"`
				} `json:"delta"`
				Finish string `json:"finish_reason"`
			} `json:"choices"`
		}
		if json.Unmarshal([]byte(body), &data) != nil {
			return "", interrupted
		}
		if len(data.Choices) < 1 {
			continue
		}
		c := data.Choices[0]
		reply.WriteString(c.Delta.Content)
		if reply.Len() > 16000 {
			return "", interrupted
		}
		if c.Finish == "stop" {
			done = true
		}
		if c.Finish != "" && c.Finish != "stop" {
			return "", interrupted
		}
		if time.Since(last) > 70*time.Millisecond && reply.Len() > 0 {
			update(reply.String())
			last = time.Now()
		}
	}
	s := strings.TrimSpace(reply.String())
	if !done || s == "" || scanner.Err() != nil {
		return "", interrupted
	}
	return s, nil
}
