#!/usr/bin/env bash
# ci/setup.sh: one script that sets up CI jobs and agent environments (M0 plan 11.6).
#
# Runs under bash on both systems (Git Bash on Windows). It checks each pinned
# tool, installs what it can, prints the versions and exits non-zero on a
# mismatch. Running it twice changes nothing.
#
# The pins live in one place each:
#   Node   .node-version           (installed from nodejs.org, checked against ci/node-checksums.txt)
#   pnpm   package.json            ("packageManager": "pnpm@x.y.z", installed from the npm registry)
#   Rust   rust-toolchain.toml     (from M00-T10; rustup itself from ci/rustup-checksums.txt on Linux)
#   cargo-deny, cargo-about  ci/tools/<tool>/Cargo.toml and Cargo.lock (Linux only; ci/cargo-tools.sh)
#
# Usage:
#   bash ci/setup.sh            install what is missing, then check
#   bash ci/setup.sh --check    check only; install nothing, write nothing
#
# Node and pnpm are installed under $MILTIADIS_TOOLS (default $HOME/.local/share/miltiadis-tools),
# rustup and the Rust toolchain under rustup's own homes ($CARGO_HOME and $RUSTUP_HOME, default
# ~/.cargo and ~/.rustup); never into the repository. A script cannot change the PATH of the shell that
# started it, so the last lines print the export to run (and write $GITHUB_PATH
# when it is set).
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
tools="${MILTIADIS_TOOLS:-$HOME/.local/share/miltiadis-tools}"
check_only=0
case "${1:-}" in
  "") ;;
  --check) check_only=1 ;;
  *) echo "usage: bash ci/setup.sh [--check]" >&2; exit 2 ;;
esac

fail() { echo "setup: $*" >&2; exit 1; }
say() { echo "setup: $*"; }

# Pins ---------------------------------------------------------------------

want_node="$(tr -d ' \r\n' < "$root/.node-version")"
[ -n "$want_node" ] || fail ".node-version is empty"
want_pnpm="$(sed -n 's/.*"packageManager": *"pnpm@\([^"+]*\).*/\1/p' "$root/package.json" | head -n 1)"
[ -n "$want_pnpm" ] || fail 'package.json has no "packageManager": "pnpm@<version>"'

path_additions=()

# Node ---------------------------------------------------------------------

node_version() { command -v node >/dev/null 2>&1 && node --version | tr -d '\r' || true; }

install_node() {
  local os arch name url sum have dir
  os="$(uname -s)"; arch="$(uname -m)"
  case "$os-$arch" in
    Linux-x86_64) name="node-v$want_node-linux-x64.tar.xz" ;;
    Linux-aarch64) name="node-v$want_node-linux-arm64.tar.xz" ;;
    *) fail "Node $want_node is not installed and this script installs it on Linux only. Install Node $want_node (for example with actions/setup-node on Windows) and run it again." ;;
  esac
  dir="$tools/${name%.tar.xz}"
  if [ ! -x "$dir/bin/node" ]; then
    sum="$(awk -v n="$name" '$2 == n { print $1 }' "$root/ci/node-checksums.txt")"
    [ -n "$sum" ] || fail "ci/node-checksums.txt has no checksum for $name"
    url="https://nodejs.org/dist/v$want_node/$name"
    say "installing Node $want_node from $url"
    mkdir -p "$tools"
    local tmp; tmp="$(mktemp -d)"
    curl --fail --silent --show-error --location --output "$tmp/$name" "$url" || { rm -rf "$tmp"; fail "download of $url failed"; }
    have="$(sha256sum "$tmp/$name" | awk '{ print $1 }')"
    [ "$have" = "$sum" ] || { rm -rf "$tmp"; fail "checksum mismatch for $name: expected $sum, got $have"; }
    tar -xJf "$tmp/$name" -C "$tools"
    rm -rf "$tmp"
  fi
  path_additions+=("$dir/bin")
  export PATH="$dir/bin:$PATH"
}

if [ "$check_only" = 0 ] && [ "$(node_version)" != "v$want_node" ]; then
  # An earlier run may have installed it already: use it without downloading.
  for dir in "$tools"/node-v"$want_node"-linux-*; do
    if [ -x "$dir/bin/node" ]; then path_additions+=("$dir/bin"); export PATH="$dir/bin:$PATH"; break; fi
  done
fi
if [ "$(node_version)" != "v$want_node" ]; then
  [ "$check_only" = 0 ] || fail "Node is '$(node_version)', .node-version wants v$want_node; run 'bash ci/setup.sh' and follow its PATH line"
  install_node
fi
[ "$(node_version)" = "v$want_node" ] || fail "Node is '$(node_version)', .node-version wants v$want_node"

# pnpm ---------------------------------------------------------------------

pnpm_version() { command -v pnpm >/dev/null 2>&1 && (cd "$root" && pnpm --version 2>/dev/null) | tr -d '\r' | tail -n 1 || true; }

