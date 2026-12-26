# M17-T01: do buildings and woods make "what can be seen" better?

Measured on 25 December 2026, for the owner's decision, before anything was built. [The last section](#again-with-the-finished-application) has the same measurement with the finished application. The owner asked for woods as well (25 December 2026, 19:46 to 19:47 UTC): "see what we can actual use and make sense and isnt out of place".

## Answer

- **Buildings alone are not worth building.** In towns "visible" is then right for 10 to 22 % of the places, against 2 to 12 % today. Trees hide at least as much as houses do, and they are still missing.
- **Buildings and woods together make a real difference**: from 2 to 12 % right to 34 to 51 % in four places, and from 51 to 72 % in wooded farmland. Within 500 m it is 50 to 76 %.
- **It stays an estimate.** The bar in the plan was half of "visible" right. Over 2.5 km, two of five places reach it. A warning in towns has to stay.
- **It has a price.** Of the places that can really be seen, 44 to 76 % are still shown as visible, against 69 to 85 % today. It is worst in the hilly city: 44 against 74 %. 4 to 33 % are called hidden, against 0 to 6 % today; the rest are uncertain.
- **Measured surface heights are best**: up to 51 to 93 % right. A pack that has them needs no estimate.

Recommendation: build buildings and woods as one piece, as estimates with a typical height that the planner can change. Do not build walls, embankments or bridges.

## How often "visible" was right

The share of places called visible that really are, within 2.5 km. In brackets: within 500 m.

| Place | Truly visible | Today, satellite heights | Laser ground alone | Buildings alone, 8 m | Buildings and woods, 8 m | Measured surface |
|---|---|---|---|---|---|---|
| Dense city | 0.1 % | 4 % (12) | 0.4 % (3) | 18 % (25) | **51 % (59)** | 76 % (77) |
| Hilly city | 0.2 % | 2 % (8) | 0.9 % (4) | 10 % (27) | **34 % (50)** | 51 % (63) |
| Mountain town | 1.6 % | 11 % (21) | 9 % (18) | 20 % (43) | **44 % (57)** | 65 % (75) |
| Open plain with a small town | 1.2 % | 12 % (37) | 2 % (20) | 22 % (47) | **45 % (58)** | 73 % (84) |
| Wooded farmland | 2.2 % | 51 % (59) | 8 % (35) | 55 % (62) | **72 % (76)** | 93 % (94) |

- The last column is an upper bound: these are the same laser heights that serve as truth, thinned to 4 m. A survey with errors of its own, or an older one, does less well.
- "Dead ground" was right for 99.6 % or more in every row within 2.5 km, and for 97.4 % or more within 500 m. That says little, since so few places are visible at all.

What is lost, within 2.5 km, today and with buildings and woods:

| Place | Truly visible places shown as visible | Called hidden |
|---|---|---|
| Dense city | 77 and 73 % | 4 and 11 % |
| Hilly city | 74 and 44 % | 6 and 33 % |
| Mountain town | 85 and 58 % | 3 and 25 % |
| Open plain with a small town | 69 and 62 % | 3 and 20 % |
| Wooded farmland | 79 and 76 % | 0.2 and 4 % |

- The 90 % range of the bold figures is about 3 to 8 points either way.
- **Bare ground from laser is worse than satellite heights** in and near towns: satellite heights hold part of the roofs and trees, a ground model holds none. In the mountain town the two are close (9 and 11 %).
- In open hills without buildings "visible" was already right for 94 to 97 % (ADR-0064). There is little to gain there.

## What matters and what does not

- **The exact height is a second step.** With woods in, true heights of all buildings in place of 8 m for each brought 60 against 51 % right in the dense city. Elsewhere the share of right answers stayed the same, but fewer visible places were called hidden: 27 against 33 % in the hilly city, 16 against 25 % in the mountain town.
- **A larger height is not a better one.** It makes more of "visible" right by hiding more, also what can be seen. The planner needs to know this when changing it.
- **An earlier measurement** in a dense city found 49 to 71 % right with one height of 8 m and 88 to 92 % with true heights ([record](M2-use-test.md)). Its footprints came from the laser heights and so held the trees as well. Outlines of real buildings do not.
- **The cell**: 4 m. With buildings and woods, cells of 2 m gain at most 2 points, 8 m lose 4 to 7, 16 m lose 9 to 17.
- **The source of woods** counts. Woods of OpenStreetMap gave nearly no gain. Land cover in cells of 10 m made "visible" right as often as the canopy map or more often, but called up to 55 % of the truly visible places hidden. The canopy height map is the best balance: its version of 2026 made 3 to 8 points more right than that of 2024, and called up to 6 points more hidden.

