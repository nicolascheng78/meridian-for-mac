#!/bin/bash
# Run inside a dedicated VM test container. All SSH and VPN peers are local.
set -euo pipefail
cd /qa
test -f /qa/test-host.pub
/qa/vm-ssh.sh 'set -eu
systemctl is-active openvpn-server@meridian.service meridian-firewall.service
systemctl is-enabled openvpn-server@meridian.service meridian-firewall.service
sudo -n ss -lnt "sport = :443"
test "$(sudo -n sysctl -n net.ipv4.ip_forward)" = 1
sudo -n iptables -t nat -S POSTROUTING | grep meridian
sudo -n stat -c "%n %a" /etc/openvpn/server/meridian/server.key
free -h | head -2
df -h / | tail -1'
# QEMU exposes the guest's 443 on the container's loopback only.
# The transport address is on-link so no gateway exception is required.
sed 's/^remote 192.0.2.20 443$/remote 127.0.0.1 14443/;s/^redirect-gateway def1 ipv6$/redirect-gateway def1 ipv6 local/' /qa/client.ovpn |
    meridian-vpn --config stdin >/qa/conn.log 2>&1 &
pid=$!
trap 'kill -TERM "$pid" 2>/dev/null || true' EXIT
for _ in {1..100}; do
  if grep -q "Initialization Sequence Completed" /qa/conn.log;then break;fi
  if ! kill -0 "$pid" 2>/dev/null;then break;fi
  sleep 0.3
done
grep -q "Initialization Sequence Completed" /qa/conn.log || { tail -15 /qa/conn.log;exit 1; }
grep -E "Initialization Sequence|Control Channel|Data Channel" /qa/conn.log
for dest in 1.1.1.1 208.67.222.222 2606:4700:4700::1111 3000::1;do
  ip route get "$dest" | grep 'dev tun'
done
kill -TERM "$pid"
wait "$pid"
trap - EXIT
ip route get 1.1.1.1 |grep 'dev eth0'
test -z "$(ip -6 route | grep 'dev tun' || :)"
echo "OK. The test VPN is disconnected."
