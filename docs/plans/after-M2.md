# What M3 to M14 find after M2

Written 26 December 2026, from the code of M2. Task T00 of each later milestone reads this page first. Where a plan names something of M2 that this page gives another name or shape, this page is right. What moved forward from later plans is in [map-finish.md](map-finish.md) and [map-projects.md](map-projects.md); every difference of M2 from its own plan is in [M2-reconcile.md](../progress/M2-reconcile.md).

## 1. The terrain engine

| A plan says | The code has | For |
|---|---|---|
| `TerrainService.losBatch()` | `sightsFrom()`: one place and many targets in one job. `tk_los_batch` takes any pairs; a request for free pairs is still to be made | M6, M8, M14 |
| `viewshed({ algorithm, limits, targetHeightMm })` | The same, with `method: 'rays'` or `'exact'`. The answer comes in parts, in bands from near to far, each with the counts of its classes at the target height | M5, M6 |
| `classifyAtTargetMm`, a last phase that M6 adds | Not needed for the counts, which every part has. Classes cell by cell come from the words of a part and `VIEW_CLASS`, on the window's side in the shader | M6 |
| `DerivedTileStore`, `ensure`, `registerKind` | Not there. Slope tiles are made by the service and stamped with the checksums of the nine tiles around them. M5 makes the general store and moves the slopes into it | M5, M9 |
| `LayerCachePort`, with a disk tier to follow | `layer-cache/`: the memory tier and its key, without a port. M6 draws the port when the second tier comes | M5, M6 |
| `DisplayLayerPort` | `AnalysisLayer` in `shared/map-adapter/analysis/`, with two kinds, a viewshed and classes. A new kind adds its branch of the shader. It is drawn in 2D and in 3D | M5, M13 |
| `JobClass` | `JOB_CLASS`: interactive, simulation, background | M14 |
| `InflatePort` (M2), Rust inflater to be exposed | `tk_tile_decode` inflates tiles only. M12 defines its port itself | M12 |
| The window holds the terrain service | The service has a worker of its own (`workers/terrain/`); the window sends typed questions through `shared/worker-client` | M5 to M9 |
| ABI number raised first by M5 | It is 3 since M02-T63. Each number that a later plan names moves up by one | M5, M7, M8, M10 |
| Exposure counted in M5 | `exposure()` counts up to 64 views on one level (ADR-0081) | M5 |

There, as the plans say: `setConcurrency`, the `TileSource` chain, the three memory classes, `profile()` and `heightsAt()`.

## 2. Packs

- **Several packs lie on one map, and one of them is worked in** (ADR-0091). Every calculation stays in that one and says where its edge cuts it off. A scenario therefore names one pack, as M3 plans.
- **A pack can be made again, joined or split** (ADR-0092, ADR-0093). The result has a new uid and a new content hash, although it holds the same ground. M3 has to say what a scenario does when its pack is gone and another covers its ground. Map projects already do this: they open on the other pack and list which answers changed. M3 follows them unless T00 finds a reason against it.
- **The manifest has version 4**: ground and surface side by side (ADR-0089), joined packs, and the layers of drawings as the planner named them.
- **Buildings and trees have estimated heights** (ADR-0094) in the layers `surface` and `canopy`. A sight line knows "probably hidden", which is hidden by an estimate only. M8 and M10 must not read it as hidden for certain, nor as seen.
- **Cells differ.** The heights of a pack lie in cells of 0.125 m, from a drone survey, up to 32 m, from satellites, and the pack states their error. A rule that names a cell of 1 m reads it from the pack.
- **Maps begin at zoom 5**, in packs built since 26 December 2026; older ones begin at zoom 8. Contours lie 1 m apart where all heights of a pack are finer than 1 m, else 5, 10 or 20 m apart. A plan that names one distance reads it from the pack.
- **Where a pack has no heights, its shaded picture has none either**: nothing is drawn beyond the last heights.
- `terrain → packs → app`: the builder is a package of its own.

## 3. The window

- **Two parts, one switch** ([map-projects.md](map-projects.md), ADR-0076). Tactical work comes on top of the map part, which never imports it.
- **One document, one undo.** `entities/map-project` holds what is drawn and kept, and each change is a command. M3 adds its commands to the same line of undo.
- **Everything works in 2D and in 3D.** A layer that M3 onwards adds is a layer of the map; what lies in the air goes through the overlay of the map in 3D.
- **Every function stands under a word of the bar at the top** ([top-bar.md](top-bar.md), ADR-0101). A milestone adds its functions to the card of its word, and builds no rail, palette or strip of its own. Lists are tabs of the one panel at the left.
- **Keys** come from the families of ADR-0087 and are entered in `docs/design/keys.md` first.
- **Three looks** (ADR-0084). Colours come from tokens by name; a constant out of `COLORS.dark` does not change with the look.
- **The guide** has a chapter for each part, tied to the words on the screen. A new feature brings its text.

## 4. What later milestones use and need not build

| Built in M2 | Used by |
|---|---|
| Pictures of the map at any size, videos, saving in pieces (ADR-0080) | M12, M14 |
| Sheets true to scale through a hidden window (ADR-0082, ADR-0083) | M6 |
| Drawings to and from GeoJSON, KML, GPX and tables | M4 |
| Map sheets and their placing (ADR-0097 to ADR-0099) | M4 |
| Curves, roads, arrows and own types of the drawing standard (ADR-0074) | M4 |
| Heights along any line, and what is seen of it and from it | M5 |

## 5. Limits that are near

- **Tests.** M2 has a limit of 307 new tests and 13 journeys, above what the table of [test-strategy.md](test-strategy.md) gave it. The sums of that table are over the caps of 1,250 tests and 40 journeys. The owner says at the close of M2 whether the caps rise or later milestones get fewer.
- **The first script of the window** is at 444 of 450 KB. A part that is not needed at the start is loaded when it is.
- **Unit tests** are near their 40 s, and the contract group is at 39 of its 40 tests.
- **Mouse and touch journeys together** took 906 s of 880 s on this machine on 26 December 2026.
