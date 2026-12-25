---
status: proposed
date: 2026-12-25
decision-makers: the M2 build, for the owner at the close of M2
source: M2 tasks T63 and T64; M5 plan section 4.8
---
# Count several viewsheds on one level of the grid

## Context and Problem Statement
A planner asks by how many observers each place is seen, and from how much of a drawn line. One viewshed may consist of bands of different cells. In which cells are several of them counted?

## Considered Options
- (a) Each viewshed in its own bands, and the count in the finest cells of all.
- (b) One level for all, the finest that the memory of the computer allows.
- (c) One level for all, the finest that fixed limits allow.

## Decision Outcome
Option (c), as the assumption `TER-EXPOSURE-V1`. The level is the finest with measured heights at one of the places on which every radius has at most 2,048 cells, the area round them at most as many cells as 4,097 by 4,097, and the viewsheds together at most 67 MB, which is one of the longest radius. On heights of 30 m the longest radius of 30 km fits as it is. On a coarser level than the first the highest cells block, so it hides rather than shows too much.

The kernel `tk_exposure_accumulate` adds the class of every cell for up to 64 viewsheds. "Seen" counts only those that see the cell for certain; a cell that nobody sees for certain but somebody may see is uncertain, never seen.

### Consequences
- Good, because the same question has the same answer on every computer.
- Good, because the viewsheds are kept: one more place costs one viewshed.
- Bad, because many wide viewsheds on heights of 1 m are counted in coarser cells than one of them alone would have. The card names the cells.

### Confirmation
`terrain-service.test.ts` (each cell is counted once for each viewshed that sees it); `exposure.parity.test.ts` and `viewshed_r3.rs` (both kernels against counts worked out cell by cell); `pnpm tools kernel:fuzz`.