# npm puts the executables of a global install under <prefix>/bin on Linux and directly in
# <prefix> on Windows (pnpm and pnpm.cmd).
pnpm_dir="$tools/pnpm-$want_pnpm"
# Install scripts stay off, except on Windows: there pnpm's own install script (install.js) puts the
# native pnpm.exe in place, and without it `pnpm` fails when a program starts it through cmd.exe.
case "$(uname -s)" in
  MINGW* | MSYS* | CYGWIN*) pnpm_install_flags=() ;;
  *) pnpm_install_flags=(--ignore-scripts) ;;
esac
pnpm_bin_dir() { if [ -d "$pnpm_dir/bin" ]; then echo "$pnpm_dir/bin"; else echo "$pnpm_dir"; fi; }

if [ "$check_only" = 0 ] && [ "$(pnpm_version)" != "$want_pnpm" ]; then
  if [ -x "$pnpm_dir/bin/pnpm" ] || [ -x "$pnpm_dir/pnpm" ]; then
    path_additions+=("$(pnpm_bin_dir)"); export PATH="$(pnpm_bin_dir):$PATH"
  fi
fi
if [ "$(pnpm_version)" != "$want_pnpm" ]; then
  [ "$check_only" = 0 ] || fail "pnpm is '$(pnpm_version)', package.json wants $want_pnpm; run 'bash ci/setup.sh' and follow its PATH line"
  say "installing pnpm $want_pnpm from the npm registry"
  npm install --global --silent ${pnpm_install_flags[@]+"${pnpm_install_flags[@]}"} --prefix "$pnpm_dir" "pnpm@$want_pnpm"
  path_additions+=("$(pnpm_bin_dir)"); export PATH="$(pnpm_bin_dir):$PATH"
fi
[ "$(pnpm_version)" = "$want_pnpm" ] || fail "pnpm is '$(pnpm_version)', package.json wants $want_pnpm"

# Rust (from M00-T10, when rust-toolchain.toml exists) ---------------------
#
# rust-toolchain.toml names the channel, profile, components and targets; rustup installs exactly that
# (`rustup toolchain install` with no name reads the file) and never updates itself (--no-self-update).
# rustup itself: on Linux, where the CI container has none, the version pinned in
# ci/rustup-checksums.txt is installed and checked against that file; on Windows the runner image's
# rustup is used (a developer installs rustup by hand). RUSTUP_AUTO_INSTALL=0 keeps the checks from
# installing a missing toolchain behind the script's back (`rustc --version` and even `rustup --version`
# would otherwise install the toolchain the file names).
export RUSTUP_AUTO_INSTALL=0

rustup_version() { command -v rustup >/dev/null 2>&1 && rustup --version 2>/dev/null | awk 'NR == 1 { print $2 }' | tr -d '\r' || true; }
rust_active() { (cd "$root" && rustc --version 2>/dev/null | awk '{ print $2 }' | tr -d '\r') || true; }
# The quoted names of one array key of rust-toolchain.toml (components, targets), one per line.
toolchain_list() { sed -n "s/^$1 *= *\[\(.*\)\].*/\1/p" "$root/rust-toolchain.toml" | tr ',' '\n' | tr -d ' "\r' | sed '/^$/d'; }

# Empty when the pinned toolchain has every component and target of the file, else what is missing.
rust_missing() {
  local missing=() have c t
  [ "$(rust_active)" = "$want_rust" ] || { echo "toolchain $want_rust"; return; }
  have="$(cd "$root" && rustup component list --installed --toolchain "$want_rust" 2>/dev/null | tr -d '\r')"
  for c in $(toolchain_list components); do
    grep -q "^$c-" <<< "$have" || missing+=("component $c")
  done
  have="$(cd "$root" && rustup target list --installed --toolchain "$want_rust" 2>/dev/null | tr -d '\r')"
  for t in $(toolchain_list targets); do
    grep -qx "$t" <<< "$have" || missing+=("target $t")
  done
  echo "${missing[*]}"
}

install_rustup() {
  local target line sum rel url have tmp
  case "$(uname -s)-$(uname -m)" in
    Linux-x86_64) target=x86_64-unknown-linux-gnu ;;
    Linux-aarch64) target=aarch64-unknown-linux-gnu ;;
    *) fail "rustup is not installed and this script installs it on Linux only. Install rustup (https://rustup.rs) and run it again." ;;
  esac
  line="$(awk -v t="/$target/rustup-init" '!/^#/ && substr($2, length($2) - length(t) + 1) == t { print; exit }' "$root/ci/rustup-checksums.txt")"
  [ -n "$line" ] || fail "ci/rustup-checksums.txt has no rustup-init for $target"
  sum="${line%% *}"; rel="${line##* }"
  url="https://static.rust-lang.org/rustup/archive/$rel"
  say "installing rustup ${rel%%/*} from $url"
  tmp="$(mktemp -d)"
  curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 --output "$tmp/rustup-init" "$url" || { rm -rf "$tmp"; fail "download of $url failed"; }
  have="$(sha256sum "$tmp/rustup-init" | awk '{ print $1 }')"
  [ "$have" = "$sum" ] || { rm -rf "$tmp"; fail "checksum mismatch for $rel: expected $sum, got $have"; }
  chmod +x "$tmp/rustup-init"
  "$tmp/rustup-init" -y --quiet --no-modify-path --default-toolchain none --profile minimal >/dev/null
  rm -rf "$tmp"
  path_additions+=("$cargo_bin"); export PATH="$cargo_bin:$PATH"
  rustup set auto-self-update disable >/dev/null
}

