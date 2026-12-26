# Buildings and woods with estimated heights

The design of M17-T02. The owner decided on 25 December 2026, 21:38 UTC, after the [measurement](../progress/M17-measurement.md): build both, as simple estimated blocks, and test them only with data that costs nothing. The owner approved this design and its pictures the same day, 22:07 UTC. The decision record is [ADR-0094](../decisions/0094-estimated-buildings-and-woods.md).

## What the planner gets

- A pack of a town or of woodland hides behind houses and trees, not only behind the ground.
- What only an estimate hides has a class of its own, **Probably hidden**, on the map, in the figures and in the words of a sight line. "Dead ground" stays what the ground hides. In a pack whose surface is wholly measured nothing changes: what it hides is dead ground, as today.
- In 3D estimated buildings are plain grey blocks, and woods one green surface at the height of their trees. Buildings that a survey measured stand upright with the photo on the roof ([ADR-0100](../decisions/0100-woods-and-measured-buildings-made-by-the-tile-worker.md)).
- Every detail that costs speed is behind a switch (the owner, 25 December 2026, 22:10 UTC: "So we can retain and warn about performance"). "Buildings and trees block" works everything out over the bare ground when it is off, and "Buildings and trees in 3D" shows the bare ground. Both hold for measured surfaces too, and each says in one line what it costs, from measured figures.

## Words

**Estimated** is every height of a building or tree that no survey of this ground gave: a typical height, floors times the height of one, and the canopy map, which a model made from pictures. A height written in the outline file is estimated too, since nobody says how it was found. **Measured** is a surface model or laser points.

## Cells

