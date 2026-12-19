#!/usr/bin/env bash
# Create and locally sign a new app without any private developer credentials.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="${WORK:-$ROOT/../scratch}"
WORK="$(cd "$WORK" && pwd)"
B="$WORK/bld"
U="$WORK/upstream"
RC="${RCODESIGN:-$WORK/toolchain/rcodesign}"
mkdir -p "$WORK/output"
out="$(mktemp -d "$WORK/output/release.XXXXXXXX")"
app="$out/Meridian.app"
bin="$app/Contents/MacOS"
res="$app/Contents/Resources"
mkdir -p "$bin" "$res/ui" "$res/Licenses"
cp "$ROOT/native/Info.plist" "$app/Contents/Info.plist"
cp "$ROOT"/ui/*.{png,html,css,js} "$res/ui/"
cp "$ROOT"/assets/{Menu.png,Connected.png,Meridian.icns} "$res/"
cp "$ROOT/docs/Help.html" "$res/"
cp "$ROOT/build/Notices.txt" "$res/Licenses/"
cp "$ROOT/build/Zig-LICENSE.txt" "$res/Licenses/"
cp "$U/openvpn-2.6.24/COPYING" "$res/Licenses/OpenVPN-COPYING.txt"
cp "$U/openvpn-2.6.24/COPYRIGHT.GPL" "$res/Licenses/GPL-2.0.txt"
cp "$U/openssl-3.5.10/LICENSE.txt" "$res/Licenses/OpenSSL-LICENSE.txt"
cp "$(go env GOROOT)/LICENSE" "$res/Licenses/Go-LICENSE.txt"
cp "$ROOT/vendor/golang.org/x/sys/LICENSE" "$res/Licenses/Go-x-sys-LICENSE.txt"
cp "$ROOT/vendor/golang.org/x/sys/PATENTS" "$res/Licenses/Go-x-sys-PATENTS.txt"
universal() {
    local name="$1"
    shift
    if [[ "$(uname)" == Darwin ]];then
        xcrun lipo -create "$@" -output "$bin/$name"
    else
        "$RC" macho-universal-create -C /dev/null --output "$bin/$name" "$@"
    fi
}
if [[ "$(uname)" == Darwin ]]; then
    cp "$B/Meridian" "$bin/"
else
    universal Meridian "$B/Meridian-x86_64" "$B/Meridian-arm64"
fi
universal MeridianCore "$B/MeridianCore-amd64" "$B/MeridianCore-arm64"
universal openvpn "$B/x86_64/ovpn/src/openvpn/openvpn" "$B/arm64/ovpn/src/openvpn/openvpn"
find "$app" -type d -exec chmod 755 {} +
find "$app" -type f -exec chmod 644 {} +
chmod 755 "$bin/"*
if [[ "$(uname)" == Darwin ]];then
    codesign --force --sign - -i local.meridian.vpn.core "$bin/MeridianCore"
    codesign --force --sign - -i local.meridian.vpn.openvpn "$bin/openvpn"
    codesign --force --sign - "$app"
    codesign --verify --deep --strict --verbose=2 "$app"
else
    "$RC" sign -C /dev/null --digest sha256 \
        --binary-identifier Contents/MacOS/MeridianCore:local.meridian.vpn.core \
        --binary-identifier Contents/MacOS/openvpn:local.meridian.vpn.openvpn "$app"
fi
find "$app" -type d -exec chmod 755 {} +
chmod -R a+rX "$app"
printf '%s\n' "$app" > "$WORK/current-app"
echo "$app"
