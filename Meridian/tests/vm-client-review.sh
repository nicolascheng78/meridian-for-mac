#!/usr/bin/env bash
# Test real OpenSSH and the Go check on an isolated local QEMU server. The
# test account only trusts the disposable public SSH key created at boot.
set -euo pipefail
os=${1:?ubuntu or debian}
case "$os" in ubuntu|debian) ;; *) exit 2;; esac
name="meridian-vm-$os"
cd "$(dirname "$0")/.."
WORK="$(cd "${WORK:-../scratch}" && pwd)"
local_docker(){ docker --host=unix:///var/run/docker.sock "$@"; }
CGO_ENABLED=0 go test -buildvcs=false -trimpath -ldflags '-s -w' -c -o "$WORK/inspect.test" ./engine
local_docker cp "$WORK/inspect.test" "$name:/qa/"
local_docker exec -i "$name" bash -seu <<'VM'
cd /qa
folder=/home/ubuntu/mrd-report
install -d -o ubuntu -g ubuntu -m 700 "$folder"
install -o ubuntu -g ubuntu -m 700 inspect.test "$folder"
install -o ubuntu -g ubuntu -m 600 test-identity "$folder/id key"
install -o ubuntu -g ubuntu -m 600 /root/.ssh/known_hosts "$folder/trusted"
install -o ubuntu -g ubuntu -m 600 check.sh cloud-user "$folder/"
exec runuser -u ubuntu -- env MERIDIAN_VM_SSH=test-guest "$folder/inspect.test" -test.v -test.run '^TestInspectVM$' -test.timeout 6m
VM
