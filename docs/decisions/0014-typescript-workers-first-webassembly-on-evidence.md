---
status: accepted
date: 2026-12-09
decision-makers: Michael Gkotsis (owner)
source: DR-14
---
# Write the workers in TypeScript with typed arrays first; move a hot kernel to WebAssembly only if profiling shows the need

## Context and Problem Statement
Terrain analysis and the simulation run in workers. Should the hot kernels (viewshed, route search) be in TypeScript or in WebAssembly from the start?

## Decision Drivers
- Avoid a second toolchain until it pays off.

## Considered Options
- Workers in TypeScript with typed arrays first; a hot kernel moves to WebAssembly only if profiling shows the need.
- WebAssembly from day one.

## Decision Outcome
Chosen option: "TypeScript with typed arrays first", because it avoids a second toolchain until it pays off.

This decision is partly superseded by [ADR-0027](0027-compute-policy-cpu-first-rust-wasm-kernels.md). After the owner's decisions of 9 December 2026 (shared decisions 2.2), the first release uses Rust leaf kernels in one WebAssembly module from day one, each with a TypeScript reference for parity tests and as a fallback. The "TypeScript first" part of this record no longer applies. Amendment PA-8 (ADR-0024) had refined it with memory arenas ready for WebAssembly; ADR-0027 now fixes the shared-memory design.

### Consequences
- In the form accepted on 9 December 2026: one toolchain, and a WebAssembly evaluation at M2 and M8.
- As superseded in part: see ADR-0027 for the compute policy that now governs.

### Confirmation
The parity suite and the start-up kernel self-test of ADR-0027 (M00-T11, M00-T12) now carry the confirmation. They do not exist yet.

## Pros and Cons of the Options
### TypeScript first
- Good, because it avoids a second toolchain until it pays off.

### WebAssembly from day one
- Bad, as stated in the proposal, because of more build complexity before any measurement. The later research (R4) measured 1.2 to 1.4 times the speed on sight lines, viewsheds and route search, and 2.4 to 3 times on per-cell layers, and the owner chose Rust from day one (ADR-0027).

## More Information
Source: DR-14 of the [design proposal](sources/design-proposal-2026-12-09.md), approved by the owner on 9 December 2026. The proposal's own header says DR-14 is replaced by Rust kernels from day one. Refined by ADR-0024 (PA-8). The source gives no separate decision drivers or consulted and informed parties.
