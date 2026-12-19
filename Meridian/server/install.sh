#!/bin/bash
# Sent over an authenticated SSH channel. @@...@@ fields are filled locally by Meridian.
set -euo pipefail
umask 077
PATH=/usr/sbin:/usr/bin:/sbin:/bin
export PATH DEBIAN_FRONTEND=noninteractive
fail() { printf 'Setup stopped. %s\n' "$1" >&2; exit 1; }
wait_listener() {
  # systemd can announce readiness while OpenVPN is still setting up the
  # device. Check both the service and the listening socket before success.
  local _attempt
  for _attempt in {1..60}; do
    if systemctl is-active --quiet "$1" && [[ -n $(ss -H -ltn "sport = :$2") ]] && ip link show dev mrd0 >/dev/null 2>&1; then
      return 0
    fi
    sleep 0.5
  done
  return 1
}
main() {
  [[ $EUID -eq 0 ]] || fail 'Use root or a user with passwordless sudo.'
  [[ -d /run/systemd/system ]] || fail 'Use a full VPS with systemd.'
  . /etc/os-release
  case "$ID:$VERSION_ID" in
    ubuntu:24.04|ubuntu:26.04|debian:12|debian:13) ;;
    *) fail 'Choose a fresh Ubuntu 24.04 LTS VPS.' ;;
  esac
  local id=@@ID@@ port=@@PORT@@ d=/etc/openvpn/server/meridian
  local unit=openvpn-server@meridian.service
  exec 9>/run/meridian-setup.lock
  flock -n 9 || fail 'Another installation is in progress.'
  if [[ -e "$d" ]]; then
    [[ -f "$d/install-id" && ! -L "$d" && $(cat "$d/install-id") == "$id" ]] || fail 'A different Meridian installation exists. No keys were replaced.'
    if systemctl is-active --quiet "$unit" && systemctl is-active --quiet meridian-firewall.service; then
      wait_listener "$unit" "$port" || fail 'The existing VPN did not start listening. Check the server status.'
      echo 'Meridian is already running with these keys.'
      return 0
    fi
  else
    for file in /etc/openvpn/server/meridian.conf /etc/systemd/system/meridian-firewall.service "/etc/systemd/system/$unit.d/meridian.conf"; do
      [[ ! -e "$file" && ! -L "$file" ]] || fail 'Existing server configuration found. Use a fresh VPS.'
    done
  fi
  if [[ ! -c /dev/net/tun ]]; then modprobe tun 2>/dev/null || true; fi
  [[ -c /dev/net/tun ]] || fail 'The provider must enable the TUN device.'
  if systemctl is-active --quiet firewalld || { command -v ufw >/dev/null && ufw status | grep -q '^Status: active'; }; then
    fail 'This setup expects a fresh host without an active firewall manager. It will not turn off your firewall.'
  fi
  printf 'Installing OpenVPN from the system repositories…\n'
  apt-get -q update
  apt-get -y -q --no-remove --no-install-recommends install openvpn iproute2 iptables procps
  [[ -z $(ss -H -ltn "sport = :$port") ]] || fail 'This TCP port is already in use. Pick a different port or a new VPS.'
  if [[ ! -e "$d" ]]; then
    [[ -z $(ip -4 route show match 10.83.71.0/24 | grep -v '^default' || true) ]] || fail 'The VPN subnet conflicts with this server network.'
    install -d -m 700 "$d"
    printf '%s\n' "$id" > "$d/install-id"
    sysctl -n net.ipv4.ip_forward > "$d/forward-before"
  fi
  cat > "$d/ca.crt" <<'CERT_END'
@@CA@@
CERT_END
  cat > "$d/server.crt" <<'CERT_END'
@@SERVER_CERT@@
CERT_END
  cat > "$d/server.key" <<'KEY_END'
@@SERVER_KEY@@
KEY_END
  cat > "$d/tls.key" <<'KEY_END'
@@TLS_KEY@@
KEY_END
  cat > "$d/firewall" <<'SCRIPT_END'
@@FIREWALL@@
SCRIPT_END
  cat > "$d/uninstall" <<'SCRIPT_END'
@@UNINSTALL@@
SCRIPT_END
  chmod 700 "$d/firewall" "$d/uninstall"
  chmod 600 "$d/server.key" "$d/tls.key"
  cat > /etc/openvpn/server/meridian.conf <<'OVPN_END'
@@SERVER_CONFIG@@
OVPN_END
  install -d -m 755 "/etc/systemd/system/$unit.d"
  cat > "/etc/systemd/system/$unit.d/meridian.conf" <<'UNIT_END'
[Unit]
Requires=meridian-firewall.service
After=meridian-firewall.service
UNIT_END
  cat > /etc/systemd/system/meridian-firewall.service <<'UNIT_END'
[Unit]
Description=Meridian VPN forwarding and NAT
After=network-online.target
Wants=network-online.target
Before=openvpn-server@meridian.service

[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=/etc/openvpn/server/meridian/firewall up
ExecStop=/etc/openvpn/server/meridian/firewall down

[Install]
WantedBy=multi-user.target
UNIT_END
  chmod 644 /etc/systemd/system/meridian-firewall.service "/etc/systemd/system/$unit.d/meridian.conf"
  echo "Starting the VPN service…"
  systemctl daemon-reload
  systemctl enable --now meridian-firewall.service
  if ! systemctl enable --now "$unit" || ! wait_listener "$unit" "$port"; then
    systemctl stop "$unit" meridian-firewall.service || true
    if [[ $(cat "$d/forward-before") == 0 ]]; then sysctl -q -w net.ipv4.ip_forward=0; fi
    fail "Server startup failed. Check journalctl -u $unit."
  fi
  echo "Your VPN is listening on TCP port $port."
}
main </dev/null
