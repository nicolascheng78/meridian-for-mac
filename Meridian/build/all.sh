#!/usr/bin/env bash
# The tested universal cross-build. No package downloads or external services.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
export WORK="${WORK:-$ROOT/../scratch}"
mkdir -p "$WORK"
WORK="$(cd "$WORK" && pwd)"
if [[ "$ROOT$WORK" == *" "* ]];then echo 'Use a project and work directory without spaces (upstream Makefiles).' >&2;exit 2;fi
if [[ "$(uname -s)-$(uname -m)" != Linux-x86_64 ]];then
    echo 'This cross-build targets a Linux x86_64 builder. See README.md for native tools.' >&2
    exit 2
fi
export ZIG="${ZIG:-$(command -v zig || echo "$WORK/toolchain/ziglang/zig")}"
export RCODESIGN="${RCODESIGN:-$(command -v rcodesign || echo "$WORK/toolchain/rcodesign")}"
"$ZIG" version
"$RCODESIGN" --version
python3 -B build/prepare.py
go test -buildvcs=false -mod=vendor ./...
go vet -buildvcs=false -mod=vendor ./...
for arch in x86_64 arm64;do
    bash build/openssl.sh "$arch"
    bash build/openvpn.sh "$arch"
done
bash build/native.sh
bash build/core.sh
bash build/bundle.sh
python3 -B build/package.py
