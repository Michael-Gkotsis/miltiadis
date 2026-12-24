#!/usr/bin/env bash
# ci/gdal.sh: the GDAL that the terrain pack builder is tried and checked with (M1 plan 4.9).
#
# A development tool: nothing of it ships, and the builder runs with any GDAL of the version it asks for
# (a planner brings their own). The packages are conda-forge's, each named in ci/gdal.lock by its URL and
# SHA-256. This script downloads what is missing, checks every hash and unpacks into
#   $MILTIADIS_TOOLS/gdal/<key>      (default $HOME/.local/share/miltiadis-tools)
# where <key> hashes ci/gdal.lock and this file, so a changed lock never uses a stale folder. It needs
# curl, sha256sum, tar and Node 24 (a .conda file is a zip that holds zstd tar archives).
#
# No conda, and no file is rewritten for its new place: the programs find their libraries by a relative
# run path and PROJ finds its database beside them; GDAL does not find its data by itself, so whoever
# starts a program sets GDAL_DATA (`run` does, and so does the pack builder's runner).
#
# Linux x86_64 only. Elsewhere, install GDAL yourself and name its bin folder in MILTIADIS_GDAL_BIN or in
# the configuration of the build.
#
# Usage:
#   bash ci/gdal.sh install                 download what is missing, check it, unpack it
#   bash ci/gdal.sh bin                     print the folder of the programs; fail when not installed
#   bash ci/gdal.sh run <program> [args]    run one of them, such as `run gdalinfo --version`
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
base="${MILTIADIS_TOOLS:-$HOME/.local/share/miltiadis-tools}/gdal"
lock="$root/ci/gdal.lock"

fail() { echo "gdal: $*" >&2; exit 1; }
say() { echo "gdal: $*" >&2; }

[ "$(uname -s)-$(uname -m)" = Linux-x86_64 ] || fail "ci/gdal.lock is for Linux x86_64; install GDAL yourself and set MILTIADIS_GDAL_BIN"

dir="$base/$(cat "$lock" "${BASH_SOURCE[0]}" | sha256sum | cut -c1-16)"

# Writes the pkg-*.tar.zst member of the .conda file process.argv[1], decompressed, to standard output.
unpack='
import { readFileSync } from "node:fs";
import { zstdDecompressSync } from "node:zlib";
const zip = readFileSync(process.argv[1]);
const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
let found = 0;
let at = zip.readUInt32LE(end + 16);
for (let i = 0; i < zip.readUInt16LE(end + 10); i += 1) {
  const [name, extra, note] = [28, 30, 32].map((o) => zip.readUInt16LE(at + o));
  if (/^pkg-.*\.tar\.zst$/.test(zip.toString("utf8", at + 46, at + 46 + name))) {
    const local = zip.readUInt32LE(at + 42);
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    let size = zip.readUInt32LE(at + 20);
    if (size === 0xffffffff) {
      // ZIP64: the extra field 0x0001 holds the uncompressed size, then the compressed size.
      let field = at + 46 + name;
      while (zip.readUInt16LE(field) !== 1) field += 4 + zip.readUInt16LE(field + 2);
      size = Number(zip.readBigUInt64LE(field + 12));
    }
    if (zip.readUInt16LE(at + 10) !== 0 || start + size > zip.length) throw new Error("unexpected zip entry");
    process.stdout.write(zstdDecompressSync(zip.subarray(start, start + size), { maxOutputLength: 2 ** 30 }));
    found += 1;
  }
  at += 46 + name + extra + note;
}
if (found !== 1) throw new Error("no single pkg-*.tar.zst member");
'

matches() { echo "$1  $2" | sha256sum --check --status 2>/dev/null; }

install() {
  [ -f "$dir/.complete" ] && return
  command -v node >/dev/null 2>&1 || fail "Node is not on the PATH; run 'bash ci/setup.sh'"
  mkdir -p "$base/packages"
  local sum url file
  # Not local: the exit trap reads it after this function has returned.
  staging="$(mktemp -d "$base/staging.XXXXXX")"
  trap 'rm -rf "$staging"' EXIT
  say "installing the packages of ci/gdal.lock into $dir"
  while read -r sum url; do
    file="$base/packages/${url##*/}"
    if ! matches "$sum" "$file"; then
      curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 --output "$file.part" "$url" ||
        fail "download of $url failed"
      matches "$sum" "$file.part" || { rm -f "$file.part"; fail "checksum mismatch for $url"; }
      mv "$file.part" "$file"
    fi
    node --input-type=module -e "$unpack" "$file" | tar -xf - -C "$staging" || fail "cannot unpack $file"
  done < <(grep -v '^#' "$lock")
  touch "$staging/.complete"
  [ -f "$dir/.complete" ] || { rm -rf "$dir"; mv "$staging" "$dir"; }
}

installed() { [ -f "$dir/.complete" ] || fail "not installed; run 'bash ci/gdal.sh install'"; }

case "${1:-}" in
  install) install; say "$("$dir/bin/gdalinfo" --version) in $dir/bin" ;;
  bin) installed; echo "$dir/bin" ;;
  run)
    [ $# -ge 2 ] || fail "usage: bash ci/gdal.sh run <program> [args]"
    installed
    program="$2"
    shift 2
    GDAL_DATA="$dir/share/gdal" PROJ_DATA="$dir/share/proj" exec "$dir/bin/$program" "$@"
    ;;
  *) fail "usage: bash ci/gdal.sh install|bin|run <program> [args]" ;;
esac
