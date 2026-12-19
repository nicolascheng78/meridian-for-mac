package main

import (
	"bytes"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/x509"
	"crypto/x509/pkix"
	"encoding/hex"
	"encoding/pem"
	"errors"
	"fmt"
	"math/big"
	"net/netip"
	"regexp"
	"strconv"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"meridian.local/mac/server"
)

type Location struct {
	ID        string `json:"id"`
	Country   string `json:"country"`
	City      string `json:"city"`
	Host      string `json:"host"`
	Port      int    `json:"port"`
	Ready     bool   `json:"ready"`
	Expires   int64  `json:"expires"`
	SetupUser string `json:"setupUser,omitempty"`
	SetupPort int    `json:"setupPort,omitempty"`
}

type Tunnel struct {
	Host                              string
	Port                              int
	CA, ClientCert, ClientKey, TLSKey []byte
}

// ServerKey is retained only while provisioning is still pending. The CA
// signing key never leaves generateProfile. Profiles on different VPSs use
// independent CAs and tls-crypt keys.
type Profile struct {
	Location
	Secrets               Tunnel
	ServerCert, ServerKey []byte `json:",omitempty"`
}

var (
	idPattern   = regexp.MustCompile(`^[0-9a-f]{32}$`)
	isoPattern  = regexp.MustCompile(`^[A-Z]{2}$`)
	userPattern = regexp.MustCompile(`^[a-z_][a-z0-9_-]{0,31}$`)
)

func validEndpoint(host string, port int) bool {
	ip, err := netip.ParseAddr(host)
	if err != nil || !ip.Is4() || !ip.IsGlobalUnicast() || ip.IsPrivate() || port < 1 || port > 65535 {
		return false
	}
	for _, prefix := range []string{"0.0.0.0/8", "100.64.0.0/10", "192.0.0.0/24", "192.0.2.0/24", "198.18.0.0/15", "198.51.100.0/24", "203.0.113.0/24", "240.0.0.0/4"} {
		if netip.MustParsePrefix(prefix).Contains(ip) {
			return false
		}
	}
	return host == ip.String()
}

func validateLocation(l Location) error {
	if !validEndpoint(l.Host, l.Port) {
		return errors.New("Use the VPS’s public IPv4 address and a TCP port between 1 and 65535.")
	}
	if !isoPattern.MatchString(l.Country) {
		return errors.New("Select the country where the VPS is located.")
	}
	if !utf8.ValidString(l.City) || utf8.RuneCountInString(l.City) > 38 || strings.IndexFunc(l.City, func(r rune) bool { return !unicode.IsPrint(r) }) != -1 {
		return errors.New("Use up to 38 printable characters for the city.")
	}
	return nil
}

func randomBytes(n int) []byte { b := make([]byte, n); rand.Read(b); return b }

func certTemplate(name string, now time.Time) *x509.Certificate {
	serial := new(big.Int).SetBytes(randomBytes(16))
	serial.SetBit(serial, 0, 1)
	return &x509.Certificate{
		SerialNumber: serial,
		Subject:      pkix.Name{CommonName: name},
		NotBefore:    now.Add(-10 * time.Minute), NotAfter: now.AddDate(3, 0, 0),
		KeyUsage: x509.KeyUsageDigitalSignature, BasicConstraintsValid: true,
	}
}

func generateProfile(l Location, now time.Time) (Profile, error) {
	var p Profile
	if err := validateLocation(l); err != nil {
		return p, err
	}
	l.ID = hex.EncodeToString(randomBytes(16))
	l.Ready = false
	l.Expires = now.AddDate(3, 0, 0).Unix()
	p.Location = l
	p.Secrets = Tunnel{Host: l.Host, Port: l.Port, TLSKey: randomBytes(256)}
	root := certTemplate("Meridian "+l.ID, now)
	root.IsCA = true
	root.MaxPathLenZero = true
	root.KeyUsage = x509.KeyUsageCertSign | x509.KeyUsageCRLSign
	caKey, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		return p, err
	}
	p.Secrets.CA, err = x509.CreateCertificate(rand.Reader, root, root, &caKey.PublicKey, caKey)
	if err != nil {
		return p, err
	}
	issue := func(name string, use x509.ExtKeyUsage, cert, key *[]byte) error {
		k, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
		if err != nil {
			return err
		}
		leaf := certTemplate(name, now)
		leaf.ExtKeyUsage = []x509.ExtKeyUsage{use}
		leaf.KeyUsage |= x509.KeyUsageKeyAgreement
		*cert, err = x509.CreateCertificate(rand.Reader, leaf, root, &k.PublicKey, caKey)
		if err != nil {
			return err
		}
		*key, err = x509.MarshalPKCS8PrivateKey(k)
		return err
	}
	if err = issue("meridian-server", x509.ExtKeyUsageServerAuth, &p.ServerCert, &p.ServerKey); err != nil {
		return p, err
	}
	if err = issue("meridian-client", x509.ExtKeyUsageClientAuth, &p.Secrets.ClientCert, &p.Secrets.ClientKey); err != nil {
		return p, err
	}
	return p, nil
}

