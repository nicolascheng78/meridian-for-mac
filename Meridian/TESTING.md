# Verification record

These are development checks in a Linux build environment with isolated test networks and disposable virtual machines. The country artwork and example traffic in the previews use sample data. No user VPS, paid API account, native macOS computer or network in China was used.

## Results

| Area | What was checked | Result |
| --- | --- | --- |
| Server setup | Official Ubuntu 24.04 LTS minimal and Debian 13 genericcloud guests in QEMU, each with one virtual CPU, 1,024 MiB RAM, 20 GB disk and cloud-init SSH access | Installed OpenVPN through the distribution package manager, enabled systemd units and confirmed same-identity retries |
| Reboot and cleanup | Restarted both VMs, reconnected, then ran the bundled uninstall command on the test servers | Listener and firewall services returned after reboot. Removal cleared the listener, dedicated files and tagged rules, and restored the prior forwarding setting |
| Guided onboarding | Real unprivileged OpenSSH to the test Ubuntu machine, precomputed trusted guest fingerprint, separate disposable key, no interactive password | Decline left the host untrusted. Explicit acceptance and a subsequent known-host retry succeeded. A guided install connected successfully |
| Tunnel | Isolated Linux client built with the same OpenVPN 2.6.24 and OpenSSL 3.5.10 sources as the Mac app. Disposable Ubuntu and Debian servers | TLS 1.3 handshake and AES-256-GCM data channel. Both halves of IPv4 routing and the sampled IPv6 routes changed to the tunnel and reset on disconnect |
| End-to-end traffic | Three unpublished Linux network namespaces with TUN and a private HTTP responder | The responder saw the client address before connecting, the VPN server address while connected and the client again after disconnect. An unrelated certificate failed. Tunnel counters increased |
| Safety checks | All ten checks executed on both real guests. Compared file digests locally in each guest. Added a harmless configuration comment, checked again and restored the file | The comment was flagged. The original passed after restoration. The read-only inspection itself left the six compared file contents unchanged |
| SSH safety paths | Go SSH reader with the guided arguments and the Terminal arguments on both test guests | Each returned ten checks and refused an untrusted server. A test key was used. The actual Apple Terminal application was not available |
| DeepSeek | Mock HTTP transport and event streams, including interrupted replies, refusals, insufficient balance, rate limits, service errors and redirect handling | The report body matched the preview plus static instructions. No raw credentials, server address, login, labels, chat history, local path or report identifiers were included. Live submissions require the owner’s API key |
| UI | Local resource files in Playwright WebKit on Linux and the same assets delivered from an in-memory Chromium fixture. Native actions simulated | Onboarding, retries, validation, country switching, exit check, consent, safety report, stale response filtering, safe text rendering and settings at 386 × 608 and 386 × 460 |
| Help | Eleven topics, widths of 980, 690 and 366 pixels | Search, linked FAQs, local images, links, and outbound-only versus both-direction data estimates |
| Build | Go tests with race detection, vet, shell diagnostics and Python package checks | Built Intel and Apple silicon versions of three Mach-O executables. Verified per-page SHA-256 hashes, architectures, resource seals, nested code references, executable permissions, deployment targets and system-only dynamic libraries |
| Apple verification | No macOS runtime on the builder | Pending real-device checks below. Ad hoc signatures provide integrity information, not proof of publisher identity. This is not a Developer ID or notarization check |

The cross-signing tool’s CMS verifier expects a certificate signature and reports an empty CMS payload on an ad hoc build. `build/validate.py` independently checks the ad hoc code directories, resources and nested requirements. Only macOS can perform the final platform verification.

## Reproduce the software tests

From the `Meridian` directory, with the build prerequisites in README.md, run

```sh
go test -buildvcs=false -mod=vendor -count=1 -race ./...
go vet -buildvcs=false -mod=vendor ./...
shellcheck -S warning build/*.sh server/*.sh tests/*.sh
node tests/ui.cjs
python3 -B build/validate.py "$(cat ../scratch/current-app)"
```

