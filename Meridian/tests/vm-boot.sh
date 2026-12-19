#!/bin/bash
# Run inside a disposable meridian-vm:local container. No published ports.
# Generate two temporary keys, pre-pin this guest's host identity, and start
# a VM with the hardware recommended in the guide. Only a test key goes to SSH.
set -eu
umask 077
cd /qa
if [[ ! -f overlays.qcow2 ]]; then
  ssh-keygen -t ed25519 -N '' -C qa-only -q -f /qa/test-identity
  ssh-keygen -t ed25519 -N '' -C guest-only -q -f /qa/test-host
  mkdir -p /root/.ssh
  printf '[127.0.0.1]:12212 %s\n' "$(cat /qa/test-host.pub)" > /root/.ssh/known_hosts
  cat > user-data <<'SEED'
#cloud-config
hostname: meridian-test
ssh_pwauth: false
package_update: false
package_upgrade: false
disable_root: true
ssh_keys:
  ed25519_private: |
SEED
  sed 's/^/    /' test-host >> user-data
  printf '  ed25519_public: "%s"\nssh_authorized_keys:\n  - "%s"\n' "$(cat test-host.pub)" "$(cat test-identity.pub)" >> user-data
  if [[ -n "${HTTP_PROXY:-}" && "$HTTP_PROXY" != *"@"* && "$HTTP_PROXY" != *'"'* ]];then
      # Pass on the environment's credential-free HTTP proxy for Ubuntu apt.
      printf 'write_files:\n  - path: /etc/apt/apt.conf.d/80-local-qa-proxy\n    content: |\n      Acquire::http::Proxy "%s";\n      Acquire::https::Proxy "%s";\n' "$HTTP_PROXY" "$HTTPS_PROXY" >>user-data
  fi
  echo 'instance-id: meridian-qa' > meta-data
  cloud-localds seed.iso user-data meta-data
  qemu-img create -f qcow2 -F qcow2 -b /qa/noble.img overlays.qcow2 20G
fi
exec qemu-system-x86_64 -m 1024 -cpu max -smp 1 -accel tcg -machine pc -nographic \
 -monitor none -serial file:/qa/console.log \
 -drive file=/qa/overlays.qcow2,if=virtio,format=qcow2 \
 -drive file=/qa/seed.iso,if=virtio,format=raw,readonly=on \
 -nic user,model=virtio-net-pci,hostfwd=tcp:127.0.0.1:12212-:22,hostfwd=tcp:127.0.0.1:14443-:443

