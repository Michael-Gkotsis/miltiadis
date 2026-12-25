---
status: proposed
date: 2026-12-25
decision-makers: the M2 build, for the owner at the close of M2
source: M2 plan section 3.8 and 4.15 (IMP-07, IMP-08)
---
# Keep finished layers in memory under a key of everything they were made from

## Context and Problem Statement
A planner asks for the same viewshed again after looking at something else. When may the old answer be shown?

## Considered Options
- (a) Never.
- (b) Until something changes, with a rule for each kind of change.
- (c) Whenever a hash of the request and of every tile that it read is the same.

## Decision Outcome
Option (c). The key holds the kernel, the version of the terrain model, the request and the content of the tiles. The target height is not in it, because the cells do not depend on it. Layers lie in the work heap, and the oldest that nobody holds is given back when the heap is full.

### Consequences
- Good, because an outdated answer cannot be shown: another tile gives another key.
- Good, because a repeated question runs no kernel.
- Bad, because the key needs the list of tiles before any work starts.
- The disk part comes with M6.

### Confirmation
`terrain-service.test.ts` (a repeat makes 0 kernel calls); the counters `terrain.viewshed.repeat.*` of `pnpm bench:gate`.
