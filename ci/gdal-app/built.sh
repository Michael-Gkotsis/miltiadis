#!/usr/bin/env bash
# ci/gdal-app/built.sh: prints the folder of the GDAL that ships, for Linux, when build.sh has made the one
# of this tree; fails otherwise and never builds, which takes about 20 minutes. The tests of the pack
# builder ask it, so that they run with the programs that a planner gets.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# The key is that of build.sh.
key="$(cat "$here/sources.lock" "$here/build.sh" "$here"/*.patch | sha256sum | cut -c1-16)"
out="${MILTIADIS_TOOLS:-$HOME/.local/share/miltiadis-tools}/gdal-app/$key/linux"
[ -f "$out/.complete" ] || { echo "gdal-app: not built; run 'bash ci/gdal-app/build.sh linux'" >&2; exit 1; }
echo "$out"
