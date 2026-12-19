# Meridian for Mac

Meridian is a personal menu bar VPN for one Mac and one fresh Linux virtual server per location. Singapore and Indonesia have custom illustrations. The country selector also supports other regions. A label describes a server you rent. It cannot move a server or supply an exit location.

## Install

Download the accompanying `Meridian-Mac.zip`, extract it and read `Start Here.html`. Drag `Meridian.app` into Applications on macOS 13 or later. Click the globe near the clock. Settings → Open at login keeps it available across restarts. **Settings → Check this Mac** checks the local installation without contacting any server. The full offline Help & FAQ is also available as `Meridian/docs/Help.html`.

This personal build is ad hoc signed. There is no Apple Developer ID, notarization or App Store distribution. Verify the copy and source before using the app, especially before authorizing network changes. If an unidentified-developer prompt appears on a Mac you administer, follow [Apple’s guidance](https://support.apple.com/en-us/102445) for a specific trusted app. Keep system protection enabled. Stop on a malware or damage warning.

The release was built on Linux. Native macOS execution, the Apple security dialogs, Keychain integration, login item registration, DNS changes and actual macOS routing still need a Mac test. See [TESTING.md](TESTING.md) for the tested paths and the remaining Mac acceptance checks.

## Quick start

1. Try one dedicated, full Linux VM with a stable public IPv4. Start with Ubuntu 24.04 LTS, 1 shared vCPU, 1 GB RAM, 20 GB SSD and about 1 TB monthly transfer. Debian 13 also passed the VM tests. The installer recognizes Debian 12 and Ubuntu 26.04 as well. It requires systemd, TUN and root or passwordless sudo. Keep a provider console available.
2. Allow SSH from your Mac and the selected TCP VPN port in the provider firewall. The defaults are 22 and 443. The automatic installer targets a new single-purpose machine. Avoid existing websites, other VPNs, managed firewalls or shared hosting.
3. Choose **Add your first server**. Enter the actual country, server IPv4 and SSH user. Choose a private key file to use guided setup, or use Terminal for passwords, default keys and passphrases. Verify the first host fingerprint through the provider’s trusted console before accepting it. Retry interrupted setup on the same entry to reuse its credentials.
4. Select **Safety check** to inspect the saved configuration. **Check VPS too** signs into the previously trusted machine and reads ten defined settings. **Review with DeepSeek** shows the information that would be sent. Only **Send to DeepSeek** starts that API request. Both sets of deterministic checks also work without an API key.
5. Click **Connect**. Confirm the administrator prompt only for a request you initiated. **Check exit** makes an optional HTTPS request to Cloudflare to compare the observed IPv4 and country against the VPS details. Check the results and your provider’s network usage separately.

No service, VPS, paid transfer, API account or credentials are included. Hosting charges normally continue while disconnected. A VPN cannot guarantee access to any network or site. Check applicable regulations, the provider’s acceptable use policy and each service’s real location and account requirements before paying.

## How it works

- `native/` contains the AppKit status item, popover, WebKit views, keyboard menus, Keychain access, file chooser, native secure entry and SMAppService login setting. WebKit uses local assets and a nonpersistent data store. The UI can request a fixed list of actions. It receives no client keys, SSH private keys or API keys.
- `ui/` contains the local panel, hand-built scenery and guided forms. `docs/` contains the offline help, search, plan comparison, calculator, troubleshooting, privacy and removal steps. The production app has no remote website or local web server.
- `engine/` is a Go controller. It stores a random vault key in the login Keychain via the native host. The profile database at `~/Library/Application Support/Meridian/Servers.vault` uses AES-256-GCM with random nonces and private file permissions. Each server has a distinct signing authority, server certificate, client certificate and tls-crypt secret. The CA signing key is discarded. The server key is retained in the encrypted profile only for incomplete setup. The SSH username and port are kept for maintenance. The private key file path and password are not persisted.
- `server/install.sh` installs the distribution’s OpenVPN, forwarding and tagged iptables rules using SSH. The Mac SSH client handles authentication. The guided path accepts only a specific host fingerprint confirmation. Password and passphrase input uses the Mac’s Terminal. A separate systemd unit reapplies the firewall rules on restart. The installer refuses to replace an unrelated Meridian installation.
- `server/check.sh` uses read-only local service, permission, certificate, configuration, policy and firewall queries on that server. It does not refresh package lists. A fixed parser accepts only the complete ordered set of expected outcomes. The optional AI request contains the same app-defined finding labels and statuses displayed for preview, plus static review instructions. No chat history, user label, server address, raw configuration, identifiers, key files or logs are attached. The service sees the requesting public IP. Local reports expire for submission after ten minutes. A compromised server can misrepresent its state. Passing checks do not certify safety.
- Ask DeepSeek uses `https://api.deepseek.com/chat/completions` and `deepseek-flash` with streaming. The Apple host reads the API key from Keychain for an explicit question or report. Ordinary questions may include up to four prior exchanges held in memory. The API key is sent as the authorization header. The model has no tools, shell, credentials or permission to change a server. Secret detection is best effort. Never put passwords, private files or sensitive information in chat.
- Each connection authorizes a temporary root session with a Mac administrator prompt. Meridian stages the two helper executables in a fresh private directory, checks the staged bytes against the requested copies and uses a local Unix socket with peer credentials. The root path generates a constrained profile from verified certificates, a numeric IPv4 and port. It does not accept imported OpenVPN scripts. No permanent privileged daemon or kernel extension is installed.
- OpenVPN 2.6.24 uses macOS utun, TCP, mutual certificates, TLS 1.3, tls-crypt and AEAD. The server uses the package supplied by the Linux distribution. The client checks routed IPv4, routed IPv6 handling and the default resolver before showing Connected. It temporarily selects Cloudflare DNS and blocks routed IPv6. Local networks, custom resolvers, application-specific DNS and OS exceptions can behave differently. **There is no kill switch.** Traffic can return to the ordinary connection on loss, quit, disconnect or a switch.
- The app does not continuously update itself, administer cloud billing, manage expiring certificates automatically or guarantee censorship resistance. Install current security updates. Use the server details menu to check certificate expiry. See Help & FAQ → Remove or cancel for clean removal. Deleting the Mac profile cannot cancel a VPS.

## Building from this source

The developer archive extracts to `Meridian-Source/`. Keep `Meridian/` and `upstream/` beside each other. The latter holds the corresponding unmodified OpenVPN 2.6.24 and OpenSSL 3.5.10 source releases. The vendored Go module contains `golang.org/x/sys` v0.51.0. All artwork and compiled offline documentation are included.

The release build uses an x86-64 Linux host, Bash, Go 1.27.5, Zig 0.14.1, apple-codesign (rcodesign) 0.29.0, Python 3.12, Perl, GNU Make, pkg-config and standard Unix build utilities. A toolchain is not included. Use a project and build path without spaces. Provide `zig` and `rcodesign` on PATH or export their full paths in `ZIG` and `RCODESIGN`. For a clean build from the extracted folder run

```sh
cd Meridian
bash build/all.sh
```

The build extracts the pinned release archives under `../scratch/upstream`, compiles OpenSSL statically, builds a separate OpenVPN program for each architecture, builds the native launcher and Go controller, combines all six slices, ad hoc signs the app and checks its integrity. `../scratch/current-app` points at the resulting bundle. ZIPs are written beside the project. Use a fresh work directory when changing compiler flags. `WORK`, `DEST` and `JOBS` can override the work folder, destination and make parallelism.

The Linux build uses a small set of public Objective-C declarations and link stubs. The actual system frameworks must be provided by macOS at runtime. The Darwin branch of `build/native.sh` uses Xcode’s platform headers. `build/bundle.sh` uses `lipo` and `codesign` on a Mac if the requisite architecture outputs already exist. No Apple SDK, private signing credential or notarization ticket is included.

Optional regeneration of the asset and document files uses Node, Sharp 0.35.5, Playwright 1.62.1, the matching WebKit browser and Chromium. With dependencies available run `node build/art.cjs`, `node tests/capture.cjs` and `node build/guide.cjs` in that order. `node tests/preview.cjs` creates both example previews. Simulated UI events are restricted to tests and previews.

## Component sources and licenses

The original application is separate from the OpenVPN process. OpenVPN is distributed under GPL version 2 with its OpenSSL linking exception. The exact upstream release archives, header declarations, build options and build scripts are provided with this source package. Checksums are in `build/prepare.py`. See the upstream archives for their complete corresponding sources and notices. The app contains GPL, OpenVPN, OpenSSL, Go, x/sys and Zig notices in `Contents/Resources/Licenses`.

- [OpenVPN 2.6.24 release](https://github.com/OpenVPN/openvpn/releases/tag/v2.6.24)
- [OpenSSL 3.5.10 release](https://github.com/openssl/openssl/releases/tag/openssl-3.5.10)
- [Go](https://go.dev/) and [golang.org/x/sys](https://pkg.go.dev/golang.org/x/sys)
- [Zig](https://ziglang.org/) and [apple-codesign](https://github.com/indygreg/apple-platform-rs/tree/main/apple-codesign)

When redistributing the binary, supply the matching source and applicable notices too. This build is supplied without warranty.
