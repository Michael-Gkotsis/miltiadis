# @miltiadis/sim: instructions for coding agents

The simulation engine: the Wasm-backed `Hasher` and the kernel probe loops at M0; the deterministic simulation from M8.
Runs in: Web Worker, Node worker thread, utility process. No DOM.

## Commands (run from the repository root)
- Tests: `pnpm --filter @miltiadis/sim test` (needs the built module: `pnpm kernels:build`).
- Benchmarks: `pnpm bench sim` (from M00-T25).
- Everything a pull request needs: `pnpm check`.

## Boundaries
- Imports `domain`, `terrain`. Same determinism rules as `domain`. State is integers in typed arrays; no object-per-entity state.
- Files that start with `GENERATED:` are not edited by hand; the header names the generator.

## Done means
- `pnpm check` is green; new behaviour has a test at the lowest level that can show it.
- Comments, the module header, this package's `README.md` and this file are still true after the change.
- Digest changes need a golden update, explained in the pull request.

## Ask the owner first
- A golden update; any new dependency.
