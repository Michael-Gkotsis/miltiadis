#!/usr/bin/env bash
# ci/cargo-tools.sh: build, check and run the cargo tools cargo-deny and cargo-about (M0 plan 11.4, 11.5).
#
# Each tool is built from its manifest and lockfile in ci/tools/<tool>/ (see the header of that
# Cargo.toml for why it is not `cargo install --locked`). The folder is copied outside the repository,
# where .cargo/config.toml does not replace crates.io with vendor/cargo, and built with
# `cargo build --release --locked` on the pinned toolchain; cargo checks each downloaded crate against
# the checksum in the lockfile. The binaries land in
#   $MILTIADIS_TOOLS/cargo-tools/<key>/bin      (default $HOME/.local/share/miltiadis-tools)
# where <key> hashes ci/tools/** and rust-toolchain.toml, so a changed lockfile or toolchain can never
# use a stale binary.
#
# Linux only. ring, which both tools need, ships prebuilt object files that it links on Windows only,
# and the windows_* import-library crates are linked on Windows only; on Linux every object is built
# from source. The supply-chain rule refuses prebuilt objects (docs/security/supply-chain.md, section 5),
# so the tools are built and run on Linux. Their checks read the whole dependency graph for every
# target, so one system gives the same answer for both.
#
# Usage:
#   bash ci/cargo-tools.sh install          build what is missing (ci/setup.sh calls it)
#   bash ci/cargo-tools.sh check            fail unless both binaries of the current key are present
#   bash ci/cargo-tools.sh run <tool> ...   run `cargo <tool> ...` from the repository root
#   bash ci/cargo-tools.sh advisories       networked: RustSec and yanked crates for the workspace, the
#                                           decoders and both tools' own lockfiles (ci/full-check.sh)
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
tools="${MILTIADIS_TOOLS:-$HOME/.local/share/miltiadis-tools}"
base="$tools/cargo-tools"
# tool, then the version its Cargo.toml pins
pins=("deny 0.22.3" "about 0.9.3")

fail() { echo "cargo-tools: $*" >&2; exit 1; }
say() { echo "cargo-tools: $*"; }

[ "$(uname -s)" = Linux ] || fail "cargo-deny and cargo-about are built and run on Linux only (see the header of ci/cargo-tools.sh)"

want_rust="$(sed -n 's/^channel *= *"\([^"]*\)".*/\1/p' "$root/rust-toolchain.toml" | head -n 1)"
[ -n "$want_rust" ] || fail "rust-toolchain.toml has no channel"

# The key: every file under ci/tools in a fixed order, with its path, and rust-toolchain.toml.
key="$(cd "$root" && { LC_ALL=C find ci/tools -type f | LC_ALL=C sort | while read -r f; do echo "$f"; cat "$f"; done; cat rust-toolchain.toml; } | sha256sum | cut -c1-16)"
bin="$base/$key/bin"

# The version a built binary reports ("cargo-deny 0.22.3" -> "0.22.3"), or nothing.
have_version() { [ -x "$bin/cargo-$1" ] && "$bin/cargo-$1" --version 2>/dev/null | awk '{ print $2 }' || true; }

# Copies ci/tools/<tool> to a fresh folder outside the repository and prints its path.
stage() {
  local dir="$tools/cargo-tools-build/$1"
  rm -rf "$dir"
  mkdir -p "$dir"
  cp -R "$root/ci/tools/cargo-$1/." "$dir/"
  echo "$dir"
}

install() {
  local pin tool version dir
  for pin in "${pins[@]}"; do
    tool="${pin% *}"; version="${pin#* }"
    [ "$(have_version "$tool")" = "$version" ] && continue
    say "building cargo-$tool $version from ci/tools/cargo-$tool (a few minutes the first time)"
    dir="$(stage "$tool")"
    (cd "$dir" && RUSTUP_TOOLCHAIN="$want_rust" CARGO_TARGET_DIR="$tools/cargo-tools-build/target" \
      cargo build --release --locked --quiet -p "cargo-$tool" --bin "cargo-$tool")
    mkdir -p "$bin"
    cp "$tools/cargo-tools-build/target/release/cargo-$tool" "$bin/cargo-$tool"
    [ "$(have_version "$tool")" = "$version" ] || fail "cargo-$tool reports '$(have_version "$tool")' after the build, wanted $version"
  done
}

check() {
  local pin tool version
  for pin in "${pins[@]}"; do
    tool="${pin% *}"; version="${pin#* }"
    [ "$(have_version "$tool")" = "$version" ] || fail "cargo-$tool $version is not built for the current ci/tools and toolchain ($bin); run 'bash ci/setup.sh'"
  done
}

case "${1:-}" in
  install) install; say "cargo-deny and cargo-about in $bin" ;;
  check) check; say "cargo-deny $(have_version deny), cargo-about $(have_version about)" ;;
  run)
    [ $# -ge 2 ] || fail "usage: bash ci/cargo-tools.sh run <deny|about> [args]"
    check
    shift
    cd "$root"
    PATH="$bin:$PATH" exec cargo "$@"
    ;;
  advisories)
    check
    say "workspace"
    # From a copy without .cargo/: with crates.io replaced by vendor/cargo, cargo-deny finds no index and
    # only warns that it could not look for yanked crates.
    dir="$(mktemp -d)"
    cp -r "$root/Cargo.toml" "$root/Cargo.lock" "$root/deny.toml" "$root/crates" "$dir/"
    (cd "$dir" && RUSTUP_TOOLCHAIN="$want_rust" PATH="$bin:$PATH" cargo deny --locked check advisories)
    rm -r "$dir"
    say "the decoders (decoders/)"
    dir="$(mktemp -d)"
    cp -r "$root/decoders/." "$dir/"
    (cd "$dir" && RUSTUP_TOOLCHAIN="$want_rust" PATH="$bin:$PATH" cargo deny --locked --config "$root/deny.toml" check advisories)
    rm -r "$dir"
    for pin in "${pins[@]}"; do
      tool="${pin% *}"
      say "the lockfile of cargo-$tool (ci/tools/cargo-$tool)"
      dir="$(stage "$tool")"
      (cd "$dir" && RUSTUP_TOOLCHAIN="$want_rust" PATH="$bin:$PATH" cargo deny --locked --config "$root/deny.toml" check advisories)
    done
    ;;
  *) fail "usage: bash ci/cargo-tools.sh install|check|advisories|run <tool> [args]" ;;
esac
