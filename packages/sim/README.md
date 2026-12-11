# @miltiadis/sim
The simulation engine: the Wasm-backed `Hasher` and the kernel probe loops at M0; the deterministic simulation from M8.

## Runs in
Web Worker, Node worker thread, utility process. No DOM.

## Public interface
- `@miltiadis/sim`: `src/index.ts`.
- `@miltiadis/sim/probe-loops`: the four measurement loops of the hardware probe (M00-T22).
- API report `etc/sim.api.md` once spike S-16 shows API Extractor runs; until then a generated export list stands in.

## Depends on / must not import
- Imports `domain` and `terrain`. Never `symbology` or `app`.
- No `node:*`, no `proj4`, no timers or clocks: the host passes in what the engine needs.

## Invariants
- The same seed gives the same digest on every runtime and system. Proved by the golden and parity tests (M00-T12, M8).
- Every sort key is total and ends in a stable id. Proved by one parity case with deliberate ties.
- Integers and the determinism block: `pnpm tools lint-fixtures`.

## Test
`pnpm --filter @miltiadis/sim test` from M00-T12; until then `pnpm check`.

## Decisions
The decision records are written by M00-T06; this section then lists the ones that govern the package, one line each.
