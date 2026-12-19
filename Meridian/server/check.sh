#!/bin/bash
# Read-only checks on the owner's existing Meridian host. Only enumerated
# outcomes are returned. Never print a file, identifier or diagnostic.
set -euo pipefail
export LC_ALL=C PATH=/usr/sbin:/usr/bin:/sbin:/bin
exec 2>/dev/null
[[ $EUID -eq 0 ]] || exit 1
d=/etc/openvpn/server/meridian
port=@@PORT@@
[[ -d "$d" && ! -L "$d" && -f "$d/install-id" ]] || exit 1
emit() { printf 'M_CHECK %s %s\n' "$1" "$2"; }
same() {
    local actual
    [[ -f "$1" && ! -L "$1" ]] || return 1
    actual="$(sha256sum -- "$1")" || return 1
    [[ "${actual%% *}" == "$2" ]]
}
private_file() {
    [[ -f "$1" && ! -L "$1" && $(stat -c '%u:%a' "$1") =~ ^0:(400|600)$ ]]
}
active() {
    systemctl is-active --quiet "$1" && systemctl is-enabled --quiet "$1"
}
if active openvpn-server@meridian.service && [[ -n $(ss -H -ltn "sport = :$port") ]] && ip link show dev mrd0 >/dev/null; then
    emit service pass
else
    emit service attention
fi
if same /etc/openvpn/server/meridian.conf @@CONFIG@@; then emit config pass; else emit config attention; fi
if same "$d/ca.crt" @@CA_SUM@@; then emit issuer pass; else emit issuer attention; fi
if [[ $(stat -c '%u:%a' "$d") == 0:700 ]] && private_file "$d/server.key" && private_file "$d/tls.key"; then
    emit keys pass
else
    emit keys attention
fi
if ! command -v openssl >/dev/null; then
    emit certificate unknown
elif ! openssl verify -purpose sslserver -CAfile "$d/ca.crt" "$d/server.crt" >/dev/null; then
    emit certificate attention
elif openssl x509 -checkend 2592000 -noout -in "$d/server.crt" >/dev/null; then
    emit certificate pass
else
    emit certificate review
fi
wan="$(ip -4 route show default | awk '/^default/ {for(i=1;i<NF;i++)if($i=="dev"){print $(i+1);exit}}' || true)"
# This checks specific expected rules, not the external provider firewall or
# precedence of every possible rule. Do not run the server-side firewall file.
if [[ "$wan" =~ ^[A-Za-z0-9._:-]{1,15}$ ]] && active meridian-firewall.service &&
   same "$d/firewall" @@FIREWALL_SUM@@ &&
   [[ $(sysctl -n net.ipv4.ip_forward) == 1 ]] &&
   iptables -w 3 -t filter -C INPUT -i mrd0 -j DROP -m comment --comment meridian-v1 &&
   iptables -w 3 -t filter -C FORWARD -i mrd0 -d 169.254.0.0/16 -j DROP -m comment --comment meridian-v1 &&
   iptables -w 3 -t filter -C FORWARD -i mrd0 -d 10.0.0.0/8 -j DROP -m comment --comment meridian-v1 &&
   iptables -w 3 -t filter -C FORWARD -i mrd0 -j DROP -m comment --comment meridian-v1 &&
   iptables -w 3 -t nat -C POSTROUTING -o "$wan" -s 10.83.71.0/24 -j MASQUERADE -m comment --comment meridian-v1; then
   emit firewall pass
else
   emit firewall attention
fi
if ssh_defaults="$(sshd -T)"; then
    if grep -qx 'passwordauthentication no' <<<"$ssh_defaults" && grep -qx 'kbdinteractiveauthentication no' <<<"$ssh_defaults"; then
        emit login pass
    else
        emit login review
    fi
    if grep -Eq '^permitrootlogin (no|without-password|prohibit-password|forced-commands-only)$' <<<"$ssh_defaults"; then
        emit root pass
    else
        emit root review
    fi
else
    emit login unknown
    emit root unknown
fi
if [[ -f /run/reboot-required ]]; then emit restart review; else emit restart pass; fi
# Never refresh the package index or change packages. A stale cache is unknown.
if [[ -n $(find /var/lib/apt/lists -maxdepth 1 -type f -name '*InRelease' -mtime -2 -print -quit) ]] &&
   policy="$(apt-cache policy openvpn)"; then
    current="$(awk '$1=="Installed:" {print $2}' <<<"$policy")"
    candidate="$(awk '$1=="Candidate:" {print $2}' <<<"$policy")"
    if [[ -z "$current" || -z "$candidate" || "$current" == '(none)' || "$candidate" == '(none)' ]]; then
        emit packages unknown
    elif [[ "$current" == "$candidate" ]]; then
        emit packages pass
    else
        emit packages review
    fi
else
    emit packages unknown
fi
echo M_CHECK_COMPLETE
