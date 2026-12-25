#!/usr/bin/env bash
# ci/installers.sh: what people install, in one command: built, checked, zipped, handed over.
#
# Usage:
#   bash ci/installers.sh --to <folder> [--name <name>] [--with <file>]... [--portable] [--built]
#
#   --to <folder>   the folder that gets the files; the installers in it are replaced
#   --name <name>   the name of a build to be tried, such as "Test 5": the application shows it in its
#                   corner instead of its version, and the files are called by it, so that an older download
#                   cannot be taken for it
#   --with <file>   a file to hand over beside them, such as the demo script of the milestone
#   --portable      also the forms that need no installing: the AppImage and the portable zip. Only when the
#                   owner asks for them (24 December 2026)
#   --built         the parts below passed on this commit already: only hand over
#
# It runs the parts `windows package journeys offline` of ci/full-check.sh, which build the
# Debian package and the Windows installer, start the Linux one and play every journey: by mouse and by
# touch, with --name by mouse only (the owner, 25 December 2026).
# Then it puts into the folder:
#   miltiadis-amd64-<version>.deb
#   Miltiadis-Setup-<version>-x64.zip        the Windows installer; a bare .exe is often not let through
#   Miltiadis-<version>-linux-x64.AppImage and Miltiadis-<version>-win-x64-portable.zip, with --portable
#   geos-<version>.tar.bz2                   the source of GEOS, which goes with every copy (LGPL-2.1)
#   With --name "Test 5": miltiadis-linux-test-5.deb, and Miltiadis-windows-test-5.zip with
#   Miltiadis-Setup-test-5.exe in it
#   commit.txt                               the commit they were built from
#   SHA256SUMS.txt                           their checksums; check with `sha256sum -c SHA256SUMS.txt`
# and reads each file back. It needs root: the Debian package is installed, started and removed again on
# this machine, and the offline part starts the application in a network namespace. The commit is also read from
# inside both applications. The Windows files are not started: nothing here can (ADR-0043).
#
# It refuses a tree with changes and a commit that is not pushed, so the files can be built again. It is
# not the check before a merge: that is `pnpm check:full`, every part.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
fail() { echo "installers: $*" >&2; exit 1; }
say() { echo "installers: $*"; }

to=''
name=''
built=0
portable=0
with=()
while [ $# -gt 0 ]; do
  case "$1" in
    --to) to="$(realpath -m "${2:?--to needs a folder}")"; shift 2 ;;
    --with)
      [ -f "${2:-}" ] || fail "--with needs a file, not '${2:-}'"
      case "${2##*/}" in
        commit.txt | SHA256SUMS.txt | geos-* | [Mm]iltiadis[-_]*) fail "--with: ${2##*/} is a name of the script's own files" ;;
      esac
      with+=("$(realpath "$2")")
      shift 2
      ;;
    --name)
      [[ "${2:-}" =~ ^[A-Za-z0-9]([A-Za-z0-9\ .-]{0,14}[A-Za-z0-9])?$ ]] || fail "--name needs a short name, such as 'Test 5'"
      name="$2"
      shift 2
      ;;
    --built) built=1; shift ;;
    --portable) portable=1; shift ;;
    *) fail "usage: bash ci/installers.sh --to <folder> [--name <name>] [--with <file>]... [--portable] [--built]" ;;
  esac
done
[ -n "$to" ] || fail "name the folder with --to"
twice="$(for file in "${with[@]}"; do basename "$file"; done | sort | uniq -d)"
[ -z "$twice" ] || fail "two --with files have the name $twice"
mkdir -p "$to" && [ -w "$to" ] || fail "cannot write into $to"
cd "$root"

commit="$(git rev-parse HEAD)"
[ -z "$(git status --porcelain)" ] || fail "the tree is not clean; commit first"
[ -n "$(git branch --remotes --contains "$commit")" ] || fail "commit ${commit:0:7} is not pushed"

