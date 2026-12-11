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
- ADR-0001: the package boundaries; `symbology` imports `domain` only.
- ADR-0007: mil-sym-ts for symbols and tactical graphics, imported only here (from M3).
- ADR-0023: the instanced symbol layer if the GeoJSON path fails the M3 gate (PA-7).
- ADR-0029: module headers, tags and decision links.
