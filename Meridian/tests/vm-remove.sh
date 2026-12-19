#!/usr/bin/env bash
# Remove the QA installation inside its disposable local QEMU VM only.
set -euo pipefail
os=${1:?ubuntu or debian}
case "$os" in ubuntu|debian) ;; *) exit 2;; esac
docker --host=unix:///var/run/docker.sock exec -i "meridian-vm-$os" /qa/vm-ssh.sh /usr/bin/sudo -n /bin/bash -s <<'VM'
set -euo pipefail
test "$(hostname)" = meridian-test
before=$(cat /etc/openvpn/server/meridian/forward-before)
/etc/openvpn/server/meridian/uninstall --confirm
if systemctl is-active --quiet openvpn-server@meridian.service;then exit 1;fi
test -z "$(ss -H -ltn "sport = :443")"
test ! -e /etc/openvpn/server/meridian.conf
test ! -e /etc/openvpn/server/meridian
test ! -e /etc/systemd/system/meridian-firewall.service
test "$(sysctl -n net.ipv4.ip_forward)" = "$before"
test -z "$(iptables-save|grep meridian-v1 || :)"
echo "PASS. No listener, service overrides, rules or forwarding changes remain."
systemctl poweroff
VM
