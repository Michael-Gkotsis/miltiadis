# @miltiadis/packs: instructions for coding agents

The terrain pack builder, used by the command line (`packages/tools/src/pack/`) and by the application.
Runs in: Node 24 and 26, and an Electron utility process. Never in main or the renderer.

## Commands (run from the repository root)
- Tests: `pnpm --filter @miltiadis/packs test` (needs `pnpm kernels:build`; `bash ci/gdal.sh install` for those that run GDAL).
- After a change of what a pack holds: `pnpm exec vitest run packages/tools/src/pack`, which builds the fixture pack and compares it.
- Everything a pull request needs: `pnpm check`.

## Boundaries
- Imports `domain` and `terrain`. A GDAL program is started only through the `GdalRunner` port; its arguments are an array, never a shell line.
- What the same inputs give changes only together with `BUILDER_VERSION` (`src/steps/validate.ts`).

## Done means
- `pnpm check` is green; new behaviour has a test at the lowest level that can show it.
- Comments, the module header, this package's `README.md` and this file are still true after the change.

## Ask the owner first
- Any new dependency; a change of the configuration or pack format; a golden update.
