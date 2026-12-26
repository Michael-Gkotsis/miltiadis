---
status: proposed
date: 2026-12-26
decision-makers: the M2 build, for the owner at the close of M2; the look is approved (owner's card, 25 December 2026, 21:34 UTC)
source: docs/design/neighbouring-packs.md; docs/plans/M16-neighbouring-packs.md
---
# Cut a large area by zone, then along the grid, into whole packs

## Context and Problem Statement
One pack is at most 100 km long, because the terrain memory, the grid and the accuracy of one zone are built and tested for that. Planners have files for more. How does an area become several packs?

## Considered Options
- (a) Raise the limit of a pack.
- (b) Cut in degrees, along the edges of the files.
- (c) Cut along the borders of the zones, then along multiples of 512 m of the grid.

## Decision Outcome
Option (c).

- **Neighbours of one zone share an edge exactly**, with cells on the same lines, so joining them later copies heights. Along a border of zones the packs reach over it and overlap.
- **No pack is larger than its finest heights allow.** The planner may choose fewer, coarser ones.
- **Each is a whole pack** and names its area and its number (`area`): the owner's choice of 25 December 2026, 22:42 UTC. Heights and contours are read from beyond the cut, so they meet. Laser points, contour lines and single heights (ADR-0096) become one raster for the whole area first; the size shown counts the room for it.
- **One is built after another** into a folder of the area. A stop keeps the finished ones, a failed one does not stop the rest, and what was begun is remembered with the paths of its files, in the application's own folder.

### Consequences
- Good, because no calculation and no format of a single pack changes.
- Good, because each pack can be opened, copied or removed alone.
- Bad, because an original file that is kept is kept in every pack that uses it. The size shown counts it.
- Bad, because calculations do not cross from pack to pack; joining is the way.

### Confirmation
`split-area.test.ts` holds cover, sides and shared edges for random areas; `split-area.parity.test.ts` holds the heights beside a cut; `pack-maker.test.ts` holds stopping, going on and a failed pack; the journey `large-area` does it in the application.
