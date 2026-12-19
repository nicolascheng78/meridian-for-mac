#!/bin/bash
set -euo pipefail
# Transport mirrors Meridian's SSH invocation, with a pinned disposable guest
# host key. No host key bypass. All connections are loopback inside the test.
cd /qa
exec /usr/bin/ssh -F /dev/null -T -o StrictHostKeyChecking=ask -o UpdateHostKeys=no \
  -o ClearAllForwardings=yes -o ForwardAgent=no -o ConnectTimeout=15 \
  -o ServerAliveInterval=20 -o ServerAliveCountMax=3 -p 12212 -o IdentitiesOnly=yes \
  -i /qa/test-identity -- "$(cat /qa/cloud-user)@127.0.0.1" "$@"
