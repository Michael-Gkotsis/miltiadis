---
status: proposed
date: 2026-12-25
decision-makers: the M2 build, for the owner at the close of M2
source: M2 plan section 4.16 (change C12); the owner's card "Convert it in the app" of 24 December 2026, 19:29 UTC (Q8)
---
# Keep better heights as patches beside the pack, converted by the application

## Context and Problem Statement
A planner gets a better survey of a part of the area, often in another coordinate system or cell size. Making the whole pack again is slow, and its sources may be gone. How do the new heights get in?

## Considered Options
- (a) Write them into the pack.
- (b) A patch beside the pack that holds only its own cells, refused when its file does not fit.
- (c) As (b), but GDAL in the application brings the file onto the cells of the pack.

## Decision Outcome
Option (c). The newest patch counts first, then the older ones, then the pack; they are put together when a tile is read. A patch can be removed at any time. How the edge meets the heights of the pack is measured and shown, never smoothed.

A pack on a disk that cannot be written has its patches in the application's own folder. A pack is opened with at most 64.

### Consequences
- Good, because the pack itself is never changed.
- Good, because a planner needs no other program.
- Bad, because converting works heights out anew, so they differ a little from the file.
- Bad, because the drawn map keeps its old contours and hillshade; only calculations use the patch.
- Good, because heights that count from the ellipsoid (satellite receivers) are converted to the sea with the geoid EGM96, which ships with the application (owner's card of 25 December 2026, 06:19 UTC). This adds an error of up to about 1 m, which the stated error includes.
- Bad, because heights above the sea are still refused over a pack that counts from the ellipsoid. No pack made from files does.

### Confirmation
`packages/packs/src/from-files/from-files.test.ts`; `packages/terrain/src/cache/tile-cache.test.ts` (which heights count); `new-pack.journey`; [format page](../formats/terrain-patch-v1.md).
