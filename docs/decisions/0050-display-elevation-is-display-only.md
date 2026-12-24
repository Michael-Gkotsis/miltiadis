---
status: proposed
date: 2026-12-24
decision-makers: Michael Gkotsis (owner)
source: M1 plan sections 3.5, 9.3 and 13.3 (question 6) (no DR or PA id)
---
# Use the display elevation for pictures only

## Context and Problem Statement
A pack holds elevation twice over its life: tiles for the hillshade, and from M2 grids for analysis. May a number on screen come from the tiles?

## Considered Options
- The tiles are a picture; numbers come from the analysis grids only.
- Read elevation and slope at the pointer from the tiles at M1.

## Decision Outcome
Chosen option: "the tiles are a picture", because they are resampled to Web Mercator and their empty cells are filled. Heights are Terrarium-encoded in steps of 1/64 m, fine enough that hillshade shows no terraces. The status bar shows no elevation and no slope until M2.

### Consequences
- Good, because no filled or resampled value can reach an analysis.
- Bad, because the planner sees no height at the pointer until M2.

### Confirmation
Nothing in the application decodes a height: the elevation source feeds the hillshade layer only. The builder keeps the holes in its working raster, from which M2 reads. The plan also asked for a lint rule that bans `pmtiles` outside `shared/map-adapter` and `tools`; no such rule exists yet, so this rests on review.
