#!/usr/bin/env bash
# packs/make.sh: terrain packs from public data in one command: fetch, build, zip, check, hand over.
#
# Usage:
#   bash packs/make.sh [options] <area>...   the packs of these areas
#   bash packs/make.sh --list                the areas there are
# Options:
#   --areas <file>   the areas file (default packs/areas.json; packs/README.md describes it)
#   --to <folder>    where the zips go (default out/packs)
#   --data <folder>  what is fetched and built (default out/pack-data); kept, so a second run is quick
#   --again          build an area although its zip is there
#
# Each area gives <to>/<area>.tpack.zip, which unpacks to one <area>.tpack folder. The areas are fetched
# in one pass, so name them all in one call. An area whose zip exists is skipped, so a run that was cut
# off goes on where it stopped; after a change of its row, use --again. A zip gets its name only after it
# was unpacked and verified from the target folder. One run at a time uses a data folder.
#
# Needs: Linux x86_64, Python 3.13, the pinned Node on PATH and the installed packages
# (`bash ci/workspace.sh`), and the network. It installs the pinned GDAL (ci/gdal.sh) and, in a folder of
# its own outside the repository, pyarrow at the version and hash below.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
tools="${MILTIADIS_TOOLS:-$HOME/.local/share/miltiadis-tools}"
# The wheel that packs/sample-public-01.md names. Another one is an owner decision
# (docs/security/supply-chain.md).
pyarrow='pyarrow==26.0.1 --hash=sha256:f71221bbc7707e3fad920d0478db9350791d4714ec445299ee0d56559fbc156c'

fail() { echo "packs: $*" >&2; exit 1; }
say() { echo "packs: $*"; }

areas="$root/packs/areas.json"
to="$root/out/packs"
data="$root/out/pack-data"
again=0
list=0
ids=()
while [ $# -gt 0 ]; do
  case "$1" in
    --areas | --to | --data)
      [ -n "${2:-}" ] || fail "$1 needs a value"
      path="$(realpath -m "$2")"
      case "$1" in --areas) areas="$path" ;; --to) to="$path" ;; --data) data="$path" ;; esac
      shift 2
      ;;
    --again) again=1; shift ;;
    --list) list=1; shift ;;
    -*) fail "no option $1; the head of packs/make.sh lists them" ;;
    *) ids+=("$1"); shift ;;
  esac
done
cd "$root"

if [ "$list" = 1 ]; then
  python3 -I - "$areas" <<'PY'
import json, sys
for key, area in json.load(open(sys.argv[1], encoding='utf-8')).items():
    print(f'{key:28} {area["name"]}')
PY
  exit 0
fi
[ ${#ids[@]} -gt 0 ] || fail "name an area, or --list"
python3 -c 'import sys, venv; sys.exit(sys.version_info[:2] != (3, 13))' 2>/dev/null ||
  fail "needs python3 to be Python 3.13 with its venv module: the pinned pyarrow is for that version"
[ -d node_modules ] || fail "the packages are not installed; run 'bash ci/workspace.sh'"

todo=()
for id in "${ids[@]}"; do
  [[ " ${todo[*]-} " != *" $id "* ]] || continue
  if [ "$again" = 0 ] && [ -f "$to/$id.tpack.zip" ]; then
    say "$id: $to/$id.tpack.zip is there already; --again builds it anew, as a changed row needs"
  else
    todo+=("$id")
  fi
done
[ ${#todo[@]} -gt 0 ] || exit 0
# Before the long download: a pack holds at most 100 by 100 km of one working zone.
node packages/tools/src/cli.ts pack area --check "$areas" "${todo[@]}"

bash ci/gdal.sh install
gdal="$(bash ci/gdal.sh bin)"

venv="$tools/packs-python-$(echo "$pyarrow" | sha256sum | cut -c1-12)"
mkdir -p "$tools"
exec 8> "$tools/packs-python.lock"
flock 8
if [ ! -f "$venv/.complete" ]; then
  python3 -m venv "$venv"
  echo "$pyarrow" > "$venv/requirements.txt"
  "$venv/bin/pip" install --quiet --disable-pip-version-check --require-hashes --only-binary=:all: --no-deps -r "$venv/requirements.txt"
  touch "$venv/.complete"
fi
exec 8>&-

mkdir -p "$to" "$data"
exec 9> "$data/.lock"
flock --nonblock 9 || fail "another run uses $data; wait for it, or name another folder with --data"
"$venv/bin/python" -I packs/fetch_areas.py "$areas" "$data" "${todo[@]}"

# The packs are built and checked in a folder of this run, which is removed at the end.
work="$(mktemp -d "$data/run.XXXXXX")"
trap 'rm -rf "${work:?}"' EXIT
mkdir "$work/built" "$work/check"
for id in "${todo[@]}"; do
  started=$SECONDS
  node packages/tools/src/cli.ts pack area "$areas" "$data" "$id" "$gdal" "$work/built"
  (cd "$work/built" && python3 -I -m zipfile -c "$work/$id.zip" "$id.tpack")
  # The target may be a network mount: copy under another name, then rename.
  cp "$work/$id.zip" "$to/$id.tpack.zip.part"
  python3 -I -m zipfile -e "$to/$id.tpack.zip.part" "$work/check"
  node packages/tools/src/cli.ts pack verify "$work/check/$id.tpack"
  mv "$to/$id.tpack.zip.part" "$to/$id.tpack.zip"
  say "$id: $to/$id.tpack.zip, $(du -h "$to/$id.tpack.zip" | cut -f1), built in $((SECONDS - started)) s"
done