# Says which commit passed. It is written only at the end of a run, so a failed one leaves none.
passed="$root/test-results/full-check/installers-commit"
if [ "$built" = 0 ]; then
  rm -f "${passed:?}"
  # The first Windows build on a machine downloads Electron's Windows runtime. A cut connection ends the
  # whole Node process, so each try is a process of its own.
  for try in 1 2 3; do
    node --input-type=module - <<'JS' && break
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const { windowsRuntime } = await import(pathToFileURL(resolve('packages/tools/src/release/cross-windows.ts')).href);
const { version } = JSON.parse(readFileSync('packages/app/node_modules/electron/package.json', 'utf8'));
await windowsRuntime(resolve('packages/app'), version);
JS
    [ "$try" != 3 ] || fail "Electron's Windows runtime could not be downloaded"
    say "the download was cut; trying again"
  done
  # The Windows files first: they take the least time and need the most from the network.
  export MILTIADIS_PORTABLE="$portable"
  # `electron.vite.config.mjs` writes it into the application.
  export MILTIADIS_BUILD_NAME="$name"
  if [ -n "$name" ]; then export MILTIADIS_JOURNEYS=mouse; fi
  CI=true bash ci/full-check.sh windows
  CI=true bash ci/full-check.sh package journeys offline
  [ "$(git rev-parse HEAD)" = "$commit" ] || fail "the checkout moved during the build"
  echo "$commit $name" > "$passed"
fi
[ "$(cat "$passed" 2>/dev/null)" = "$commit $name" ] || fail "commit ${commit:0:7} has not passed as '$name'; run without --built"

stage="$(mktemp -d)"
trap 'rm -rf "${stage:?}"' EXIT
one() { # the only file that matches, or stop
  [ $# = 1 ] && [ -f "$1" ] || fail "expected one file, found: $*"
  echo "$1"
}
linux=packages/app/out/package/release
windows=packages/app/out/package/release-win32
# A later `pnpm package` replaces these files, so each application is asked which commit it is of.
node --input-type=module - "$commit" "$linux/linux-unpacked" "$windows/win-unpacked" <<'JS'
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const { packagedManifest } = await import(pathToFileURL(resolve('packages/tools/src/release/check-fuses.ts')).href);
const [commit, ...folders] = process.argv.slice(2);
for (const folder of folders) {
  const found = packagedManifest(resolve(folder)).commit;
  if (found !== commit) {
    console.error(`installers: ${folder} was built from ${found}, not from ${commit}`);
    process.exitCode = 1;
  }
}
JS
deb="$(one "$linux"/miltiadis-amd64-*.deb)"
setup="$(one "$windows"/Miltiadis-Setup-*-x64.exe)"
deb_name="$(basename "$deb")"
setup_name="$(basename "$setup" .exe)"
zip_name="$setup_name"
if [ -n "$name" ]; then
  slug="$(tr 'A-Z ' 'a-z-' <<< "$name")"
  deb_name="miltiadis-linux-$slug.deb"
  setup_name="Miltiadis-Setup-$slug"
  zip_name="Miltiadis-windows-$slug"
fi
cp "$deb" "$stage/$deb_name"
if [ "$portable" = 1 ]; then
  appimage="$(one "$linux"/Miltiadis-*-linux-x64.AppImage)"
  zip="$(one "$windows"/Miltiadis-*-win-x64-portable.zip)"
  cp "$appimage" "$zip" "$stage/"
fi
named="$(mktemp -d)"
trap 'rm -rf "${stage:?}" "${named:?}"' EXIT
cp "$setup" "$named/$setup_name.exe"
python3 -I -m zipfile -c "$stage/$zip_name.zip" "$named/$setup_name.exe"
# The GEOS in both applications was built from this file; its licence asks that its source goes with them.
read -r sum _ url < <(grep ' geos ' ci/gdal-app/sources.lock)
source_file="${MILTIADIS_TOOLS:-$HOME/.local/share/miltiadis-tools}/gdal-app/downloads/$sum"
echo "$sum  $source_file" | sha256sum --check --status || fail "no source of GEOS in $source_file"
cp "$source_file" "$stage/${url##*/}"
[ ${#with[@]} -eq 0 ] || cp "${with[@]}" "$stage/"
echo "${commit:0:7}" > "$stage/commit.txt"
(cd "$stage" && sha256sum -- * > "$stage.sums" && mv "$stage.sums" SHA256SUMS.txt)

# Only our own older files go: another version must not stand beside the new one.
rm -f "${to:?}"/Miltiadis-*.AppImage "${to:?}"/miltiadis-{amd64,linux}-*.deb "${to:?}"/Miltiadis-*.zip "${to:?}"/Miltiadis-Setup-*.exe "${to:?}"/geos-*.tar.bz2
cp "$stage"/* "$to/"
# The folder may be a network mount that shows a write late.
for wait in 0 10 20; do
  sleep "$wait"
  (cd "$to" && sha256sum --quiet -c SHA256SUMS.txt) && break
  [ "$wait" != 20 ] || fail "the files in $to are not those that were built"
done
say "ok: commit ${commit:0:7} in $to"
ls -l "$to"
