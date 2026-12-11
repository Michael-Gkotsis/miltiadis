# @miltiadis/symbology: instructions for coding agents

The symbology package: the boundary around the military-symbol library (a skeleton at M0).
Runs in: Web Worker. No DOM.

## Commands (run from the repository root)
- Tests: none yet; `pnpm check`.
- Everything a pull request needs: `pnpm check`.

## Boundaries
- Imports `domain`. The mil-sym library is imported only here, from M3.
- Files that start with `GENERATED:` are not edited by hand; the header names the generator.

## Done means
- `pnpm check` is green; new behaviour has a test at the lowest level that can show it.
- Comments, the module header, this package's `README.md` and this file are still true after the change.
- A skeleton: keep it empty until its milestone.

## Ask the owner first
- Any new dependency.
