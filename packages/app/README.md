# @miltiadis/app
The Electron application: main, preload, renderer, workers and the utility process (the shell of M00-T13; the React shell, IPC and packaging follow in T14, T16 and T17).

## Runs in
Electron main, preload, renderer, Web Workers and the utility process, each its own project.

## Public interface
- `@miltiadis/app`: `src/index.ts`, a marker; the application is its projects below.
- `src/main/`: the composition root (`index.ts`), the `app://bundle` scheme and handler (`protocol/`), the window options (`window/`), the lock-down (`security/`), the S-03 probe file (`probe/`) and the spike runner (`spike/`, spike builds only).
- `src/renderer/`: a placeholder page (`index.html`), the single door for workers (`shared/worker-client`) and the spike pages (`spikes/`, spike builds only). The React shell is M00-T16.
- `src/ipc-contract/`: what main and renderer share (today the probe pattern of S-03).
- Commands from the repository root: `pnpm build` (electron-vite, output `packages/app/out/`), `pnpm dev` (runs the built app), `pnpm spike S-01|S-03` (builds with `--mode spike`, runs Electron, merges the record into `docs/spikes/M0-spike-report.<system>.json`), `pnpm tools app:unpacked` (the runnable Linux or Windows folder that CI uploads).
- The IPC contract and the preload bridge (M00-T14): one frozen object, one function per channel.

## Depends on / must not import
- Imports `domain`; types from the engines anywhere; engine run-time code only in `workers/` and `main/probe/`.
- One door each: the bridge (`shared/api`), MapLibre (`shared/map-adapter`), workers (`shared/worker-client`), SQLite (`node-sqlite-driver.ts`). Feature-Sliced Design applies only inside `src/renderer/`.

## Invariants
- The application makes no network request of any kind. Proved by the offline test (M00-T26).
- Each single door is the only importer of its thing: `local/single-door`, proved by `pnpm tools lint-fixtures`.
- No `eval`, `new Function`, `dangerouslySetInnerHTML`, `shell.openExternal` or `sendSync`: `no-eval`, `no-new-func`, `local/no-unsafe-apis`.

## Test
`pnpm --filter @miltiadis/app test` (unit tests of the handler, the window options and the lock-down); `pnpm test:e2e --project=mouse|touch` from M00-T18.

## Decisions
- ADR-0001: the package boundaries; `app` imports the four library packages.
- ADR-0008: Electron as the desktop shell with every non-local request blocked.
- ADR-0009: React, Feature-Sliced Design (renderer only) and the command store.
- ADR-0015: no three.js.
- ADR-0018: the isolated `app://` origin and `SharedArrayBuffer` (PA-2).
- ADR-0028: the catalogue database behind `SqlDriver`, owned by one worker thread in main.
- ADR-0030: one origin, the content security policy, the fuses and the two build flavours.
- ADR-0031: Zustand, React Compiler, React Aria Components and ICU messages.
