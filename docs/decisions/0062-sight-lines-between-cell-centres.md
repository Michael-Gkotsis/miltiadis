---
status: proposed
date: 2026-12-25
decision-makers: the M2 build, for the owner at the close of M2
source: M2 plan section 4.3 and 4.4 (change C2); shared decisions 3.7
---
# Run sight lines between cell centres and sample them on grid lines

## Context and Problem Statement
The answer to "is B seen from A" depends on how heights between cells are read. The rule must give the same answer on every machine and in both directions, in whole numbers.

## Considered Options
- (a) Steps of a fixed length along the line, with four heights read for each.
- (b) Samples where the line crosses the grid lines of its longer axis, with two heights read for each.
- (c) The highest cell that the line touches.

## Decision Outcome
Option (b), as assumption `TER-SAMPLE-V1`: the ground is the bilinear surface through the centres of the cells; A and B move to the centre of their cell. All arithmetic is in whole numbers, multiplied by the number of steps, so nothing is rounded on the way.

The earth curves away and the air bends light: both are on by default, as 6/7 of the drop of a sphere (`TER-CURV-V1`). The two end cells never block (`TER-BLOCK-V1`).

### Consequences
- Good, because A to B and B to A read the same samples.
- Good, because it needs half the reads of (a).
- Bad, because a place moves by up to 0.71 of a cell. The card names the cell size.
- Bad, because an object narrower than a cell may be missed or widened, as in the data.

### Confirmation
`packages/terrain/src/kernels/ts/los.parity.test.ts` and the vectors in `crates/kernels-check`; [the assumptions in plain words](../assumptions/terrain.md).
