---
status: accepted
date: 2026-12-09
decision-makers: Michael Gkotsis (owner)
source: DR-3
---
# Keep the engines deterministic: integer ticks, seeded counter-based random streams, no ambient time or randomness

## Context and Problem Statement
Identical inputs and seeds must give identical results. The ECMAScript specification lets engines approximate the transcendental `Math` functions, so results can differ between Node and browser versions, while basic arithmetic is exact IEEE 754. How are results kept identical across runtimes and upgrades?

## Decision Drivers
- Identical seeds must give identical results after an Electron or Node upgrade.
- Replay, branching and comparison of runs depend on reproducibility.

## Considered Options
- Determinism rules: an integer tick clock, seeded counter-based random streams per entity and per model, no `Date`, no `Math.random`, and our own implementations of `sin`, `cos`, `atan2`, `exp` and `log`; golden-log tests in Node and Chromium.
- Trusting `Math.*`.

## Decision Outcome
Chosen option: "the determinism rules", because the specification allows engines to approximate transcendental `Math` functions, and trusting `Math.*` could let identical seeds diverge after an Electron or Node upgrade.

### Consequences
- `domain`, `terrain` and `sim` use integers, no `Date`, no `Intl`, and `Math` only through `det-math/exact.ts`.
- Later decisions made the rule exact. The proposal names five functions; the plan replaces that list with an allow-list of 12 exact `Math` members, bans `**` and `**=`, and fixes the random streams as Threefry-4x32-20 addressed by (seed, purpose, entity; tick, subject, attempt) with no call counters (shared decisions 3.2). Those later decisions take precedence over the proposal's wording.
- The run digest is SHA-256 over uncompressed canonical bytes (shared decisions 3.2; ADR-0031).

### Confirmation
The determinism block of the local ESLint rules (M00-T04), with fixtures that must fail (`pnpm tools lint-fixtures`); the throwing `Math` guard and exact-math tests (M00-T07); the known-answer SHA-256 tests (M00-T08). From M7 and M8: golden event-log tests and the digest matrix on Node 24, Node 26 and Electron, on both systems.

## Pros and Cons of the Options
### Determinism rules
- Good, because results do not depend on how an engine approximates `Math`.
- Good, because basic arithmetic is exact IEEE 754, so only the listed functions need our own code.
- The source names no cost; the decision implies that our own `sin`, `cos`, `atan2`, `exp` and `log` are written and tested.

### Trusting `Math.*`
- Bad, because identical seeds could diverge after an Electron or Node upgrade.

## More Information
Source: DR-3 of the [design proposal](sources/design-proposal-2026-12-09.md), approved by the owner on 9 December 2026. The proposal also says golden-log tests run in both Node and Chromium to catch drift. Its build-plan review found that DR-3 names only five functions and that compressed log bytes are not stable; the full ban list from M0 and the digest over uncompressed bytes answer both (`docs/build-plan/00-overview.md`, section 3). The source gives no separate decision drivers or consulted and informed parties.
