#!/bin/bash
# In the disposable QEMU container, use a normal, independent SSH user.
# Requires /qa/meridian.test and /qa/MeridianCore for Linux.
set -euo pipefail
cd /qa
id ubuntu >/dev/null
test -f test-host.pub && test -f test-identity
folder=/home/ubuntu/mrd-qa
install -d -o ubuntu -g ubuntu -m 700 "$folder"
install -o ubuntu -g ubuntu -m 700 MeridianCore meridian.test "$folder"
install -o ubuntu -g ubuntu -m 600 test-identity "$folder/vm key.pem"
install -o ubuntu -g ubuntu -m 600 install.sh "$folder/install.sh"
ssh-keygen -lf test-host.pub |awk '{print $2}' > expected-public-fingerprint
install -o ubuntu -g ubuntu -m 600 expected-public-fingerprint "$folder/expected-public-fingerprint"
if [[ -f "$folder/known_hosts" ]];then
  mv "$folder/known_hosts" "$folder/known_hosts.previous"
fi
exec runuser -u ubuntu -- env MERIDIAN_VM_SSH=test-guest "$folder/meridian.test" -test.v -test.run '^TestGuidedVM$' -test.timeout 9m
