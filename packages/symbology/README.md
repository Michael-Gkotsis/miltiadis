# @miltiadis/symbology
The symbology package: the boundary around the military-symbol library (a skeleton at M0).

## Runs in
Web Worker. No DOM.

## Public interface
- `@miltiadis/symbology`: `src/index.ts`, empty until M3.

## Depends on / must not import
- Imports `domain`.
- The mil-sym library is imported only here, from M3.

## Invariants
- No other package imports the symbol library: `local/package-boundaries`, proved by `pnpm tools lint-fixtures`.

## Test
`pnpm check`; package tests arrive with the first symbol code (M3).

## Decisions
The decision records are written by M00-T06; this section then lists the ones that govern the package, one line each.
