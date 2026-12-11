# @miltiadis/terrain
The terrain engine: the kernel module loader, the spike memory layout and the kernel self-test.

## Runs in
Web Worker, Node worker thread, utility process. No DOM.

## Public interface
- `@miltiadis/terrain`: `src/index.ts`.
- `@miltiadis/terrain/kernels`: `compileKernels`, `instantiateKernels`, the memory plan (M00-T12).
- API report `etc/terrain.api.md` once spike S-16 shows API Extractor runs; until then a generated export list stands in.

## Depends on / must not import
- Imports `domain`. Never `sim`, `symbology` or `app`.
- The Rust kernels are in `crates/`; this package loads the built module and never reimplements it.

## Invariants
- `src/kernels/abi.generated.ts` is generated from `crates/kernels-wasm/abi.json`; never edit it by hand. Proved by the module check of `pnpm kernels:build` (M00-T11).
- The layout hash is compared before any kernel call (M00-T12 test).
- Integers and the determinism block, as in `domain`: `pnpm tools lint-fixtures`.

## Test
`pnpm --filter @miltiadis/terrain test` from M00-T12; until then `pnpm check`.

## Decisions
The decision records are written by M00-T06; this section then lists the ones that govern the package, one line each.
