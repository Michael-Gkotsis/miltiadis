#!/usr/bin/env bash
# ci/workspace.sh: makes a fresh machine or cloud session ready for every command of AGENTS.md.
#
# It runs, in order: the pinned tools (ci/setup.sh), the system packages of ci/apt-packages.txt when one
# is missing (Linux, as root), the locked packages, the Electron runtime, the kernels and the pinned GDAL
# (ci/gdal.sh; Linux x86_64). Running it again changes nothing and takes seconds.
#
# It writes the PATH that the tools need to $MILTIADIS_TOOLS/env.sh (default
# ~/.local/share/miltiadis-tools/env.sh). A new shell takes it with:
#   source ~/.local/share/miltiadis-tools/env.sh
#
# Usage: bash ci/workspace.sh
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
tools="${MILTIADIS_TOOLS:-$HOME/.local/share/miltiadis-tools}"
cd "$root"
[ $# -eq 0 ] || { echo "usage: bash ci/workspace.sh" >&2; exit 2; }
say() { echo "workspace: $*"; }

mkdir -p "$tools"
[ ! -f "$tools/env.sh" ] || source "$tools/env.sh"
log="$(mktemp)"
trap 'rm -f "${log:?}"' EXIT
bash ci/setup.sh 2>&1 | tee "$log"
# A script cannot change the PATH of the shell that started it, so ci/setup.sh prints the line to run.
line="$(sed -n 's/.*run: \(export PATH=.*\)$/\1/p' "$log" | tail -n 1)"
[ -z "$line" ] || eval "$line"
bins=''
for tool in node pnpm cargo; do bins+="$(dirname "$(command -v "$tool")"):"; done
echo "export PATH=\"$bins\$PATH\"" > "$tools/env.sh"

if command -v dpkg-query >/dev/null 2>&1; then
  mapfile -t wanted < <(grep -vE '^\s*(#|$)' ci/apt-packages.txt)
  missing=()
  for name in "${wanted[@]}"; do
    # A name such as libasound2 may be provided by another package (libasound2t64).
    dpkg-query --show --showformat='${Package} ${Provides} ${Status}\n' 2>/dev/null |
      grep -E "(^| )$name([ ,]|$).*install ok installed" >/dev/null || missing+=("$name")
  done
  if [ ${#missing[@]} -gt 0 ]; then
    if [ "$(id -u)" = 0 ]; then
      apt-get update -qq
      apt-get install -y --no-install-recommends "${missing[@]}"
    else
      echo "workspace: system packages are missing; as root: apt-get install -y --no-install-recommends ${missing[*]}" >&2
      exit 1
    fi
  fi
fi

pnpm install --frozen-lockfile
node packages/app/node_modules/electron/install.js
pnpm kernels:build
[ "$(uname -s)-$(uname -m)" != Linux-x86_64 ] || bash ci/gdal.sh install
say "ready"
python3 -c 'import sys, venv; sys.exit(sys.version_info[:2] != (3, 13))' 2>/dev/null ||
  say "packs/make.sh alone also needs python3 to be Python 3.13 with venv, which is not here"
say "in each new shell: source $tools/env.sh"
