# @miltiadis/terrain
The terrain engine: the kernel module loader, the spike memory layout and the kernel self-test.

## Runs in
Web Worker, Node worker thread, utility process. No DOM.

## Public interface
- `@miltiadis/terrain`: `src/index.ts`.
- `@miltiadis/terrain/kernels`: `compileKernels`, `instantiateKernels`, `runSelfTest`, `checksumU16Ts`, the memory plan (`SPIKE_LAYOUT`, `createSpikeMemory` and the block addresses).
- `@miltiadis/terrain/testing`: `builtKernels()`, the built module for the kernel tests of `terrain` and `sim` (Vitest only).
- API report `etc/terrain.api.md` once spike S-16 shows API Extractor runs; until then a generated export list stands in.

## Depends on / must not import
- Imports `domain`. Never `sim`, `symbology` or `app`.
- The Rust kernels are in `crates/`; this package loads the built module and never reimplements it.

## Invariants
- `src/kernels/abi.generated.ts` is generated from `crates/kernels-wasm/abi.json`; never edit it by hand. `pnpm check` runs `pnpm kernels:build --check`, which fails on a stale file and on a module that differs from the ABI.
- Every number of the memory plan comes from `abi.generated.ts`; `memory-plan.test.ts` checks it against plan 3.8.
- A thread attaches once (`instantiateKernels`): the header's magic, layout version, layout hash and ABI version are compared with the module before any kernel call, the block comes from `Atomics.add`, and the stack pointer moves into the block (WASM-13). `load.test.ts` and `tools/src/kernels/kernel-threads.test.ts` prove it; spike S-08 (`pnpm tools spike S-08`) proves the private stacks.
- `checksumU16Ts` gives the bits of `tk_checksum_u16` (`checksum.parity.test.ts`).
- Integers and the determinism block, as in `domain`: `pnpm tools lint-fixtures`.

## Test
`pnpm --filter @miltiadis/terrain test` (the Vitest project `terrain`, with the throwing-`Math` guard). The tests read the built module: run `pnpm kernels:build` first (`pnpm check` does).

## Decisions
- ADR-0001: the package boundaries; `terrain` imports `domain` only.
- ADR-0003: the determinism rules that bind this package.
- ADR-0005: analysis on metre grids in the scenario's UTM zone.
- ADR-0006: terrain packs are built offline and only read by the app.
- ADR-0019: the tiled, quantised grid store with a pyramid (from M2).
- ADR-0025: the "marginal" class on sight lines and viewsheds (from M2).
- ADR-0027: Rust kernels in one WebAssembly module over one shared memory, with TypeScript references.
- ADR-0029: module headers, tags and decision links.
