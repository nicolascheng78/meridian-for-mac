#!/usr/bin/env bash
# Optional read-only smoke test for a Mac built from a trusted copy.
# No network request, Keychain access, sudo, signing or system changes.
set -euo pipefail
if [[ "$(uname)" != Darwin ]];then echo 'Requires macOS';exit 2;fi
app="${1:-/Applications/Meridian.app}"
bin="$app/Contents/MacOS"
plutil -lint "$app/Contents/Info.plist"
codesign --verify --strict --deep --verbose=2 "$app"
for f in Meridian MeridianCore openvpn;do
    test -x "$bin/$f"
    file "$bin/$f"
    codesign --verify --strict --verbose=2 "$bin/$f"
done
"$bin/openvpn" --version
for f in /usr/bin/ssh /usr/bin/osascript /sbin/route /sbin/ifconfig /usr/sbin/scutil /usr/bin/shasum /usr/bin/install;do test -x "$f";done
echo "Basic checks passed. This does not verify the publisher, Gatekeeper policy, UI or a VPN session."
