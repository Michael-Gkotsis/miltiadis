# decoders

JPEG 2000 tiles and LAZ laser points, decoded in a WebAssembly module with a memory of its own (ADR-0095).

- `src/tile.rs`: one tile of a picture; `src/points.rs`: points as a stream; `src/exports.rs`: what the host calls, and the only `unsafe`.
- Built by `pnpm kernels:build` into `packages/packs/dist/decoders/decoders.wasm`; with `--check` it also holds the format and Clippy. The host is `packages/packs/src/decoders.ts`.
- A workspace beside `crates/`, whose rules (no third-party crate, no allocator, integers only) are those of the kernels and do not hold here.
- A new crate or another version is an owner decision: `docs/security/supply-chain.md`, section 5.