func verifyLeaf(ca, cert, key []byte, name string, usage x509.ExtKeyUsage) error {
	if len(ca) > 4096 || len(cert) > 4096 || len(key) > 2048 {
		return errors.New("oversize key material")
	}
	root, err := x509.ParseCertificate(ca)
	if err != nil || !root.IsCA || root.CheckSignatureFrom(root) != nil {
		return errors.New("invalid VPN CA")
	}
	leaf, err := x509.ParseCertificate(cert)
	if err != nil || leaf.Subject.CommonName != name || leaf.IsCA {
		return errors.New("invalid VPN certificate")
	}
	pool := x509.NewCertPool()
	pool.AddCert(root)
	if _, err := leaf.Verify(x509.VerifyOptions{Roots: pool, KeyUsages: []x509.ExtKeyUsage{usage}}); err != nil {
		return errors.New("VPN certificate is invalid or expired. Check your Mac’s date and time.")
	}
	k, err := x509.ParsePKCS8PrivateKey(key)
	if err != nil {
		return errors.New("invalid key")
	}
	priv, ok := k.(*ecdsa.PrivateKey)
	if !ok || priv.Curve != elliptic.P256() || !priv.PublicKey.Equal(leaf.PublicKey) {
		return errors.New("VPN credentials do not match")
	}
	return nil
}

func (t Tunnel) validate() error {
	if !validEndpoint(t.Host, t.Port) || len(t.TLSKey) != 256 {
		return errors.New("Invalid VPN destination or key.")
	}
	return verifyLeaf(t.CA, t.ClientCert, t.ClientKey, "meridian-client", x509.ExtKeyUsageClientAuth)
}

func encodePEM(typ string, data []byte) string {
	return strings.TrimSpace(string(pem.EncodeToMemory(&pem.Block{Type: typ, Bytes: data})))
}
func staticKey(key []byte) string {
	var b bytes.Buffer
	b.WriteString("-----BEGIN OpenVPN Static key V1-----\n")
	for i := 0; i+16 <= len(key); i += 16 {
		fmt.Fprintf(&b, "%x\n", key[i:i+16])
	}
	b.WriteString("-----END OpenVPN Static key V1-----")
	return b.String()
}

// Only a numeric IPv4 literal, a port number, DER encoded as PEM, and fixed-size
// hex can enter this configuration. Imported directives and scripts are never run.
func (t Tunnel) clientConfig() (string, error) {
	if err := t.validate(); err != nil {
		return "", err
	}
	return fmt.Sprintf(`client
dev tun
proto tcp4-client
remote %s %d
nobind
connect-timeout 12
connect-retry-max 1
server-poll-timeout 18
remap-usr1 SIGTERM
tun-mtu 1400
remote-cert-tls server
verify-x509-name meridian-server name
tls-version-min 1.3
data-ciphers AES-256-GCM:AES-128-GCM:CHACHA20-POLY1305
auth SHA256
auth-nocache
script-security 1
route-nopull
redirect-gateway def1 ipv6
block-ipv6
verb 3
<ca>
%s
</ca>
<cert>
%s
</cert>
<key>
%s
</key>
<tls-crypt>
%s
</tls-crypt>
`, t.Host, t.Port, encodePEM("CERTIFICATE", t.CA), encodePEM("CERTIFICATE", t.ClientCert), encodePEM("PRIVATE KEY", t.ClientKey), staticKey(t.TLSKey)), nil
}

func (p Profile) serverConfig() string {
	return fmt.Sprintf(`port %d
proto tcp4-server
dev mrd0
dev-type tun
topology subnet
server 10.83.71.0 255.255.255.0
server-ipv6 fd83:71:4d52:4400::/64
block-ipv6
ca /etc/openvpn/server/meridian/ca.crt
cert /etc/openvpn/server/meridian/server.crt
key /etc/openvpn/server/meridian/server.key
tls-crypt /etc/openvpn/server/meridian/tls.key
dh none
remote-cert-tls client
verify-client-cert require
verify-x509-name meridian-client name
tls-version-min 1.3
data-ciphers AES-256-GCM:AES-128-GCM:CHACHA20-POLY1305
auth SHA256
tun-mtu 1400
keepalive 10 45
tcp-nodelay
persist-key
persist-tun
user nobody
group nogroup
verb 2`, p.Port)
}

func (p Profile) installer() (string, error) {
	if p.Ready || !idPattern.MatchString(p.ID) || p.Host != p.Secrets.Host || p.Port != p.Secrets.Port {
		return "", errors.New("Invalid or already configured server.")
	}
	if err := p.Secrets.validate(); err != nil {
		return "", err
	}
	if err := verifyLeaf(p.Secrets.CA, p.ServerCert, p.ServerKey, "meridian-server", x509.ExtKeyUsageServerAuth); err != nil {
		return "", err
	}
	port := strconv.Itoa(p.Port)
	return strings.NewReplacer(
		"@@ID@@", p.ID, "@@PORT@@", port, "@@CA@@", encodePEM("CERTIFICATE", p.Secrets.CA),
		"@@SERVER_CERT@@", encodePEM("CERTIFICATE", p.ServerCert), "@@SERVER_KEY@@", encodePEM("PRIVATE KEY", p.ServerKey),
		"@@TLS_KEY@@", staticKey(p.Secrets.TLSKey), "@@SERVER_CONFIG@@", p.serverConfig(),
		"@@FIREWALL@@", strings.ReplaceAll(server.Firewall, "@@PORT@@", port),
		"@@UNINSTALL@@", server.Uninstall,
	).Replace(server.Install), nil
}
