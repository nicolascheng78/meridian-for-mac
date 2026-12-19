#!/bin/bash
# Remove only Meridian's files, rules and VPN instance on this dedicated server.
set -euo pipefail
PATH=/usr/sbin:/usr/bin:/sbin:/bin
d=/etc/openvpn/server/meridian
[[ $EUID -eq 0 && -f "$d/install-id" && ! -L "$d" ]] || { echo "Run as root on a Meridian server."; exit 1; }
if [[ "${1:-}" != --confirm ]]; then
  echo "This revokes the Meridian connection and removes its keys and service."
  echo "To confirm, run sudo $d/uninstall --confirm"
  exit 1
fi
systemctl disable --now openvpn-server@meridian.service
systemctl disable --now meridian-firewall.service
"$d/firewall" down
if [[ $(cat "$d/forward-before") == 0 ]]; then
  sysctl -q -w net.ipv4.ip_forward=0
fi
rm -f /etc/systemd/system/meridian-firewall.service /etc/systemd/system/openvpn-server@meridian.service.d/meridian.conf
rmdir /etc/systemd/system/openvpn-server@meridian.service.d 2>/dev/null || true
rm -f /etc/openvpn/server/meridian.conf
rm -f "$d"/{ca.crt,server.crt,server.key,tls.key,firewall,forward-before,uninstall,install-id}
rmdir "$d"
systemctl daemon-reload
echo "Meridian removed. You can close the VPN port in the cloud firewall."
