---
status: accepted
date: 2026-12-11
decision-makers: Michael Gkotsis (owner)
source: shared decisions 2.2, 2.3 and 3.1 (plan; no DR or PA id)
---
# Target the CPU: Rust leaf kernels in one WebAssembly module over one shared memory; WebGPU optional and display-only

## Context and Problem Statement
The tool must meet its performance budgets on a 4 to 6 core, 8 GB machine with integrated graphics. ADR-0014 chose TypeScript first and WebAssembly only on evidence. After research (R4) the owner decided on 9 December 2026 to use Rust and WebAssembly from day one for the hot kernels where it helps, and to treat the GPU as an optional bonus. Which compute policy governs the first release?

## Decision Drivers
- Every budget must be met on the CPU alone.
- Results must agree byte for byte between the Rust kernel and a TypeScript reference.
- Kernels must run in Web Workers, Node worker threads and the utility process without native modules.
- The first release aims at the best achievable design, not a minimum (shared decisions 2.1).

## Considered Options
- TypeScript only, with WebAssembly later on evidence (ADR-0014 as accepted).
- Rust leaf kernels plus the per-tick visibility service in one WebAssembly module, with a raw interface over one shared memory.
- Whole `terrain` and `sim` cores in Rust.
- `wasm-bindgen` or `wasm-pack` glue.
- WebGPU compute for analysis.

## Decision Outcome
Chosen option: "Rust leaf kernels in one WebAssembly module with a raw interface over one shared memory", because it captures the measured gains (1.2 to 1.4 times on sight lines, viewsheds and route search; 2.4 to 3 times on per-cell layers), keeps every model and the orchestration in TypeScript, and keeps a TypeScript reference for every kernel.

This record supersedes the "TypeScript first" part of [ADR-0014](0014-typescript-workers-first-webassembly-on-evidence.md).

### Consequences
- The CPU is the target: every budget is met on the CPU alone, with the minimum graphics being working hardware WebGL2 (software WebGL is not available in current Chromium).
- A cargo workspace `crates/` sits beside the pnpm packages. Shipped kernel crates have no third-party dependency. No wasm-bindgen glue and no native Node modules. `unsafe` only in `crates/kernels-wasm/src/mem.rs` and `exports.rs`; no allocator, no statics.
- Each kernel has a TypeScript reference used for parity tests and as a fallback. The app checks the kernels against known answers at start-up and falls back to the TypeScript kernels if the check fails. A run records the kernel hash. A permanent parity fuzz job runs in CI, and one layout schema generates the TypeScript and Rust offsets.
- Which kernels are Rust: sight line, viewshed, slope, tile decode and the max pyramid at M2; cost tiles, A* and exposure at M5; the visibility service and Threefry at M8. Tick orchestration, movement, perception, rules, adjudication and statistics stay TypeScript.
- Each worker instance on the shared memory has its own stack pointer. Relaxed SIMD is banned and recorded paths are integer-only. Every sort key is total and ends in a stable id.
- WebGPU is detected, switched by the user, off by default, with automatic fallback and a parity check. It may produce display layers only and never feeds a recorded result, a stored or exported product, a batch, or a test oracle.
- A Rust upgrade is refused while neither shared-memory build route builds on both systems (shared decisions 6.2).

### Confirmation
Present: Clippy and rustfmt checks, the native tests and the "kernel crates have no third-party dependencies" test (M00-T10), run by `pnpm check`. Planned in M0: `check-module.ts` and the known-answer vectors (M00-T11), the loader, self-test and parity tests (M00-T12), and spikes S-07 (the module builds on stable Rust 1.100.1), S-08 (private stacks) and S-20 (mechanical module checks). A spike that takes its fallback gets its own record.

## Pros and Cons of the Options
### Rust leaf kernels with TypeScript references
- Good, because it captures the measured gains and the output was byte-identical to TypeScript on the first attempt in the probe.
- Good, because models and orchestration stay debuggable TypeScript and the shipped file is small (the research estimates 0.1 to 0.3 MB).
- Bad, because each kernel exists twice, which the research estimates at 3 to 5 % of the whole project.

### TypeScript only
- Good, because it needs no second toolchain.
- Bad, because it gives up the measured gains and the steadier timing.

### Whole cores in Rust
- Good, because it removes the boundary (under 10 % of tick time, estimated).
- Bad, because it gives up the reference implementation, enlarges the supply chain and moves debugging to native tools.

### `wasm-bindgen` or `wasm-pack`
- Bad, because kernels take byte offsets and counts and return integers, so no glue is needed, and its thread support expects to own the memory and the allocator.

### WebGPU compute
- Bad, because Linux support is partial, Node has no WebGPU, and results must be identical in the app and in Node. It stays optional and display-only.

## More Information
Sources: shared decisions (`docs/plans/00-shared-decisions.md`) 2.2, 2.3, 3.1, 3.4, 3.5 and 6.2; research R4 (`docs/plans/research/R4-rust-wasm-gpu-improvements.md`, WASM-02, WASM-36, GPU-02); build-plan amendment PA-8 (ADR-0024). Written for M0 task T06 from the plan's section 9.5. Consulted and informed parties are not stated in the sources.
