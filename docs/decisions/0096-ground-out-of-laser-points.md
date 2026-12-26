---
status: proposed
date: 2026-12-25
decision-makers: the owner (the estimate: "Estimate it, marked as estimate", 25 December 2026); the rest the M2 build, for the owner at the close of M2
source: M18 plan, T04 and T05; measurements of 25 December 2026
---
# Make ground and surface out of laser points, and mark an estimated ground as one

## Context and Problem Statement
A laser survey is a cloud of points. Its maker may have sorted them into classes: ground, plants, buildings, noise. Many clouds, and most that come from drone photos, have no classes. A pack needs heights of the ground everywhere, also under a house, and can hold the surface with trees and roofs.

## Considered Options
- (a) Only sorted clouds; the planner sorts others in another program.
- (b) Sorted clouds as their maker sorted them, and an estimate of the ground for the others, marked as one.
- (c) Triangles between all ground points, by GDAL, as for contour lines.

## Decision Outcome
Option (b).

- **Cells** have the usual distance between ground points as their side.
- **Ground**: the points of a cell become one, their mean. The height in the middle of a cell lies on the plane that fits the points of the 5 by 5 cells around it best, nearer ones counting more, and never leaves their range. Wider holes, as under a house, are filled from their edges up to 100 m and smoothed. No ground is claimed where no point of any kind lies in a square of 25 m, or of 4 cells where those are larger. Water that was measured counts as ground, as in the height files that agencies make: a lake lies as high as its water.
- **Units**: as the file states them. Heights without a unit of their own have that of the coordinates, for contour lines and drawings too, unless the name of their column names one.
- **Header**: the box of a file of up to 2 million points is taken from the points. A larger file with points beside the box that it states is refused.
- **Stated error**: at least 0.10 m for a marked ground and 0.5 m for an estimated one. What was left out between the points says less (0.05 m in the town below), because it shows neither the error of the flight nor the filled ground under houses.
- **Surface**: the highest point of a cell. Noise, withheld points and wires are left out.
- Option (c) took more than 8 minutes for one square kilometre, where the planes take seconds.
- **Estimate**: a cloud with less than 0.5 % of points marked as bare earth; marked water alone does not count as sorted. A patch larger than a quarter of the survey is no roof. The method and its numbers are `GROUND_FILTER` in `packages/packs/src/point-cloud/ground-filter.ts`. The window says that the ground is an estimate, the error stated is at least 0.5 m, and the manifest marks the source (`isEstimate`). Better heights that are added to a finished pack have no such mark in their format: the title of their source says it.

### Consequences
- Good, because a cloud is one file that gives ground, trees and buildings.
- Bad, because an estimate can be metres off in single places: a ramp onto a roof, a bridge and a rock that stands free.
- Bad, because a cloud is read as often as its area needs passes of 16 million cells, and three times more for an estimate.

### Confirmation
Public points of the USGS (2020), one square kilometre each. The town is compared with the publisher's own heights in cells of 0.5 m, the forest with the ground that its marked points give.

| Cloud | Time | Half of the places within | 95 % within | Root mean square | Largest |
|---|---|---|---|---|---|
| Town, sorted, 21 million points | 20 s | 0.004 m | 0.10 m | 0.07 m | 3.3 m |
| Town, estimated | 38 s | 0.016 m | 0.31 m | 0.39 m | 7.8 m |
| Steep forest, estimated, 43 million points | 65 s | 0.030 m | 0.22 m | 0.19 m | 11.3 m |

`point-files.test.ts` holds both ways to a slope with a house on it.
