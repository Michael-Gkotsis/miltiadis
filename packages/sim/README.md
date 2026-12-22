# @miltiadis/sim
The simulation engine: the Wasm-backed `Hasher` and the kernel probe loops at M0; the deterministic simulation from M8.

## Runs in
Web Worker, Node worker thread, utility process. No DOM.

## Public interface
- `@miltiadis/sim`: `src/index.ts`: `createWasmHasherFactory(k)`, the `sha256-wasm` `Hasher` over an attached kernel instance.
- `@miltiadis/sim/probe-loops`: the measurement loops of the hardware probe, four with the shape of a kernel and two for calibration.
- API report `etc/sim.api.md` once spike S-16 shows API Extractor runs; until then a generated export list stands in.

## Depends on / must not import
- Imports `domain` and `terrain`. Never `symbology` or `app`.
- No `node:*`, no `proj4`, no timers or clocks: the host passes in what the engine needs.

## Invariants
- The same seed gives the same digest on every runtime and system. Proved by the golden row of the `Hasher` port suite (`sha256-wasm.test.ts`), the parity test `sha256.parity.test.ts`, and from M8 the run goldens.
- Every sort key is total and ends in a stable id. Proved by one parity case with deliberate ties.
- Integers and the determinism block: `pnpm tools lint-fixtures`.

## Test
`pnpm --filter @miltiadis/sim test` (the Vitest project `sim`, with the throwing-`Math` guard). The tests read the built module: run `pnpm kernels:build` first (`pnpm check` does).

## Decisions
- ADR-0001: the package boundaries; `sim` imports `domain` and `terrain`.
- ADR-0002: the fixed time step, and ADR-0021 (PA-5), the time-step policy.
- ADR-0003: the determinism rules that bind this package.
- ADR-0004: runs are an event log; ADR-0020 (PA-4) adds the binary track file.
- ADR-0011: models are named, versioned and read parameter tables; ADR-0022 (PA-6) names the visibility recheck schedule.
- ADR-0012: one adjudication interface with three resolvers.
- ADR-0013: units are simulated as entities or as aggregates.
- ADR-0027: Rust kernels over one shared memory.
- ADR-0031: the `Hasher` port and SHA-256 (the Wasm adapter lives here).
