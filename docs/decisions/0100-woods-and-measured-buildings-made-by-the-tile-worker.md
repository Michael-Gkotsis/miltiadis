---
status: accepted
date: 2026-12-26
decision-makers: the owner (both looks, from pictures of a trial, 26 December 2026, 07:50 UTC)
source: the owner's pictures of 26 December 2026, 02:48 to 02:51 UTC; docs/design/buildings-and-woods.md
---
# Raise the ground to woods and stand measured buildings upright, made in the tile worker from what a pack holds

## Context and Problem Statement
In 3D, a measured surface raised the ground to its roofs (ADR-0089): every wall was a slope with the photo smeared down it, and the slope colours and paths ran over the roofs. Estimated woods stood in pieces of 32 m, which looked like steps on a hillside (ADR-0094). The owner chose, from pictures, upright walls with the photo on the roof, and woods as one tinted surface. The question put to them said that packs would need a new kind of data. How are both made, and from what?

## Considered Options
- (a) The pack builder writes the shapes of roofs into a new archive.
- (b) The application makes the shapes from the outlines in the base map, the measured surface, the bare ground and the photo.
- (c) MapLibre's own extrusions, with one height for each building.

## Decision Outcome
Option (b). Every pack with a measured surface already holds all four, so nothing is written twice, no format changes, packs that exist show it at once, and older versions of the application are not affected.

- **The ground.** The map in 3D stands on tiles that the tile worker makes from those of the packs (`relief` in `pmtiles/pack-ground.ts`): woods are added as one smoothed surface, and from zoom 13 of the heights on (some 7 m on the ground; about zoom 15 of the map) buildings with an outline are taken off, with the ragged strip that a survey sees beside a wall. Trees stay as they were measured, and so does a building without an outline.
- **Buildings.** On every tile of the drawn ground whose heights are without them, and on no other, the worker gives triangles: a roof of the measured height, smoothed only within its own building, up to the outline, and walls along the outline. An outline with less than 2 m on it is no building. A layer of our own draws them, with the photo on the roofs and plain grey on the walls.
- **Woods** use the pieces of the archive `objects` as they are. The flat tint keeps the colour that the blocks had.
- **One switch** as before, "Buildings and trees in 3D", for all of it.

Option (c) carries no photo, and gives a church and its nave one height.

### Consequences
- Good, because the packs that planners have look better without being built again.
- Good, because the shapes follow the level of zoom: a building far away costs little.
- Bad, because the shapes are made again each time a tile comes into view, in the worker, where they wait for each other.
- Bad, because each tile of buildings holds a part of the photo on the graphics card a second time.
- Bad, because from far away the buildings are still smooth bumps, and change into bodies as the view comes near.
- Bad, because on a very large screen the photo on far roofs is half as sharp: beyond 40 tiles the far ones are taken coarser. None is left out.
- Bad, because which ground is drawn is read from inside MapLibre (`relief/roof-tiles.ts`), to be looked at with each update of it.
- Bad, because a survey with cells of about 8 m or more has no heights that fine, so its buildings all stay bumps.
- Bad, because a building without an outline in the base map stays a smooth bump.
- For the eye only: sight lines and viewsheds go on reading the grid (ADR-0094), whose cells are not these shapes.

### Confirmation
`workers/standing/standing.test.ts`, the two tests of the ground in `pmtiles/protocol.test.ts`, one of which holds that a building is in the ground or a body at every zoom, and the figures in `docs/performance/ground-3d-M2.md`.
