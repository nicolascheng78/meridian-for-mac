#!/usr/bin/env bash
# Pass "ubuntu" or "debian" after vm-start.sh has booted the disposable image.
set -euo pipefail
os=${1:?ubuntu or debian}
case "$os" in ubuntu|debian) ;; *) exit 2;; esac
name=meridian-vm-$os
cd "$(dirname "$0")/.."
WORK="$(cd "${WORK:-../scratch}" && pwd)"
local_docker(){ docker --host=unix:///var/run/docker.sock "$@"; }
tmp="$(mktemp -d "$WORK/vm-case.XXXXXXXX")"
cleanup(){
    rm -f "$tmp/install.sh" "$tmp/client.ovpn" "$tmp/other.ovpn" "$tmp/check.sh"
    rmdir "$tmp"
}
trap cleanup EXIT
MERIDIAN_FIXTURE="$tmp" go test -buildvcs=false -count=1 -run '^TestWriteFixture$' ./engine
for item in install.sh client.ovpn check.sh; do
    local_docker cp "$tmp/$item" "$name:/qa/$item"
done
local_docker exec -i "$name" bash -ses <<'VM'
cd /qa
/qa/vm-ssh.sh /usr/bin/sudo -n /bin/bash -s </qa/install.sh >/qa/install.log 2>&1 || { tail -14 /qa/install.log | cut -c1-200;exit 1; }
tail -3 /qa/install.log
/qa/vm-ssh.sh /usr/bin/sudo -n /bin/bash -s </qa/install.sh
/qa/vm-check.sh </dev/null
/qa/vm-ssh.sh /usr/bin/sudo -n /bin/bash -s </qa/check.sh > /qa/findings
cat /qa/findings
for key in service config issuer keys firewall;do grep -qx "M_CHECK $key pass" /qa/findings;done
test "$(wc -l </qa/findings)" -eq 11
grep -qx "M_CHECK_COMPLETE" /qa/findings
VM
