---
status: proposed
date: 2026-12-25
decision-makers: the M2 build, for the owner at the close of M2; the look is approved (owner's card, 25 December 2026, 21:34 UTC)
source: docs/progress/M15-reconcile.md; Addition A1 of the M1 plan
---
# Work out the place of a map sheet ourselves, and let GDAL put it there

## Context and Problem Statement
A planner lays a map that was made in CorelDRAW or LibreOffice Draw, or scanned, over the pack, by a few known points. The design of 10 December had our own warper, pyramid and encoder for it. Since then GDAL ships in the application and builds packs in a process of its own (ADR-0070, ADR-0071). Who works out the place, and who draws the sheet there?

## Considered Options
- (a) Both ourselves, as designed.
- (b) Both by GDAL.
- (c) The fit ourselves, the picture by GDAL.

## Decision Outcome
Option (c).

- **The fit** (`domain/georef`) runs in the window, since the planner sees it while a point is moved: how far each point is off, which one does not fit and what was meant there, and the crossing that is under the pointer. "Off by" is the distance between where a point was said to be and where the fit puts it; when one point does not fit, the fit is that of the others, so it shows its whole error and they are not blamed.
- **Paper** chooses the kind of fit: flat (shift, turn, one scale; from three points on an affine one), photographed at an angle, folded or bent. A thin plate spline is not offered: it fits every point, so no error could be named.
- **GDAL** gets a dense set of places from that same fit, never the points of the planner. So what is built is what was shown. It warps, cuts and packs the sheet in the process of the pack builder, one job at a time.
- **Grids**: UTM on WGS 84 and ED50, the Greek Grid, degrees, and "not known", where the points are pressed on the map.
- **A file that states where it lies** (GeoTIFF, tile sets) needs no point. A world file fills four in, since it does not name its system.

### Consequences
- Good, because the accuracy that is stated is that of the sheet on the map.
- Good, because no second warper is written, tested and kept fast.
- Bad, because the place in a GeoPDF is not read: such a sheet is placed by its printed corners.
- Bad, because a change of a point builds the whole sheet again.

### Confirmation
`fit.test.ts` holds the fit against known answers, which NumPy worked out, and against places that are known; `sheet.contract.test.ts` builds sheets with GDAL and looks for their marks on the ground; the journey `map-sheets` finds a line of a drawing on its place, flat and raised.
