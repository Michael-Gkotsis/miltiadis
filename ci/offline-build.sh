#!/usr/bin/env bash
# ci/offline-build.sh: proves that the application builds and packages with no network (M0 plan 11.5;
# STD-DEP-02). The `offline build` job of main, nightly and the milestone branches runs it (.github/workflows/_offline-build.yml).
#
# Two phases on two clean clones of the current commit, in a temporary folder that is removed at the end:
#   with the network     `pnpm fetch --frozen-lockfile` into a store of its own; then one install and one
#                        `pnpm package --installer`, which put the Electron binary and electron-builder's
#                        AppImage tools into caches of their own;
#   without the network  in a new network namespace (`unshare --net`): a control that shows the network is
#                        off, then `pnpm install --offline --frozen-lockfile`, `pnpm kernels:build`,
#                        `cargo build --locked --offline` and `pnpm package --installer` on the second
#                        clone, with only that store and those caches.
# Uncommitted changes are not in the clones: it is the commit that is proved.
#
# Needs root on Linux (CAP_SYS_ADMIN, for the namespace) and the pinned Node, pnpm and Rust on PATH
# (`bash ci/setup.sh` first; this script only checks them). No cache of an earlier run is used.
#
# Usage: bash ci/offline-build.sh
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# A public address that the control asks for; it must answer with the network and not without it.
control_url=https://registry.npmjs.org/

fail() { echo "offline-build: $*" >&2; exit 1; }
say() { echo "offline-build: $*"; }
reaches() { curl --silent --output /dev/null --max-time 20 "$control_url"; }

# The second phase, started by the first one inside the namespace.
if [ "${1:-}" = --without-network ]; then
  work="$2"
  cd "$work/offline"
  others="$(tail -n +3 /proc/net/dev | cut -d: -f1 | tr -d ' ' | grep -vx lo || true)"
  [ -z "$others" ] || fail "the namespace has an interface besides lo: $others"
  if reaches; then fail "control: $control_url still answers; the network is not off"; fi
  say "control: only a loopback interface, and $control_url does not answer"
  pnpm install --offline --frozen-lockfile --store-dir "$work/store"
  # Electron 45 takes its binary on first use: from the cache here, checked against the list in the package.
  node packages/app/node_modules/electron/install.js
  pnpm kernels:build
  cargo build --locked --offline
  pnpm package --installer
  installer="$(ls packages/app/out/package/release/Miltiadis-*.AppImage)"
  say "ok: installed, built and packaged without a network: ${installer##*/}"
  exit 0
fi

[ $# -eq 0 ] || fail "usage: bash ci/offline-build.sh"
[ "$(uname -s)" = Linux ] || fail "runs on Linux only (it needs a network namespace)"
[ "$(id -u)" = 0 ] || fail "needs root (CAP_SYS_ADMIN) for 'unshare --net'"
unshare --net true || fail "'unshare --net' is not allowed here (a container needs --cap-add=SYS_ADMIN)"
bash "$root/ci/setup.sh" --check

work="$(mktemp -d "${TMPDIR:-/tmp}/miltiadis-offline-XXXXXX")"
trap 'rm -rf "$work"' EXIT
# Everything that the second phase may read from the first: the store and these caches.
export XDG_CACHE_HOME="$work/cache"
export electron_config_cache="$work/electron"
export ELECTRON_BUILDER_CACHE="$work/electron-builder"

commit="$(git -C "$root" rev-parse HEAD)"
for clone in online offline; do
  git clone --quiet --no-local "$root" "$work/$clone"
  git -C "$work/$clone" checkout --quiet --detach "$commit"
done
say "two clean clones of $commit"

reaches || fail "control: $control_url does not answer with the network on, so its silence would prove nothing"
(
  cd "$work/online"
  pnpm fetch --frozen-lockfile --store-dir "$work/store"
  pnpm install --offline --frozen-lockfile --store-dir "$work/store"
  node packages/app/node_modules/electron/install.js
  pnpm package --installer
)
rm -rf "$work/online"
say "store and caches filled; now without a network"

unshare --net -- bash "$root/ci/offline-build.sh" --without-network "$work"
