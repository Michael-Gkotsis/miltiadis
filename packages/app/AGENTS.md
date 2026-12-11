# @miltiadis/app: instructions for coding agents

The Electron application: main, preload, renderer, workers and the utility process (a skeleton at M0).
Runs in: Electron main, preload, renderer, Web Workers and the utility process, each its own project.

## Commands (run from the repository root)
- Tests: `pnpm --filter @miltiadis/app test` (from M00-T13).
- End to end: `pnpm package:e2e`, then `pnpm test:e2e --project=mouse` and `--project=touch` (from M00-T18).
- Everything a pull request needs: `pnpm check`.

## Boundaries
- Main, preload, renderer and workers are separate projects. One door each for the bridge, MapLibre, workers and SQLite. FSD only inside `src/renderer/`. No network request of any kind.
- Files that start with `GENERATED:` are not edited by hand; the header names the generator.

## Done means
- `pnpm check` is green; new behaviour has a test at the lowest level that can show it.
- Comments, the module header, this package's `README.md` and this file are still true after the change.
- A change to the look is shown as a mockup first (`docs/design/`).

## Ask the owner first
- A new IPC channel, permission, policy source or fuse change; any new dependency.