## What public data holds

| | Usable? | Found |
|---|---|---|
| Building outlines | Yes | Overture Maps (OpenStreetMap and Microsoft). In five Greek towns 87 to 99 % of the outlines are from Microsoft's images, which packs leave out today. How many buildings are missing was not checked |
| Heights of buildings | No | Nine Greek areas looked at: 0 to 3 % of the buildings have a height, 0 to 8 % only a number of floors. Hence one typical height for a pack |
| Woods and single trees | Yes | Canopy height map by Meta and the World Resources Institute, about 1 m, whole earth, CC BY 4.0. It would be a new data source |

Research maps that estimate the height of each building exist (GlobalBuildingAtlas, 3D-GloBFP), with errors of about 4 m in Europe for the first. Whether they come close to true heights was not tested; that would be a later step.

## Each kind of object

"Hides alone" is the share of lines blocked by nothing else, within 500 m: what would be lost by leaving the kind out if all others were known exactly.

| Kind | Hides alone | Data | In the 3D map | Advice |
|---|---|---|---|---|
| Buildings | 0.2 to 2.3 % | Good outlines, no heights | Plain blocks fit well | Build, with woods |
| Everything else over 2 m, mostly trees | 5 to 27 % | Good | See-through green blocks fit; their stepped edges need work | Build |
| Tree lines and hedges on the map | 3.3 % on the plain, else about 0 | The canopy map holds them already | Same as woods | Comes with woods |
| Walls on the map | under 0.05 % | Few, no heights | Too thin for a cell of 4 m | Leave out |
| Bridges on the map | up to 0.1 % | Lines without heights | As solid blocks they would close the road below | Leave out |
| Low things under 2 m: cars, hedges, fences, walls that no map has | 0.1 to 1.2 % | None | Too small to draw | Leave out |
| Embankments | Not measured apart: they are part of the ground | Only in laser or drone heights | Shown by such heights already | Nothing to build |

## Three ways to show a town in 3D

Tried in the real application on the mountain town with an aerial photo (a trial that is not in the code).

| | Looks | "Visible" right, all on laser ground |
|---|---|---|
| Ground heights only | Roofs of the photo lie flat and bend over slopes | 9 % (18) |
| Surface heights | True shapes with the photo on them; from near by walls look melted and trees like cones | 65 % (75) |
| Blocks on the ground | Clean and easy to read, plainly a model; no photo on roofs | 36 % (59) |

**A roof that the photo paints on the ground** disappears under the block that stands on it. Where the outline and the photo do not match, or no outline exists, a strip or a whole flat roof stays visible beside the blocks. An aerial photo also shows tall buildings leaning, which makes such strips wider.

## Cost

One city area of 63 km², on the build container (4 cores), with the application's own calculation.

| Cell | Heights | Buildings and woods | Viewshed of 2.5 km without and with them |
|---|---|---|---|
| 2 m | 8.7 MB | 1.2 MB | 143 and 161 ms |
| 4 m | 3.3 MB | 0.4 MB | 41 and 44 ms |
| 8 m | 1.1 MB | 0.1 MB | 26 and 23 ms |

- They add about 12 % to the heights in the pack, and next to no time.
- The cost is in the cell. A pack of satellite heights has cells of 16 or 32 m unless it is an exact one. Going to 4 m makes a viewshed slower: in an earlier measurement one of 15 km took 0.4 to 1.5 s against 0.04 to 0.07 s.
- Memory of the whole process rose by up to 0.1 GB at 4 m; this is a rough figure.
- Drawing the blocks on a graphics card was not measured. The container has none.

## How it was measured

