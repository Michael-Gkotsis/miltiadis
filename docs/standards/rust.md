# Rust standard

The rules for the Rust kernels in `crates/`, from `docs/plans/M00-foundations.md` sections 2.3 and 9.1, `docs/plans/research/R4-rust-wasm-gpu-improvements.md` (WASM-04, -13, -21, -23, -40) and `.claude/rules/rust-kernels.md`. The kernels give the same bytes as the TypeScript reference on every system; that parity is the contract.

## Crates

| Crate | Kind | Rule |
|---|---|---|
| `tk-core`, `sk-core` | `#![no_std]` libraries | No dependencies, no allocator, no statics, `#![deny(unsafe_code)]` |
| `kernels-wasm` | `cdylib` for `wasm32-unknown-unknown` | The only crate with exports; `unsafe` only in `src/mem.rs` and `src/exports.rs` |
| `kernels-check` | Native tests | Third-party crates only as dev-dependencies, vendored in `vendor/cargo` |

A new crate, a version change or a toolchain change is the owner's decision. Every cargo command runs with `--locked --offline`. The toolchain is pinned in `rust-toolchain.toml`.

## Code

- Integer-only on every recorded path. No `f32`/`f64` results enter a digest. `mul_add` is banned (fused rounding differs from the TypeScript reference) and so is relaxed SIMD.
- No `HashMap` or `HashSet` (their order is not stable); use sorted arrays or `BTreeMap`. No thread-locals and no `static mut`.
- Overflow traps in every profile. Write `wrapping_add` and the like where wrap is meant (SHA-256 is defined modulo 2^32), and say so in a `DETERMINISM:` comment.
- Sort keys are total and end in a stable id: only `sort_unstable` exists without an allocator, and it orders equal keys differently from the stable TypeScript sort. One parity case has deliberate ties.
- Every `unsafe` block has a `// SAFETY:` line that says why it is sound. Offsets that come from the host are untrusted: check the range and the alignment before any read. Enforced by `clippy::undocumented_unsafe_blocks`.
- A kernel change touches the Rust kernel, the TypeScript reference and a known-answer vector in the same commit.

## Documentation and comments

- `missing_docs` is denied for every crate (`[workspace.lints.rust]`): every public item has a `///` summary. A crate root has a `//!` header that says what the crate owns, what it does not and where it runs, as in the TypeScript module header; no tool checks the wording.
- A `unsafe fn` has a `# Safety` section. Units and layouts go in `UNITS:` comments.
- Comment tags are the same as in TypeScript (`docs/standards/comments.md`): `SAFETY:`, `INVARIANT:`, `DETERMINISM:`, `PERF:` with `Bench: <budget id>`, `THREAD:`, `UNITS:`. An unknown tag, a bare `TODO`, `FIXME` and `XXX` fail `pnpm tools docs:check`, which scans `//`, `///`, `//!` and block comments in `crates/**.rs`.
- Decision links are `// ADR-nnnn`; a link to a record that does not exist fails the same check.

## Checks

`pnpm kernels:build` builds `kernels-wasm` for `wasm32-unknown-unknown` with the flags in `.cargo/config.toml` (`+simd128,+atomics`, one shared imported memory of any size up to 4 GiB, `__stack_pointer` and `__heap_base` exported, a 64 KiB default stack) and fails unless the module matches `crates/kernels-wasm/abi.json`: imports exactly `env.memory`, shared; exports and their types; only allowed instructions and features (no relaxed SIMD); size; `abi_version()`; and unless `layout_hash()` is that of the memory layout. The layout is generated for both languages by `pnpm tools layout:gen`. It then builds `decoders/` (ADR-0095), a workspace of its own to which the bans of this page do not apply, with flags of its own, and with `--check` holds its format and lints. `cargo fmt --all --check`, `cargo clippy --workspace --all-targets --locked --offline -- -D warnings`, the same for `kernels-wasm` on `wasm32-unknown-unknown`, and `cargo test --workspace --locked --offline` run in `pnpm check`. `clippy.toml` holds the banned types, methods and macros. `rustfmt.toml` sets the width and the edition. `deny.toml` (cargo-deny 0.22.3) bans `libm`, every allocator crate and `wasm-bindgen`, holds the licence allow-list and limits sources to crates.io through `vendor/cargo`; `pnpm check` runs `cargo deny --frozen check bans licenses sources` on Linux, and `pnpm check:full` checks advisories with the network on. The tool is built from `ci/tools/` by `ci/cargo-tools.sh`.