if [ -f "$root/rust-toolchain.toml" ]; then
  want_rust="$(sed -n 's/^channel *= *"\([^"]*\)".*/\1/p' "$root/rust-toolchain.toml" | head -n 1)"
  [ -n "$want_rust" ] || fail "rust-toolchain.toml has no channel"
  cargo_bin="${CARGO_HOME:-$HOME/.cargo}/bin"
  if [ -z "$(rustup_version)" ] && [ -x "$cargo_bin/rustup" ]; then
    path_additions+=("$cargo_bin"); export PATH="$cargo_bin:$PATH"
  fi
  if [ -z "$(rustup_version)" ]; then
    [ "$check_only" = 0 ] || fail "rustup not found; run 'bash ci/setup.sh' and follow its PATH line"
    install_rustup
  fi
  # `rustup toolchain install` without a name reads rust-toolchain.toml from rustup 1.28.0 on.
  case "$(rustup_version)" in
    0.* | 1.[0-9].* | 1.1[0-9].* | 1.2[0-7].*) fail "rustup is $(rustup_version); 1.28.0 or later is needed to install from rust-toolchain.toml" ;;
  esac
  missing="$(rust_missing)"
  if [ -n "$missing" ]; then
    [ "$check_only" = 0 ] || fail "Rust: missing $missing (rust-toolchain.toml); run 'bash ci/setup.sh'"
    say "installing Rust $want_rust from rust-toolchain.toml (missing: $missing)"
    (cd "$root" && rustup toolchain install --no-self-update)
    missing="$(rust_missing)"
    [ -z "$missing" ] || fail "Rust: still missing $missing after rustup toolchain install"
  fi
  have_rust="$(rust_active)"
fi

# cargo-deny and cargo-about (M00-T10; Linux only) -------------------------
#
# Built from ci/tools/<tool>/ with the pinned toolchain by ci/cargo-tools.sh, which also says why they
# are not `cargo install --locked` and why only Linux builds them. The first build takes a few minutes;
# CI restores the result from its cache.

if [ -n "${want_rust:-}" ] && [ -d "$root/ci/tools" ]; then
  if [ "$(uname -s)" = Linux ]; then
    [ "$check_only" = 1 ] || bash "$root/ci/cargo-tools.sh" install
    cargo_tools="$(bash "$root/ci/cargo-tools.sh" check)" || exit 1
  else
    cargo_tools="cargo-tools: cargo-deny and cargo-about are built and run on Linux only (ci/cargo-tools.sh)"
  fi
fi

# Commit hook (runs commitlint, which M00-T02 added) ----------------------

hook="$root/.git/hooks/commit-msg"
if [ "$check_only" = 0 ] && [ -f "$root/commitlint.config.js" ] && [ -d "$root/.git/hooks" ]; then
  want_hook=$'#!/usr/bin/env bash\n# Installed by ci/setup.sh. Checks the commit message with commitlint.\nexec pnpm exec commitlint --edit "$1"\n'
  if ! printf '%s' "$want_hook" | cmp -s - "$hook"; then
    printf '%s' "$want_hook" > "$hook"
    chmod +x "$hook"
    say "installed the commit-msg hook"
  fi
fi

# Report -------------------------------------------------------------------

say "node $(node --version | tr -d '\r')"
say "pnpm $(pnpm_version)"
[ -z "${want_rust:-}" ] || say "rustc $have_rust (rustup $(rustup_version))"
[ -z "${cargo_tools:-}" ] || say "${cargo_tools#cargo-tools: }"

if [ "${#path_additions[@]}" -gt 0 ]; then
  joined="$(IFS=:; echo "${path_additions[*]}")"
  say "tools are outside your PATH; run: export PATH=\"$joined:\$PATH\""
  if [ -n "${GITHUB_PATH:-}" ]; then
    # GITHUB_PATH wants native paths: C:\... on Windows (Git Bash has cygpath), as they are elsewhere.
    for p in "${path_additions[@]}"; do
      if command -v cygpath >/dev/null 2>&1; then cygpath -w "$p" >> "$GITHUB_PATH"; else echo "$p" >> "$GITHUB_PATH"; fi
    done
  fi
fi
say "ok"
