#!/usr/bin/env bash
# All three machines use an internal, unpublished network. No external endpoint.
# Package installation and systemd are the only stand-ins in the server image.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
WORK="$(cd "${WORK:-$ROOT/../scratch}" && pwd)"
tmp=$(mktemp -d "$WORK/tunnel.XXXXXXXX")
net=meridian-int-$$
client=$net-client
vps=$net-vps
echohost=$net-echo
docker_local(){ docker --host=unix:///var/run/docker.sock "$@"; }
cleanup() {
  if [[ $? != 0 ]];then
    docker_local exec "$vps" bash -c 'cat /run/server.log; ip route; iptables -vnL; iptables -t nat -vnL' || true
    docker_local exec "$client" bash -c 'cat /run/client.status; ip route; tail -10 /run/client.log' || true
    docker_local exec "$echohost" bash -c 'ss -ltn; ip addr; ip route' || true
  fi
  docker_local rm -f "$client" "$vps" "$echohost" >/dev/null 2>&1 || true
  docker_local network rm "$net" >/dev/null 2>&1 || true
  rm -f "$tmp/client.ovpn" "$tmp/other.ovpn" "$tmp/install.sh" "$tmp/check.sh" "$tmp/responder.py"
  rmdir "$tmp" || true
}
trap cleanup EXIT
MERIDIAN_FIXTURE="$tmp" go test -count=1 -run '^TestWriteFixture$' ./engine
docker_local network create --internal --subnet=192.0.2.0/24 "$net" >/dev/null
for spec in "$client:10" "$vps:20" "$echohost:60"; do
  name=${spec%:*};ip=192.0.2.${spec#*:}
  docker_local run -d --name "$name" --network="$net" --ip="$ip" \
    --cap-add=NET_ADMIN --device=/dev/net/tun --sysctl net.ipv4.ip_forward=1 \
    --sysctl net.ipv6.conf.all.disable_ipv6=0 --sysctl net.ipv6.conf.default.disable_ipv6=0 \
    "${QA_IMAGE:-meridian-qa:local}" sleep 420 >/dev/null
  docker_local exec "$name" bash -ec 'ip route replace default via 192.0.2.1 dev eth0'
done
server_exec(){ docker_local exec -i "$vps" bash -ec "$1"; }
client_exec(){ docker_local exec -i "$client" bash -ec "$1"; }
server_exec 'mkdir -p /run/systemd/system /etc/systemd/system
mv /usr/sbin/sysctl /usr/sbin/sysctl.real'
server_exec 'cat >/usr/sbin/sysctl && chmod 755 /usr/sbin/sysctl' <<'SYSCTL'
#!/bin/bash
if [[ "$1" == -q ]]; then
  [[ $(/usr/sbin/sysctl.real -n net.ipv4.ip_forward) == 1 ]]
else
  exec /usr/sbin/sysctl.real "$@"
fi
SYSCTL
server_exec 'cat >/usr/local/bin/qa-install && chmod 700 /usr/local/bin/qa-install' <<'END'
#!/bin/bash
set -euo pipefail
apt-get(){ :; }
systemctl(){
  case "$*" in
    "is-active --quiet firewalld") return 1;;
    "is-active --quiet openvpn-server@meridian.service") [[ -s /run/meridian.pid ]];;
    "is-active --quiet meridian-firewall.service") [[ -s /run/meridian.pid ]];;
    "daemon-reload") :;;
    "enable --now meridian-firewall.service") /etc/openvpn/server/meridian/firewall up;;
    "enable --now openvpn-server@meridian.service")
      /usr/sbin/openvpn --config /etc/openvpn/server/meridian.conf --log /run/server.log --writepid /run/meridian.pid --daemon 9>&-
      for i in {1..40};do
        if ss -lnt | grep -q ":443 ";then return 0;fi
        sleep 0.1
      done
      cat /run/server.log
      return 1;;
    *) echo "unexpected systemd action $*" >&2;return 1;;
  esac
}
source /run/setup.sh
END
docker_local cp "$tmp/install.sh" "$vps:/run/setup.sh"
server_exec '/usr/local/bin/qa-install; /usr/local/bin/qa-install; ip -br address; iptables -S FORWARD | wc -l'
# An unrelated install must never replace the original identity.
server_exec 'sed -i "s/local id=[0-9a-f]*/local id=abcd/" /run/setup.sh
if /usr/local/bin/qa-install; then exit 1; fi'
cat > "$tmp/responder.py" <<'PY'
import socket
s=socket.socket()
s.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1)
s.bind(("192.0.2.60",8123))
s.listen(16)
while True:
    c,addr=s.accept()
    with c:
        if not c.recv(4096): continue
        body=(addr[0]+"|meridian-ok").encode()
        c.sendall(b"HTTP/1.1 200 OK\r\nConnection: close\r\nContent-Length: "+str(len(body)).encode()+b"\r\n\r\n"+body)
