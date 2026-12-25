---
status: proposed
date: 2026-12-25
decision-makers: the M2 build, for the owner at the close of M2
source: M2 plan section 3.5 and 4.14 (change C9); DR-1
---
# Hand out terrain work through a job board in shared memory, inside the terrain package

## Context and Problem Statement
Large questions are cut into chunks that several workers take. The application, the tools and later the simulation all need this, and a drag replaces its question many times a second.

## Considered Options
- (a) A message to a worker for each chunk, from a pool in the application.
- (b) A board of slots in the shared memory, from which workers take chunks by themselves, in `terrain`.

## Decision Outcome
Option (b). There are 64 slots. A chunk is claimed by one compare and exchange, and a job ends when each claimed chunk is done. Jobs are interactive, simulation or background, and one worker at a time does background work. A newer question of the same stream ends the one before.

The threads themselves stay outside, behind a port (`TerrainPool`): Web Workers in the application, worker threads in the tools.

### Consequences
- Good, because the same engine runs in the application, in Node and in the simulation.
- Good, because a replaced question stops after the chunks under way.
- Good, because each chunk writes to a fixed place, so who runs it never shows.
- Bad, because such code is hard to get right. A property test compares the board with a simple model over random steps.

### Confirmation
`job-board.property.test.ts`, `scheduler.test.ts`, `packages/tools/src/kernels/tile-cache-threads.test.ts`.
