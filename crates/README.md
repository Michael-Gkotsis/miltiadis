# crates
The Rust kernels of terrain and simulation, built as one WebAssembly module, with their native tests.

## Runs in
`tk-core`, `sk-core` and `kernels-wasm` run in the kernel module (wasm32-unknown-unknown) inside Web Workers, Node worker threads and the utility process; `kernels-check` runs natively.

## Public interface
- `tk-core`: `checksum_u16` (the self-test kernel).
- `sk-core`: `sha256::compress`.
- `kernels-wasm`: the exports listed in `abi.json` (ABI version 1); the only crate with `unsafe`. Built by `pnpm kernels:build`, which fails when the module's imports, exports, features, size, ABI version or layout hash differ from `abi.json`.
- `kernels-check`: native tests and known-answer vectors.

## Depends on / must not import
- Kernel crates have no third-party dependencies; `kernels-check` has dev-dependencies only, vendored in `vendor/cargo`. Proved by `crates/kernels-check/tests/workspace.rs`.
- `unsafe` only in `kernels-wasm/src/mem.rs` and `exports.rs`.

## Invariants
- Byte-for-byte parity with the TypeScript reference: the vectors in `kernels-check/vectors/` are read by Rust and TypeScript tests.
- No allocator, no statics, no `HashMap` or `HashSet`, no `mul_add`: `cargo clippy -- -D warnings` with `clippy.toml`.
- Every `unsafe` block has a `// SAFETY:` line: `clippy::undocumented_unsafe_blocks`.

## Test
`cargo test --workspace --locked --offline`; the whole set is `pnpm check`.

## Decisions
- ADR-0003: the determinism rules; recorded paths are integer-only.
- ADR-0016: the crates are vendored and checked under the supply-chain rule.
- ADR-0027: Rust leaf kernels in one WebAssembly module, with TypeScript references and parity tests.
- ADR-0029: Rust comments (`///`, `//!`, tags and `// SAFETY:` lines).
- ADR-0031: the pinned Rust toolchain and the release-age rule.
