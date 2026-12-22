# @miltiadis/app
The Electron application: main, preload, renderer, workers and the utility process (the shell of M00-T13, IPC of M00-T14 and storage of M00-T15; the React shell and packaging follow in T16 and T17).

## Runs in
Electron main, preload, renderer, Web Workers and the utility process, each its own project.

## Public interface
- `@miltiadis/app`: `src/index.ts`, a marker; the application is its projects below.
- `src/main/`: the composition root (`index.ts`), the `app://bundle` scheme and handler (`protocol/`), the window options (`window/`), the lock-down (`security/`), the S-03 probe file (`probe/`) and the spike runner (`spike/`, spike builds only).
- `src/main/storage/`: the catalogue database ([format](../../docs/formats/catalogue-database.md)): the database thread (`worker.ts`), main's client, the opening sequence, the migrations and the settings adapter. The frozen fixture `fixtures/catalogue.v1.db` was written once by `node packages/app/src/main/storage/fixtures/write-catalogue-v1.mjs`.
- `src/renderer/`: a placeholder page (`index.html`), the single door for workers (`shared/worker-client`) and the spike pages (`spikes/`, spike builds only). The React shell is M00-T16.
- `src/ipc-contract/`: every channel and event, declared once, and the probe pattern of S-03. `src/main/ipc/`: registration and the sender check.
- `src/preload/`: `window.bridge`, one frozen object with one function per channel, listed in [etc/app-bridge.api.md](etc/app-bridge.api.md). `src/renderer/shared/api/`: typed clients and the `Settings` adapter over it.
- Commands from the repository root: `pnpm build` (electron-vite, output `packages/app/out/`), `pnpm dev` (runs the built app), `pnpm spike S-01|S-03|S-12` (builds with `--mode spike`, runs Electron, merges the record into `docs/spikes/M0-spike-report.<system>.json`), `pnpm tools app:unpacked` (the runnable Linux or Windows folder that CI uploads).
- Handlers so far: `perf:mark`, `settings:get`, `settings:set` (with the `settings:changed` event). Build info (T17), diagnostics (T20) and probe (T22) calls answer `ipc.handler-failed` until their tasks.

## Depends on / must not import
- Imports `domain`; types from the engines anywhere; engine run-time code only in `workers/` and `main/probe/`.
- One door each: the bridge (`shared/api`), MapLibre (`shared/map-adapter`), workers (`shared/worker-client`), SQLite (`node-sqlite-driver.ts`). Feature-Sliced Design applies only inside `src/renderer/`.

## Invariants
- The application makes no network request of any kind. Proved by the offline test (M00-T26).
- Each single door is the only importer of its thing: `local/single-door`, proved by `pnpm tools lint-fixtures`.
- No `eval`, `new Function`, `dangerouslySetInnerHTML`, `shell.openExternal` or `sendSync`: `no-eval`, `no-new-func`, `local/no-unsafe-apis`.

## Test
`pnpm --filter @miltiadis/app test` (unit, contract and type tests of the protocol handler, the window options, the lock-down, IPC, the bridge and its adapter, and the database); `pnpm test:e2e --project=mouse|touch` from M00-T18.

## Decisions
- ADR-0001: the package boundaries; `app` imports the four library packages.
- ADR-0008: Electron as the desktop shell with every non-local request blocked.
- ADR-0009: React, Feature-Sliced Design (renderer only) and the command store.
- ADR-0015: no three.js.
- ADR-0018: the isolated `app://` origin and `SharedArrayBuffer` (PA-2).
- ADR-0028: the catalogue database behind `SqlDriver`, owned by one worker thread in main.
- ADR-0030: one origin, the content security policy, the fuses and the two build flavours.
- ADR-0031: Zustand, React Compiler, React Aria Components and ICU messages.
