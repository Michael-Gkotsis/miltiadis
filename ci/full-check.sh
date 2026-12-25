#!/usr/bin/env bash
# ci/full-check.sh: every check and build that a merge needs, on this machine (ADR-0043). `pnpm check:full`.
#
# The repository has no hosted CI: what this script does not run, nothing runs. It stops at the first
# failure and ends with a summary of the parts it ran, each with its seconds.
#
# Usage:
#   bash ci/full-check.sh              every part, in the order below
#   bash ci/full-check.sh <part>...    only these, still in the order below (each takes under 10 minutes
#                                      on 4 cores, except perhaps offline-build)
#
# Parts:
#   install        the locked install and the Electron binary
#   check          pnpm check
#   package        the release flavour and the end-to-end flavour; fuses; smoke starts;
#                  the Debian package installed, started and removed again (root)
#   journeys       every journey by mouse and by touch on the end-to-end flavour, and their total time
#   canaries       the platform canaries that Electron runs (ADR-0041)
#   offline        canary S-18 on the release folder, with the start in a network namespace (root)
#   second-node    the known answers on the second Node major
#   mutation       mutation testing of domain
#   ratio          the benchmarks against the base of the branch, and the gate (the ci-ratio budgets)
#   supply-chain   the online supply-chain checks and the cargo advisories
#   offline-build  install, build and package with the network off (root)
#   windows        the Windows build and its installer, made on this machine; fuses
#
# MILTIADIS_PORTABLE=1 also makes the forms that need no installing, the AppImage and the portable zip, and
# checks the AppImage as the Debian package is. They are made only when the owner asks (24 December 2026).
#
# MILTIADIS_JOURNEYS=mouse leaves the touch run out: `ci/installers.sh` sets it for a build that the owner
# tries, which the touch run does not hold up (25 December 2026). A merge into `main` has both.
#
# Needs: Linux, the pinned tools on PATH (`bash ci/setup.sh`), the packages of ci/apt-packages.txt,
# `origin/main` fetched, and the network for install, supply-chain, ratio, second-node and offline-build.
# journeys and offline take the application that the `package` part made from the same commit.
#
# It refuses a tree with changes: packaging records the commit, and the canaries rewrite a tracked
# report, which the script puts back. A copy of each record and the journeys' reports and hardware
# profiles are left in test-results/full-check/.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"
all=(install check package journeys canaries offline second-node mutation ratio supply-chain offline-build windows)
keep="$root/test-results/full-check"
report=docs/spikes/M0-spike-report.linux.json
# The launchers add software GL and Playwright refuses `test.only` when this is set.
export CI=true
# The journeys drive the application that `package` made, never another one.
unset MILTIADIS_E2E_APP

fail() { echo "full-check: $*" >&2; exit 1; }
usage() { echo "usage: bash ci/full-check.sh [part...]; parts: ${all[*]}" >&2; exit 2; }

for arg in "$@"; do
  [[ " ${all[*]} " == *" $arg "* ]] || usage
