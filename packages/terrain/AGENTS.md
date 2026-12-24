# @miltiadis/terrain: instructions for coding agents

The terrain engine: the grid files, the tile cache, the kernel module loader, the shared memory and the kernel self-test.
Runs in: Web Worker, Node worker thread, utility process. No DOM.

## Commands (run from the repository root)
- Tests: `pnpm --filter @miltiadis/terrain test` (needs the built module: `pnpm kernels:build`). Spike S-08: `pnpm tools spike S-08`.
- Kernels: `pnpm kernels:build` builds `dist/kernels/kernels.wasm` and `kernels.json`, and writes `src/kernels/abi.generated.ts`.
- Memory layout: edit `packages/domain/src/layout/terrain-regions.layout.ts`, run `pnpm tools layout:gen`, commit the three files it writes.
- Everything a pull request needs: `pnpm check`.

## Boundaries
- Imports `domain`. `abi.generated.ts` is generated from `crates/kernels-wasm/abi.json`. Integers, no `Date`, no `Intl`, `Math` only through `domain`'s `det-math/exact.ts`. A typed view on the kernel memory only through `src/memory/views.ts`.
- Files that start with `GENERATED:` are not edited by hand; the header names the generator.

## Done means
- `pnpm check` is green; new behaviour has a test at the lowest level that can show it.
- Comments, the module header, this package's `README.md` and this file are still true after the change.
- A kernel change touches the Rust kernel, the TypeScript reference and a vector together.

## Ask the owner first
- Any change to the memory layout or the ABI version; any new dependency.
