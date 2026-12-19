#!/usr/bin/env bash
# Uses the ephemeral guests created by vm-start.sh. No IP or SSH parameters.
set -euo pipefail
os=${1:?ubuntu or debian}
case "$os" in ubuntu|debian) ;; *) exit 2;; esac
docker --host=unix:///var/run/docker.sock exec -i "meridian-vm-$os" bash -seu <<'VM'
cd /qa
[[ -f /qa/test-host && -s /qa/check.sh ]]
sshroot(){ /qa/vm-ssh.sh /usr/bin/sudo -n /bin/bash -s; }
inspect(){ sshroot </qa/check.sh > /qa/findings; }
sshroot <<'TEST'
set -e
test "$(hostname)" = meridian-test
test -d /etc/openvpn/server/meridian
cd /etc/openvpn/server
# Keep a digest inside the guest only, not in test logs.
umask 077
sha256sum meridian.conf meridian/{firewall,server.key,tls.key,ca.crt,server.crt} >/run/qa-before-check
TEST
inspect
cat /qa/findings
for key in service config issuer keys certificate firewall;do grep -qx "M_CHECK $key pass" /qa/findings;done
test "$(wc -l </qa/findings)" -eq 11
grep -qx M_CHECK_COMPLETE /qa/findings
sshroot <<'TEST'
set -e
cd /etc/openvpn/server
sha256sum -c --status /run/qa-before-check
cp -p meridian.conf /run/qa-original.conf
printf '\n# Local QA, harmless manual edit\n' >>meridian.conf
TEST
inspect
grep -qx 'M_CHECK config attention' /qa/findings
sshroot <<'TEST'
set -e
cd /etc/openvpn/server
cp -p /run/qa-original.conf meridian.conf
sha256sum -c --status /run/qa-before-check
TEST
inspect
grep -qx 'M_CHECK config pass' /qa/findings
echo 'PASS. Six file digests unchanged by inspection. A harmless manual edit was flagged and the restored configuration passed again.'
VM