PY
docker_local cp "$tmp/responder.py" "$echohost:/run/responder.py"
docker_local exec -d "$echohost" bash -ec 'exec python3 /run/responder.py'
client_exec 'ip route add 192.0.2.0/27 dev eth0 src 192.0.2.10
ip route del 192.0.2.0/24
ip route replace default via 192.0.2.1 dev eth0'
server_exec 'curl --noproxy "*" -fsS --retry 3 --retry-connrefused --max-time 3 http://192.0.2.60:8123/'
docker_local cp "$tmp/client.ovpn" "$client:/run/client.ovpn"
docker_local cp "$tmp/other.ovpn" "$client:/run/other.ovpn"
if client_exec "command -v meridian-vpn"; then :
elif [[ -x "$WORK/bld/linux/ovpn/src/openvpn/openvpn" ]];then
  docker_local cp "$WORK/bld/linux/ovpn/src/openvpn/openvpn" "$client:/usr/local/bin/meridian-vpn"
else
  client_exec 'ln -s /usr/sbin/openvpn /usr/local/bin/meridian-vpn'
fi
client_exec 'meridian-vpn --version | head -3
before=$(curl --noproxy "*" -fsS --max-time 4 http://192.0.2.60:8123/)
echo "Before VPN: $before"
[[ "$before" == "192.0.2.10|meridian-ok" ]]
timeout 8 meridian-vpn --config stdin < /run/other.ovpn > /run/reject.log 2>&1 || true
grep -i -E "VERIFY ERROR|TLS Error:|certificate verify failed" /run/reject.log | head -2
if ! grep -Eq "VERIFY ERROR|TLS Error:|certificate verify failed" /run/reject.log || grep -q "Initialization Sequence Completed" /run/reject.log; then cat /run/reject.log; exit 1; fi
echo "Rejected unrelated certificate"
meridian-vpn --status /run/client.status 1 --config stdin </run/client.ovpn >/run/client.log 2>&1 &
pid=$!
for i in {1..100}; do
  if grep -q "Initialization Sequence Completed" /run/client.log; then break; fi
  if ! kill -0 "$pid" 2>/dev/null; then break; fi
  sleep .1
done
cat /run/client.log
grep -q "Initialization Sequence Completed" /run/client.log
ip -4 route show; ip -6 route show
ip -4 route get 1.1.1.1 | grep "dev tun"
ip -4 route get 208.67.222.222 | grep "dev tun"
ip -6 route get 2606:4700:4700::1111 | grep "dev tun"
response=$(curl --noproxy "*" -fsS --max-time 6 http://192.0.2.60:8123/)
echo "Responder observed: $response"
[[ "$response" == "192.0.2.20|meridian-ok" ]]
for i in {1..30}; do
  if grep -Eq "^TUN/TAP write bytes,[1-9]" /run/client.status; then break; fi
  sleep .2
done
cat /run/client.status
grep -Eq "^TUN/TAP write bytes,[1-9]" /run/client.status
grep -Eq "^TUN/TAP read bytes,[1-9]" /run/client.status
kill -TERM "$pid"
wait "$pid"
ip -4 route get 192.0.2.60 | grep "dev eth0"
if ip -6 route show | grep -q "dev tun"; then exit 1; fi
after=$(curl --noproxy "*" -fsS --max-time 4 http://192.0.2.60:8123/)
echo "After disconnect: $after"
[[ "$after" == "$before" ]]
echo "Default route restored and IPv6 tunnel routes removed."'
server_exec '/etc/openvpn/server/meridian/firewall down
if iptables-save | grep -q meridian-v1; then exit 1; fi'
echo 'PASS: SSH payload, same-identity retry, certificate isolation, OpenVPN handshake, IPv4 and IPv6 routes, tunneled HTTP, NAT and teardown.'

