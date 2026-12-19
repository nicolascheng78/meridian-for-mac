#!/usr/bin/env bash
# Use the exact same OpenVPN and OpenSSL sources for the Linux test client.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="${WORK:-$ROOT/../scratch}"
WORK="$(cd "$WORK" && pwd)"
OUT="$WORK/bld/linux"
mkdir -p "$OUT/ssl" "$OUT/ovpn"
cd "$OUT/ssl"
if [[ ! -f Makefile ]]; then
  perl "$WORK"/upstream/openssl-3.5.10/Configure linux-x86_64 --prefix=/usr/local/meridian --openssldir=/var/empty no-shared no-tests no-module no-dso no-engine no-apps no-legacy no-autoload-config no-comp no-zlib -O2
fi
make -j"${JOBS:-2}" build_libs
cd "$OUT/ovpn"
export OPENSSL_CFLAGS="-I$OUT/ssl/include -I$WORK/upstream/openssl-3.5.10/include" OPENSSL_LIBS="-L$OUT/ssl -lssl -lcrypto"
export IPROUTE=/usr/sbin/ip
if [[ ! -f Makefile ]]; then
  "$WORK"/upstream/openvpn-2.6.24/configure --disable-plugins --disable-lzo --disable-lz4 --disable-dco --disable-plugin-auth-pam --disable-plugin-down-root \
    --disable-unit-tests --disable-dependency-tracking --disable-debug --disable-port-share --disable-fragment --disable-management --disable-shared --enable-static --with-openssl-engine=no --enable-iproute2
fi
make -j2 -C src/compat
make -j2 -C src/openvpn
src/openvpn/openvpn --version
