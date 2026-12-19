#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="${WORK:-$ROOT/../scratch}"
WORK="$(cd "$WORK" && pwd)"
export ZIG_LOCAL_CACHE_DIR="$WORK/zig-cache" ZIG_GLOBAL_CACHE_DIR="$WORK/zig-global"
ARCH="${1:?use arm64 or x86_64}"
case "$ARCH" in
  arm64) target=aarch64 ;;
  x86_64) target=x86_64 ;;
  *) exit 2 ;;
esac
OUT="$WORK/bld/$ARCH"
mkdir -p "$OUT/ovpn"
cd "$OUT/ovpn"
export CC="$OUT/cc" AR="$OUT/ar" RANLIB="$OUT/ranlib" STRIP=true
export OPENSSL_CFLAGS="-I$OUT/ssl/include -I$WORK/upstream/openssl-3.5.10/include" OPENSSL_LIBS="-L$OUT/ssl -lssl -lcrypto"
export IFCONFIG=/sbin/ifconfig ROUTE=/sbin/route NETSTAT=/usr/sbin/netstat
export CPPFLAGS="-I$ROOT/build/darwin" CFLAGS="-O2 -fstack-protector-strong -fno-common -g0"
export PKG_CONFIG_LIBDIR="$OUT/ssl"
if [[ ! -f Makefile ]]; then
  "$WORK"/upstream/openvpn-2.6.24/configure --prefix=/usr/local/meridian --build=x86_64-pc-linux-gnu --host="$target-apple-darwin" \
    --disable-plugins --disable-lzo --disable-lz4 --disable-dco --disable-plugin-auth-pam --disable-plugin-down-root \
    --disable-unit-tests --disable-dependency-tracking --disable-debug --disable-port-share --disable-fragment --disable-management \
    --disable-shared --enable-static --with-openssl-engine=no
fi
grep -q '^#define HAVE_NET_IF_UTUN_H 1' config.h || { echo 'No utun support'; exit 1; }
make -j"${JOBS:-3}" -C src/compat
make -j"${JOBS:-3}" -C src/openvpn
file src/openvpn/openvpn
