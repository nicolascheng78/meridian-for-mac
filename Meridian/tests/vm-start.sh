#!/usr/bin/env bash
# Use only with the dedicated local test VM image. Supply a verified cloud disk.
set -euo pipefail
image=${1:?path to a verified Ubuntu 24.04 minimal or Debian 13 genericcloud qcow2}
os=${2:-ubuntu}
case $os in ubuntu|debian) ;; *) exit 2;; esac
name=meridian-vm-$os
test -s "$image"
cd "$(dirname "$0")"
local_docker(){ docker --host=unix:///var/run/docker.sock "$@"; }
params=()
if [[ -n "${HTTP_PROXY:-}" && "$HTTP_PROXY" != *"@"* && "${HTTPS_PROXY:-}" != *"@"* ]];then params+=(-e HTTP_PROXY -e HTTPS_PROXY);fi
local_docker run -d --rm --name "$name" --cap-add=NET_ADMIN --device=/dev/net/tun \
 --sysctl net.ipv6.conf.all.disable_ipv6=0 --sysctl net.ipv6.conf.default.disable_ipv6=0 \
 "${params[@]}" meridian-vm:local sleep 14400 >/dev/null
local_docker cp "$image" "$name:/qa/noble.img"
for f in vm-boot.sh vm-ssh.sh vm-check.sh guided-vm.sh;do
  local_docker cp "$f" "$name:/qa/$f"
done
local_docker exec "$name" bash -ec 'chmod 700 /qa/*.sh; echo "$1" >/qa/cloud-user' -- "$os"
local_docker exec -d "$name" bash -ec 'exec /qa/vm-boot.sh >/qa/startup.log 2>&1'
echo "$name started. See /qa/console.log inside the container."