The UI tests use local WebKit and Chromium. On Linux, the Chromium executable is expected at `/usr/bin/chromium`. Set `ENGINE=webkit` for just WebKit. To verify actual extracted assets, set `MERIDIAN_RESOURCES` to the absolute path of the app’s `Contents/Resources` before running the tests. The fixture intercepts browsers’ requests without publishing an HTTP server.

The Linux integration tests use a separate local Docker daemon with TUN and network administration rights inside disposable containers. Run them only on a dedicated test machine. From `Meridian-Source/` after preparing the release sources, use

```sh
docker build -t meridian-qa:local -f Meridian/tests/Dockerfile Meridian/tests
docker build -t meridian-qa:full -f Meridian/tests/full.Dockerfile .
QA_IMAGE=meridian-qa:full bash Meridian/tests/network.sh
docker build -t meridian-vm:local -f Meridian/tests/vm.Dockerfile Meridian/tests
```

The three-machine test substitutes a small launcher for systemd and package installation and uses a namespace with forwarding already enabled. The QEMU tests use the guests’ own kernels, package managers and systemd. The QEMU boot script accepts an absolute path to a checksum-verified Ubuntu 24.04 minimal or Debian 13 genericcloud qcow2. No port is published outside the test container. Example for Debian 13

```sh
bash Meridian/tests/vm-start.sh /absolute/path/to/debian-13-genericcloud-amd64.qcow2 debian
docker exec meridian-vm-debian tail /qa/console.log
```

Once cloud-init has finished and the guest can access its signed package repositories, run

```sh
bash Meridian/tests/vm-install.sh debian
bash Meridian/tests/vm-inspect.sh debian
bash Meridian/tests/vm-client-review.sh debian
docker exec meridian-vm-debian /qa/vm-ssh.sh sudo -n systemctl reboot
```

After the guest is back online, run

```sh
docker exec meridian-vm-debian /qa/vm-check.sh
bash Meridian/tests/vm-remove.sh debian
docker stop meridian-vm-debian
```

Use `ubuntu` and the corresponding Ubuntu image to exercise Ubuntu. For the guided Ubuntu test, compile a static Linux MeridianCore and a test executable with `go test -c`, copy them to `/qa/MeridianCore` and `/qa/meridian.test` in the test container, and run `/qa/guided-vm.sh` with the same fixture. The tests generate disposable keys. Never copy actual user credentials into the test folders.

The cloud environment used for development required its existing HTTP proxy’s current address in the disposable guests’ hosts files and the environment CA for Debian HTTPS. These settings are specific to the test network. They are absent from the shipping app and the server installer.

## Acceptance checks still requiring a real Mac

1. Verify the archive checksum against the separately supplied file. Only run a build from a source you trust. Copy the app into Applications on an Intel Mac and an Apple silicon Mac. Check the signature and embedded binary with `bash tests/mac-smoke.sh`. Check Gatekeeper separately. Do not remove system protections.
2. Open the app. Check the status item, first-open popover, keyboard commands, right-click menu, help window, Open at login and Settings → Check this Mac. Verify that no VPN is claimed on a fresh install.
3. Provision a disposable personal VPS through the guided file picker and separately test Terminal with an approved provider account. Reject a fingerprint once. Verify the correct one via the provider console. Cancel an administrator request and confirm that the UI returns to disconnected.
4. Approve one connection. Check the utun routes, Cloudflare DNS selection, routed IPv6 behavior and observed exit using the actual network. Verify basic HTTPS and session counters. Check disconnect, quit, Wi-Fi changes and loss of connectivity. Confirm routes and DNS return to their prior settings. There is no kill switch.
5. Run the local safety check, the SSH check, and optionally a DeepSeek review with a test API account. Confirm explicit consent, Keychain storage and removal. Reopen to verify encrypted list persistence. Review the account’s billing and retention policies.
6. Test a switch only if you have a second authorized server. Remove disposable servers and separately cancel the provider’s billable resources after testing.

Debian 12, Ubuntu 26.04, alternate VPS images, a particular hosting region or a particular service’s availability are not verified by these results.
