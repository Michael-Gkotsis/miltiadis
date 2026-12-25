---
status: proposed
date: 2026-12-25
decision-makers: the M2 build, for the owner at the close of M2
source: owner's cards of 25 December 2026, 12:45 and 12:55 UTC; docs/plans/map-print.md
---
# Print sheets that are rectangles of the chosen grid, and fit the map picture to them

## Context and Problem Statement
A printed map must be true to its scale, so that a ruler and a protractor work on it. The map on the screen is Web Mercator: its scale changes with latitude, and at latitude 41 it differs by 0.4 % between north and east. The grid lines of UTM lean on it.

## Considered Options
- (a) Print the screen at the zoom that comes closest to the scale.
- (b) Define the sheet in the chosen grid, turn the map picture by the convergence, and fit it to the grid in both directions apart.
- (c) Draw the map anew in the projection of the grid.

## Decision Outcome
Option (b). The sheet, its grid and its drawings are placed by calculation in the grid. Only the picture under them is fitted, and what is left of its error is about 0.3 mm on an A3 at 1:50 000. At smaller scales it is fitted in strips.

### Consequences
- Good, because grid lines are straight, parallel to the edge and a whole number of millimetres apart, and sheets of one map join.
- Good, because the look is that of the map that the planner knows.
- Bad, because all sheets of a map use the zone of its middle, so near the edge of a zone the figures can belong to the neighbouring one. The sheet names the zone.
- Option (a) would be off by up to 0.4 % and could not be measured with a protractor against the grid. Option (c) needs a map renderer that MapLibre does not have.

### Confirmation
`sheet-layout.test.ts`; the print journey measures two grid lines in the PDF. In a sample of 25 December 2026 three kilometres at 1:25 000 measured 120.02 mm.
