---
status: accepted
date: 2026-12-23
decision-makers: Michael Gkotsis (owner)
source: M0 plan 10.4 (spike S-17) and 11.2 (no DR or PA id)
---
# Write the fuses with `@electron/fuses` in an `afterPack` hook, not with electron-builder's `electronFuses`

## Context and Problem Statement
ADR-0030 sets nine release fuses. Spike S-17 expected electron-builder's `electronFuses` setting to set every one of them. It does not know `wasmTrapHandlers` (M00-T17). How are all nine set?

## Decision Drivers
- Every fuse is set on purpose and read back from the packaged executable.
- A fuse that a later Electron or library adds must not pass unnoticed.

## Considered Options
- `electronFuses` in electron-builder.
- `@electron/fuses` in an `afterPack` hook (the spike's fallback).
- Electron Forge (the plan's further fallback, only if electron-builder blocks).

## Decision Outcome
Chosen option: "`@electron/fuses` in an `afterPack` hook", because it writes all nine and electron-builder does not block.

### Consequences
- Good, because one typed table holds both flavours (`packages/tools/src/release/fuses.ts`). A fuse that the library adds fails the type check; one that Electron adds fails the packaging (`strictlyRequireAllFuses`).
- Bad, because the hook and the table are our code, and `@electron/fuses` (2.1.3) is a direct development dependency.

### Confirmation
`release.test.ts` holds the table to the plan. `pnpm tools release:check-fuses` reads the fuses back from the packaged artefact (the `package` part of `ci/full-check.sh`, ADR-0043). Spike S-17 on both systems: nine written, none differing (`docs/spikes/`).

## Pros and Cons of the Options
### `electronFuses`
- Good, because it is a setting with no code of ours.
- Bad, because `wasmTrapHandlers` would be left to Electron's default.

### Electron Forge
- Bad, because it replaces the packaging tool to set one fuse.

## More Information
Tasks M00-T17 (commit 4a5c4a3). Amends nothing in ADR-0030: the values of the fuses are unchanged.
