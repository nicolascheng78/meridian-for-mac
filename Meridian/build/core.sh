#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="${WORK:-$ROOT/../scratch}"
mkdir -p "$WORK/bld"
WORK="$(cd "$WORK" && pwd)"
cd "$ROOT"
for arch in arm64 amd64; do
  CGO_ENABLED=0 GOOS=darwin GOARCH="$arch" go build -buildvcs=false -mod=vendor -trimpath -ldflags '-s -w' -o "$WORK/bld/MeridianCore-$arch" ./engine
done
