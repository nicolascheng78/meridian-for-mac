#!/bin/bash
# Temporary, uniquely named iptables rules for a dedicated, single-purpose VPS.
set -euo pipefail
PATH=/usr/sbin:/usr/bin:/sbin:/bin
pool=10.83.71.0/24
port=@@PORT@@
wan="$(ip -4 route show default | awk '/^default/ {for(i=1;i<NF;i++)if($i=="dev"){print $(i+1);exit}}')"
[[ "$wan" =~ ^[A-Za-z0-9._:-]{1,15}$ && "$wan" != mrd0 ]] || { echo "No valid IPv4 uplink"; exit 1; }
rules() {
  rule filter INPUT -i mrd0 -j DROP
  rule filter INPUT -i "$wan" -p tcp --dport "$port" -j ACCEPT
  rule filter FORWARD -o mrd0 -j DROP
  rule filter FORWARD -i mrd0 -j DROP
  rule filter FORWARD -i "$wan" -o mrd0 -d "$pool" -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
  rule filter FORWARD -i mrd0 -o "$wan" -s "$pool" -j ACCEPT
  # Prevent a VPN client from reaching private, metadata or locally reserved destinations.
  for net in 0.0.0.0/8 10.0.0.0/8 100.64.0.0/10 127.0.0.0/8 169.254.0.0/16 172.16.0.0/12 192.0.0.0/24 192.168.0.0/16 198.18.0.0/15 224.0.0.0/3; do
    rule filter FORWARD -i mrd0 -d "$net" -j DROP
  done
  rule nat POSTROUTING -o "$wan" -s "$pool" -j MASQUERADE
}
rule() {
  local table="$1" chain="$2"
  shift 2
  local args=("$@" -m comment --comment meridian-v1)
  if iptables -w 5 -t "$table" -C "$chain" "${args[@]}" 2>/dev/null; then
    if [[ "$action" == down ]]; then
      iptables -w 5 -t "$table" -D "$chain" "${args[@]}"
    fi
  elif [[ "$action" == up ]]; then
    iptables -w 5 -t "$table" -I "$chain" 1 "${args[@]}"
  fi
}
action="${1:-}"
case "$action" in
  up)
    rules
    sysctl -q -w net.ipv4.ip_forward=1
    ;;
  down)
    rules
    ;;
  *) exit 2 ;;
esac
