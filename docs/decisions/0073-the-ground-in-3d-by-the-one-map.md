---
status: proposed
date: 2026-12-25
decision-makers: the M2 build, for the owner at the close of M2
source: owner's words, 25 December 2026, 11:07 to 11:18 UTC; M2 plan, T39 to T44
---
# Show the ground in 3D in the one map, from the heights of the pack

## Context and Problem Statement
The owner wants the same tools on a flat map and on real hills, and above all to see where a sight line passes over a hill or meets it. ADR-0015 chose MapLibre's terrain for relief. How does the application use it?

## Considered Options
- (a) MapLibre's terrain in the one map, switched on and off.
- (b) A second view with a 3D engine beside the map.
- (c) Photographic 3D tiles of a provider.

## Decision Outcome
Option (a). There is no new dependency, and every tool, layer and drawing stays the same object in both modes. Option (c) is ruled out: the terms of the known providers forbid use without a network, and an application that never connects cannot use them.

- **On the ground:** lines, areas and rasters are painted into the tiles that are laid over the hills. The analysis layer does so through `renderToTerrainTile`, which MapLibre calls experimental.
- **In the air:** a layer of our own draws a sight line with the depth of the ground. What a hill hides is drawn faint, not left out.
- **The curve of the earth:** the ground in 3D has none, the calculation has. The line sags by the same amount, so the gap that is seen is the gap that was calculated.
- **Raised heights:** 1, 2 or 3 times, for the eye only. The scale bar says so while it is not 1. No calculation reads it.
- **Added heights** shape the ground too: the application makes those tiles from the archive and the terrain service's own heights, so the ground that is seen is the ground that is calculated with. Contours and hillshade stay those of the pack (ADR-0068).
- **At every start the map is flat**, so that a machine that is slow in 3D is never stuck in it.

### Consequences
- Good, because the flat map is not touched: without 3D none of this is drawn or loaded.
- Bad, because 3D costs the graphics card more. It can be left at any time.
- Bad, because heights of 30 m look soft from near by. The picture is as good as the data.
- Bad, because outside the pack there are no heights, so its edge looks cut.
- Textured models of buildings, as a drone survey can give, are not in this decision. They would need more than MapLibre's terrain, and are the owner's to decide.

### Confirmation
The 3D journey, `air.test.ts` (seen part, meeting place, gap), `build-style.test.ts` (a flat map has no source of the ground), `ground-tiles.test.ts` and `show-heights.test.ts` (added heights), `app.frame.pan-zoom` in `budgets.json`.
