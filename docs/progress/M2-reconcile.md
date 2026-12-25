# M2 reconcile: the plan against the code after M1

Started 24 December 2026 on `milestone/m2` at 31c0a20. Section 13.3 of `docs/plans/M02-terrain-analysis.md` already compares the plan with the M1 plan, and wins over earlier sections. This page holds what differs from the code as M1 left it, and what M2 builds instead. A task adds its row when it finds one.

## The plan against the code

| Plan | Code or decision | What M2 does |
|---|---|---|
| "CI", "on both systems" | No hosted CI (ADR-0043) | Reads as `pnpm check` and `pnpm check:full` on Linux; Windows is the owner's try-out of the build |
| Generated files end in `.gen.ts`; a command `layout:check` | The repository names them `.generated.ts`; `detmath:gen` has `--check` | `terrain-regions.generated.ts`; `pnpm tools layout:gen --check`, and a unit test compares (T02) |
| Section 3.3: the new block of the manifest is called `grid` | `grid` is taken since version 1: convergence and scale error of the frame | The block is called `analysisGrid` (T03) |
| Section 13.3: the schemas of version 2 go into the file of version 1 | A released version does not change any more | Version 2 has its own file, `schemas/pack-manifest-v2.ts`, which extends version 1 (T03) |
| `levelCount` of 1 to 10 | A frame has at most 65,536 cells on a side, which is 8 levels | 1 to 8, and `nativeLevel` 0 to 7 (T03) |
| `nativeCellMm` of a source is always stated | Version 1 does not say it, and a vector source has none | Null when it is not known (T03) |
| `file: PackRelPath` of a grid layer | Every file a manifest names is a flat name; the folder of a patch is another one | One of four fixed names, `<key>.tgs`, in `grid/` or in the folder of the patch (T03) |
| The catalogue shows the sources of a pack | It keeps them as text in the shape of version 1 | It keeps that shape until T16, which writes version 2 of the indexer (T03) |
| `tk_crc32(ptr, len)` | Every kernel takes the worker's context first, for its status and counters | `tk_crc32(ctx, offset, length)` (T04) |
| The twin inflates through an asynchronous port | A twin that is compared byte by byte is easier to call when it is synchronous; the T04 line asks for an inflater in TypeScript | `inflateTs`, our own, checked against Python's zlib (T04) |
| Kernel status codes 0 to 3 | A tile needs "wrong parameters" and "damaged payload" | `badParams` 4 and `corrupt` 5 (T04) |
| `tileCount` is that of the frame | A patch is partial | From 1 to the count of the frame times the planes (T04) |
| A frame of up to 65,536 cells on a side | The page table has 16,384 tiles for all levels together: 50 km at 1 m or 100 km at 2 m fits | T05 and T06 refuse a larger grid with a message that names the cell size that fits |
| `tk_pyramid_reduce(childrenPtr, …)` makes value and max together | The two planes of one level come from different children, and most callers need one | `PyramidParams` and `PyramidResult` of their own; one plane a call (T05) |
| Section 13.3: `acquiredOn` in the `grid` block | Each elevation source of the configuration has it since M1 | Taken from there; the manifest's layer shows the oldest (T05) |
| `fixtures:terrain --analytic \| --synth-20k` | Fixtures of packs are made by `pack synth-inputs` | `pack synth-inputs --analytic` and `pack synth-grid --seed 1 --cells 20480` (T05) |
| A pack from 32 m data has a 1 m frame | A pack of one tile has no level for it | The finest cell of 1 m or more whose levels reach the data (T05) |
| The committed hash of `T-synth-20k` in CI | No hosted CI | The hash is in the evidence of T05; the pack is made where it is needed |
| The builder steps move "to where the application may import them" | They need Node, which `domain` and `terrain` may not import | A package of their own between the engines and `app` and `tools`, made with T26 (proposed in T27) |
| `TileCache` as a port with a plain-array cache for tests | The shared pool runs in a unit test as it is | One `TileCache`; a test gives it its own `TileSource` (T06) |
| A failed load of a full pool is not described | A block may be free a moment later | `terrain.pool-full`, and the tile stays absent; damaged or unreadable tiles stay failed until the pack is opened again (T06) |
| `max` tiles at every level | The finest level has one plane, because the highest cell and the only cell are the same | `PageMap` gives the value tile there (T06) |
| Sections 3.5, 4.14: `phase` and `nextChunk` are words of their own | Two words cannot change together, so a slow worker could take a chunk of the next phase | One word `claim` holds use, phase, next chunk and the end of a job (`job-board.ts`, T07) |
| One `job-done` message per job | Any thread can sleep on the state word of a job in the shared memory | The submitter waits there; no message and no table of ports (T07) |
| Sections 4.17, 7.3: an export `tk_selftest` with cases inside the module | The start-up test calls the exports themselves, as jobs do, and compares with committed CRCs | `self-test-tiles.ts`; no export, no bytes in the module (T08) |
| Section 7.2: `KernelSet` with status names of its own, `layoutHash`, `crc32` and `selfTest` | The module has its status codes since T02; nothing calls the other three | `KernelSet` has the kernels that take a record, `id` and `abiVersion`; later kernels are added with their tasks (T08) |
| Section 3.9: payloads of kind 2, a seeded generator | The vectors are JSON files with generators since M0 | Captures hold bytes, plain or DEFLATE (T08) |
| Section 4.5: one `LosOut` for a pair that does not look back, and a mode of blocking in the flags | The size of the output would depend on the pairs, and a mode would say twice what the pages say | Always two `LosOut`, the second zero; the mode is which layers have a page (T10) |
| Section 4.5: nothing on tiles that are not pinned | A walk would wait or read a free slot | The call is refused as `badParams`; the caller pins first (T10) |
| A capture has at most 64 ranges (T08) | A sight line of 30 km crosses more tiles | 1,024 ranges; the format is not released yet (T10) |
| Section 10.1: a ridge fixture of its own for `los-known-ridge` | The vectors describe terrain as rectangles over a plane | The ridge is a case of `vectors/los.json` (T10) |
| Section 7.3: 96 bytes of `ViewshedParams`, the chunk as extra arguments | A captured call is one record | 128 bytes with the pages, the chunk (`first`, `end`) and four reserved words for T12 (T11) |
| Section 4.9: with flag bit 2 the ground comes from the value plane | The window has one plane of heights and one byte of what stands on it | With the flag the window holds the highest cells, and the plane `obj` holds the ground from `meanPage` (T11) |
| Section 4.9: band b covers `[2,048 × 2^(b−1), 2,048 × 2^b)` | The centres of coarser cells lie elsewhere, so the seam would have gaps | A band reaches two of its cells under the finer one, which counts where both answer (T11) |
| Section 4.7: a counter of divisions | The sight line is carried from step to step and divided only when the steepest sample changes | `r2HorizonUpdates` counts those (T11) |
| Section 10.1: the cone within 1 cm | The observer stands on the centre of a cell, half a cell off the slope: 3.5 cm on 1 in 10 | The test allows 4 cm (T11) |
| The module has at most 64 KB | It has 97 KB with the viewshed, and more kernels follow | 256 KB (owner's card, 24 December 2026, 21:15 UTC; T11) |
| Section 5.3: 7 ns a sample and 20 ns a cell | On the build machine a sample and its cell together take 18 to 21 ns | One thread: 0.09 s for 800 m and 0.6 s for 2 km; the budgets are for the pool on the reference machine (T11) |
| Section 7.3: `tk_viewshed_r3_rows(paramsPtr, rowStart, rowEnd, targetMm)` | A captured call is one record | `first`, `end`, `targetMm` and `margins` are words of `ViewshedParams`, two of them from its reserved ones (T12) |
| Section 7.3: classification with loose arguments | As above, and the counts need a place | `ClassifyParams` and `ClassifyResult`; a class says seen, seen within the margin, hidden within the margin, hidden, unknown or not asked (T12) |
| Section 4.8: nothing on cells on which no target can stand | Their heights are not a place for a target | They keep the answer for the top of what stands there, so a wall that faces the observer counts as seen (T12) |
| Section 10.1: a flat plane shows a target of 0 m | Required heights are rounded up to whole centimetres | The test uses a target of 1 cm (T12) |
| Section 10.2: `bands-lean-hidden` and the agreement report as tests | They need a terrain of 0.5 GB that is made in five minutes | `pnpm tools kernel:agreement`, run by hand; its figures are in `terrain-M2.md` (T12) |
| Section 7.3: `tk_slope_band_tile` with loose arguments | A captured call is one record | `SlopeParams` and `SlopeResult`; the result tells a tile of one value, which takes no slot (T13) |
| Section 4.11: thresholds as exact squares | For cells above 23 m the squares pass 32 bits | Rises are divided by a power of two first; vectors have cells of 64 m (T13) |
| Section 3.2: derived tiles are stamped with their inputs | The inputs are the nine tiles of heights around a tile | The stamp hashes their CRCs and the version of the table. A pack that is opened or changed empties the pool, so a kept tile never has other inputs (T13) |
| Section 4.13: `profile.rs`, and a record for each of the two calls | A station of a profile is a point sample | `sample.rs`, and one `SampleParams` for both (T14) |
| Section 4.13: nothing on points outside the outermost centres | There is no cell beyond to interpolate with | The outermost height goes on level to the edge of the frame (T14) |
| Captures in tests are read by the module and the twin | The native build replays them too | `tk-core` is an ordinary dependency of `kernels-check`, whose reader unpacks DEFLATE with it (T13) |
| Section 7.1: `applyPatches`, `importPatch`, `losBatch` and `derived` in the service | Patches come with T22, batches with M8, derived tiles of other kinds with M5 | The service has what the tools of M2 ask: sight line, profile, heights, viewshed, slope tiles (T15) |
| Section 7.1: `ViewshedLayer` with all bands, `onProgress` | The bands of a long viewshed do not fit the small memory together | Each part is handed over as it is finished and given back when it is drawn; progress is read, not sent (T15) |
| Section 4.14: a phase pins the bounding window of a job | A long sight line crosses far fewer tiles than its box | Every request lists its tiles; for a line those within a cell of it (`tile-list.ts`, T15) |
| Sections 4.5, 4.13: nothing on the level of a long line | A line of 100 km would pin more tiles than there are | The finest level at which it takes at most a quarter of the pool, and for a profile at most 2,048 cells; the answer says which (`TER-LEVEL-V1`, T15) |
| Section 3.8: the key has page, checksum and rank of each tile | The checksum covers the payload, not the base and shift of the heights | These are in the key too (T15) |
| Section 4.15: recomputing single sectors after a patch | Only patches change terrain | With T22; until then a changed tile gives a new key and a full run (T15) |
| Section 7.1: an `AbortSignal` for each request | Streams and `cancel` do the same without an event listener on the shared path | Stream numbers, `cancel` on a viewshed, and the error `terrain.cancelled` (T15) |
| Section 3.10: a row per grid layer, key not named | `elevation` is already the key of the map's archive | `grid.<layer>`, such as `grid.elevation` (T16) |
| Section 3.10: rows of patches; section 10: `patches/` in the allow-list | There are no patches yet | With T22 (T16) |
| Section 3.10: `finest_cell_mm` is the finest native cell | The manifest already states it as `resolution.finestCellMm` | That number; patches with T22 (T16) |
| Sections 2.1, 7.6: the client runs the service in the window, with the pool in workers | A lint rule keeps the window free of engine code, and a long answer would hold up a frame | The service has a worker of its own; the window sends typed questions, and the pool's channels go from worker to worker (`workers/terrain/`, `shared/worker-client/terrain-host.ts`, T18) |
| Section 8: the slope under the pointer comes from `tk_sample_points` | That kernel gives heights only | The class out of the slope tile of the cell; the tile stays until the pointer leaves it (T18) |
| Section 8: a viewshed's layers arrive as they finish | A worker's reply answers one request | The window asks for the next layer until there is none (T18) |
| Section 7.5: a look-up texture for each kind of layer, `markDirty` on changed rows | A look has at most 16 classes, and a raster never changes once it is made | Uniform arrays; `upsert` replaces a raster whole, and the one before is drawn until the next is sent (T19) |
| Section 7.5: `DisplayLayerPort` | The kinds of M2 are two, a viewshed and classes | `AnalysisLayer` of `shared/map-adapter/analysis/` with those two; a later kind adds its own branch of the shader (T19) |
| Section 3.6: a texel holds up to 327 m, and `crit` | A higher need is cut, so the gap that is estimated from the two came out too small: far hidden ground was called marginal (1.48 of 10.3 million cells in one viewshed of 29 km) | `crit` grows by as much as the height is cut; the fields take targets up to 300 m (T19) |
| Section 4.9: ranges to 30 km | Rounded up to the cells of the preview the longest range passed the limit of the kernel | The radius of a band stays within 30 km (T19) |
| Section 10.3 and exit item X03: a nightly fuzz job, green on five nights in a row, on Windows and Linux | There is no hosted CI (ADR-0043), so nothing runs at night by itself | `pnpm tools kernel:fuzz --minutes <n>` runs by command in a session; the evidence of X03 lists the runs with their seeds. Whether that is enough for X03 is the owner's to say at the close (T17) |
| Section 10.3: the golden viewshed digest on `fixture-analytic` and a window of `T-synth-20k`, on eight runtimes | A test may take little time, and `--jitless` has no WebAssembly | Five places on made-up land of 700 by 560 cells; Node 24 in every run, Node 26 with `ci/second-node.sh`. An Electron worker, the utility process and Windows are open (T17, X04) |
| Section 1.6: names in a zip must be those that the pack format allows | A Mac adds files of its own to every zip, and a colleague a note | What the format does not know is left out, not refused; a name that leaves the folder, a link, an encrypted file or a false size refuses the whole zip (T28) |
| Section 1.6: a zipped pack is checked against the digests of the manifest | A grid file has a content hash and a CRC-32 for each tile, no digest of the file | Archives by their SHA-256, grid files by the CRC-32 of the zip and the content hash in their header (T28) |
| Section 8: `features/line-of-sight`, `features/viewshed`, `features/slope` | They share places, settings, looks and one tool in use, and features may not import each other | One slice, `features/terrain-tools` (T20, T21) |
| Section 8: a tool of the measure session for each analysis | The analysis tools have other places and nothing to keep | The measure session is suspended while one of them is in use (`tool-rail.tsx`, T20) |
| Section 8: a layer group for each analysis | The rasters lie under the contours, the line and the places over the map | The group `analysis` holds the line and the places; the rasters are one custom layer (T19, T20) |
| Section 3.3: a patch holds whole tiles, with the pack's heights around its own | A pack and its patches would have to agree about cells that neither changed, and a removed patch would leave copies in others | A patch stores its own cells alone; the pack and all patches are put together when a tile is read (`cache/layered-heights.ts`, T22) |
| Section 4.16: a parser of our own for GeoTIFF, in a worker | GDAL ships in the application and converts what does not fit (Q8, owner's card, 24 December 2026, 19:29 UTC) | The builder process of T26 inspects, converts and cuts the files; several files may form one patch, and `madeFrom` in `patch.json` says what they were (T22) |
| Section 4.16: single sectors are computed again after a patch | Tiles and results are keyed by what they were made from, so nothing stale can be taken | The engine opens the pack anew with its patches, and the tools work out their answers again at the same places (T22) |
| Section 7.4: seven channels for patches | The channels of T26 choose, drop, read, stop and tell of files already | `packs:addHeights` and `packs:removeHeights`; the `newPack:*` channels say for which of the two the files are (T22) |
| Section 3.3: `patches/index.json` with the order | Two files that must agree after a crash | The number of the folder is the order; a patch without a readable `patch.json` is none (T22) |
| Section 3.10: a row for each patch | A pack on a disk that cannot be written has its patches in the application's folder, which the thread that reads packs does not know | Rows for the patches in the pack folder; the others are served and used, and have no row (T22) |
| T26 comes after T22 to T25 in the plan's order | T22 uses the reading of files and GDAL of T26, and the owner waits for the second test version | T28 and T26 first, then T22 |
| Section 1.6: none of the figures of T30 may get worse | Reading ahead needs a place for the bytes | Tiles come sooner, no ground is blank, frames are as before; memory is about 40 MB higher in a window of 1,440 by 900 (`docs/performance/terrain-M2.md`). For the owner to accept at the close (T30) |
| Section 1.6: a screen of tiles kept is MapLibre's own matter | It has no public call to choose what is kept or to give it back | `tile-memory.ts` alone uses `TileManager._outOfViewCache`, which the types declare (T30) |
| Mockup of "New pack from files": three steps without a vertical error | The manifest of a pack states one, and no tool can guess it from the file | A field in step 2, filled in with the publisher's figure or a usual one for the cell size (T26) |
| Section 5.6: the viewshed cases run in the renderer through Playwright | No pack of the repository has cells of 1 m over 4 km, and the application runs the same service | They run on the service with its worker threads in Node on a made-up grid of 10 by 10 km; the application has the profile and the frame times (T23) |
| Section 2.5: the coarse tier is always resident, from level 3 | On a pack of 100 by 100 km it would take most of the pool | Loaded when the pack is opened, from the level of the previews on and at most an eighth of the pool; it can be given up like any tile (T23) |
| Section 4.10: `structures` leaves trees out | Trees are stored on the native level only (section 3.1) | On a coarser level every object blocks, so a preview and the far bands may hide more, never less (T23) |
| Section 5.6: overlay rows for the cache hit rate and the queue depth | Hits are not counted, which would cost an atomic for each pin | Tiles loaded, jobs waiting, time and nanoseconds a sample of the last viewshed (T23) |
| Section 5.6: a job that fails when a TypeScript kernel is de-optimised | It is the fallback, and what V8 does changes with each version | Checked by hand; the result is in `docs/performance/terrain-M2.md` (T23) |
| Section 8: two cards may be open at once | At 1,280 by 800 they cover about half of the map, and a place under a card cannot be reached by pointer | Built as in the mockup; places can be moved by keys. A way to fold the cards is to be shown to the owner as a mockup (T24) |

## Tasks after 24 December 2026 (ADR-0057)

T26, T28, T29, T30 and Stop B came after the plan's estimates. Their test and journey allowance is question Q9, which goes to the owner with Stop A.
