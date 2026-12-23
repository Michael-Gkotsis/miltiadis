# crates (the Rust kernels): instructions for coding agents

The Rust kernels of terrain and simulation, built as one WebAssembly module, with their native tests.
Runs in: `tk-core`, `sk-core` and `kernels-wasm` run in the kernel module (wasm32-unknown-unknown) inside Web Workers, Node worker threads and the utility process; `kernels-check` runs natively.

## Commands (run from the repository root)
- Tests: `cargo test --workspace --locked --offline`.
- Lint and format: `cargo clippy --workspace --all-targets --locked --offline -- -D warnings`, `cargo fmt --all --check`.
- Module build: `pnpm kernels:build` (cargo build for wasm32, the module checks against `kernels-wasm/abi.json`, the generated `abi.generated.ts`, the copy into `packages/terrain/dist/kernels/`).
- Everything a pull request needs: `pnpm check`.

## Boundaries
- Kernel crates have no dependencies; `kernels-check` has dev-dependencies only, vendored. `unsafe` only in `crates/kernels-wasm/src/mem.rs` and `exports.rs`. No allocator, no statics.
- Files that start with `GENERATED:` are not edited by hand; the header names the generator.

## Done means
- `pnpm check` is green; new behaviour has a test at the lowest level that can show it.
- Comments, the module header, this package's `README.md` and this file are still true after the change.
- Rust standard: `docs/standards/rust.md`. Every cargo command runs with `--locked --offline`.

## Ask the owner first
- A new crate or a version change; a toolchain change.
