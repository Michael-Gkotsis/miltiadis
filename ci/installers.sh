#!/usr/bin/env bash
# ci/installers.sh: what people install, in one command: built, checked, zipped, handed over.
#
# Usage:
#   bash ci/installers.sh --to <folder> [--with <file>]... [--built]
#
#   --to <folder>   the folder that gets the files; those of the last run are replaced
#   --with <file>   a file to hand over beside them, such as the demo script of the milestone
#   --built         the parts below passed on this commit already: only hand over
#
# It runs the parts `package journeys offline windows` of ci/full-check.sh, which build the AppImage, the
# Debian package, the Windows installer and the portable zip, start the Linux ones and play every journey.
# Then it puts into the folder:
#   Miltiadis-<version>-linux-x64.AppImage   miltiadis-amd64-<version>.deb
#   Miltiadis-Setup-<version>-x64.zip        the Windows installer; a bare .exe is often not let through
#   Miltiadis-<version>-win-x64-portable.zip
#   commit.txt                               the commit they were built from
#   SHA256SUMS.txt                           their checksums; check with `sha256sum -c SHA256SUMS.txt`
# and reads each file back. The Windows files are not started: nothing here can (ADR-0043).
#
# It refuses a tree with changes and a commit that is not pushed, so the files can be built again. It is
# not the check before a merge: that is `pnpm check:full`, every part.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
fail() { echo "installers: $*" >&2; exit 1; }
say() { echo "installers: $*"; }

to=''
built=0
with=()
while [ $# -gt 0 ]; do
  case "$1" in
    --to) to="$(realpath -m "${2:?--to needs a folder}")"; shift 2 ;;
    --with) with+=("$(realpath -e "${2:?--with needs a file}")"); shift 2 ;;
    --built) built=1; shift ;;
    *) fail "usage: bash ci/installers.sh --to <folder> [--with <file>]... [--built]" ;;
  esac
done
[ -n "$to" ] || fail "name the folder with --to"
cd "$root"

commit="$(git rev-parse HEAD)"
[ -z "$(git status --porcelain)" ] || fail "the tree is not clean; commit first"
[ -n "$(git branch --remotes --contains "$commit")" ] || fail "commit ${commit:0:7} is not pushed"

windows_commit="$root/test-results/full-check/windows-commit"
if [ "$built" = 0 ]; then
  CI=true bash ci/full-check.sh package journeys offline windows
  mkdir -p "$(dirname "$windows_commit")"
  echo "$commit" > "$windows_commit"
fi
[ "$(git rev-parse HEAD)" = "$commit" ] || fail "the checkout moved during the build"
for record in "$root/test-results/full-check/packaged-commit" "$windows_commit"; do
  [ "$(cat "$record" 2>/dev/null)" = "$commit" ] || fail "the files are not of commit ${commit:0:7}; run without --built"
done

stage="$(mktemp -d)"
trap 'rm -rf "${stage:?}"' EXIT
one() { # the only file that matches, or stop
  [ $# = 1 ] && [ -f "$1" ] || fail "expected one file, found: $*"
  echo "$1"
}
linux=packages/app/out/package/release
windows=packages/app/out/package/release-win32
appimage="$(one "$linux"/Miltiadis-*-linux-x64.AppImage)"
deb="$(one "$linux"/miltiadis-amd64-*.deb)"
portable="$(one "$windows"/Miltiadis-*-win-x64-portable.zip)"
setup="$(one "$windows"/Miltiadis-Setup-*-x64.exe)"
cp "$appimage" "$deb" "$portable" "$stage/"
python3 -I -m zipfile -c "$stage/$(basename "$setup" .exe).zip" "$setup"
[ ${#with[@]} -eq 0 ] || cp "${with[@]}" "$stage/"
echo "${commit:0:7}" > "$stage/commit.txt"
(cd "$stage" && sha256sum -- * > "$stage.sums" && mv "$stage.sums" SHA256SUMS.txt)

mkdir -p "$to"
# Only our own older files go: another version must not stand beside the new one.
rm -f "${to:?}"/Miltiadis-*.AppImage "${to:?}"/miltiadis-amd64-*.deb "${to:?}"/Miltiadis-*.zip "${to:?}"/Miltiadis-Setup-*.exe
cp "$stage"/* "$to/"
# The folder may be a network mount that shows a write late.
for wait in 0 10 20; do
  sleep "$wait"
  (cd "$to" && sha256sum --quiet -c SHA256SUMS.txt) && break
  [ "$wait" != 20 ] || fail "the files in $to are not those that were built"
done
say "ok: commit ${commit:0:7} in $to"
ls -l "$to"