- **Truth**: laser heights of the surface in cells of 1 m (Canada's HRDEM mosaic, New Zealand's LINZ surveys), places of 8 by 8 km.
- **Lines**: 200 eyes at 1.7 m in the open in each place, each with 1,600 targets of 2 m within 2.5 km and 800 within 500 m, on open ground.
- **Model**: Copernicus GLO-30 ground, outlines from Overture 2026-12-16, one height of 8 m chosen beforehand and not fitted to the place, "uncertain" within 1.2 m on satellite heights, as in the application, and within 0.1 m on laser heights.
- **Check**: 3,000 lines on a real pack with a surface layer gave the same class in the application's kernels and in this calculation for 99 % of them.
- **Two canopy maps**: the figures on cells use the map of 2024, all others with woods that of 2026.
- **Review**: an independent reviewer checked every figure and the method, and wrote a ray calculation of their own that agreed on 99.8 % of 3,000 lines. What the review found is corrected here.

What this does not show: no open laser heights of a Greek town were found, so Greek figures are carried over from other countries. The laser surveys, the photo and the canopy map are of different years. Leafless trees count as solid.

The scripts and full result tables are kept with the project's files (`m17-buildings/`), not here.

## Again with the finished application

On the evening of the same day (T07) the application itself answered: two packs built by `packs/make.sh`'s builder from the free sources (Copernicus ground, Overture outlines, canopy map version 2, 8 m where no height is known), and 240,000 sight lines in each, for an eye of 1.7 m and a target of 2 m. The truth is the same laser heights at 1 m. In brackets: within 500 m.

| Place | "Visible" right, over the ground alone | "Visible" right, with buildings and trees | Truly visible places shown as visible | "Probably hidden" right | "Hidden" right |
|---|---|---|---|---|---|
| Dense city | 4 % (13) | **57 % (60)** | 89 % (86) | 99.9 % (99.5) | 100 % (99.9) |
| Mountain town | 11 % (22) | **43 % (54)** | 81 % (90) | 98.5 % (98.4) | 100 % (99.9) |

- That is what T01 promised: 51 and 44 %, with 3 to 8 points either way. The dense city is better by the heights that Overture knows for a quarter of its buildings.
- More of the truly visible places are found than in T01 (73 and 58 %), since the application calls a place uncertain only within the error of its own heights, and T01 took a wider margin.
- The same sight lines were worked out by another program, which shares no code with the application and made its own raster of blocks. Both say the same for 99.9 % of the lines in the dense city and 99.3 % in the mountain town; where the line clears or misses by more than 1 m, for 99.96 and 99.66 %.
- A viewshed takes about twice as long with estimates, since it is worked out over the ground alone as well: 66 to 73 ms in place of 30 to 44 ms for a range of 2.5 km, and some 400 in place of 190 ms for 8 km, cut by the edge of the pack, on this machine with three threads and cells of 4 m. A pack with a measured surface takes no longer.

### A made-up town with known heights

A made-up hilly town of 4 by 4 km, with 2,291 houses of known height, floors or neither and with 120 woods drawn at random (many overlap), went through the builder and the service. Another program, written from [the assumptions](../assumptions/terrain.md) alone and in floating point, worked out the same from the heights that the town was made of.

| What | Compared | Same side |
|---|---|---|
| Sight lines, with houses and woods and over the ground alone | 40,000 lines each | all; the smallest gaps differ by at most 1.5 mm |
| Class of those lines, "probably hidden" among them | 40,000 | all but one, which lies at the limit of the margin |
| Viewsheds with a line to each cell | 4 places, about 1.6 million cells, twice | at least 99.998 %; all where the gap is over 0.1 m |
| Viewsheds as the application makes them, by rays | the same | 99.74 to 100 %, as `TER-R2-OWNER-V1` says |

The comparison on the real packs above took the nearest cell in place of a height between two cells; on this town that accounts for all of its difference.

### Time and memory

Made-up packs of 30 by 30 km, and for the two longest ranges of 43 by 43 km, in cells of 4 m with 3,600 houses, an eye in the middle, and three threads (two for the longest). The memory is that of the smallest setting, 256 MB of working memory; the larger settings took as long and counted the same cells.

| Range | Over the ground alone | With estimates |
|---|---|---|
| 2.5 km | 0.04 s | 0.10 s |
| 8 km | 0.41 s | 0.72 s |
| 15 km | 0.80 s | 1.5 s |
| 17 km | not measured | 3.4 s |
| 30 km | not measured | 3.4 s |

Before the review the ranges from 8 km on failed with estimates on that setting, since the parts on the map stayed in the working memory. Large parts are now copied out of it as soon as they are drawn, which takes up to some 310 MB elsewhere while such a view is on the map. Where the two runs of a wide band do not fit side by side, the first one steps out of the working memory meanwhile.
