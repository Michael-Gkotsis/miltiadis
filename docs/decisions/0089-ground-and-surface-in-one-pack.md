---
status: proposed
date: 2026-12-25
decision-makers: the M2 build, for the owner at the close of M2; asked for by the owner's words on drone packs (25 December 2026, 14:30 UTC) and pictures of roofs that ran down a slope (20:03 UTC)
source: M2 plan, section 1.9, T185 and T186
---
# Keep the ground and the surface apart in a pack, and raise the map in 3D to the surface

## Context and Problem Statement
A drone survey and many laser surveys give two files of heights: the bare ground, and the surface with trees and buildings. The analysis reads both from the grid. The map in 3D knew the ground only, so a photo of a house lay flat on the slope under it. Which file is which, and what does each part of the application use?

## Considered Options
- (a) The surface takes the place of the ground everywhere.
- (b) Both in the grid; the map in 3D is raised to the bare ground.
- (c) Both in the grid and as archives of the map; the map in 3D is raised to the surface when the pack has it.

## Decision Outcome
Option (c).

- **Which is which.** A file with `dsm`, `ndsm` or `surface` in its name is the surface when ground of about the same detail lies under it. The planner can say otherwise in the window. The plan also wanted the heights compared; that is not built, for surveys name these files so.
- **The grid** holds the ground, and the surface as height above it, as the plan has it. An observer stands on the ground of their cell; trees and buildings block (`TER-BLOCK-V1`).
- **The archive `surface`** is new in version 3 of the manifest: the ground with the surface over it, in the encoding of `elevation`. Only the map in 3D reads it. Where the surface file has no height, it is the ground.
- **Hillshade, contours and slope** stay those of the bare ground.
- **The stated error** counts for both files, as the window asks for one figure. Without an error of the surface, a sight line would have no margin.
- **Detail.** The archives of an exact pack go down to the cell of its grid, 0.125 m for a drone survey; they ended at 1 m.

### Consequences
- Good, because houses and trees stand up in 3D, and a sight line that is blocked by a roof is seen to be.
- Bad, because walls show stretched photo: heights on a grid have no walls, and the photo is taken from above.
- Bad, because roads, grid lines and drawings are painted on the surface and climb over the trees that hide them.
- A place inside a building stands on the ground there, so its end of the sight line lies inside the building.
- The second archive takes room: a drone survey of 0.4 km² has 14 MB of ground and 17 MB of surface beside 161 MB of photo.

### Confirmation
`from-files.test.ts` builds a pack of both files; `build-style.test.ts` holds what the ground is raised to.
