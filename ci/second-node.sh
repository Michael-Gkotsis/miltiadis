#!/usr/bin/env bash
# The tests that must give the same answer on a second Node major (M0 plan 10.3 and 10.7; exit item
# M00-X04): the known answers of SHA-256 with the golden value, on the TypeScript and the Wasm
# implementation, the outputs of the float functions of det-math (M01-T01) and of the
# geodesy built on them (M01-T05), the fingerprint of the catalogue's schema, and the digest of
# five viewsheds with both kernel sets (M02-T17).
#
# Usage: bash ci/second-node.sh      after `pnpm install` and `pnpm kernels:build`; Linux, or Git Bash on Windows
#
# The version is in ci/second-node-version; the download is checked against ci/node-checksums.txt and kept
# in a temporary folder. On Linux, Node 26 needs the system package libatomic1. The application and every other step run on .node-version.
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
fail() { echo "second-node: $*" >&2; exit 1; }

want="$(tr -d ' \r\n' < "$root/ci/second-node-version")"
case "$(uname -s)-$(uname -m)" in
  Linux-x86_64) name="node-v$want-linux-x64.tar.xz"; binary="node-v$want-linux-x64/bin/node" ;;
  Linux-aarch64) name="node-v$want-linux-arm64.tar.xz"; binary="node-v$want-linux-arm64/bin/node" ;;
  MINGW*-x86_64 | MSYS*-x86_64) name="node-v$want-win-x64.zip"; binary="node-v$want-win-x64/node.exe" ;;
  *) fail "no pinned archive for $(uname -s) $(uname -m)" ;;
esac
sum="$(awk -v n="$name" '$2 == n { print $1 }' "$root/ci/node-checksums.txt")"
[ -n "$sum" ] || fail "ci/node-checksums.txt has no checksum for $name"

folder="$(mktemp -d)"
trap 'rm -rf "$folder"' EXIT
curl --fail --silent --show-error --location --output "$folder/$name" "https://nodejs.org/dist/v$want/$name"
have="$(sha256sum "$folder/$name" | awk '{ print $1 }')"
[ "$have" = "$sum" ] || fail "checksum mismatch for $name: expected $sum, got $have"
case "$name" in
  # Git Bash has no unzip; the tar of Windows itself reads a zip archive.
  *.zip) "$(cygpath -u "$SYSTEMROOT")/System32/tar.exe" -xf "$(cygpath -w "$folder/$name")" -C "$(cygpath -w "$folder")" "$binary" ;;
  *) tar -xJf "$folder/$name" -C "$folder" "$binary" ;;
esac

node="$folder/$binary"
[ "$("$node" --version | tr -d '\r')" = "v$want" ] || fail "the archive does not hold Node $want"
echo "second-node: Node $want"
cd "$root"
"$node" node_modules/vitest/vitest.mjs run \
  packages/domain/src/hash/sha256.test.ts \
  packages/domain/src/det-math/det-math.golden.test.ts \
  packages/domain/src/geo/geo.golden.test.ts \
  packages/sim/src/digest/sha256-wasm.test.ts \
  packages/terrain/src/kernels/ts/viewshed.golden.test.ts \
  packages/app/src/main/storage/catalogue.test.ts