- A pack with estimated objects has its whole grid in cells of 4 m, or finer where its ground heights are finer. Above 50 by 50 km a pack of the quality "Smaller" takes 8 m, which made "visible" right 4 to 7 points less often; an "Exact" one keeps 4 m. The grid has room for 4 m up to 100 km: the limit is there for size and time.
- **How two cell sizes meet: they do not.** Ground heights of 30 m are brought onto the cells of 4 m by the curve that exact packs already use (ADR-0088), and the objects stand on them. The kernels read ground and surface at one address, so no kernel, page table or grid format changes. The builder does: `gridPlan` never takes a cell finer than the data, and only exact packs use the curve (`heightResampling`). The ground gains no detail by it, and the card goes on naming the source and its error.
- A cell is a building when outlines cover at least half of it, and a wood when the mean canopy height in it is over 3 m. Where both are, the higher counts. These are the rules that were measured.
- **Two layers.** `surface` holds the height of whatever stands there, and `canopy` the trees, in cells where a tree is the higher. So a card can say "building" or "tree", and M5 has its canopy for concealment.
- Heights end at 63.5 m, the most that the format holds. Blocks are cut there as well, a tap on one says so, and the manifest counts the cells.
- Cost, measured on 63 km²: 3.7 MB for heights and objects. A pack of 50 by 50 km comes to about 150 MB, worked out from that. One viewshed of 2.5 km took 44 ms, and one of 15 km on 4 m takes 0.8 s against 0.04 to 0.07 s on cells of 16 or 32 m. Each question is worked out twice (below): 0.1 s for 2.5 km, 0.7 s for 8 km and 1.5 s for 15 km, [measured](../progress/M17-measurement.md#time-and-memory) in open hills; the quick first answer still comes at once.

## Where a height comes from

In this order; the first that there is counts:

1. A measured surface of the planner. Where it covers the ground, no estimate is used.
2. The height in the outline file.
3. Its number of floors times the height of a floor, 3 m unless the planner changes it.
4. The typical height, 8 m unless the planner changes it.

Woods take the heights of a canopy file, in whole quarter metres. They were as good as one height of 8 m (within 1.6 points) and called fewer visible places hidden (up to 3 points). Wood outlines without a canopy file block nothing: woods of OpenStreetMap gave nearly no gain.

"New pack from files" shows how many buildings have which kind of height before it builds, and says that a larger height hides more. A file of canopy heights is recognised by `chm` or `canopy` in its name, and the planner can say it of any raster.

`packs/make.sh` fetches two things more:

- **Outlines from Microsoft**, which Overture publishes with those of OpenStreetMap and which packs leave out today. In five towns looked at they are 87 to 99 % of all buildings. They are drawn on the map as well, so that a block never stands where the flat map shows nothing.
- **The canopy height map** of Meta and the World Resources Institute, version 2 of 2026, CC BY 4.0, whole earth, about 1 m. It is a new source, which the owner approved. Its credit goes into the manifest and "Sources".

## How sure an answer is

The estimates get no margin. A stated error of 3 m for all buildings would make every line in the tile uncertain, also one over open fields, because a tile knows only its worst source. So the ground alone gives the margin (`TER-MARGIN-V2`): for ranking only, the service counts the error of an estimated source as 0 when only `surface` or `canopy` use it, never when the ground does, while the manifest and the cards say that it is not stated. Where one layer holds a measured surface as well, the error of that survey counts for the whole layer.

Instead each question is worked out twice, over the ground alone and with the objects:

| | Over the ground alone | With the objects | Answer |
|---|---|---|---|
| 1 | either is not known | | No heights |
| 2 | hidden | any | Dead ground |
| 3 | not hidden | hidden | **Probably hidden** |
| 4 | not hidden | uncertain | Uncertain |
| 5 | not hidden | visible | Visible |

The first row that fits counts, cell by cell. What this takes:

- **One request, one level.** Both runs are one request of the service, on the level that the run with objects needs, so that neither cancels the other and their cells match.
- **Viewshed on the map.** The target height is changed without a new request, so the shader reads two rasters and gives the class; it gets a fifth class and the pattern of broken stripes. Memory for the raster doubles, on the graphics card too. The counts come from both rasters.
- **Several places, and "seen along".** A cell counts as seen when a place sees it with the objects. "Probably hidden" is what nobody sees, nor perhaps sees, with the objects, but somebody would over the ground alone.
- **Kept answers.** The project file goes on saving "hidden"; the finer class is worked out again when the project opens, as every answer is.
- **The switch** chooses between the block modes `surface` and `bare` that exist. Off, the ground alone is asked, once.

Measured with the method of T01, buildings at 8 m and woods at their own heights, targets of 2 m, on Copernicus ground:

| Place | Hidden by the ground, within 2.5 km (500 m) | of these, right | Hidden only by an estimate | of these, right |
|---|---|---|---|---|
| Dense city | 94 % (69) | 100 % (99.9) | 6 % (27) | 99.9 % (99.5) |
| Hilly city | 85 % (64) | 100 % (99.8) | 14 % (31) | 99.6 % (99.5) |
| Mountain town | 80 % (55) | 99.9 % (99.9) | 16 % (31) | 98.2 % (98.1) |
| Open plain with a small town | 56 % (15) | 99.9 % (97.9) | 40 % (52) | 99.5 % (97.4) |
| Wooded farmland | 93 % (37) | 100 % (99.9) | 3 % (23) | 98.4 % (97.6) |

So "probably" is a careful word here: at least 97 of 100 such places are hidden, for an eye and a target in the open. Places inside woods and buildings were not measured. That is partly because so few places in a town are visible at all. The weak answer is still "visible": right for a third to a half in towns. The card says so while a pack has estimates.

The new model assumption, approved by the owner, in words for a planner (T05 puts it into `docs/assumptions/terrain.md`):

> **TER-OBJECT-V1: estimated buildings and trees.** Where no survey gives their heights, buildings stand as solid blocks of the height in the map data, of 3 m for each floor, or of one typical height that the maker of the pack chose, and trees as solid blocks of the canopy map. **Effect:** what only they hide is called "probably hidden". Gaps under trees, leafless woods, sheds without an outline and buildings newer than the data are not known. A larger typical height hides more, also what can be seen.

A pack with a measured surface in one part and estimates in another gives "Probably hidden" for everything that objects hide, since one layer holds both.

**Both ends stand on the ground.** When the eye or the target is in a cell with an object, the card says "This place is inside a building or among trees; the eye is on the ground there." Looking from a roof stays out of scope.

## The map in 3D

- An archive `objects` holds the blocks: buildings with height and kind of source, and woods in pieces. It is read only in 3D.
- A block of a building has the height that the calculation starts from. Woods are drawn more coarsely than they are calculated: shapes of 8 m cells of which half is wooded, cut into pieces of 32 m, each with the mean height of its trees to 4 m. Joined cells of 4 m gave 600,000 areas in one city, seven times as many as the pieces, and took more than three times as long to build. Single trees fall away in 3D and still count in the calculation.
- MapLibre puts a block at the height of the ground under its middle and lets its walls reach 10 m into the ground. Woods were drawn like that at first, in pieces so that none hung in the air on a slope, and looked like steps. Since 26 December 2026 the owner has them as a surface: the ground itself is raised to the trees, smoothed over some 8 m, and tinted. It stays bare under a block, or the house would stand on the tops of the trees beside it.
- A tap on a block, with no tool in hand, says in the short line under the map what it is, how high, and how the height was found.
- Where the pack has a measured surface, no block is drawn. A building with an outline in the base map is taken off the ground and stands as a body: walls along the outline, the roof at its measured heights with the photo on it. Trees, and buildings without an outline, stay part of the ground. An outline on which the survey found less than 2 m is no building. All of it is made in the tile worker from what the pack holds, so no format changed, although the question to the owner had said that one would.
- The shapes are for the eye. Sight lines read the grid: a line can end a cell before or behind the wall that is drawn.
- The switch covers all of it.
- "Buildings and trees in 3D" in the left panel switches the blocks. They change no answer; the other switch does that.
- A roof in the photo beside a block stays flat on the ground when outline and photo do not match. That is not mended.
- Drawing speed: in software, without a graphics card, a frame of a mountain town and of a wooded slope took as long with the blocks as without them, within what two runs differ, since drawing the ground takes nearly all of it. On a graphics card it is not measured yet, so the switch gives no figure and says what to do when the map moves slowly. Blocks are read from zoom 14 on, so only what is near by is drawn.

## Nothing looks measured that is guessed

| Where | What it says |
|---|---|
| Manifest | How many buildings have a height, floors or neither; both typical values; which sources are estimates |
| Sources window | The same in words, with the credits |
| Viewshed, exposure, "seen from", "seen along" | "Probably hidden" with its own pattern and share |
| Sight line and profile | Buildings grey, trees green, "estimated" beside them, and what would be seen over bare ground |
| Kept answers, print, pictures, videos | The same class in the legend, and "Buildings and trees: estimated heights" under the map |
| 3D | Plain blocks, and the same line on the map |

## What changes in formats

One new version of the manifest. [M16](../plans/M16-neighbouring-packs.md) plans version 4 as well, so both go into one version, by whichever comes first.

- `sources[].isEstimate`: whether the heights were worked out by a model or a rule and not measured. [M18](../plans/M18-more-source-files.md) uses it too, for ground that a filter finds among unsorted laser points, so it says nothing about buildings by itself.
- `analysisGrid.objects`: null, or the counts `withHeight`, `withFloors`, `withTypical`, and `typicalMm`, `floorMm`. Where it is not null, what only the objects hide is "Probably hidden".
- `layers[].key` takes `objects`.

Agreed with M16 for the same version: this milestone writes the schema of `terrain-pack` and the step from 3 to 4. M16 adds `joinedFrom` (empty after the step) and `area` (null after it), and writes the shape of an overview, a `kind` of its own, in its own file. M18 adds the value `height` to the shapes of a file. When packs are joined, the counts add up, and `typicalMm` and `floorMm` become null where the parts differ. A building across the border may then count twice, so the figures of a joined pack read "about". A pack that uses none of the new fields is written as version 3, so that it still opens in older versions. While only some of the fields could be shown, the application refused a pack with one of the others, as one of a newer version. All of them are shown since M16 came in.

The formats of the grid files and of the project, the kernels, the shared memory and the channels stay as they are. Packs made before go on opening and give the same answers. No new package is needed.

## Test places and cost

Everything is free of charge and needs no account: the five places of the measurement, whose laser heights are open data of Canada and New Zealand. Two become packs to try: the mountain town, with photo, and the dense city. No Greek place is needed for the tests. All these sources ask for a credit line, which the pack carries.

## Tests

Eight were allowed, and no new journey. Seven are written: the viewshed against a program that shares no code is a part of the [measurement](../progress/M17-measurement.md#again-with-the-finished-application), and the test of the service holds each cell against the answers of two measured packs. The steps with a house of unknown height went into the journey "New pack from files", which builds its pack with the programs of the package.

| Test | Holds |
|---|---|
| Synthetic town, builder | Outlines and canopy become the right cells and heights, in the order above, against known answers |
| Synthetic town, no estimate where a surface is measured | The order of sources at a border |
| Manifest | The new fields, and the step from the version before |
| Service, sight line | The rows of the table of answers, and the margin of the ground alone |
| Service, viewshed | The same, cell by cell |
| Service, open country | With and without an empty object layer, the same bytes on the same cells |
| Words of the cards | Every outlet that shows the class says "estimated" |
| Style of the map | Blocks and woods only in 3D, never over a measured surface |
| Ground and bodies in 3D (ADR-0100) | Woods without a step at a tile's edge; a building off the ground and a tree left on it; walls on the outline, a roof without the blurred edge, once over two tiles; which tiles the ground is made of |

The exit list of the plan says "In open country the results do not change by one byte". A pack with estimates has finer cells than one without, so this can hold only on the same cells. The owner accepted it with these words.

## Left out

Walls, bridges, embankments (the ground data has them or not), roofs with a slope where heights are estimated, looking from a floor, a switch for leafless trees, and research maps that estimate each building's height. The last could be a later step; the measurement found that exact heights matter less than having the woods.
