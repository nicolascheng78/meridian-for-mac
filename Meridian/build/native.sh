#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="${WORK:-$ROOT/../scratch}"
WORK="$(cd "$WORK" && pwd)"
mkdir -p "$WORK/bld"
args=(-O2 -g0 -fobjc-arc -fblocks -fstack-protector-strong -Wall -Wextra -Wno-unused-parameter -Wno-undeclared-selector -fno-sanitize=undefined)
frameworks=(-framework AppKit -framework Foundation -framework CoreFoundation -framework Security -framework WebKit -framework ServiceManagement)
if [[ "$(uname)" == Darwin ]]; then
    xcrun clang -arch x86_64 -arch arm64 -mmacosx-version-min=13.0 "${args[@]}" "$ROOT/native/Meridian.m" "${frameworks[@]}" -o "$WORK/bld/Meridian"
else
    export ZIG_LOCAL_CACHE_DIR="$WORK/zig-cache" ZIG_GLOBAL_CACHE_DIR="$WORK/zig-global"
    zig="${ZIG:-$WORK/toolchain/ziglang/zig}"
    python3 "$ROOT/build/link-stubs.py" "$WORK/bld/imports"
    for arch in arm64 x86_64; do
        target=$arch
        if [[ $arch == arm64 ]]; then target=aarch64; fi
        "$zig" cc -target "$target-macos.13.0" "${args[@]}" -c "$ROOT/native/Meridian.m" -o "$WORK/bld/Meridian-$arch.o"
        "$zig" cc -target "$target-macos.13.0" -O2 -g0 -Wl,-headerpad,1000 "$WORK/bld/Meridian-$arch.o" -L"$WORK/bld/imports" -F"$WORK/bld/imports" -lobjc "${frameworks[@]}" -o "$WORK/bld/Meridian-$arch"
        file "$WORK/bld/Meridian-$arch"
    done
fi
