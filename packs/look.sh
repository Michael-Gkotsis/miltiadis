#!/usr/bin/env bash
# packs/look.sh: opens finished packs in the application and takes two pictures of each.
#
# Usage: bash packs/look.sh --out <folder> <pack zip>...
#
# Each <area>.tpack.zip gives <folder>/<area>-whole.png and <area>-close.png. The packs are opened one
# after the other in one run of the application, as a person switches between them; the run fails when a
# pack does not open or the application reports a problem. It uses the end-to-end build and makes one
# when there is none (`pnpm package:e2e`), so after a change of the application package it again. A run
# ends after 30 minutes, so give at most 14 packs at a time, each with a name of its own.
#
# Needs: a prepared checkout (`bash ci/workspace.sh`).
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
fail() { echo "look: $*" >&2; exit 1; }

[ "${1:-}" = --out ] && [ $# -ge 3 ] || fail "usage: bash packs/look.sh --out <folder> <pack zip>..."
out="$(realpath -m "$2")"
shift 2
[ $# -le 14 ] || fail "at most 14 packs at a time"
twice="$(for zip in "$@"; do basename "$zip"; done | sort | uniq -d)"
[ -z "$twice" ] || fail "two packs have the file name $twice"
work="$(mktemp -d)"
trap 'rm -rf "${work:?}"' EXIT
for zip in "$@"; do python3 -I -m zipfile -e "$zip" "$work"; done
set -- "$#" "$work"/*.tpack
[ $(($# - 1)) = "$1" ] || fail "$1 zips gave $(($# - 1)) .tpack folders; each needs one of its own"

cd "$root"
[ -d packages/app/out/package/e2e/linux-unpacked ] || pnpm package:e2e
CI=true MILTIADIS_LOOK_PACKS="$work" MILTIADIS_LOOK_OUT="$out" pnpm test:e2e --project=packs
echo "look: pictures in $out"
