---
status: proposed
date: 2026-12-25
decision-makers: the M2 build, for the owner at the close of M2
source: M2 plan section 7.5 (change C11); PERF-REN-10
---
# Draw analysis rasters from raw values in one custom layer of the map

## Context and Problem Statement
A viewshed has millions of cells, and the target height, the margins and the dead ground switch change how they look. How do rasters reach the map?

## Considered Options
- (a) A picture coloured in a worker, given to MapLibre as an image source.
- (b) One custom WebGL2 layer that colours raw cells in a shader.

## Decision Outcome
Option (b). A raster goes to the graphics card once, over several frames when it is large. The shader works out the class of a cell as `classify.ts` does, in whole numbers. A class has a pattern as well as a colour. Rasters lie under the contours and the lines of the map.

The edges between classes are drawn smooth, and a switch shows the exact cells (owner, 25 December 2026). The shader weighs the nine cells round a place; the numbers in the cards stay those of the cells. A slope that stands alone keeps its class at the middle of its cell, so a steep cell is never smoothed away. Slope tiles carry a margin of one cell of their neighbours, or their edges would show.

Features draw through the port of `shared/map-adapter/analysis` and never see WebGL.

### Consequences
- Good, because a new target height changes one number and is drawn in the next frame.
- Good, because no coloured copy is kept.
- Bad, because the shader repeats a rule of the engine (`classify.ts`), and no test compares the two; both files name the other.
- Bad, because WebGL refuses views of shared memory, so rows are copied through a buffer.

### Confirmation
`analysis-layer.test.ts` (each raster gives its bytes back once); the terrain journey; `app.frame.viewshed-running` in `budgets.json`.
