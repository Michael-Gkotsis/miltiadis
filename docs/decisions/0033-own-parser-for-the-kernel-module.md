---
status: proposed
date: 2026-12-23
decision-makers: Michael Gkotsis (owner)
source: M0 plan 3.4, 7.3 and 10.4 (spikes S-07, S-17, S-20); R4 WASM-22 (no DR or PA id)
---
# Check the kernel module with our own parser, and ship one `kernels.wasm` inside the archive

## Context and Problem Statement
The kernel module must be refused when it imports, exports or uses anything that `crates/kernels-wasm/abi.json` does not allow (spike S-20). No validator that can restrict features is pinned in the repository, and Node's `WebAssembly.validate` accepts relaxed SIMD (M00-T11). Each runtime also has to reach the same module.

## Decision Drivers
- Recorded results must be the same on every machine, so relaxed SIMD is refused.
- A new WebAssembly feature must fail the check until someone allows it.
- No new dependency for a build-time check.

## Considered Options
- Our own parser and instruction decoder in `check-module.ts` (the spike's fallback).
- A pinned external validator that restricts features.

## Decision Outcome
Chosen option: "our own parser", because no such validator is pinned. It reads every section and decodes every instruction; an opcode it does not know is a finding, never a skip.

There is one `kernels.wasm` for all runtimes. `pnpm kernels:build` writes it to `packages/terrain/dist/kernels/`; the application build puts it at `out/renderer/kernels.wasm`, inside `app.asar`. The page and its workers load it from `app://bundle/kernels.wasm`, and main reads the same file.

### Consequences
- Good, because it fails closed and adds no dependency.
- Bad, because the decoder is ours to keep: a newly allowed instruction family needs a change in it.
- The module built on Windows has another hash than the one built on Linux (path strings in panic locations). The Linux CI build is the canonical one (M0 plan 3.4).

### Confirmation
`check-module.test.ts` gives the check a wrong module of each kind (spike S-20). `pnpm kernels:build` runs the check on every build. Spike S-17: the module is read from the archive with no temporary copy (`docs/spikes/`).

## Pros and Cons of the Options
### External validator
- Good, because its maintainers follow the WebAssembly specification.
- Bad, because it is a new dependency with its own supply-chain check.

## More Information
Tasks M00-T11 (commit 444d9d4) and M00-T21. ADR-0027 sets the one module over one shared memory.
