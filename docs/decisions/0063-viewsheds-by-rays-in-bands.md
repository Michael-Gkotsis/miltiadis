---
status: proposed
date: 2026-12-25
decision-makers: the M2 build, for the owner at the close of M2
source: M2 plan section 4.7 to 4.9 (change C6); PA-9
---
# Work out a viewshed by rays, in bands, and store the height that is needed

## Context and Problem Statement
What can be seen from a place within 2 km at 1 m asks for 12.6 million cells. A sight line to each cell is exact and far too slow to follow a drag. Which method answers, and what does it store?

## Considered Options
- (a) A sight line to every cell (R3).
- (b) One ray to each cell of the rim, each cell owned by its nearest ray (R2).
- (c) A sweep line round the observer.

## Decision Outcome
Option (b) answers; (a) stays as the measure that (b) is compared with, and for few cells.

- The circle is cut into sectors that write separate cells, so the result does not depend on how many workers there are.
- Up to 2,048 cells on a radius are walked at the cell size of the data. Each further band doubles the cell and lets the highest ground of a cell block (`TER-BANDS-V1`).
- A preview with cells eight times as large comes first.
- A cell stores the height above the ground from which a target is seen, not a yes or no ([format page](../formats/viewshed-texel.md)). A new target height or margin is applied while drawing.

### Consequences
- Good, because (b) gives the class of (a) for 99.6 to 99.9 % of cells and errs equally often both ways.
- Good, because far bands hide more often than they show too much: at most 0.04 % of cells are shown that a 1 m sight line finds hidden.
- Good, because the slider of the target height runs no kernel.
- Bad, because the edges of buildings and trees are where the two methods differ most.
- Bad, because 2 km at 1 m is close to its time budget on the target machine ([figures](../performance/terrain-M2.md)).

### Confirmation
`pnpm tools kernel:agreement` and its table in `docs/performance/terrain-M2.md`; `viewshed-r2.parity.test.ts`; `terrain-service.test.ts` (any number of workers).
