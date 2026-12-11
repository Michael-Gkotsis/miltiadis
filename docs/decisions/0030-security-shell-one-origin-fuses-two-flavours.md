---
status: accepted
date: 2026-12-11
decision-makers: Michael Gkotsis (owner)
source: M0 plan 1.4 items 6 and 9, 4.6 and 11.2; PA-2 (no DR id)
---
# Secure the shell with one origin `app://bundle`, a strict policy, release fuses and two build flavours that differ by one fuse

## Context and Problem Statement
ADR-0008 chose Electron with every non-local request blocked and a strict content security policy. PA-2 (ADR-0018) added an isolated `app://` origin so that `SharedArrayBuffer` works. The build plan named hosts mapped to roots (`app://bundle/` and `app://pack/<id>/`). How is the shell concretely locked down, and how can end-to-end tests drive the packaged app without weakening the release?

## Decision Drivers
- Cross-origin isolation (`crossOriginIsolated`) in the window and in workers.
- No network request of any kind, and no script injection (`eval`, inline script).
- Playwright cannot attach to an Electron build whose `enableNodeCliInspectArguments` fuse is off.
- A request filter inside the app cannot see all Chromium traffic.

## Considered Options
- One origin, `app://bundle`; mounted folders appear under reserved first path segments (`app://bundle/~probe/...` at M0, `app://bundle/~pack/<id>/...` at M1).
- Two hosts, `app://bundle` and `app://pack/<id>`.
- Loading from `file://`.
- The same fuses in the end-to-end build as in the release build.

## Decision Outcome
Chosen option: "one origin `app://bundle` with a release flavour and an end-to-end flavour that differ by exactly one fuse", because a second host is a second origin, so every fetch to it would need cross-origin headers and a wider policy, and one origin keeps `connect-src 'self'` and the isolation headers simple. `file://` cannot be isolated (PA-2).

### Consequences
- The handler decodes each path once and rejects decoding errors, NUL, backslash, colon, `.` and `..` segments, trailing dots or spaces and Windows device names; a segment starting with `~` is looked up in a root registry; an extension outside a fixed table is 404 (deny by default). Range requests are served for mounted roots only.
- Headers on every response, errors included: `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Embedder-Policy: require-corp`, `Cross-Origin-Resource-Policy: same-origin`, `X-Content-Type-Options: nosniff`, and this policy: `default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self'; media-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`. `'wasm-unsafe-eval'` allows WebAssembly compilation, not JavaScript `eval`; Zod therefore runs in `jitless` mode.
- Release fuses: `runAsNode` off; `enableNodeOptionsEnvironmentVariable` off; `enableNodeCliInspectArguments` off; `enableEmbeddedAsarIntegrityValidation` on; `onlyLoadAppFromAsar` on; `grantFileProtocolExtraPrivileges` off; `enableCookieEncryption` on; `loadBrowserProcessSpecificV8Snapshot` off; `wasmTrapHandlers` on. The end-to-end flavour turns `enableNodeCliInspectArguments` on and changes nothing else. `devTools` is false in both. ASAR integrity is not checked on Linux.
- Window options: context isolation and sandbox on, Node integration off; navigation, new windows, webviews and permissions denied. The preload is one frozen object with one function per channel and no generic `invoke`. Every IPC channel is registered through one helper that checks the sender and parses with Zod. The utility process is forked after `ready`, from code inside the archive, and talks over a `MessagePort` only.
- The installer has no updater and no publish target, and is unsigned at M0.
- A change to the content security policy, the fuses or the IPC channels needs the owner's agreement (`AGENTS.md`).
- The offline check observes the process from outside (Chromium's network log on both systems, a network namespace on Linux) as well as from inside.

### Confirmation
Planned for M0 and not yet present: `window-options.test.ts`, `lockdown.test.ts`, `handler.test.ts` and `range.test.ts` (M00-T13); `ipc-contract.test.ts` (M00-T14); the fuse read-back test and the smoke test of the release artefact (M00-T17); zero `csp.violation` records in every end-to-end run (M00-T18); the offline zero-request test (M00-T26); spikes S-01 (isolation under `app://`), S-03 (ranged reads through `app://`) and S-11 (MapLibre, React, React Aria and Zod under the strict policy). Present: the security lint rules (`eval`, `new Function`, `dangerouslySetInnerHTML`, `shell.openExternal`, `sendSync`) and the single-door rules (M00-T04). A narrower source added because a spike proves it necessary (for example `blob:` in `worker-src`) is recorded in a successor to this record; `'unsafe-eval'` and `'unsafe-inline'` are never added.

## Pros and Cons of the Options
### One origin
- Good, because all assets are same-origin and the policy stays narrow.
- Bad, because mounted folders share the origin and need path rules and a root registry.

### Two hosts
- Bad, because each host is its own origin and needs cross-origin headers and a wider policy.

### `file://`
- Bad, because a `file://` page cannot be cross-origin isolated.

### Same fuses in both builds
- Bad, because with `enableNodeCliInspectArguments` off Playwright cannot attach, so the packaged app could not be tested.

## More Information
Sources: M0 plan (`docs/plans/M00-foundations.md`) sections 1.4 (items 6, 9, 10), 4.5, 4.6, 11.1 and 11.2; build-plan amendment PA-2 (ADR-0018); design proposal DR-8 (ADR-0008). The plan's own review (R1 finding 1) records the Playwright constraint. Consulted and informed parties are not stated in the sources.
