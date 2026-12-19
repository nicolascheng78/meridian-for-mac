#!/usr/bin/env bash
# Build only the static libraries that the OpenVPN process links.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="${WORK:-$ROOT/../scratch}"
WORK="$(cd "$WORK" && pwd)"
export ZIG_LOCAL_CACHE_DIR="$WORK/zig-cache" ZIG_GLOBAL_CACHE_DIR="$WORK/zig-global"
ZIG="${ZIG:-$WORK/toolchain/ziglang/zig}"
ARCH="${1:?use arm64 or x86_64}"
case "$ARCH" in
  arm64) target=aarch64 ;;
  x86_64) target=x86_64 ;;
  *) exit 2 ;;
esac
OUT="$WORK/bld/$ARCH"
mkdir -p "$OUT/ssl"
cd "$OUT/ssl"
cat > "$OUT/cc" <<WRAP
#!/usr/bin/env bash
args=()
while ((\$#)); do
  case "\$1" in
    -arch) shift ;;
    -Wl,-search_paths_first) ;;
    *) args+=("\$1") ;;
  esac
  shift
done
exec "$ZIG" cc -target $target-macos.13.0 -I"$ROOT/build/darwin" -fno-sanitize=undefined -g0 "\${args[@]}"
WRAP
chmod 755 "$OUT/cc"
for tool in ar ranlib; do
  printf '#!/bin/sh\nexec "%s" %s "$@"\n' "$ZIG" "$tool" > "$OUT/$tool"
  chmod 755 "$OUT/$tool"
done
export CC="$OUT/cc" AR="$OUT/ar" RANLIB="$OUT/ranlib"
if [[ ! -f Makefile ]]; then
  perl "$WORK/upstream/openssl-3.5.10/Configure" "darwin64-$ARCH" --prefix=/usr/local/meridian --openssldir=/var/empty no-shared no-tests no-module no-dso no-engine no-apps no-legacy no-autoload-config no-comp no-zlib -O2
fi
make -j"${JOBS:-3}" build_libs
