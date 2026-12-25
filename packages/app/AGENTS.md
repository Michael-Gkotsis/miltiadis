# @miltiadis/app: instructions for coding agents

The Electron application: main, preload, renderer, workers and the utility process (the shell of M00-T13, IPC of M00-T14, storage of M00-T15, packaging of M00-T17, the pack library of M01-T15).
Runs in: Electron main, preload, renderer, Web Workers and the utility process, each its own project.

## Commands (run from the repository root)
- Tests: `pnpm --filter @miltiadis/app test`. Build: `pnpm build`. Platform canaries (ADR-0041): `pnpm spike <id>` (S-01, S-02, S-04, S-08, S-11, S-12, S-17; S-08 with `--web`), or all of them by `pnpm test:spikes` (the launcher needs a display; it uses `xvfb-run` when there is none). `pnpm check:full` runs them all; so does a change to Electron, Node or Rust.
- Package: `pnpm package [--installer]`, then `pnpm tools release:check-fuses <artefact>` and `release:smoke <artefact>`.
- End to end: `pnpm package:e2e`, then `pnpm test:e2e --project=mouse` and `--project=touch`. `MILTIADIS_E2E_APP` names another unpacked end-to-end folder; `--trace=on` records a trace.
- Everything a task needs: `pnpm check`; before a merge: `pnpm check:full`.

## Boundaries
- A channel is declared in `src/ipc-contract/`, served only through `main/ipc/register.ts`, and reached only through `preload/bridge.ts` and `renderer/shared/api/`. A change to the bridge's surface fails a test until `etc/app-bridge.api.md` is rewritten (`vitest run packages/app/src/preload -u`).
- A released migration and a committed database fixture are never edited. A new migration adds its `.sql` file, its line in `migrations/index.ts`, its step in `migrate.ts`, its hash in `checksums.json` and its fingerprint.
- Every text a person reads is a key in `renderer/shared/i18n/locales/en/`, written out where it is used; no literal text in JSX (`i18next/no-literal-string`, `local/static-message-key`). A technical quantity is formatted by `formatMeasure` (`shared/lib`), never by `{x, number}` in a message.
- No channel lets the page name a path, and no pack channel sends one back. For a file dropped on the window (`packs:openDropped`, `newPack:addDropped`) the preload asks Electron where it lies and tells main; the page never sees it. A pack file is reached through the handle that `main/packs` opened and checked, never by a name from a request.
- A table that only the database has (`setting`, `library_root`, `recent_file`, `pin`) is restored by `storage/open.ts`; a new such table is added there.
- Storage reads no clock: main passes times in. No SQL text crosses the database thread.
- A number that changes at frame rate never passes through React state: the frame ring or the counter block holds it, and a callback writes the DOM (`widgets/perf-overlay`; PERF-UI-01). A new counter is a named slot in `shared/perf/counter-block.ts`.
- Every thread and process has one top-level handler that records `error.uncaught` with `errorFacts`, never a message or a path; a new worker or process brings its own. One log writer, in main (`main/diagnostics/log.ts`).
- A package that the bundle takes is a `dependencies` entry, never a `devDependencies` one: `pnpm package` fails otherwise. After a change of a shipped package or a font, `pnpm tools licences` rewrites `THIRD-PARTY-NOTICES.txt`.
- What a package holds is an allow-list (`packages/tools/src/release/archive.ts`); a new kind of build output is added there on purpose. No source maps.
- Spike code lives only in files that a `--mode spike` build adds; `import.meta.env.MODE === 'spike'` is removed from the production bundle (check with grep after a change).
- The entry chunk has a byte budget (`app.bundle.entry-chunk`): what the shell does not need for its first paint is loaded with `lazy` or a dynamic import. A part round the map goes into `app/workspace-chrome.ts`.
- A keyboard shortcut is a row of `shared/lib/keys/shortcuts.ts`, and the part of the window that can do it offers it with `useCommands`; so the search box finds it too, and what it returns stands in the short line. Only what is being drawn or held listens for itself, with `shortcutOf`. The help (`widgets/map-canvas/ui/shortcuts-help.tsx`) does not compile until it lists the new one.
- A map layer belongs to a layer group (`shared/map-adapter/README.md`); a switch is added only with the layers it switches.
- A page that shows a base component holds `<template id="react-aria-pressable-style">` in its head; without it React Aria adds a `<style>` element, which the policy refuses.
- Every response of `app://bundle`, errors included, carries the cross-origin isolation headers and the content security policy; a change to them is an owner decision.
- Main, preload, renderer and workers are separate projects. One door each for the bridge, MapLibre with `pmtiles`, workers and SQLite. FSD only inside `src/renderer/` (`pnpm check` runs Steiger on it); an import of another slice or layer is written `@/...`, one inside a slice is relative. No network request of any kind.
- Files that start with `GENERATED:` are not edited by hand; the header names the generator.

## Done means
- `pnpm check` is green; new behaviour has a test at the lowest level that can show it.
- Comments, the module header, this package's `README.md` and this file are still true after the change.
- A change to the look is shown as a mockup first (`docs/design/`).

## Ask the owner first
- A new IPC channel, permission, policy source or fuse change; any new dependency.
