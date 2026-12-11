# @miltiadis/app
The Electron application: main, preload, renderer, workers and the utility process (a skeleton at M0).

## Runs in
Electron main, preload, renderer, Web Workers and the utility process, each its own project.

## Public interface
- `@miltiadis/app`: `src/index.ts`, a marker until the shell tasks add the projects (M00-T13 and later).
- The IPC contract and the preload bridge (M00-T14): one frozen object, one function per channel.

## Depends on / must not import
- Imports `domain`; types from the engines anywhere; engine run-time code only in `workers/` and `main/probe/`.
- One door each: the bridge (`shared/api`), MapLibre (`shared/map-adapter`), workers (`shared/worker-client`), SQLite (`node-sqlite-driver.ts`). Feature-Sliced Design applies only inside `src/renderer/`.

## Invariants
- The application makes no network request of any kind. Proved by the offline test (M00-T26).
- Each single door is the only importer of its thing: `local/single-door`, proved by `pnpm tools lint-fixtures`.
- No `eval`, `new Function`, `dangerouslySetInnerHTML`, `shell.openExternal` or `sendSync`: `no-eval`, `no-new-func`, `local/no-unsafe-apis`.

## Test
`pnpm --filter @miltiadis/app test` and `pnpm test:e2e --project=mouse|touch` from the shell tasks; until then `pnpm check`.

## Decisions
The decision records are written by M00-T06; this section then lists the ones that govern the package, one line each.
