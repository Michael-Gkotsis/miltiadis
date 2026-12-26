---
status: accepted
date: 2026-12-25
decision-makers: the owner (to build them, 25 December 2026, 21:38 UTC; the design and its pictures, 22:07 UTC; a switch for each, 22:10 UTC)
source: M17-T01 and M17-T02; docs/design/buildings-and-woods.md
---
# Let estimated buildings and woods block, and call what only they hide probably hidden

## Context and Problem Statement
Public heights hold no buildings and no trees. With estimates of both, "visible" was right for 32 to 71 % of the places instead of 2 to 51 % ([measurement](../progress/M17-measurement.md)). Hardly any building has a known height. How do estimates enter a calculation without looking measured?

## Considered Options
- (a) Estimates block like measured heights, and the card warns in general.
- (b) Estimates get a stated error, and with it a margin in which answers are uncertain.
- (c) Each question is worked out over the ground alone and with the estimates; what only the estimates hide is a class of its own.
- (d) A chance for each cell, from many runs with other heights.

## Decision Outcome
Option (c), as the assumption `TER-OBJECT-V1`.

- **One grid.** Ground and objects share cells of 4 m, 8 m in packs of the quality "Smaller" over 50 by 50 km. The objects go into the layers `surface` and `canopy` that exist. No kernel changes.
- **Order of heights:** measured surface, height in the file, floors, one typical height that the planner sets. Woods take the canopy height map (CC BY 4.0).
- **"Probably hidden"** is what the objects hide and the ground does not. Of such places 97 to 99.9 % were hidden in five places measured, for eyes and targets in the open.
- **The margin** comes from the ground alone. Option (b) fails because a tile knows only its worst source: every line in it would turn uncertain.
- **In 3D** estimates are plain blocks from an archive `objects`; the ground is raised only to a measured surface (ADR-0089).
- **The manifest** marks sources that are estimates and counts where the heights of buildings came from.

### Consequences
- Good, because the planner sees where an answer hangs on a guess, on the map and in every output.
- Good, because the kernels, the grid format and the shared memory stay as they are.
- Bad, because each viewshed on such a pack is worked out twice: about 0.1 instead of 0.05 s for 2.5 km on 4 m, and 1.5 instead of 0.8 s for 15 km, as T07 measured. The raster on the map takes twice the memory.
- Bad, because of the places that can really be seen, 2 to 31 % are called probably hidden or dead ground within 2.5 km, against 0 to 6 % today.
- Bad, because "visible" in towns stays right for only a third to a half; the warning stays.
- Bad, because packs of 30 m heights with estimates are larger and slower than those without.

### Confirmation
The tests listed in the design page; T07 repeats the measurement with the finished application.