done
selected=()
for part in "${all[@]}"; do
  if [ $# -eq 0 ] || [[ " $* " == *" $part "* ]]; then selected+=("$part"); fi
done

[ "$(uname -s)" = Linux ] || fail "runs on Linux only"
if [[ " ${selected[*]} " == *" offline "* || " ${selected[*]} " == *" offline-build "* ]]; then
  [ "$(id -u)" = 0 ] || fail "offline and offline-build need root (a network namespace)"
fi
changes="$(git status --porcelain)"
[ -z "$changes" ] || fail "the tree is not clean; commit or remove these first:
$changes"
commit="$(git rev-parse HEAD)"

# From here on the tree was clean, so putting the report back cannot lose anyone's change.
restore_report() {
  # `return 0`, not `return`: in a trap a bare `return` passes on the status that ran the trap.
  git diff --quiet -- "$report" && return 0
  mkdir -p "$keep"
  cp "$report" "$keep/spike-report-$1.json"
  git checkout --quiet -- "$report"
}

lines=()
current=''
started=0
base_tree=''
finish() {
  local status=$?
  restore_report "${current:-end}"
  if [ -n "$base_tree" ]; then
    git worktree remove --force "$base_tree/base" 2>/dev/null || true
    rm -rf "$base_tree"
  fi
  printf '\n--- full check of %s\n' "${commit:0:7}"
  [ ${#lines[@]} -eq 0 ] || printf '%s\n' "${lines[@]}"
  [ -z "$current" ] || printf 'FAIL %5s s  %s\n' $((SECONDS - started)) "$current"
  if [ "$status" = 0 ]; then
    echo "full-check: ok (${#selected[@]} of ${#all[@]} parts)"
  else
    echo "full-check: FAILED${current:+ at $current}" >&2
  fi
}
trap finish EXIT

portable=()
[ "${MILTIADIS_PORTABLE:-}" != 1 ] || portable=(--portable)

# The artefacts on disk must be those of this commit, or a later part would pass on an old build.
packaged() {
  [ "$(cat "$keep/packaged-commit" 2>/dev/null)" = "$commit" ] ||
    fail "no package of this commit; run the part 'package' first"
}

part_install() {
  pnpm install --frozen-lockfile
  node packages/app/node_modules/electron/install.js
}

part_check() {
  pnpm check
}

# As a person installs it: apt settles the needed libraries, and `remove` must leave nothing behind.
smoke_installed() {
  local status=0
  [ "$(id -u)" = 0 ] || fail "installing the Debian package needs root"
  [ ! -e /opt/Miltiadis ] || fail "/opt/Miltiadis is there already; remove that installation first"
  apt-get install --yes --no-install-recommends "$PWD/$1" || status=$?
  [ "$status" != 0 ] || pnpm tools release:smoke /opt/Miltiadis || status=$?
  apt-get remove --yes miltiadis || status=$?
  [ ! -e /opt/Miltiadis ] || fail "removing the Debian package left /opt/Miltiadis"
  return "$status"
}

part_package() {
  local out=packages/app/out/package
  rm -f "$keep/packaged-commit"
  pnpm package --installer ${portable[@]+"${portable[@]}"}
  pnpm package:e2e
  pnpm tools release:check-fuses "$out/release/linux-unpacked" --e2e "$out/e2e/linux-unpacked"
  pnpm tools release:smoke "$out/release/linux-unpacked"
  if [ ${#portable[@]} -gt 0 ]; then
    pnpm tools release:check-fuses "$out"/release/Miltiadis-*-linux-x64.AppImage
    pnpm tools release:smoke "$out"/release/Miltiadis-*-linux-x64.AppImage
  fi
  smoke_installed "$out"/release/miltiadis-amd64-*.deb
  mkdir -p "$keep"
  echo "$commit" > "$keep/packaged-commit"
}

part_journeys() {
  local mouse="$keep/journeys-mouse.json" touch="$keep/journeys-touch.json" profile
  packaged
  # The quick probe of the diagnostics journey: the cloud-VM value of the derating factor (M0 plan 4.9).
  profile="$keep/hardware-profile-${commit:0:7}-$(date -u +%Y%m%dT%H%M%SZ).json"
  MILTIADIS_PROBE_OUT="$profile" PLAYWRIGHT_JSON_OUTPUT_FILE="$mouse" \
    pnpm test:e2e --project=mouse --reporter=list,json
  if [ "${MILTIADIS_JOURNEYS:-}" = mouse ]; then
    echo "journeys: by mouse only; the touch run was left out"
    pnpm tools test-budget --journeys "$mouse"
    return
  fi
  PLAYWRIGHT_JSON_OUTPUT_FILE="$touch" pnpm test:e2e --project=touch --reporter=list,json
  pnpm tools test-budget --journeys "$mouse" "$touch"
}

part_canaries() {
  pnpm test:spikes
  restore_report canaries
}

part_offline() {
  packaged
  pnpm spike S-18
  restore_report offline
}

part_second_node() {
  pnpm kernels:build --check
  bash ci/second-node.sh
}

part_mutation() {
  pnpm kernels:build --check
  pnpm tools mutation
}

# The base is what a merge would have as its first parent; on main itself it is that parent.
part_ratio() {
  local base
  base="$(git merge-base HEAD origin/main)" || fail "no merge base with origin/main; run 'git fetch origin main'"
  [ "$base" != "$commit" ] || base="$(git rev-parse HEAD^1)"
  pnpm kernels:build --check
  pnpm build
  base_tree="$(mktemp -d)"
  git worktree add --quiet --detach "$base_tree/base" "$base"
  # Each half of a pair is run by its own checkout's code. A base without benchmarks is not compared.
  (
    cd "$base_tree/base"
    if [ -f packages/tools/src/bench/harness.ts ]; then
      pnpm install --frozen-lockfile
      pnpm kernels:build
    fi
  )
  pnpm bench --ratio "$base_tree/base"
  pnpm bench:gate
}

part_supply_chain() {
  # --require-online: a blocked network must not look like a clean run.
  pnpm tools supply-chain --require-online
  bash ci/cargo-tools.sh advisories
}

part_offline_build() {
  bash ci/offline-build.sh
}

part_windows() {
  pnpm package --installer ${portable[@]+"${portable[@]}"} --system windows
  pnpm tools release:check-fuses packages/app/out/package/release-win32/win-unpacked
}

for part in "${selected[@]}"; do
  printf '\n=== %s\n' "$part"
  current="$part"
  started=$SECONDS
  # Called bare, so that `set -e` stays on inside the part.
  "part_${part//-/_}"
  lines+=("$(printf 'ok   %5s s  %s' $((SECONDS - started)) "$part")")
  current=''
done

changes="$(git status --porcelain)"
[ -z "$changes" ] || fail "the run left changes in the tree:
$changes"
