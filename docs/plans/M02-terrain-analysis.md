# M2 Terrain analysis: technical plan

Written 10 December 2026. This plan follows `tech-plans/00-shared-decisions.md` (binding, cited as "shared decisions") and the approved build plan (`build-plan/01-milestones.md`, section "M2 Terrain analysis"). Rule and pattern ids (`STD-…`, `PERF-…`, `SIM-…`, `WASM-…`, `GPU-…`, `IMP-…`, `DB-…`) point into the research files R1 to R5. No repository exists; every path is a path to create. The plan describes software only.

Evidence labels: **[F]** sourced fact in the research files; **[P]** probe result from R2 or R4 (4-core cloud VM, Node 22, not the target machine); **[A]** arithmetic shown here; **[C]** value computed for this plan by a throwaway integer script that follows the formulas of section 4 (not project code; the M2 tests recompute it); **[E]** estimate to be replaced by an M2 benchmark; **[U]** not verified.

Abbreviations: LOS (line of sight); R2 and R3 (the two viewshed algorithms: R2 walks one ray per perimeter cell, R3 one ray per cell); DTM and DSM (bare-earth and surface elevation models); FSD (Feature-Sliced Design); IPC (inter-process communication); ABI (the binary interface of the WebAssembly module); CAS (compare-and-swap through `Atomics.compareExchange`); CRC (cyclic redundancy check); LUT (lookup table); ADR (architecture decision record); UTM (Universal Transverse Mercator); "Wasm" (WebAssembly).

**What this plan assumes.** The M0 plan is complete; its names and paths are reused. The M1 plan was completed while this plan was being written, so everything taken from M1 is marked "(assumed, M1)" and section 13.3 reconciles each item with the finished M1 plan; where they differ, section 13.3 wins. The M5, M6 and M7 plans already assume things about M2; section 1.5 says where this plan meets them and where they must change.

---


**Foundation review additions (10 December 2026).** Owner decisions in `00-shared-decisions.md` sections 2.10, 2.11 and 6 add these items to this milestone. The plan's first reconcile task folds them into its headings, work breakdown and exit checklist:
- Night map style: a dimmed, low-luminance basemap style from the generated `tokens.ts` (shared decisions 2.10, themes).
- Review A2, A3, A15 (data sources, vertical datum rule, a 1 m lidar sample) are open owner items for this milestone (review summary section 4).

## 1. Outcome and scope

### 1.1 Goal

The build plan's goal is kept: **correct, fast terrain kernels on a tiled grid store.** At the end of M2 a planner can open a pack that carries analysis grids, read an elevation profile, check a point-to-point sight line with observer and target heights, compute a viewshed with dead ground and a marginal class, show a slope layer, and import a GeoTIFF elevation patch and see results change inside its footprint. Every kernel exists twice (Rust compiled to WebAssembly, and a TypeScript reference) and the two agree byte for byte.

### 1.2 In scope

| # | Item | Source |
|---|---|---|
| 1 | Grid store v1: 512-cell tiles, quantised integer layers, value and maximum pyramids, constant tiles; the builder step | Work package 1; PA-3; IMP-06 |
| 2 | Terrain pack manifest v2 with a migration from v1 | Data and schema |
| 3 | One shared `WebAssembly.Memory` with a generated layout; tile cache with a byte cap, pins and decode in place | Work package 2; PA-8; WASM-12, -15; IMP-03; PERF-TER-01 |
| 4 | Deterministic math in `domain`: integer helpers, binary angles, curvature, float functions with vector files | Work package 3; SIM-DET-04 to -07 |
| 5 | Sampler and elevation profile | Work package 4 |
| 6 | Sight-line kernel: visible, smallest clearance, first block, marginal class | Work package 5; PA-9 |
| 7 | Viewshed: R2 by sectors for interaction, R3 as reference; range-dependent resolution beyond 2,048 cells | Work package 6; PERF-TER-06, -07 |
| 8 | Slope-band tiles with integer SIMD | Work package 7; IMP-05 |
| 9 | Terrain worker pool: sizing, job board, priorities, cancellation | Work package 8; PERF-MEM-07, -08, -09 |
| 10 | Tools and overlays: sight line, viewshed, profile, slope layer; overlay drawn as a texture with a shader colour ramp | Work package 9; PERF-REN-10 |
| 11 | GeoTIFF patch import, UTM only; patch over base | Work package 10; SIM-GEO-07 |
| 12 | Rust crates and raw Wasm exports; TypeScript reference kernels; parity vectors, property tests, nightly fuzz | Shared decisions 3.1; WASM-11, -24; IMP-02 |
| 13 | Start-up self-test and fallback; kernel call capture and replay | IMP-01, IMP-04 |
| 14 | Content-addressed layer cache in memory; dirty-tile and sector invalidation; migration `0003_cache` | IMP-07, IMP-08; DB-58 |
| 15 | The Zstandard decision | IMP-26 |
| 16 | Memory ledger and overlay rows for terrain | PERF-BLD-05; IMP-18 |
| 17 | "New pack from files" with the GDAL that ships in the application; opening a zipped pack | Shared decisions 2.13, 2.14; ADR-0057; section 1.6 |
| 18 | Neighbouring packs as one map: design and cost only, for the owner's decision | Shared decisions 2.14; section 1.6 |
| 19 | The studio: videos and pictures of what is on the map | Owner, 25 December 2026; ADR-0080; section 1.11 |

### 1.3 Out of scope

- Mobility, cost tiles, routes (M5; several observers came into M2 on 25 December 2026, section 1.8). M2 hands on the derived-tile store, the slope-band tiles and the viewshed raster they need.
- The disk tier of the layer cache (IMP-17, M6). M2 creates the table and the key; no cache file is written.
- Any GPU analysis path (M5, GPU-09). M2 fixes the raster layout a GPU path must reproduce.
- A probable viewshed (repeated runs over simulated error fields). The marginal class covers PA-9.
- Resampling or reprojecting in our own code. A patch that is not in the pack's UTM zone, or not on the pack's cell ladder, is converted by the GDAL in the application and then checked again (Q8, answered on 24 December 2026; section 4.16).
- Smoothing or feathering of patch seams. Seams are measured, reported and marked.
- Greek text for the new screens: changed on 25 December 2026, now in M2 (section 1.8).
- Model content for engagement outcomes. Heights and slope classes used here are terrain geometry and interface defaults, flagged as placeholders where they are values.

### 1.4 Changes against the approved build plan

Nothing in the build plan's M2 section is dropped.

| # | Build plan | This plan | Why |
|---|---|---|---|
| C1 | "First WebAssembly evaluation"; "prototyped only if a tuned kernel misses by 20 %"; exit "budgets met or the WebAssembly decision recorded" | Rust/Wasm kernels with TypeScript references from the first commit. The gate is met on the Wasm kernel set; the TypeScript set's times are recorded beside it | Shared decisions 2.2, 3.9 item 2; R4 D1 |
| C2 | "Bilinear elevation sampling" | Kept as the definition of the surface. Sight-line kernels sample that surface only where a ray crosses grid lines through cell centres, where bilinear reduces to two reads. Fixed as assumption `TER-SAMPLE-V1` | Shared decisions 3.7; PERF-TER-04; R2 C8. Half the reads, exact integer arithmetic, and the same samples in both directions |
| C3 | PA-3: "float32 fallback above 655 m of relief in one tile" | No float layer. Each tile has a quantisation shift: 1 cm steps up to 655.35 m of relief, 2 cm up to 1,310 m, and so on | SIM-DET-08: no float in stored or hashed data. Pyramid tiles cover up to 32 km and always exceed 655 m in mountains |
| C4 | Three layers (bare earth, surface, land cover) | Four: a canopy height layer is added | Owner decision 2.7 |
| C5 | One resolution per pack | A fixed grid frame with sparse levels. Coarse sources are stored on a power-of-two ladder (a 30 m source becomes 32 m cells). Missing fine tiles are made on demand from coarser ones ("virtual tiles") | The build plan's own risk line: a 1 m patch inside 30 m base data. Kernels then see one uniform grid |
| C6 | "Viewshed with dead ground"; marginal class by clearance | Sight lines report the smallest clearance along the ray. A viewshed cell stores the required target height, the position of the critical sample and a data-source rank, so the class and the margin are applied when drawing | PA-9; PERF-TER-09. Clearance at the target alone overstates certainty behind a near ridge (section 4.6) |
| C7 | "Viewshed 400 ms at 2 km" (written for 4 workers on 8 cores) | Same number, met on 2 terrain workers (4 cores) and 3 (6 cores). Terrain cache 1,024 MiB, not 2.5 GB | Shared decisions 3.5 |
| C8 | Property "rotating the terrain rotates the result" | Exact for the eight symmetries of a square grid (quarter turns and mirrors). Other angles are tested as an agreement rate, because a rotated grid is resampled | A grid has no exact rotation by other angles |
| C9 | Pool in `app:shared/worker-client` | Job board and scheduler live in `terrain` so that Node tools and the batch process reuse them. `app:shared/worker-client` holds the Web Worker adapter and the typed client | DR-1; M8 submits sight-line batches from the sim worker without a hop through the window |
| C10 | No database | Migration `0003_cache`; pack indexer version 2 | Shared decisions 3.6; DB-58 |
| C11 | Overlays unspecified | A MapLibre custom layer colours raw values in the fragment shader from M2. R2's "simplest first version" (an image source coloured in the worker) is skipped | Target height and marginal band are sliders from the first screen; PERF-REN-10 |
| C12 | Import dialog as in the mock-up | One more required field, "Vertical error". Only GeoTIFF elevation is handled at M2. The patch is stored with the pack; the mock-up says "built into the scenario package", but no scenario exists before M3 | PA-9 needs a stated error; open question Q2 |
| C13 | Not listed | Range-dependent resolution for radii above 2,048 cells (`TER-BANDS-V1`); layout generator; self-test and fallback; parity fuzz; capture and replay; layer cache; Zstandard decision; memory ledger | PERF-TER-07; R4 section 14 |
| C14 | Size XL | XL plus about 20 to 25 % [E] for the second implementation of each kernel | WASM-42 |

### 1.5 Fit with plans already written

| Plan | Its assumption | Status here |
|---|---|---|
| M5 | Ports `TileSource`, `TileCache`, `KernelSet`, `TerrainPool` in `terrain`; job classes `interactive`, `simulation`, `background` | Provided under those names (section 7) |
| M5 | Slope-band tile, 16 bands, steepest slope; land-cover byte as a surface code mapped by the manifest; clearance rasters cached | Provided (sections 3.2, 4.9, 4.11). Canopy is stored as a height (`u8`, 0.25 m steps); M5 derives its four bands from it |
| M5 | "Derived-tile arena with its own page table" | **Changes.** Derived tiles are extra layer kinds in the one tile pool and the one page table (up to 48 kinds). M5 registers its kinds; it does not create an arena |
| M5 | "Route scratch region of 128 MB" claimed with a lock word | **Changes.** It becomes a lease from the work heap (section 3.6). On the 8 GB class the heap is 416 MiB and is shared with viewshed windows and cached layers |
| M5 | `DisplayLayerPort` in `app:shared/map-adapter`, CPU path at M2 | Provided (section 7.5) |
| M6 | `KernelSet` with `losBatch`, `viewshedR2Sector`, `viewshedR3`; required target height as `int16` centimetres; `cancelEpoch`; in-memory layer cache; `0003_cache` | Provided; the R3 method is `viewshedR3Rows`. Azimuth limits exist on R2 and R3, and `tk_classify_clearance` exists, so M6 adds no kernel. M6's `crates/terrain-core` must read `crates/tk-core` (M0 name) |
| M7 | Arena factory, layout generator, integer square root, `atan2` to a binary angle, pool and client | Provided. The path is `domain/src/det-math/` (M0 name), not `domain/detmath`. A 4 MiB region is reserved for the sim regions M7 defines; M8 grows it to 32 MiB in layout v5 (M8 section 3.8, the final layout table) |
| M0 | `terrain/src/kernels/memory-plan.ts`, 384 KiB worker blocks, ABI of the spike | **Replaced** by the generated layout version 2 (2 MiB worker blocks). The header keeps its first 16 bytes, as M0 requires |

### 1.6 Map packs in the app (added 24 December 2026; ADR-0057)

**GDAL inside the application (T27, then T26).** T27 comes first in the milestone. What a first look on 24 December 2026 found in the set that builds our packs (`ci/gdal.lock`, GDAL 3.13.4, Linux):

| Question | Found | For T27 |
|---|---|---|
| Size | The six programs that the builder starts need 64 libraries: 162 MB, with 14 MB of data files; about 63 MB compressed. The Linux packages of M1 are 90 MB (`.deb`) and 112 MB (AppImage) | A smaller build with only the drivers the builder uses; a size budget for it and for the installers |
| Licences | That set holds GPL libraries (`librttopo`, `lzo`) and MPL ones (`freexl`, `libspatialite`), which may not ship. **GDAL's vector tile writer needs GEOS**, which is LGPL and not on the list of shipped licences (`packages/tools/src/licences/allow-list.json`) | A build without the GPL and MPL parts. GEOS is an owner decision: allow it as a separate, replaceable library, or write the vector tiles ourselves |
| Security | Open: CVE-2026-112048 and -112052 in `libspatialite`, with no fixed release (`docs/security/audit-2026-12-11.md`, addendum M01-T10) | A build without `libspatialite` and without network libraries (curl, OpenSSL, libssh2, Kerberos); the advisories of what is left are read before every release |
| Windows | Nothing of the builder has been tried on Windows | The same build for Windows x64, tried by the owner |

**If GDAL cannot ship,** the owner's order holds (24 December 2026): first another built-in way with a similar or better result, such as our own code for the steps that need the parts we may not ship; only then a GDAL that the planner installs, as ADR-0044 had it. "New pack from files" (T26) is built in every case; a format that a fallback could not read is shown to the owner at Stop A.

The built-in GDAL is a program that main starts, never a library in our process: programs and data lie beside the ASAR archive (`extraResources`), because the system cannot start a program from inside it. ASAR integrity does not cover them, so main compares their SHA-256 with the build manifest before the first start. The rules of IMPT-72 hold: no shell, a reduced environment, a timeout, no network (the runner of `packages/tools/src/pack/gdal/`). The steps of the builder move to where the application may import them, since `app` may not import `tools`; T27 proposes the place.

**Zipped packs (T28).** ADR-0045 stands: a pack is read as a folder, because its archives are read by ranges. Opening a zip therefore unpacks it once into a library folder of the application, then opens that folder.
- Main shows the dialog, or takes a file dropped on the window; the renderer names no path.
- M2 writes the guarded reader `main/storage/zip.ts` that M3 planned; M3 adds the writer and its own limits. A pack may be larger than memory and than 4 GB, so entries are streamed and Zip64 is read.
- One pack in a zip: the manifest at the root or in one `*.tpack` folder. Names must be those that the manifest and the pack format allow; links, `..`, absolute paths and a compression ratio above 200 to 1 are refused. Limits on size come from the manifest and from the free space of the disk, checked first.
- Unpacked under a temporary name, checked against the digests of the manifest, then renamed. A pack that is already there (same content hash) is opened, not copied. Progress and cancel are shown.
- It needs new `packs:*` channels and texts; the mockup of T26 shows this way in too.

**Neighbouring packs as one map (T29).** Design and cost only. "One pack, one frame, one working zone" is assumed throughout, so the answer decides far more than the map:

| Where | What assumes one pack |
|---|---|
| M1 | Two mounts at most (`MAX_MOUNTS` in `main/packs/mounts.ts`), one set of map sources, one pack in the pack store and the status bar |
| M2 | One grid frame in shared memory; sight lines and viewsheds end at its edge; patches and the effective terrain hash belong to one pack |
| M3, M4 | A scenario names one pack |
| M5, M6 | Routes, exposure and range cards are computed in the pack frame |
| M7 to M9, M13 | A run and a batch record one pack hash and positions in millimetres of one frame |
| M15 | Map sheets lie beside one pack |

T29 compares at least: (a) neighbours drawn as background, with analysis in the open pack only; (b) packs of one zone joined into one new pack with the built-in GDAL, after which nothing else changes; (c) analysis across packs; (d) a less detailed overview map of a large region, on which the packs of the library are outlined and one is opened by choosing it. The owner asked how to open all the packs of the Balkans together (24 December 2026), so each way is also judged by that case: a whole region at once, many packs, several UTM zones. (d) can be joined with any of the others. It states the cost of each in days, memory and changed formats, what happens where two packs overlap or lie in two zones, and brings a mockup. **Decided at Stop B (25 December 2026):** (a), (d) and (b), as `M16-neighbouring-packs.md`.

Every way must also follow "detail follows the screen" (shared decisions 2.17): packs in view and in the margin are open, distant ones are closed, and all of them share one memory limit. Today each pack brings map sources of its own and each source a cache of its own, so memory would grow with the number of packs.

**Detail follows the screen (T30).** What is there and what is missing, read from the code on 24 December 2026:

| Part | State |
|---|---|
| Coarser tiles when zoomed out, only tiles in view drawn | MapLibre does it (M1) |
| Symbols by zoom and echelon | Planned (M3) |
| Terrain for analysis under a byte cap, oldest given back first | Planned (section 3.6, T06); it follows the analysis, not the screen |
| Limit on map tiles kept after they leave the screen | **Missing.** M1's plan (5.4) sets cache sizes for each source; the code sets none. MapLibre 6.21 then keeps up to five screens of tiles for each source, so memory grows with the window |
| Tiles just outside the screen loaded ahead | **Missing, and planned nowhere.** MapLibre asks for a tile when it comes into view and shows a coarser one until it is there |
| Memory given back while the window is hidden or a pack is left | Not stated anywhere |

T30 sets the limits, loads a margin ahead (first the direction of movement; MapLibre has no setting for it, so T30 compares ways, such as reading the tiles into a small byte cache of our own before they are asked for), and gives memory back. It measures first and keeps only what helps: on a scripted path over the sample pack, frames with blank ground, the time until the ground is sharp, memory, and the frame times of M1, before and after. None may get worse. New budgets are proposed to the owner with the figures of the reference machine.

### 1.7 Map projects (added 25 December 2026; ADR-0075, ADR-0076)

By the owner's card of 25 December 2026, 12:32 UTC, saving of all map work is part of M2: projects, versions, autosave, recovery, undo and redo, with the top bar. The design is [map-projects.md](map-projects.md), which is binding. Tasks T120 to T127; T120 to T122 build on the drawings of T80 on only where the shape of a drawing is saved.

### 1.8 The map part completed (added 25 December 2026)

By the owner's card of 25 December 2026, 12:45 UTC, M2 also takes what the later plans held for the map part: seeing a drawn line, several observers, moving along a line, drawings in and out, named views, the printed map, night and day colours, and Greek. The design is [map-finish.md](map-finish.md), which is binding. Tasks T62 to T64 and T128, T129, T140 to T145, T150, T155.

### 1.9 Packs without loss (added 25 December 2026)

The owner, 25 December 2026, 14:24 and 14:30 UTC: a pack can have exactly the quality of the files it was made from, a smaller pack stays possible, and a pack from normal drone output is fully usable in M2. Measurements are in [the review](../reviews/2026-12-25-pack-quality-and-formats.md). Tasks T180 to T188. JPEG 2000, point clouds and heights from contour lines come right after M2 ([M18](M18-more-source-files.md)).

| | Exact (chosen at first) | Smaller |
|---|---|---|
| Pictures | Every pixel of the source, unchanged | Compressed with loss, as before T180 |
| Heights on the grid of the pack already | Every height, to whole centimetres | The same |
| Heights in another system or between the cells | Turned onto finer cells with exact positions: 30 m heights came within 0.03 m (RMS) in mountains with 4 m cells | Cells as before T180, about 1 m (RMS) off |
| Original files | Kept in the pack byte for byte; a switch leaves them out | Left out |

- **The pack says how exact it is.** The build compares the source with the finished pack and writes the difference into the description. Nothing is claimed that was not measured.
- **Two steps of rounding stay and are stated:** whole centimetres, and the turning of heights that lie on another grid. The kept original has neither.
- **Finer cells cost memory.** T180 measures sight lines and viewsheds on 4 m cells before the rule for the cell is fixed. On cells far below 1 m a centimetre of rounding is a visible slope, so T180 also fixes the length over which a slope is measured there.
- **A smaller pack out of an exact one** is built from its kept originals. An exact pack cannot be made out of a smaller one, and the window says so.
- **The application works out what a file is,** as before, and fills it in: ground, surface with trees and buildings, land cover, picture, roads and so on. Of two height files over one place, the one that lies higher is the surface. The planner can say otherwise for every file (owner, 25 December 2026, 14:34 UTC). It asks only for what a file leaves out, such as its coordinate system.
- **2,000 files in one pack, not the 10,000 of T184:** the coordinator's choice of 26 December 2026, 11:42 UTC, not an explicit yes of the owner. It rests on the owner's words of 09:20 UTC, that no quality may be lost and that data of various quality is still accepted, and both hold. The limit is one number (`MAX_FILES`) and easy to raise later.
- **Owner's yes:** manifest version 3 (kept originals, measured difference, finer cells) and the new sample pack were approved with the choice of 25 December. The picture of the window was approved at 14:34 UTC.

### 1.10 The left side of the map (added 25 December 2026; ADR-0090)

By the owner's word of 25 December 2026, 14:25 UTC, on a card with pictures: a strip of icons at the edge, a side panel that closes and widens, and drawings in named groups. The design is [left-panel.md](left-panel.md), which is binding for groups and rows; the strip was replaced on 26 December (1.12). Tasks T190 to T194, after saving and before the screen of the studio, Greek and the second part of the guide.

### 1.11 The studio (added 25 December 2026; ADR-0080)

The owner asked for it on 25 December 2026 (12:27 to 12:35 UTC) and chose by card to have all of it in M2 (12:43 UTC). The card also approved the screens, the channel `export:video`, one journey beyond the 40, and MP4 beside WebM.

**What it does.** A video has steps on a time line. A step says of one thing that it appears, changes or leaves, when it starts and how long it takes. A thing is a drawing or a part of it (its line, a label, one ring), a kept sight line, profile or viewshed, a layer of the map, the view, or words that belong to the video alone.

| Thing | Appears | Changes |
|---|---|---|
| Lines, routes, arrows, corridors | Filled along the direction, from any part to any part; faded in; at once | Color, width, line type, label |
| Rings, circles, ellipses, sectors | Growing from the centre, ring by ring; a sector sweeps round | Radius, color, fill, labels |
| Areas, rectangles, wide arrows | The edge, then the fill | Color, fill, edge, label |
| Labels, texts, notes, markers | Faded in; when a line reaches them; letter by letter | Words, size, color, place |
| Sight lines, viewsheds, profiles | From the eye to the target; spreading; drawn beside the map | Strength; the target: another place for a line, another height for a viewshed |
| View and layers | Zoom, move, turn, tilt, 2D to 3D, along a line | Heights times 1 to 3; layers on and off |

- A change belongs to the video. The drawing on the map stays as it was.
- "Make from all drawings" gives a first version in one step; everything in it can then be changed.
- It plays from any moment. What it plays is what is saved.
- It is in the map part of the application and imports nothing tactical. Units and graphics join later by offering their features by id, as drawings do.

**What it writes.** Videos of 1280 by 720 to 3840 by 2160, wide, 4:3 or square, as WebM or MP4; PNG, also of the drawings alone on a clear ground, and one for each step; SVG in 2D, with the drawings as shapes over the map as a picture. Pictures can be saved at any time, also outside the studio. Paper and PDF belong to the printed map, which uses T103 and T104.

**How it fits.** The studio's entry in the project file is `studio.json`: integers only, outside the content hash, under the same undo and autosave. It refers to things by id and copies none; a step whose thing is gone is shown as missing. Its version is 2 only where something kept changes (owner's card, 26 December 2026, 02:14 UTC); every other project still opens in the test versions made before that. The features of a drawing at a share from 0 to 1 come from the drawing tools, the view of the 3D map is set and frozen through the map adapter, and each frame waits until the map is at rest. What is worked out for a view, such as slopes, is held for all views of a video at once, and no file is saved when it, or the answer of a line on its way, could not be worked out.

---

### 1.12 The bar at the top (added 26 December 2026; ADR-0101)

The owner asked for every function in categories in one bar at the top (26 December 2026, 11:46 UTC) and chose by card words that open cards, built inside M2 before its review (12:57 UTC). The design is [top-bar.md](top-bar.md), which is binding. Tasks T201 to T209, after everything else that changes the window.

## 2. Architecture

### 2.1 Packages, crates and slices

| Unit | M2 adds | Must not |
|---|---|---|
| `domain` | `det-math` (integers, angles, curvature, float functions); `layout/` (the layout descriptor and generated offsets); manifest v2 and patch manifest schemas; grid frame arithmetic; slope-band table; analysis request schemas and their canonical bytes; the list of named terrain assumptions | Import `terrain`, Node, the DOM |
| `terrain` | Grid store reader and writer; memory factory and attach; tile pool, page table, pins; tile source chain; kernel set interface, Wasm adapter, TypeScript reference kernels; job board, scheduler, worker loop; terrain service facade; layer cache; GeoTIFF patch encoder; capture and replay | Import `app`, `proj4`, MapLibre; use `Math` outside the allow-list (SIM-DET-02) |
| `crates/tk-core` | The kernels of section 4, `#![no_std]`, over slices | Allocate, hold statics, use floats, import anything (WASM-04, -13, -21) |
| `crates/kernels-wasm` | Exports, the one memory-access module, self-test | Hold logic |
| `crates/kernels-check` | Native tests, capture replay, property tests | Ship |
| `tools` | Builder step `pack:grid`; `pack:verify`; layout and table generators; vector generator; fuzz and replay commands; headless `terrain:*` commands; fixtures; benchmarks | |
| `app` main | Patch store and its IPC; migration `0003_cache`; pack indexer version 2 | Accept a path from the renderer |
| `app` renderer (FSD) | Slices below | Put hot state in React (STD-REACT-03, -06) |

FSD slices in `packages/app/src/renderer/`:

| Slice | Purpose |
|---|---|
| `shared/worker-client` (extended) | `terrain-host.ts` creates the workers and the memory; `terrain-client.ts` is the typed facade the features call |
| `shared/map-adapter` (extended) | `analysis-layer/`: `DisplayLayerPort`, the raster custom layer, shaders, LUT textures, UTM-to-map mesh |
| `entities/terrain-pack` (assumed, M1; extended) | Grid frame, layers with vertical error and date, patches, analysis availability |
| `features/line-of-sight` | Two-point tool, readout, marginal class |
| `features/viewshed` | Observer placement, parameters, job control, legend |
| `features/elevation-profile` | Profile chart drawn on a canvas, cursor readout, table alternative |
| `features/toggle-layers` (assumed, M1; extended) | Slope layer toggle |
| `features/import-terrain` | The three-step import dialog for GeoTIFF patches |
| `widgets/terrain-analysis-panel` | Left panel of the Terrain analysis screen; hosts viewshed and layer controls (M5 extends it) |

### 2.2 Module map

```
packages/domain/src/
  det-math/exact.ts                    (M0) the only file that touches Math
  det-math/int.ts                      divFloor, divCeil, divRound, mulDivFloor, mulQ16, mulhi, clampInt
  det-math/isqrt.ts                    isqrt32, isqrt53
  det-math/bam.ts                      Bam16, Bam32 brands; bamDiff16; sinQ15, cosQ15
  det-math/trig-table.gen.ts           GENERATED quarter-wave table, 4,097 entries
  det-math/atan2-bam.ts                atan2Bam32 (CORDIC, committed table)
  det-math/curvature.ts                dropMm, dropUm, bulgeMm
  det-math/fd/{sin-cos,tan,atan,asin-acos,exp-log}.ts   float functions from the exact subset
  det-math/vectors/*.bin               10,000 vectors per function
  layout/define-layout.ts              descriptor types: region, column, struct
  layout/terrain-regions.layout.ts     input for the regions of section 3.5
  layout/terrain-regions.gen.ts        GENERATED offsets, sizes, layout hash
  terrain-pack/manifest-v2.ts          Zod schema; migrate-v1-to-v2.ts
  terrain-pack/patch-manifest.ts       Zod schema
  terrain-pack/grid-frame.ts           level sizes, tile counts, cell <-> UTM millimetres
  terrain-analysis/assumptions.ts      ids and versions of TER-* assumptions; terrainModelVersion
  terrain-analysis/requests.ts         LosRequest, ViewshedRequest, ProfileRequest (Zod) and canonical bytes
  terrain-analysis/slope-bands.ts      SLOPE_BAND_EDGES_V1

packages/terrain/src/
  gridstore/{format,reader,writer,content-hash}.ts
  memory/{create-memory,attach,work-heap,ledger}.ts
  cache/{page-table,tile-pool,pins,derived-tiles,virtual-tile}.ts
  ports/{byte-source,tile-source,inflate,layer-cache,hasher}.ts
  kernels/kernel-set.ts                the interface (WASM-11)
  kernels/wasm-kernel-set.ts           adapter over the exports
  kernels/ts/{ray,los,viewshed-r2,viewshed-r3,window,slope-band,decode,predictor,pyramid,upsample,profile,classify,crc32}.ts
  kernels/{load,self-test}.ts          (M0, extended)   kernels/capture.ts
  jobs/{job-board,scheduler,worker-loop}.ts
  jobs/{los-job,viewshed-job,profile-job,slope-job,decode-job,import-job}.ts
  layer-cache/{key,memory-tier,invalidate}.ts
  import/geotiff-patch.ts
  service/terrain-service.ts           createTerrain(): the facade
  index.ts  worker.ts  testing.ts      three entry points (STD-TS-11)

crates/tk-core/src/
  lib.rs  layout_gen.rs (GENERATED)  source.rs  ray.rs  curv.rs  los.rs  viewshed_r2.rs  viewshed_r3.rs
  window.rs  slope.rs  inflate.rs  predictor.rs  pyramid.rs  upsample.rs  profile.rs  classify.rs  crc32.rs  counters.rs
crates/kernels-wasm/src/{mem.rs,exports.rs,selftest.rs}   abi.json
crates/kernels-check/{tests/*.rs,vectors/*.kcap}

packages/app/src/
  workers/terrain.worker.ts            thin entry: builds ports, calls @miltiadis/terrain/worker
  ipc-contract/terrain-patch.ts        channel declarations
  main/terrain/patch-store.ts          temp file, fsync, rename (M1's sheet-store pattern); the only writer of patch files
  main/ipc/handlers/terrain-patch.ts   pick through M1's main/import/{pick,token-mount,sniff}.ts; no mount of its own
  main/storage/migrations/0003_cache.sql
  main/storage/indexers/terrain-pack.ts  (M1's file) version 2
  renderer/…                           slices of section 2.1

packages/tools/src/
  pack/grid-step.ts  pack/verify.ts
  layout/gen-layout.ts  detmath/gen-tables.ts  detmath/gen-vectors.ts
  kernels/{replay,parity-fuzz}.ts
  cli/{terrain-los,terrain-viewshed,terrain-profile}.ts
  fixtures/gen-terrain-fixtures.ts     T-analytic, T-synth-20k
  bench/cases/terrain.*.bench.ts  bench/app/terrain.*.ts
```

### 2.3 Processes and threads

No new process. Thread plan for planning screens (shared decisions 3.5; PERF-MEM-08):

| Thread | 4 cores | 6 cores | M2 work |
|---|---|---|---|
| Renderer main | 1 | 1 | Input, React, MapLibre draw, texture upload. Never waits on a worker and never touches the tile allocator |
| MapLibre worker | 1 | 1 | Unchanged |
| Terrain workers | 2 | 3 | Tile reads and decode, window building, kernels, patch encoding |
| Database thread (main process) | 1 | 1 | Migration `0003_cache`; pack indexer version 2 |

Worker count is `clamp(floor(P / 2), 1, 4)`, where P is `physicalCores` from the hardware profile, or the probe's scaling knee, or half of `hardwareConcurrency` when neither is known. Workers start with the first terrain request and the kernel module loads with them (IMP-22). M8 lowers the pool's concurrency while a run is active through `setConcurrency`.

In Node (tools, tests, the batch process at M13) the same pool runs on `worker_threads`, or inline on the calling thread (`InlinePool`) for unit tests.

### 2.4 Ports

| Port | Defined in | Adapters | Why |
|---|---|---|---|
| `ByteSource` | `terrain/ports` | Ranged `fetch` through `app://bundle/~pack/<id>/…` (assumed, M1); Node `FileHandle` positional read straight into the shared view; in-memory | One reader for worker and Node (STD-PAT-06; PERF-IO-04) |
| `TileSource` | `terrain/ports` | Grid-store file; patch store; virtual (upsample from a coarser level); constant no-data. Chained in that order | Patch over base, and missing levels, without a branch in any kernel |
| `TileCache` | `terrain/cache` | The shared tile pool; a plain-array cache for tests | PERF-TER-01 |
| `KernelSet` | `terrain/kernels` | Wasm; TypeScript | WASM-11; IMP-01 |
| `InflatePort` | `terrain/ports` | `DecompressionStream('deflate-raw')` in workers; `node:zlib` in Node | Used only by the TypeScript kernel set and by the codec benchmark |
| `TerrainPool` | `terrain/jobs` | Web Workers (through `app`); `worker_threads`; inline | DR-1 |
| `LayerCachePort` | `terrain/ports` | Memory tier (M2); disk tier (M6); no-op | IMP-07, IMP-17 |
| `Hasher` | `domain` (M0) | As M0 | Cache keys and content hashes |
| `DisplayLayerPort` | `app:shared/map-adapter` | Raster custom layer (M2); GPU read-back path (M5) | PERF-REN-10 |
| `PatchStorePort` | `terrain/ports` | IPC to `main/terrain/patch-store.ts`; Node file writer in `tools` | The renderer cannot write files |

### 2.5 Data flow

1. **Open.** `entities/terrain-pack` asks `terrain-client` to open a pack. A worker reads each grid file's header and tile index (one ranged read per file), fills the tile metadata columns and page table in shared memory, then loads the coarse tier (level 3 and above).
2. **Tile on demand.** A job lists the tiles of its window. A worker claims each absent tile with a CAS on its page-table word, reads the compressed bytes into its scratch block, and the kernel inflates and un-predicts them straight into a pool slot. Other workers that need the tile wait on that word.
3. **Sight line.** `features/line-of-sight` sends a request; one worker pins the tiles along the ray, runs `tk_los_batch` on the tile slots (no window), unpins, and posts a 16-byte result.
4. **Viewshed.** `features/viewshed` sends a request tagged with a stream and an epoch. Phase 1 builds a preview at a coarse level. Phase 2 materialises the window and runs sectors, which workers claim one at a time from the job board. The renderer reads the done-mask each frame and uploads finished rows to the overlay texture. A newer request on the same stream bumps the epoch; stale jobs stop at the next chunk.
5. **Cache.** Before step 4 the service derives the content key. A hit returns the stored raster handle and runs no kernel.
6. **Patch import.** A worker parses the GeoTIFF (read by range through M1's single-use `app://bundle/~import/<token>/` mount), quantises, tiles and compresses it, and sends tile payloads to main, which writes the patch file atomically by M1's store pattern (temporary file, `fsync`, rename, then the index). The page-table words of the touched tiles are reset, cached layers that overlap are invalidated, and open overlays recompute.

---

## 3. Data design

All binary data is little-endian; the app asserts a little-endian host at start (SIM-DET-08). Every format below gets a page in `docs/formats/` and a dump command (STD-SCHEMA-03).

### 3.1 Grid frame, levels and layers

A pack has one **grid frame**: a UTM zone, a south-west origin in whole multiples of the level-0 cell, a level-0 cell size from the ladder 0.25, 0.5, 1, 2, … 64 m, and a size in level-0 cells (at most 65,536 per side). Column 0, row 0 is the south-west cell; x grows east and y grows north, so grid arithmetic has no flip. A cell is an area; its height applies at its centre. Level L has cells of `cellMm × 2^L` and `ceil(cols / 2^L)` columns. Levels continue until one tile covers the frame. A tile is 512 × 512 cells at its level; edge tiles are padded with no-data.

Worked case, 20 × 20 km at 1 m [A]: 20,480 cells per side; 40 × 40 = 1,600 tiles at level 0; 7 levels with 1,600 + 400 + 100 + 25 + 9 + 4 + 1 = 2,139 tiles; 539 of them above level 0.

Levels are **sparse**. A source is stored at its native level and above. A pack built only from 32 m data has a 1 m frame and tiles at levels 5 and 6. A 1 m patch adds tiles at levels 0 to 4 inside its footprint.

| Layer key | Cell | Value | No-data | Planes and levels | Sampling |
|---|---|---|---|---|---|
| `elevation` | `u16` | Bare-earth height: `base + (q << shift)` centimetres; `base` (`i32`) and `shift` per tile | `0xFFFF` | `value` at every level from native up; `max` above native | Bilinear |
| `surface` | `u8` | Height of the lidar surface above bare earth, 0.25 m steps, clamped at 63.5 m | `0xFF` | `value` at native level; `max` above | Nearest |
| `canopy` | `u8` | Vegetation height above bare earth, 0.25 m steps | `0xFF` | `value` at native level | Nearest |
| `landcover` | `u8` | Surface code 0 to 254; the manifest maps codes to class keys | `0xFF` | `value` at native level | Nearest |

Rules. Heights lie in −1,000.00 m to +9,000.00 m; the builder refuses others. Quantisation is `floor(metres × 100 + 0.5)`, one rule everywhere (SIM-GEO-07). `shift` is the smallest value that makes the tile's relief fit 16 bits, so every tile with less than 655.35 m of relief is exact to 1 cm. A parent `value` cell is the mean of its valid children, rounded half up; a `max` cell is their maximum, rounded up to the parent's step; four no-data children give no-data. At a layer's native level a request for the `max` plane reads the `value` plane.

Size of the worked case, decoded [A]: elevation value 2,139 × 0.5 MiB = 1,069.5 MiB; elevation max 539 × 0.5 = 269.5; surface 1,600 × 0.25 + 539 × 0.25 = 534.75; canopy 400; land cover 400. Total 2,673.75 MiB (2.80 GB). The build plan's 2.53 GB had no canopy layer. On disk about 0.9 to 1.3 GB [E: ratio 2.3 on the elevation probe tile [P], better on class layers].

### 3.2 Grid store v1 file (`grid/<layer>.tgs`)

One file per layer: header, tile index, tile payloads.

**Header, 160 bytes.**

| Offset | Type | Field |
|---|---|---|
| 0 | `u8[4]` | Magic `TGS1` |
| 4 | `u16` | `formatVersion` = 1 |
| 6 | `u16` | `headerBytes` = 160 |
| 8 | `u8` | `layerKind`: 0 elevation, 1 surface, 2 canopy, 3 landcover |
| 9 | `u8` | `cellBytes`: 2 or 1 |
| 10 | `u8` | `planeMask`: bit 0 value, bit 1 max (bit 2 min, reserved for M8) |
| 11 | `u8` | `levelCount` of the frame |
| 12 | `u16` | `tileSize` = 512 |
| 14 | `u16` | UTM zone 1 to 60; bit 15 set for the southern hemisphere |
| 16 | `u32` | `cellMm` of level 0 |
| 20, 24 | `u32` × 2 | `cols`, `rows` at level 0 |
| 28 | `u32` | `valueUnitUm`: 10,000 (elevation), 250,000 (surface, canopy), 0 (codes) |
| 32, 40 | `i64` × 2 | `originEastingMm`, `originNorthingMm` (below 2^53) |
| 48 | `u32` | `noData` |
| 52 | `u32` | `tileCount` |
| 56 | `u64` | `indexOffset` (= 160) |
| 64, 72 | `u64` × 2 | `dataOffset`, `dataBytes` |
| 80 | `u8[32]` | `contentHash` (section 3.4) |
| 112 | `u8[32]` | `frameHash`: SHA-256 of header bytes 11 to 27 and 32 to 47 (the frame fields). Equal in every file of a pack and of its patches |
| 144 | `u32` | CRC-32 of bytes 0 to 143 |
| 148 | 12 bytes | Reserved, zero |

**Index entry, 32 bytes,** sorted by `key`.

| Offset | Type | Field |
|---|---|---|
| 0 | `u32` | `key` = `plane << 28 \| level << 24 \| (ty × tilesX(level) + tx)` |
| 4 | `u8` | `flags`: bit 0 constant, bit 1 has no-data, bit 2 mixed sources, bit 3 partly filled from base (patch tiles) |
| 5 | `u8` | `codec`: low nibble predictor, high nibble compressor |
| 6 | `u8` | `shift` |
| 7 | `u8` | `sourceIx`: index into the manifest's sources; for a mixed tile, the source with the largest vertical error |
| 8 | `u64` | `payloadOffset`, relative to `dataOffset` |
| 16 | `u32` | `payloadBytes`; 0 for a constant tile |
| 20 | `i32` | `base` |
| 24, 26 | `u16` × 2 | `minQ`, `maxQ` over valid cells (a constant tile holds its value in both) |
| 28 | `u32` | CRC-32 of the decoded tile bytes |

**Payload.** The decoded tile is exactly the pool slot: `512 × 512 × cellBytes` bytes, row-major, row 0 south (IMP-06). Encoding is predictor, then compressor.

| Id | Predictor | Id | Compressor |
|---|---|---|---|
| 0 | None | 0 | Stored |
| 1 | Gradient: residual `q − (left + up − upLeft)` modulo the cell width, missing neighbours 0, then zigzag | 1 | Raw DEFLATE (RFC 1951), one stream |
| 2 | Predictor 1, then all low bytes followed by all high bytes (16-bit only) | 2 | Reserved: Zstandard (section 4.12) |

A tile whose valid cells are all equal, or that is all no-data, is **constant**: flag, value, no payload, no pool slot (PERF-FLY-07). The reader rejects an entry whose payload lies outside the data region or is longer than the slot plus 1,024 bytes; the builder stores a tile raw when DEFLATE does not shrink it.

### 3.3 Manifest v2, patches, folder layout

```ts
// packages/domain/src/terrain-pack/manifest-v2.ts   (v1 fields are assumed from M1)
export const GridFrame = z.strictObject({
  utmZone: z.number().int().min(1).max(60), hemisphere: z.enum(['N', 'S']),
  originEastingMm: SafeInt, originNorthingMm: SafeInt,
  cellMm: LadderCellMm,                         // 250 | 500 | 1000 | ... | 64000
  cols: z.number().int().min(1).max(65_536), rows: z.number().int().min(1).max(65_536),
  levelCount: z.number().int().min(1).max(10), frameHash: Sha256Hex,
});
export const TerrainSourceV2 = TerrainSourceV1.extend({
  verticalErrorMm: z.number().int().min(0).nullable()
    .describe('Stated vertical error as a root-mean-square error, millimetres. null = not stated.'),
  verticalErrorBasis: z.enum(['rmse', 'le90-converted', 'declared-by-user']).nullable(),
  acquiredOn: IsoDate.nullable(), nativeCellMm: z.number().int().positive(),
});
export const GridLayerV2 = z.strictObject({
  key: z.enum(['elevation', 'surface', 'canopy', 'landcover']), format: z.literal('gridstore'),
  file: PackRelPath, bytes: z.number().int(), contentHash: Sha256Hex,
  nativeLevel: z.number().int().min(0).max(9), planes: z.array(z.enum(['value', 'max'])).min(1),
  sourceIxs: z.array(z.number().int().min(0)).min(1),
  verticalErrorMm: z.number().int().nullable(),  // largest over its sources
  acquiredOn: IsoDate.nullable(),                // oldest over its sources
  saturatedCells: z.number().int().min(0),       // heights clamped at 63.5 m
});
export const TerrainPackManifestV2 = TerrainPackManifestV1.omit({ schemaVersion: true, sources: true }).extend({
  schemaVersion: z.literal(2), sources: z.array(TerrainSourceV2),
  grid: z.strictObject({
    frame: GridFrame, layers: z.array(GridLayerV2).min(1),
    surfaceClasses: z.array(z.strictObject({ code: z.number().int().min(0).max(254),
                                             key: ClassKey, label: z.string().max(80) })),
    quantisation: z.literal('floor(m*100+0.5)'),
  }).nullable(),                                 // null: display-only pack, analysis tools disabled
});
```

Every entry of the v1 display `layers` array also gains nullable `verticalErrorMm` and `acquiredOn`, as the build plan states. Migration `migrate-v1-to-v2.ts` is a pure function (STD-SCHEMA-02): it sets those fields and the source fields to `null` and `grid` to `null`. A frozen v1 fixture and its v2 output are committed. The app reads v1 and v2 and never rewrites a pack's manifest.

The builder refuses an elevation source without `--vertical-error` (open question Q3 on the statistic). A source with `null` error is legal only in migrated v1 packs; analysis then shows no marginal class and says so.

**Patch.** A patch is a small grid store on the pack's frame.

```ts
export const TerrainPatchV1 = z.strictObject({
  kind: z.literal('terrain-patch'), schemaVersion: z.literal(1),
  patchId: z.string().regex(/^p\d{4}$/),         // counter kept in patches/index.json; no clock, no random id
  packId: PackId, frameHash: Sha256Hex, name: z.string().max(120),
  source: TerrainSourceV2.required({ verticalErrorMm: true }), verticalDatum: z.string(),
  footprint: z.strictObject({ col0: Int, row0: Int, cols: Int, rows: Int }),   // level-0 cells
  layers: z.array(GridLayerV2).min(1), contentHash: Sha256Hex,
  seam: z.strictObject({ samples: Int, meanOffsetMm: Int, rmsOffsetMm: Int, p95AbsOffsetMm: Int, maxAbsOffsetMm: Int }),
  noDataCells: Int, terrainModelVersion: Int,
});
```

```
<pack>/manifest.json  …display layers (M1)…
<pack>/grid/{elevation,surface,canopy,landcover}.tgs
<pack>/patches/index.json                    ordered list of patch ids; not under the pack's content hash
<pack>/patches/<patchId>/{patch.json,elevation.tgs}
```

When the pack folder is read-only the same `patches/` tree lives under `<userData>/terrain-patches/<packId>/`. Patch tiles that the footprint only partly covers are completed at import from the base (bilinear), so every stored tile is whole and no kernel tests a footprint. The **effective terrain hash** is SHA-256 over the pack content hash followed by the patch content hashes in index order.

### 3.4 Content hash of a grid file

SHA-256 over: the ASCII bytes `TGS1-content\n`; header bytes 8 to 55; then for each index entry in key order: `key`, `flags & 0x0F`, `shift`, `sourceIx`, `base`, and either the constant value (`u16`) or the decoded tile bytes. Predictor, compressor and offsets are outside the hash, so two builds with different zlib versions give the same hash (SIM-GEO-06). The pack's content hash (assumed, M1) includes each grid layer's hash.

### 3.5 Shared memory layout, version 2

This is the layout as M2 ships it. Later versions (v3 M5, v4 M7, v5 M8, v6 M10) and the final table are in M8 section 3.8, which owns the layout from M8 on; the offsets below stay valid up to v4, and from v5 the sim reservation is 32 MiB and the tile pool starts at `0x03C0_0000`.

One `WebAssembly.Memory`, `shared: true`, `initial` equal to `maximum` (WASM-12, -14). Offsets of fixed regions are generated from `domain/src/layout/terrain-regions.layout.ts` into `terrain-regions.gen.ts` and `crates/tk-core/src/layout_gen.rs`, with one hash that both languages check at attach (IMP-03; PERF-MEM-01). Sizes of the two large regions depend on the memory class (section 5.2) and are read from the header.

| Offset | Size | Region | Writer |
|---|---|---|---|
| `0x0000_0000` | 1 MiB | Module static data and default stack (as M0) | Linker |
| `0x0010_0000` | 1 MiB | Control: header, cancel-epoch table, job board (64 slots × 256 bytes), work-heap extent table, job parameter blocks | Per field, below |
| `0x0020_0000` | 16 MiB | Worker blocks 0 to 7, 2 MiB each | Worker `i` only |
| `0x0120_0000` | 10 MiB | Tables: page table, tile metadata columns, block table | Below |
| `0x01C0_0000` | 4 MiB | Reserved for the sim regions (M7) | Sim worker |
| `0x0200_0000` | N × 512 KiB | Tile pool | One claim per tile |
| after the pool | H × 64 KiB | Work heap: windows, results, cached layers, later leases | The lessee |

Fixed part: 1 + 1 + 16 + 10 + 4 = 32 MiB [A].

**Control header** at `0x0010_0000` (64 bytes). Bytes 0 to 15 are M0's: `magic` "TKM0", `layoutVersion` = 2, `layoutHash`, `abiVersion`.

| Offset | Type | Field |
|---|---|---|
| +16, +20, +24 | `u32` | `workerCapacity` 8; `workerBlockBytes` `0x200000`; `workerBlocksOffset` |
| +28 | `u32` | `memoryPages` |
| +32, +36 | `u32` | `tilePoolOffset`; `tilePoolBlocks` |
| +40, +44 | `u32` | `workHeapOffset`; `workHeapPages` |
| +48 | `i32` | `attachCount` (`Atomics.add`; old value = worker index) |
| +52 | `i32` | `poolLock` (0 free, 1 held; workers only) |
| +56 | `i32` | `wakeSeq` (workers wait on it; a submitter adds 1 and notifies) |
| +60 | `u32` | `kernelSet`: 0 Wasm, 1 TypeScript |

Then `cancelEpoch[32]` (`i32`, one per stream, `Atomics` only).

**Worker block** (2 MiB): `+0x000000` private stack, 256 KiB, growing down from `+0x040000`, lowest 4 KiB a canary (WASM-13); `+0x040000` context block, 4 KiB: `scratchBase`, `scratchBytes`, `lastError`, `workerIndex`, `scratchHighWater`, then `counters[48]` (`u32`; slots 0 to 7 keep M0's meaning, 8 to 31 are section 5.5); `+0x041000` scratch, 1,788 KiB: compressed tile bytes, the un-shuffle staging area, the 514 × 514 slope halo, batch records.

**Page table.** One `i32` word per (layer kind, plane, level, tile); `pageIndex()` is generated. Stored kinds 0 to 3; derived kinds 4 to 51 (kind 4 is the slope band; M5 registers the rest).

| Word | State |
|---|---|
| `0` | Absent |
| `1` | Loading: one worker has claimed the tile; others `Atomics.wait` on the word |
| `2` | Failed (read or decode error; cleared when the pack is reopened) |
| `0x4000_0000 \| q` | Constant with value `q` |
| `0x6000_0000 \| half` | Being evicted |
| `0x8000_0000 \| half` | Resident; `half` is the index of a 256 KiB half-block |

**Tile metadata columns,** one entry per stored page, filled from the file index at open: `base: Int32Array`, `minQ`, `maxQ: Uint16Array`, `crc: Uint32Array`, `shift`, `flags`, `sourceRank`, `codec: Uint8Array` (16 bytes per page). `sourceRank` orders the pack's and patches' sources by vertical error, 0 smallest; 15 means "not stated". Derived pages hold a `stamp: Uint32Array` instead (hash of the input tiles' CRCs and the table version).

**Block table,** 16 bytes per 512 KiB block: `ownerA`, `ownerB` (`i32`: page index + 1, or 0), `pinsA`, `pinsB` (`i32`, `Atomics`), plus a `Uint8Array` column of reference bits. A 16-bit tile takes a whole block; two 8-bit tiles share one.

**Pin and evict.** To pin: read the word; if resident, `Atomics.add(pins, 1)`; read the word again; if it changed, undo and retry. To evict: CAS the word from resident to "being evicted"; if `pins` is not 0, CAS it back and move the clock hand on; otherwise free the half-block and store 0. Each side re-reads after its own write, so one of them always sees the other. Allocation and eviction run under `poolLock`. Eviction is a clock sweep over reference bits with a cap in bytes (PERF-TER-01); pinned and coarse-tier tiles are skipped.

**Job slot** (256 bytes): `state` (`i32`: free, filling, ready, running, done, cancelled, failed); `jobId`; `kind`, `class`, `stream`, `flags` (`u8` each); `epoch`; `seq`; `paramsOff`; `phaseCount`; `chunkCount[4]`; `phase` (`i32`); `nextChunk` (`i32`, claimed with `Atomics.add`); `doneChunks` (`i32`); `status`; `doneMask[4]` (`u32`, one bit per chunk of the last phase, set with `Atomics.or`).

### 3.6 Work heap, windows and the viewshed raster

The work heap is an extent allocator in 64 KiB pages with a 256-entry extent table in the control region. Only the pool's scheduler thread allocates and frees (one writer, no lock). Workers receive offsets in job parameters.

A **window** is a contiguous copy of the job's area at the job's level (PERF-TER-02): `blk: i32[w × h]`, the blocking surface in millimetres (`Z_NODATA = −2^31` for no-data), and `obj: u8[w × h]`, the object height that `blk` includes, in 0.25 m steps. Ground is `blk − 250 × obj`. Five bytes per cell.

A **viewshed raster** is `u32[w × h]`, one texel per cell, uploaded as an RGBA8 texture:

| Bits | Field | Meaning |
|---|---|---|
| 0 to 15 | `reqCm` (`i16`) | Height above ground a target needs to be seen. −32768 unknown (no-data on the ray or at the cell); −32767 nothing can block (adjacent cell) or lower clamp; 32766 more than 327.65 m; 32767 not computed (outside range, limits or frame) |
| 16 to 23 | `crit` (`u8`) | Position of the critical sample along the ray, `ceil(255 × k* / k)`, 1 to 255 |
| 24 to 27 | `rank` | Largest `sourceRank` among the tiles the ray crossed |
| 28 to 31 | `cls` | Exact class from R3 when a target height was given: 1 visible, 2 marginal and visible, 3 marginal and hidden, 4 hidden, 15 unknown; 0 not present |

Sizes [A]: radius 800 cells: 1,601² = 2,563,201 cells; window 12.8 MB, raster 10.3 MB. Radius 2,000: 4,001² = 16.0 million cells; window 80 MB, raster 64 MB.

### 3.7 Call records

All are in the layout schema; the three that other milestones read are given here.

`LosPair` (32 bytes): `ax, ay, bx, by` (`i32`, cells at the job level), `eyeAMm`, `tgtBMm`, `eyeBMm`, `tgtAMm` (`i32`, heights above ground; `eyeBMm < 0` asks for one direction only).

`LosOut` (16 bytes per direction): `minClearMm` (`i32`; at least 0 means visible), `requiredMm` (`i32`), `critStep` (`u16`), `firstBlockStep` (`u16`, 0 for none), `flags` (`u8`: bit 0 visible, bit 1 marginal, bit 2 unknown because of no-data, bit 3 stopped early so `minClearMm` is an upper bound), `rank` (`u8`), `steps` (`u16`).

`ViewshedParams` (96 bytes): magic `VSP1`; `algo` (2 or 3), `level`, `blockMode`, `flags` (bit 0 curvature, bit 1 azimuth limits, bit 2 max-plane blocking); `obsCol`, `obsRow`; `eyeMm`; `radiusCells`; `limLx, limLy, limRx, limRy` (integer direction vectors of the left and right limits); `innerRadiusCells`; window origin and size; `blkOff`, `objOff`, `outOff`, `rankMapOff`; `curvNum`, `curvDen` (6 and 7); `sectorsPerOctant`; `rowsPerChunk`; `targetMm`; `marginMm[16]` is a separate 64-byte block.

### 3.8 Layer cache key

SHA-256 over: `TLK1`; kernel id (`u16`); `terrainModelVersion` (`u16`); the fixed-layout parameters that change the output (algorithm, level, blocking mode, flags, observer cell, eye height, radius, inner radius, limits, curvature fraction); a digest of the sorted list of (page index, tile CRC, `sourceRank`) for every tile in the window, including the coarser tiles behind virtual ones; `overlayRev` (`u32`, 0 until M5). The target height and the margins are not in the key, because the raster does not depend on them (PERF-TER-09). An R3 raster that carries the exact `cls` field has its own kernel id and adds target height and margins.

### 3.9 Kernel capture file (`.kcap`), version 1

One file holds one kernel call (IMP-04) and is also the golden-vector format announced in M0 section 3.9.

| Offset | Type | Field |
|---|---|---|
| 0 | `u8[4]` | Magic `KCP1` |
| 4, 6 | `u16` × 2 | `version` = 1; `headerBytes` = 64 |
| 8, 12 | `u32` × 2 | `abiVersion`; `layoutHash` |
| 16 | `u8[32]` | SHA-256 of the kernel module, or zero for the TypeScript set |
| 48, 50 | `u16` × 2 | `exportId` (index in `abi.json`); `regionCount` |
| 52 | `u32[3]` | Call arguments |

Then `regionCount` records of 16 bytes (`offset`, `length`, `storedBytes`, `kind`: 0 raw, 1 DEFLATE, 2 generator; `role`: 0 input, 1 expected output), the payloads, and a trailer: SHA-256 of the expected output regions and a CRC-32 of the file. Kind 2 names a seeded generator (as in M0's vector files), so committed vectors stay small.

### 3.10 Database and settings

Migration `0003_cache.sql` is R5's, unchanged except for its header comment:

```sql
-- 0003_cache (M2). See tech-plans/M02-terrain-analysis.md section 3.10 and R5 section 4.
-- Derived layers live as files named by their key under cache/<first two hex digits>/<key>.
-- Reading a cached file never needs this table; it exists for eviction, invalidation and the storage screen.
-- M2 creates the table and writes no row: the memory tier needs no accounting. M6 adds the disk tier (IMP-17).
CREATE TABLE cache_entry (                -- [C] rebuildable by listing the cache folder (last-use times are lost)
  key              BLOB PRIMARY KEY CHECK (length(key) = 32),   -- section 3.8
  kind             TEXT    NOT NULL,      -- 'viewshed', 'slope_tile', 'cost_tile', 'exposure', 'range_card' ...
  pack_hash        BLOB    NOT NULL CHECK (length(pack_hash) = 32),   -- effective terrain hash
  producer         TEXT    NOT NULL,      -- kernel id
  producer_version INTEGER NOT NULL,      -- terrainModelVersion
  bytes            INTEGER NOT NULL CHECK (bytes >= 0),
  created_at_ms    INTEGER NOT NULL,
  last_used_at_ms  INTEGER NOT NULL,      -- written in batches, at most once per entry per minute
  pinned           INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0,1))
) STRICT, WITHOUT ROWID;
CREATE INDEX cache_lru ON cache_entry(last_used_at_ms) WHERE pinned = 0;
-- No index on pack_hash: invalidating a pack is rare and a scan of 50,000 rows took about 0.1 s (DB-34).
```

Pack indexer version 2 (DB-19, DB-58): fills `terrain_pack.acquired_on` and `terrain_layer.vertical_error_mm` and `acquired_on`; writes a `terrain_layer` row per grid layer (`format = 'gridstore'`) and per patch layer (`layer_key = 'patch.<patchId>.elevation'`); sets `finest_cell_mm` to the finest native cell, patches included. Raising the indexer version in `index_state` re-reads existing packs in the background.

**Cross-reference: map sheets (M1 Addition A1, shared decisions 3.10).** M1 now adds imported map sheets beside a pack (`<pack>/sheets/`, or `<userData>/map-sheets/<packId>/`) and indexes each as a `terrain_layer` row with `layer_key = 'sheet.<sheetId>'` and `format = 'pmtiles'`. Indexer version 2 keeps those rows, and `finest_cell_mm` ignores them: sheets are display-only and never enter the grid store, the tile source chain, the effective terrain hash or any kernel. M1 also introduces the single-use `app://bundle/~import/<token>/` mount and the atomic store pattern; the GeoTIFF patch import of section 4.16 reuses that mount instead of adding its own, and `geotiff` 3.0.5 is already a run-time dependency of the app (M1's import window) when M2 adds it to the terrain worker bundle. The "Elevation source" section of the layers panel stays separate from M1's "Map sheets" section. Sections 2.2, 2.5, 4.16 and 11 were updated to this state in the reconcile pass of 10 December 2026.

New setting keys (M0 registry, per machine):

| Key | Shape | Default |
|---|---|---|
| `terrain.kernelSet` | `'auto' \| 'wasm' \| 'ts'` | `'auto'` |
| `terrain.memoryClass` | `'auto' \| 'small' \| 'target' \| 'large'` | `'auto'` |
| `analysis.heights` | `{ observerMm, targetMm }` | `{ 2000, 1000 }`, the mock-up's values, flagged as placeholders |
| `analysis.viewshed` | `{ radiusM, showDeadGround, blockMode }` | `{ 800, true, 'surface' }` |
| `analysis.curvature` | `boolean` | `true` |
| `diagnostics.captureKernelFaults` | `boolean` | `false` |

### 3.11 Versions

| Thing | Version at M2 | A change means |
|---|---|---|
| Grid store file | `formatVersion` 1 | A new reader; old files stay readable |
| Pack manifest | `schemaVersion` 2 | A migration function |
| Patch manifest | 1 | A migration function |
| Memory layout | `layoutVersion` 2 and hash | Attach is refused on mismatch; nothing is persisted |
| Kernel ABI | `abi_version()` 3 (2 until T63) | `abi.json` and the generated TypeScript change together |
| Terrain model | `terrainModelVersion` 1: the set of `TER-*` assumptions (section 4.1) | Every cache key changes; goldens need a written reason |
| Capture file | 1 | Old vectors are regenerated |
| Catalogue | `user_version` 3; pack indexer 2 | DB-39, DB-41 |

---

## 4. Algorithms and kernels

### 4.1 Summary and named assumptions

| Kernel | Fast version | TypeScript version | Cost | Section |
|---|---|---|---|---|
| Sight line, single and batch | Rust | `kernels/ts/los.ts`: reference, oracle, fallback | O(n) steps per ray | 4.5 |
| Viewshed R2, one sector per call | Rust | `viewshed-r2.ts`: parity, fallback | O(R²) for the disc | 4.7 |
| Viewshed R3, rows per call | Rust | `viewshed-r3.ts`: the accuracy oracle | O(R³) | 4.8 |
| Window build, with or without curvature | Rust | `window.ts` | O(cells) | 4.10 |
| Slope band tile | Rust, auto-vectorised with `simd128` | `slope-band.ts` | O(cells) | 4.11 |
| Tile decode, predictor, pyramid, upsample, CRC-32 | Rust | `decode.ts` and friends; inflate through `InflatePort` | O(bytes) | 4.12 |
| Profile and point samples | Rust | `profile.ts` | O(stations) | 4.13 |
| Classify a raster | Rust | `classify.ts` | O(cells) | 4.6 |

Both versions take the same byte offsets into the same memory and write the same bytes (WASM-11; PERF-WASM-02). All kernel arithmetic is integer. Every product is proven below 2^53, so the TypeScript version is exact in doubles where Rust uses `i64` (WASM-23; SIM-DET-04). No kernel allocates, reads a clock, or uses a float (WASM-21).

The modelling choices are named, versioned assumptions. Together they are `terrainModelVersion` 1. Code cites them as `ASSUMPTION(<id>)` (STD-CMT-06) and `docs/assumptions/terrain.md` describes each in plain words.

| Id | Choice |
|---|---|
| `TER-SAMPLE-V1` | The surface is bilinear through cell-centre heights. Rays run between cell centres and are sampled where they cross the major-axis grid lines through cell centres. Interpolation is exact rational arithmetic |
| `TER-CURV-V1` | Curvature and refraction on by default: coefficient 6/7 as in GDAL [F], radius 6,378,137 m, applied as a bulge between the two ends, rounded to 1 mm |
| `TER-BLOCK-V1` | Blocking surface: `bare` (ground), `surface` (ground plus lidar surface height; the default), `structures` (surface height only where canopy is 0). Eye and target stand on the ground of their own cell; the two end cells never block |
| `TER-MARGIN-V2` | Marginal when the smallest clearance is within half the stated vertical error (owner, 25 December 2026; V1 said twice, which left almost nothing certain on 30 m data); the error is the largest among the tiles the ray crossed |
| `TER-R2-OWNER-V1` | In R2 a cell takes its value from the one perimeter ray nearest its direction (section 4.7) |
| `TER-BANDS-V1` | Beyond 2,048 cells a viewshed continues at the next coarser level, with the max plane as blocking surface |
| `TER-LEVEL-V1` | A job runs at the finest level with real data at the observer (for a sight line, at either end). Missing tiles at that level are bilinear upsamples of the finest coarser data |
| `TER-SLOPE-V1` | Slope by Horn's 3 × 3 method on bare earth, classed into 16 bands by the committed edge table |
| `TER-EXPOSURE-V1` | All viewsheds that are counted together have the cells of one level, the finest that has measured heights at a place and on which they fit fixed limits (T63, ADR-0081) |

### 4.2 Deterministic math (`domain/src/det-math`, TypeScript)

| Function | Contract | Test |
|---|---|---|
| `divFloor`, `divCeil`, `divRound(a, b)` | Integers, `\|a\| < 2^53`, `b > 0`; `divRound` rounds half up | Against a `BigInt` oracle; boundary vectors (SIM-DET-04) |
| `mulQ16`, `mulhi` | As R3 SIM-DET-04 | 1,000,000 cases against `BigInt` |
| `isqrt53(n)`, `isqrt32(n)` | Exact floor root | All squares ± 1 near 2^26 and 2^16; 2,000,000 random |
| `sinQ15(a: Bam16)`, `cosQ15` | Committed quarter-wave table of 4,097 integers, linear interpolation | Table hash; symmetry; maximum error against the vector file (SIM-DET-05) |
| `atan2Bam32(y, x)` | CORDIC, 16 committed constants; inputs below 2^29 | Vectors; octant symmetry (SIM-DET-06) |
| `dropMm(dMm)`, `dropUm(lSqMm2)`, `bulgeMm(dUm, k, n)` | Section 4.3 | Table in 4.3; 10,000 vectors |
| `sin, cos, tan, atan, atan2, asin, acos, exp, log` (`fd/`) | fdlibm ports built only from `+ − × ÷` and `sqrt`; stated domains | 10,000 vectors each; within 1 unit in the last place; identical bits on every runtime (SIM-DET-07) |

The float functions are for the edges of the engine (geodesy, later light data and statistics). No M2 kernel calls them. If M1 has already added some of them for its coordinate helpers (assumed possible), M2 completes the list and brings all of them to the 10,000-vector standard. Tables and vectors are generated once by `tools/src/detmath/` with `BigInt` fixed-point arithmetic at 200 bits, committed, and guarded by a hash test; nothing is generated at start-up. The sine table and the CORDIC constants are also emitted as a Rust file (IMP-03), unused until M8.

### 4.3 Curvature and refraction

`drop(d) = (6/7) × d² / (2R)`, with `DEN = 14 × 6,378,137,000` mm:

- `dropMm(d) = floor((6 d² + DEN/2) / DEN)`, d in millimetres up to 30 km (6 d² < 2^53).
- `dropUm(L²) = q × 1000 + floor(r × 1000 / DEN)`, where `(q, r) = divmod(6 L², DEN)`: micrometres, with no product above 2^53.
- `bulgeMm(k) = floor((D × k × (n − k) + 500 n²) / (1000 n²))`, where `D = dropUm(L²)` for a ray of n steps and length L. It is the height of the curved earth above the straight chord at step k, and it is the same from either end.

Expected values [C]: `dropMm` at 1, 2, 5 and 20 km is 67, 269, 1,680 and 26,878 mm (the build plan's 0.07, 0.27, 1.68 and 26.9 m).

The bulge is carried from step to step with a quotient and a remainder (`k(n − k)` changes by `n − 2k + 1`), so the walk has no division while the bulge moves by less than 1 mm per step; for coarse cells at long range it takes one `divFloor` per step.

### 4.4 Rays, sampling and height sources

A ray joins the centres of cells A and B at the job level. In octant-normal form it has `n = max(|dx|, |dy|)` steps on the major axis and `m = min(|dx|, |dy|)` on the minor axis. Limits, checked by the caller and returned as status `RANGE` otherwise: `2 ≤ n ≤ 20,480`; length at most 30 km; heights within ±10,000 m; eye and target heights 0 to 1,000 m.

At step k (1 to n − 1) the ray is at minor coordinate `k × m / n`. An error accumulator gives the lower cell `j0` and the remainder `acc` (0 to n − 1) with no division. The blocking height there, scaled by n, is `zN = z0 × (n − acc) + z1 × acc`, with `z0`, `z1` the blocking heights in millimetres of cells `(k, j0)` and `(k, j0 + 1)`. This is the bilinear surface, exactly. From B the same point has `acc' = n − acc` and the two cells swapped, so both directions read the same value.

Kernels are generic over a `HeightSource` (Rust trait, monomorphised; a small interface in TypeScript):

- `TileCursor` reads pinned tile slots directly and keeps the slot offset, base and shift of the current tile for each of the two rows. Used by single sight lines and batches, where building a window would cost more than the walk.
- `WindowSource` reads the materialised window. Used by viewsheds.

`TER-LEVEL-V1` keeps levels out of the kernels: the tile source chain (patch, pack, virtual, no-data) always yields a full tile at the job level.

### 4.5 Point sight line (`tk_los_batch`)

**Inputs:** `LosPair` records, level, blocking mode, the margin table. **Outputs:** `LosOut` per direction. **Units:** millimetres; steps.

For each step, with `e` the eye height and `t` the target top (absolute millimetres):

```
S(k)      = zN(k) + bulgeMm(k) × n − e × n          how far terrain stands above eye level, × n
clearN(k) = (t − e) × k − S(k)                       gap between sight line and terrain, × n
```

- `minClearMm = divFloor(min over k of clearN, n)`; `critStep` is where the minimum falls; `firstBlockStep` is the first k with `clearN < 0`. Visible means `minClearN ≥ 0`.
- `requiredMm = e + divCeil(S(k*), k*) − ground(B)`, where k* maximises `S(k) / k`, compared by cross-multiplication `S(k) × k* > S(k*) × k`. The target is visible exactly when its height is at least `requiredMm` [C: 300 random pairs at three heights each, no mismatch].
- Bounds [A]: `|S| < 1.11 × 10^7 × 20,480 = 2.3 × 10^11`; `|S × k| < 4.7 × 10^15 < 2^53`.
- A no-data sample sets the unknown flag and ends the ray.
- With the early-exit flag (for M8 batches) the walk stops once `clearN < −margin × n`: the result is "hidden, not marginal" whatever follows, so the class stays exact and only `minClearMm` becomes a bound.
- With `eyeBMm ≥ 0` the same walk fills a second `LosOut` for B looking at A. The terrain reads are shared (M8's "one walk, both directions"). `minClear` is identical in both directions when the heights are swapped [C: 300 random pairs].

`tk_los_profile` is the same walk writing `(blockMm, lineMm)` per step for the profile chart.

### 4.6 The marginal class

For a sight line: marginal when `|minClearMm| ≤ marginMm[rank]`, with `marginMm[r] = verticalErrorMm / 2` of rank r and `rank` the largest `sourceRank` of the tiles walked. A ray that leaves a 1 m patch and crosses 32 m base data takes the base's error. Rank 15 (error not stated) gives no marginal class and sets a flag the interface shows.

For a raster the smallest clearance of every cell at every target height cannot be stored. The texel holds `reqCm` and `crit`. The drawing step estimates `clearance ≈ (targetCm − reqCm) × crit / 255` and applies the same test. The visible or hidden boundary is exact at any target height. The marginal band is a first-order estimate: exact as the clearance tends to 0, and it can differ where a second sample is almost as critical as the first. Why `crit` is needed: behind a ridge one tenth of the way to the target, 0.5 m of spare target height is only 5 cm of clearance at the ridge, well inside lidar error; without `crit` that cell would be shown as certain.

`tk_classify_clearance` turns a raster, a target height and the margin table into a `u8` class raster and five counts (visible, marginal, hidden, unknown, not computed). It serves the panel summary, the R2 against R3 report and M6 products. When R3 is given a target height it also writes the exact class into `cls`, from the same walk as the point kernel.

### 4.7 Viewshed R2 by sectors (`tk_viewshed_r2_sector`)

**Inputs:** `ViewshedParams`, sector index, a window built with observer-relative curvature (each cell lowered by `dropMm` of its distance from the observer; section 4.10). **Output:** texels of the cells the sector owns.

The disc is cut into eight octants. In octant-normal coordinates the rays go from the observer to the perimeter cells `(R, p)`, p from 0 to R. Even octants own p in `[0, R)` and odd octants `(0, R]`, so each axis and each diagonal belongs to one octant. A sector is a fixed run of p inside an octant: 4 sectors per octant up to R = 1,024, otherwise 8.

```
for p in sector:                                    one ray
  acc = 0; j0 = 0; maxS = none; maxK = 1
  for k in 1..=R:
    acc += p; if acc >= R { acc -= R; j0 += 1 }
    if k² + j0² > R²: break                          left the disc
    S = z0 × (R − acc) + z1 × acc − e × R            two window reads
    j = j0 + (2 × acc >= R)                          nearest cell
    if (2p − 1) × k <= 2 × j × R < (2p + 1) × k      this ray owns cell (k, j)
       and k² + j² <= R² and inside the azimuth limits:
         req = maxS is none ? LOWEST : e + divCeil(maxS × k, R × maxK) − ground(k, j)
         write texel(divCeil(req, 10) clamped, crit(maxK, k), rank)
    if maxS is none or S × maxK > maxS × k: maxS = S; maxK = k
```

- **Ownership.** Cell `(k, j)` is written only by ray `p* = round(j × R / k)`, tested with two multiplications. Every cell of the octant is written exactly once [C: checked for R = 40]. Hence sectors never write the same cell, the result does not depend on sector size, worker count or order, and no lock is needed (PERF-MEM-09 determinism rule; `03-performance.md` section 5).
- **Symmetry.** Each octant runs the same code in its own frame, so the result is exactly equivariant under quarter turns and mirrors.
- **Cost** [C]: the walk is geometry only. A full disc takes 4,510,476 samples and writes 2,010,573 cells at R = 800; 28,198,688 and 12,566,345 at R = 2,000 (about 7.05 R² samples, 12 % fewer than the plan's 8 R²). These are exact counter gates (section 5.5).
- **Division.** One `divCeil` per written cell. `crit` uses a per-call reciprocal table, `min(255, (maxK × inv16[k] × 255 + 65,535) >> 16)`, with no division.
- **Limits.** A cell is inside when the cross products with the left and right limit vectors have the right signs; no angle is computed in the kernel. M6 range cards use this.
- **No-data** on a ray marks the rest of that ray unknown.
- Bounds [A]: R ≤ 2,048, so `|maxS × k| < 1.11 × 10^7 × 2,048² = 4.7 × 10^13`.

### 4.8 Viewshed R3 (`tk_viewshed_r3_rows`)

For every cell of the given rows inside the range and limits, run the walk of section 4.5 from the observer to that cell over a `WindowSource` without curvature in the window (the bulge is in the walk), and write `reqCm`, `crit`, `rank`, and `cls` when a target height is given. By construction R3 at a level equals the point kernel at that level, cell for cell; a property test holds this. Cost is about `2πR³/3` steps: 1.07 × 10^9 at R = 800 [A]. Rows are claimed in chunks of about 4 million steps. R3 is the oracle for R2 and the source for printed products (M6).

R2 and R3 treat curvature in two equivalent forms (drop from the observer; bulge between the ends) that are each rounded to 1 mm, so they can differ by a few millimetres. The agreement report counts class changes, not millimetres.

### 4.9 Range bands and preview

`TER-BANDS-V1`: band 0 covers radii up to 2,048 cells at the job level. Band b ≥ 1 covers base radii `[2,048 × 2^(b−1), 2,048 × 2^b)` and is a separate R2 run at level + b, over 1,024 to 2,048 of its own cells, with `innerRadiusCells` set so it writes only its annulus. Inside the annulus's inner edge the run still walks from the observer, reading the max plane (for elevation and for surface height), and in this mode (flag bit 2) a sample takes the larger of its two cells instead of interpolating. A coarse band therefore leans towards hiding: it can hide a cell that a 1 m walk would show, and it can show a cell that the 1 m walk hides only where a fine peak falls between two coarse sample lines. Test `bands-lean-hidden` (section 10.2) measures that second rate; it is expected to be well under 0.1 % of band cells [E]. Ground under an output cell comes from the value plane. Each band is its own cached layer and its own overlay texture, and bands run in order, freeing each window before the next. A 5 km viewshed at 1 m is three bands: 29.6 + 29.6 + 11.0 = 70.2 million samples against 176 million at full resolution [A].

**Preview.** Every interactive viewshed first runs at level + 3 (64 times fewer cells, on the always-resident coarse tier), marked as preview in the legend, then refines. During a drag only previews complete; the full run starts when the pointer rests for 120 ms or is released.

### 4.10 Window build (`tk_window_build`)

Copies rows `[y0, y1)` of the window from pinned tile slots: `blk = 10 × (base + (q << shift)) + 250 × objQ`, with `objQ` chosen by the blocking mode (0; surface height; surface height where canopy is 0), `Z_NODATA` where either layer has no-data. With the curvature flag each cell is lowered by `dropMm(c² × (dx² + dy²))`. Along a row `dx² + dy²` grows by `2dx + 1`, so the drop is carried with a quotient and remainder and is exact with no division per cell. Rows are chunks, so workers build one window together. It also writes the `rankMap` (one byte per tile of the window).

### 4.11 Slope bands (`tk_slope_band_tile`)

**Inputs:** an elevation tile and its eight neighbours (slots or constants, each with base and shift). **Output:** a `u8` tile: band 0 to 15, 255 for no-data.

The kernel copies a 514 × 514 halo of absolute centimetres into scratch (rows and columns are repeated at the frame edge), then for each cell, with neighbours `a b c / d e f / g h i` (north row first):

```
Gx = (c + 2f + i) − (a + 2d + g)      Gy = (a + 2b + c) − (g + 2h + i)       Horn [U: GDAL's default]
S2 = Gx² + Gy²                         after clamping Gx, Gy to ±32,767
band = number of edges E with S2 >= T[E],   T[E] = floor((8 × cellCm × edge[E])² / 10^6)
```

`SLOPE_BAND_EDGES_V1`, rise over run in thousandths: 35, 70, 105, 141, 176, 231, 287, 364, 445, 532, 625, 727, 839, 1000, 1732 (the tangents of 2, 4, 6, 8, 10, 13, 16, 20, 24, 28, 32, 36, 40, 45 and 60 degrees, committed as integers). The mock-up's four classes (under 6, 6 to 13, 13 to 24, over 24 degrees) are bands 0 to 2, 3 to 5, 6 to 8 and 9 to 15. There is no square root, no division and no branch in the cell loop; the squares fit 31 bits, so the loop vectorises to 16-bit multiply-add lanes under `+simd128` (IMP-05; probe 2.4 times [P]). For coarse levels both gradients are shifted right so the top edge fits 15 bits. Relaxed SIMD is banned and the module check rejects it (WASM-22). A slope tile is a derived tile: its stamp covers the nine input CRCs and the table version, so it is rebuilt only when an input changes (IMP-08).

### 4.12 Tile decode, pyramid, upsample, and the Zstandard decision

- **`tk_tile_decode`.** Inflate from the worker's scratch into the slot (predictors 0 and 1) or into the staging area (predictor 2), then undo the predictor in place, in raster order. The inflater is our own table-driven `no_std` code of about 400 lines with every read and write bounded; a corrupt stream returns status `CORRUPT`. Optional CRC check (always on in tools and tests; on first load per session in the app). The TypeScript set inflates through `InflatePort` and runs `predictor.ts`.
- **`tk_tile_filter`** applies the predictor forward (builder, import). **`tk_pyramid_reduce`** makes a parent `value` and `max` tile from four children, choosing base and shift in a first pass. **`tk_tile_upsample`** makes a virtual tile from a coarser one: elevation by exact bilinear weights with denominators `2f` (f the scale factor), rounded half up; 8-bit layers by nearest.
- **Zstandard (IMP-26).** Renderer workers have no native Zstandard [F: PERF-IO-03]. Task T9 measures three decode paths on at least 200 real lidar tiles and on T-synth-20k: (a) our Rust inflate; (b) host inflate plus Rust predictor; (c) a vendored pure-Rust Zstandard decoder. Rule: adopt (c) only if it decodes at least 1.3 times faster than the better of (a) and (b), or compresses at least 10 % smaller at equal speed, **and** it builds with no global allocator (WASM-04) and passes `cargo-deny`. Otherwise compressor id 2 stays reserved. Path (b) replaces (a) if it is at least 1.3 times faster end to end. The result is an ADR. Expectation [E]: (a) stays.

### 4.13 Sampler and profile (`tk_profile`, `tk_sample_points`)

A profile from A to B (integer millimetres in the frame) has `N = clamp(ceil(length / cell), 2, 2,048)` stations at `A + (B − A) × i / (N − 1)` by `divFloor`. Each station is a bilinear sample of ground, exact with denominator c²: `(z00 (c − fx)(c − fy) + z10 fx (c − fy) + z01 (c − fx) fy + z11 fx fy + c²/2) / c²` [A: at most 10^6 cm × 64,000² = 4.1 × 10^15 < 2^53], plus the nearest object height, flags and rank: 12 bytes per station. Any no-data corner makes the station no-data; it is never guessed. When the profile tool shows a sight line it draws the kernel's own stations from `tk_los_profile`, so the chart and the result cannot disagree.

### 4.14 Scheduling, priority and cancellation

- **Jobs** are slots on the shared job board. A job has up to four phases (for a viewshed: pin and load tiles; build window rows; sectors). A phase opens when the previous one is complete. Inside a phase workers claim chunk indices with `Atomics.add`; results go to fixed places, so who runs a chunk never matters (SIM-DET-03).
- **Pick rule.** A worker takes the ready job with the lowest (class, `seq`): `interactive`, then `simulation`, then `background`. `background` may use one worker. A worker returns to the board after every chunk, so a new interactive job waits at most one chunk (target 8 ms [E]).
- **Cancellation.** Each job carries a stream and an epoch. A newer request on the stream stores a new epoch in `cancelEpoch[stream]`. A worker compares before each chunk and drops stale jobs; the client drops stale results on arrival (PERF-MEM-09). Kernels never read the word.
- **Waking.** Workers sleep in `Atomics.wait` on `wakeSeq`. Completion comes back to the client as one `job-done` message per job (PERF-MEM-07). Any thread that holds the memory can submit, which is how the sim worker will reach the pool at M8.
- **Pins.** Phase 1 pins every tile of the job's bounding window; the job unpins at its end or when cancelled. A kernel therefore never meets a missing tile (PERF-TER-01).

### 4.15 Layer cache and invalidation

The memory tier maps a key (section 3.8) to a work-heap lease, least recently used first out, with a byte cap. Because the key covers the CRC of every tile read, a changed tile can never produce a stale hit. Two eager paths sit on top (IMP-08):

- **Tiles.** After a patch is added or removed, the page-table words of its tiles and of every virtual tile built from them are reset, and derived tiles whose stamp no longer matches are dropped.
- **Sectors.** For each cached R2 raster the changed rectangle is turned into a range of octants and of p (a conservative interval test on the rectangle's corners). Only sectors in that range are recomputed, and the entry is stored again under its new key. A property test compares this with a full recompute.

### 4.16 GeoTIFF patch import

1. **Check** (sandboxed worker): GeoKeys give the pack's UTM zone; the pixel size is on the ladder and the origin is on whole cells (tolerance 1 mm); pixel-is-area or pixel-is-point is read and the half-cell shift applied; compression is none, DEFLATE, LZW or PackBits; one band of `int16`, `uint16` or `float32`. Each failure has its own error code, and the failures that a conversion can mend (projection, grid, height reference, compression, sample type, BigTIFF) say so: the dialog offers to convert the file with the GDAL in the application, and the result goes through this check again (Q8). The patch records that it was converted, from what and how (SIM-GEO-07). A file whose height reference is not stated asks the person for it.
2. **Describe** (person): name, source, licence, acquisition date, vertical datum, vertical error. The datum must equal the pack's.
3. **Encode** (worker, `background`): read strips, quantise, flip rows, cut tiles, complete partly covered tiles from the base, build levels up to one below the base's native level, filter, compress with `CompressionStream('deflate-raw')`.
4. **Seam.** For every footprint boundary cell, offset = patch ground − base ground (bilinear) there. Mean, root mean square, 95th percentile and maximum go into `patch.json` and the dialog. A mean above twice the base's vertical error raises a warning that the datums may differ.
5. **Write** through `PatchStorePort`; then reset and invalidate as in 4.15.

**What M1 already provides (Addition A1, shared decisions 3.10).** The file is picked, sniffed and mounted by M1's `main/import/` (`pick.ts`, `sniff.ts`, `token-mount.ts`): single-use token, read-only, unmounted at commit, cancel or after 10 minutes; `terrain-patch:pick` is a thin channel over it. `patch-store.ts` follows M1's sheet-store pattern (temporary file, `fsync`, rename, index last). `geotiff` 3.0.5 is already a run-time dependency of the app (M1's import window); M2 adds it to the terrain worker bundle with the limits of section 11. The check and the seam work in the pack's UTM grid and need no projection; where M2 calls M1's transverse Mercator (the UTM-to-map mesh of the analysis layer), it passes the WGS 84 ellipsoid, since M1 T28 gave the function an ellipsoid parameter. Patches are elevation only and are never map sheets: they are not read by the import window and not written to `domain/pmtiles`.

### 4.17 Self-test, fallback, capture

At the first attach in a process the Wasm set runs `tk_selftest` cases: curvature vectors, a sight-line batch and an R2 run on a generated 64 × 64 terrain, a slope tile, one embedded compressed tile, a pyramid step and the stack canary, each compared with a committed digest (about 50 ms [E]; WASM-24 item 5). On any failure the pool uses the TypeScript set, writes a `kernel.selftest` diagnostics record, and the interface shows which set is active (IMP-01). A `WebAssembly.RuntimeError` in a kernel call retries that job on the TypeScript set; three faults in a session switch the session over. With `diagnostics.captureKernelFaults` on, or in a development build, the call is saved as a `.kcap` file; a parity miss in tests always saves one.

---

## 5. Performance design

### 5.1 Budgets

Entries are added to `packages/tools/src/bench/budgets.json` (M0 format). Wall-clock budgets are judged on the reference machine with the Wasm kernel set; the TypeScript set runs the same cases and is recorded.

| Budget id | Budget | Measured as |
|---|---|---|
| `terrain.los.point-2km` | p95 0.1 ms | One `tk_los_batch` call of one pair, 2,000 cells at 1 m, tiles warm |
| `terrain.viewshed.r2-800m` | p95 100 ms | Request to last sector done, tiles warm, the pool of the machine class |
| `terrain.viewshed.r2-2km` | p95 400 ms | Same |
| `terrain.viewshed.first-preview` | p95 100 ms | New drag position to preview raster ready (PERF-MEM-09) |
| `terrain.profile.drag` | p95 16.7 ms | Pointer event to drawn chart, in the packaged app |
| `app.frame.viewshed-running` | p95 16.7 ms | Frame time while every terrain worker runs sectors (PERF-MEM-08) |
| Recorded, no limit yet | | `terrain.viewshed.r2-5km-bands` (performance plan: 3 s), `terrain.viewshed.r3-800m`, `terrain.slope.tile`, `terrain.tile.decode-u16`, `terrain.pack.coarse-tier`, `terrain.cache.thrash-64` |

Every case also has a `ci-ratio` entry (15 % regression, calibrated; PERF-MSR-02) and counter entries (section 5.5).

### 5.2 Memory

The memory class is chosen once from the M0 hardware profile (`memory.totalBytes`, capped by `buffers.maxWasmSharedPages`; one class down if Windows charges the whole reservation at once, WASM-14).

| Class | Installed RAM | Memory | Tile pool | Work heap |
|---|---|---|---|---|
| small | under 6 GB | 736 MiB | 448 MiB, 896 blocks | 256 MiB |
| target | 6 to 12 GB | 1,472 MiB | 1,024 MiB, 2,048 blocks | 416 MiB |
| large | 12 GB or more | 2,496 MiB | 1,920 MiB | 544 MiB |

Each is 32 MiB fixed plus pool plus heap [A]; from layout v5 (M8 section 3.8) the fixed part is 60 MiB and each total is 28 MiB larger, pool and heap unchanged. The target class matches shared decisions 3.5 (terrain cache 1.0 to 1.2 GB, 0.3 GB for overlays and scratch) and stays far below the 4 GiB limit of a 32-bit memory, so Memory64 is not needed (WASM-15).

How 2.8 GB of tiles fit a 1,024 MiB pool [A]: the pool is a window on the pack, 38 % of the worked case.

| Working set | Tiles | Pool use |
|---|---|---|
| Coarse tier, levels 3 to 6, always resident | 39 × (elevation value + max + surface max) | 48.75 MiB |
| 5 × 5 km window, four layers plus slope band | 100 × 1.5 MiB | 150 MiB |
| Pinned by one 2 km viewshed (9 × 9 tiles, elevation and surface) | 81 × 0.75 MiB | 60.75 MiB |
| Constant tiles (sea, flat water, no-data) | any | 0 |

Work heap at the worst gated case (2 km): window 80 MB plus raster 64 MB. The layer cache may use the heap minus a 160 MiB reserve. A 5 km banded run peaks at one 84 MB window plus 159 MB of rasters [A]. Per worker: a 2 MiB block and one isolate (tens of MB [E]). Every consumer registers with the memory ledger, shown in the overlay beside the process figures (PERF-BLD-05).

### 5.3 Time arithmetic for the gates [E unless marked]

- **Sight line.** 1,999 steps at 15 to 25 ns (the probe's simpler walk took about 3 ns per cell [P]; this one reads two layers through a tile cursor and carries bulge and clearance): 30 to 50 µs against 100 µs.
- **Viewshed, 800 m.** One thread: 4.51 million samples × 7 ns + 2.01 million cell writes × 20 ns (one 64-bit division each) = 72 ms. Two workers: 36 ms, plus window build (2.56 million cells × 3 ns, shared) 4 ms, plus scheduling and upload 5 ms: about 45 ms against 100 ms.
- **Viewshed, 2 km.** One thread 448 ms; two workers 224 + 24 + 10 = about 260 ms against 400 ms; three workers about 180 ms. The TypeScript set at 1.3 times [P ratio] is about 340 ms.
- **If a gate is missed,** in this order, none of which changes a result: carry the required height by increments between horizon updates, so the division happens only when the horizon moves; 16 sectors per octant; explicit SIMD across rays (up to 2 times, R4 section 2).
- **Tiles.** Decode about 3.5 ms per 16-bit tile and 1.5 ms per 8-bit tile. Coarse tier at open: 117 tiles, about 0.3 s on one worker, 0.15 s on two. A cold 2 km viewshed loads up to 162 tiles: about 0.2 s on two workers; the preview covers the wait.
- **Slope.** 262,144 cells × 2.6 ns [P, SIMD] plus the halo copy: about 1 ms per tile; a 5 × 5 km window in 0.1 s on one worker.

### 5.4 Patterns applied

PERF-TER-01 (slots, pins, page table), -02 (window), -03 (integer slope comparison), -04 (major-axis sampling), -05 (max pyramid, conservative use only), -06, -07 (bands), -08 (sector-local order, one octant routine), -09 (store required height, threshold later); PERF-FLY-07; PERF-WASM-02, -03; PERF-MEM-01, -03, -06, -07, -08, -09; PERF-DOD-05, -06; PERF-IO-03, -04; PERF-REN-10, -12; PERF-MSR-03, -07; PERF-BLD-05; IMP-05, -06, -07, -08, -22. Not applied: Morton order and per-cell horizon maps (PERF-TER-14), XDraw (kept in reserve for the preview, PERF-TER-06).

### 5.5 Operation counters and gates

Kernels add to the worker's context block; the pool sums the blocks in worker-index order. Slots 8 to 31: `losRays`, `losSteps`, `losEarlyExits`, `r2Samples`, `r2Cells`, `r2HorizonUpdates`, `r3Rays`, `r3Steps`, `divisions`, `windowCells`, `cursorTileSwitches`, `tilesDecoded`, `decodeBytesIn`, `decodeBytesOut`, `slopeCells`, `unknownRays`, `virtualTiles`, `pyramidCells`, `kernelCalls`, `scratchHighWater`.

Counter gates compare for equality on every machine and every pull request (PERF-MSR-03):

| Case | Counter | Expected |
|---|---|---|
| R2, full disc, R = 800 | `r2Samples`; `r2Cells` | 4,510,476; 2,010,573 [C] |
| R2, full disc, R = 2,000 | `r2Samples`; `r2Cells` | 28,198,688; 12,566,345 [C] |
| Window for R = 800 | `windowCells` | 2,563,201 [A] |
| Sight line of 2,000 cells on an axis | `losSteps` | 1,999 [A] |
| Slope tile | `slopeCells` | 262,144 [A] |
| Open T-synth-20k | `tilesDecoded` | 117 [A] |
| Repeat an identical viewshed | `kernelCalls`; `tilesDecoded` | 0; 0 |
| Counters with 1, 2 and 3 workers, and with 4 or 8 sectors per octant | all | Equal |

Other counters (horizon updates, divisions, steps of R3) get their expected value from the first green baseline and are then held equal.

### 5.6 How it is measured

Kernel cases run through the M0 harness: tinybench, one warm-up batch per worker (PERF-WASM-07), median of medians over five process runs (PERF-MSR-01), a checksum of the output asserted each run. A separate job runs the TypeScript kernels with `--trace-opt --trace-deopt` and fails if a listed hot function de-optimises after warm-up (PERF-MSR-07). App numbers come from Playwright on the packaged app with DevTools closed. The overlay gains rows for the active kernel set, pool use, cache hit rate, nanoseconds per sample of the last viewshed, and queue depth (IMP-18).

---

## 6. Design patterns used

| Pattern | Where | Why | Deliberately not used |
|---|---|---|---|
| **Flyweight** (STD-PAT-01; PERF-FLY-07) | Constant tiles: one page-table word, no slot. Tile metadata in shared columns; jobs carry page indices. One margin table by source rank instead of an error per cell. One LUT texture per colour ramp and one shader program for every analysis layer. The slope edge table | The intrinsic part is stored once and read by every worker | No object per cell, ray or sample: cells are bytes. Windows are deliberate copies, because locality beats sharing (PERF-TER-02). Rasters are shared only through the content key |
| **Ports and adapters** (STD-PAT-06) | Section 2.4 | Same engine in the worker, in Node and in tests | No port per tile or per cell; ports are crossed per file read or per job |
| **Strategy** (STD-PAT-03) | `KernelSet` (Wasm or TypeScript); R2 or R3; codec by id; `HeightSource` | Chosen once per process or per job; the Rust trait is monomorphised | No virtual call inside a ray walk |
| **Chain of responsibility** | `TileSource` chain: patch, pack, virtual, no-data | Patch over base and sparse levels with no branch in kernels | Not used for kernels or jobs |
| **Object pool, arena** (STD-PAT-09) | Tile pool, work heap, worker scratch | No allocation in kernels (PERF-DOD-05); Rust has no allocator | No pooling of JavaScript objects in the renderer |
| **Facade** (STD-PAT-10) | `createTerrain()`; `terrain-client` | Small public interface | |
| **Registry** (STD-PAT-07) | Derived-tile kinds; job kinds; self-test cases: explicit lists in one file each | Fixed order, no import side effects | |
| **Dirty flag** (STD-PAT-19) | Derived-tile stamps; sector invalidation | Work in proportion to the edit | |
| **Observer** (STD-PAT-05) | Job progress and layer events from the client to features | Batched per frame | Never inside a kernel or the worker loop |
| **State** (STD-PAT-04) | Tool modes of the sight-line and viewshed features; import dialog steps | Explicit transitions, model-tested | Not for two-state toggles |
| **Composition root** (STD-PAT-15) | `terrain.worker.ts`, the tools commands, each test | Ports passed in; no singletons | No container |

---

## 7. Interfaces

### 7.1 Terrain service (`@miltiadis/terrain`)

```ts
export type JobClass = 'interactive' | 'simulation' | 'background';
export interface JobOptions { readonly class: JobClass; readonly stream?: StreamId; readonly signal?: AbortSignal }
export interface TerrainJob<T> {
  readonly id: JobId;
  readonly done: Promise<Result<T, TerrainError>>;       // AbortError when cancelled or superseded
  onProgress(listener: (doneChunks: number, chunkCount: number) => void): Unsubscribe;
  cancel(): void;
}
export interface TerrainService {
  openPack(pack: PackDescriptor): Promise<Result<PackHandle, TerrainError>>;
  applyPatches(pack: PackHandle, patches: readonly TerrainPatchV1[]): Promise<Result<void, TerrainError>>;
  lineOfSight(req: LosRequest, opts?: JobOptions): Promise<Result<LosResult, TerrainError>>;
  /** Records are already in shared memory: `count` LosPair at `pairsOff`, LosOut written at `outOff`. */
  losBatch(pairsOff: ByteOffset, count: number, outOff: ByteOffset, p: LosBatchParams, opts: JobOptions): TerrainJob<void>;
  viewshed(req: ViewshedRequest, opts?: JobOptions): TerrainJob<ViewshedLayer>;
  profile(req: ProfileRequest, opts?: JobOptions): Promise<Result<ProfileResult, TerrainError>>;
  slopeBands(tiles: readonly TileRef[], opts?: JobOptions): TerrainJob<void>;
  importPatch(src: PatchSource, meta: PatchMeta, store: PatchStorePort): TerrainJob<TerrainPatchV1>;
  readonly layers: LayerCachePort;  readonly derived: DerivedTileStore;  readonly pool: TerrainPool;
  ledger(): MemoryLedger;  counters(): Readonly<Record<CounterName, number>>;  dispose(): Promise<void>;
}
export function createTerrain(deps: TerrainDeps): Promise<TerrainService>;   // deps: ports, profile, kernel preference
```

`LosRequest`: pack, points A and B (`GridPointMm`), `observerHeightMm`, `targetHeightMm`, `blockMode`, `curvature`, `bothWays`. `LosResult`: `class` (`'visible' | 'marginal-visible' | 'marginal-hidden' | 'hidden' | 'unknown'`), `minClearMm`, `requiredMm`, `critDistMm`, `firstBlockDistMm`, `marginMm` or `null`, `level`, `cellMm`, the two snapped cell centres, and the assumption ids used. `ViewshedRequest`: pack, observer, `observerHeightMm`, `radiusMm`, `blockMode`, `curvature`, optional limits as two `GridBearing` values (assumed, M1; converted to integer vectors with `sinQ15` and `cosQ15`), `algorithm` (`'r2' | 'r3'`), optional `targetHeightMm` for R3's exact class. `ViewshedLayer`: `key`, `preview`, and one `RasterHandle` per band (`offset`, `width`, `height`, `level`, `originCol`, `originRow`, `cellMm`, `kind`). Engines return codes and integers only; the interface formats them (STD-I18N-05).

### 7.2 Kernel set

```ts
export type KernelStatus = 0 | 2 | 3 | 4 | 5 | 6;  // OK, BAD_PARAMS, RANGE, SCRATCH, CORRUPT, NOT_PINNED (checked builds)
export interface KernelSet {
  readonly id: 'wasm' | 'ts';  readonly abiVersion: number;  readonly layoutHash: number;
  tileDecode(ctx: Ptr, params: Ptr): KernelStatus;       tileFilter(ctx: Ptr, params: Ptr): KernelStatus;
  pyramidReduce(ctx: Ptr, params: Ptr): KernelStatus;    tileUpsample(ctx: Ptr, params: Ptr): KernelStatus;
  windowBuild(ctx: Ptr, params: Ptr, row0: number, row1: number): KernelStatus;
  losBatch(ctx: Ptr, params: Ptr): KernelStatus;         losProfile(ctx: Ptr, params: Ptr): KernelStatus;
  viewshedR2Sector(ctx: Ptr, params: Ptr, sector: number): KernelStatus;
  viewshedR3Rows(ctx: Ptr, params: Ptr, row0: number, row1: number): KernelStatus;
  classifyClearance(ctx: Ptr, params: Ptr): KernelStatus;  slopeBandTile(ctx: Ptr, params: Ptr): KernelStatus;
  profile(ctx: Ptr, params: Ptr): KernelStatus;          samplePoints(ctx: Ptr, params: Ptr): KernelStatus;
  crc32(offset: Ptr, length: number): number;            selfTest(ctx: Ptr, caseId: number): KernelStatus;
}
```

`--kernels=ts|wasm` on every tools command and the `terrain.kernelSet` setting choose the set (WASM-11, WASM-41).

### 7.3 Wasm exports (ABI version 3; listed in `crates/kernels-wasm/abi.json`)

All arguments are `u32` byte offsets or counts; all return a `u32` status unless noted. The module imports only `env.memory`.

| Export | Arguments | Note |
|---|---|---|
| `abi_version`, `layout_hash` | none | Return the constants checked at attach |
| `tk_selftest` | `ctx, caseId` | |
| `tk_tile_decode`, `tk_tile_filter` | `ctx, params` | Decode writes one pool slot |
| `tk_pyramid_reduce`, `tk_tile_upsample` | `ctx, params` | |
| `tk_window_build` | `ctx, params, row0, row1` | |
| `tk_los_batch`, `tk_los_profile` | `ctx, params` | One call per batch (PERF-WASM-02) |
| `tk_viewshed_r2_sector` | `ctx, params, sector` | |
| `tk_viewshed_r3_rows` | `ctx, params, row0, row1` | |
| `tk_classify_clearance` | `ctx, params` | |
| `tk_exposure_accumulate` | `ctx, params` | T63: by how many of up to 64 viewsheds each cell of some rows of an area is seen |
| `tk_slope_band_tile` | `ctx, params` | |
| `tk_profile`, `tk_sample_points` | `ctx, params` | |
| `tk_crc32` | `offset, length` | Returns the CRC |
| `sk_sha256_compress`, `tk_checksum_u16` | as M0 | Unchanged |
| `__stack_pointer` (global) | | Set per worker (WASM-13) |

### 7.4 Ports

```ts
export interface ByteSource {
  /** Reads `length` bytes at `offset` of file `file` into `dst` (a view of the caller's scratch block). */
  read(file: FileRef, offset: number, length: number, dst: Uint8Array): Promise<Result<void, TerrainError>>;
}
export interface TileSource {            // one link of the chain
  /** Fills pool slot `slotOff` with tile `page`, or says it cannot. Runs on a terrain worker. */
  load(page: PageIndex, slotOff: ByteOffset, ctx: Ptr): Promise<'loaded' | 'constant' | 'absent' | TerrainError>;
}
export interface LayerCachePort {
  get(key: Sha256Hex): LayerLease | undefined;           // pins the entry until release()
  put(key: Sha256Hex, meta: LayerMeta, lease: HeapLease): LayerLease;
  invalidate(pack: PackId, rect: CellRect): readonly Sha256Hex[];
  stats(): { entries: number; bytes: number; hits: number; misses: number };
}
export interface TerrainPool {
  submit(job: JobSpec): JobId;  cancelStream(stream: StreamId): void;
  setConcurrency(workers: number): void;  readonly size: number;
}
export interface PatchStorePort {
  begin(draft: TerrainPatchDraft): Promise<WriteId>;
  append(id: WriteId, layer: GridLayerKey, bytes: Uint8Array): Promise<void>;
  commit(id: WriteId, contentHash: Sha256Hex): Promise<Result<TerrainPatchV1, TerrainError>>;
  abort(id: WriteId): Promise<void>;
}
```

`DerivedTileStore.registerKind({ id, cellBytes, version })` returns a kind index; `ensure(kind, tiles, build)` returns pinned slots, calling `build` only for tiles whose stamp is stale. M5 uses it for cost and cover tiles.

### 7.5 Display layer (`app:shared/map-adapter`)

```ts
export interface DisplayLayerPort {
  upsert(spec: AnalysisLayerSpec): void;       // id, RasterHandle, frame, kind: 'viewshed-texel' | 'u8-class', lutId, order
  markDirty(id: LayerId, rows?: readonly [first: number, end: number]): void;   // re-upload rows from shared memory
  setStyle(id: LayerId, style: AnalysisStyle): void;   // uniforms only: target height, margins, opacity, toggles
  remove(id: LayerId): void;
}
```

One MapLibre custom layer draws every analysis layer (the exact MapLibre 6 custom-layer signature is M1's adapter concern [U]). Each raster is one texture (`RGBA8` for viewshed texels, `R8` for class tiles, nearest filtering) on a mesh whose vertices are the raster's corners and every 512th cell, projected on the CPU from UTM to the map and sent as offsets from a layer origin, so 32-bit floats keep centimetres (PERF-REN-10; R2 C6). The fragment shader for viewshed texels decodes `reqCm`, `crit` and `rank`, computes the class from `u_targetCm` and `u_marginCm[16]`, and takes the colour from a 256 × 1 LUT texture; dead ground is hatched in screen space, so the classes do not rely on colour alone. Changing target height, margin or opacity is a uniform change with no upload. Uploads come straight from views on the shared memory; if WebGL refuses a shared view [U], rows are copied into a staging buffer first. The map redraws only when a layer changes (PERF-REN-12).

### 7.6 Worker messages (control plane; PERF-MEM-07)

Client to worker: `init { module, memory, kernelPref, checked }` (validated once with Zod, STD-TS-17), `open-pack { packId, files, frame }`, `close-pack`, `shutdown`. Worker to client: `ready { workerIndex, kernelSet, selfTestMs }`, `pack-opened`, `job-done { jobId, status }`, `fault { jobId, code }`. Messages are a discriminated union with an integer `op`. Jobs, progress, cancellation and results travel through shared memory. Target: fewer than 10 messages per second during a drag.

### 7.7 IPC channels (`ipc-contract/terrain-patch.ts`; Zod on both sides, STD-SEC-06)

| Channel | Request | Reply |
|---|---|---|
| `terrain-patch:pick` | none | `{ token, baseName, bytes }`; main shows the file dialog and mounts the file read-only at `app://bundle/~import/<token>/` |
| `terrain-patch:begin` | `{ token, packId, draft, expectedBytes }` | `{ writeId }` |
| `terrain-patch:append` | `{ writeId, layer, seq, bytes }` (at most 4 MiB) | none |
| `terrain-patch:commit` | `{ writeId, contentHash }` | `TerrainPatchV1`; main re-reads the file, checks headers and hash, renames, updates `patches/index.json`, re-indexes the pack |
| `terrain-patch:abort`, `:list`, `:remove` | ids | |
| `terrain-patch:changed` (event) | | `{ packId }` |

### 7.8 Commands (`pnpm tools <command>`)

`pack:grid --dtm <tif> [--dsm <tif>] [--canopy <tif>] [--landcover <tif> --classes <json>] --vertical-error-mm <n> --acquired <date> --out <pack>` (the builder step; M1's `pack:build`, assumed, calls it after `gdalwarp`); `pack:verify <pack>`; `pack:dump-grid <file> [--tile L/x/y]`; `layout:gen`, `layout:check`; `detmath:gen`; `terrain:los`, `terrain:viewshed`, `terrain:profile` (headless, `--kernels`, print a result digest); `kernel:replay <file.kcap>`; `kernel:fuzz --minutes <n> --seed <s>`; `fixtures:terrain --analytic | --synth-20k`.

---

## 8. User interface

**Screens** (approved mock-ups): Map workspace (tool rail entries Elevation profile `P`, Line of sight `W`, Viewshed `S`; the profile panel); Terrain analysis and routes (the Viewshed block and the Slope row of the left panel; the map legend); Import terrain data (the three-step dialog). The Mobility and Exposure rows, the route planner and "Combine all observers" stay disabled until M5.

| Component | Slice | Notes |
|---|---|---|
| Viewshed controls: observer, maximum range, observer height, target height, show dead ground | `features/viewshed/ui`, hosted by `widgets/terrain-analysis-panel` | Target height and dead-ground toggle change uniforms only |
| Legend | `features/viewshed/ui` | "Visible to observer"; "Uncertain: too close to call with these heights" (half the stated error, ADR-0064); "Dead ground within range"; "No data"; "Preview" while refining. A data line names heights, cell size, blocking surface, sources and their error, and says when error is not stated |
| Sight-line readout | `features/line-of-sight/ui` | "Line of sight: MARGINAL · clearance 0.14 m · data error 0.10 m" as one ICU message per class; the snapped cells are drawn |
| Profile panel | `features/elevation-profile/ui` | Canvas chart: ground, object height, sight line, blocked parts; a "Show as table" switch |
| Slope layer toggle and legend | `features/toggle-layers` | Four classes from the 16 bands |
| Import dialog | `features/import-terrain/ui` | Detected table (projection, resolution, extent, elevation range, vertical datum, no-data share), description fields plus vertical error, seam report, progress, cancel |

**State.** One Zustand vanilla store per feature (`model/`), read with `useSyncExternalStore` (STD-REACT-04, -05): tool mode, parameters, job status, layer handle, summary counts. Rasters, profile stations and pointer positions never enter React: the map layer and the profile canvas read shared memory and draw directly, at most once per frame (STD-REACT-06; PERF-UI-01). Tool modes are explicit state machines (idle, placing A, placing B, dragging, showing).

**Mouse and touch.** Click or tap places the observer; the second places the target. Handles are 44-pixel targets (STD-A11Y-02). A long press opens the map menu (assumed, M1) with "Viewshed from here" and "Line of sight from here". Dragging a handle updates the profile within a frame and the viewshed preview within 100 ms. Every drag has a tap alternative: tap a handle, then tap its new place. Nothing is hover-only: the profile cursor follows a tap or drag and its readout stays.

**Keyboard and assistive technology.** Tool shortcuts as in the mock-up. A focused handle moves one cell with the arrow keys and ten with Shift. Results are text in the panel as well as colour on the map: the sight-line readout is a polite live region, and the viewshed summary gives the visible, marginal, hidden and unknown shares as numbers (STD-A11Y-01). axe-core runs in each end-to-end flow.

**Languages.** New namespaces `line-of-sight`, `viewshed`, `elevation-profile`, `import-terrain`, `terrain-analysis-panel`, in English, as ICU messages with whole sentences (STD-I18N-02, -03). Greek arrives with M3 for all screens. Numbers and units are formatted in `app:shared/lib`.

**Errors.** Engine codes map to translated messages (STD-ERR-01): `PATCH_WRONG_ZONE`, `PATCH_OFF_GRID` and the other codes that a conversion can mend offer to convert the file (Q8); `PACK_NO_GRID` explains that the pack has no analysis grids; a kernel fallback shows a banner that is not blocking.

**Empty, progress and timing states.** With no grid in the pack, the three tools are disabled with the `PACK_NO_GRID` text as their tooltip and accessible description. While a viewshed refines, the legend shows "Preview" and a determinate progress bar fed from `doneChunks / chunkCount`, read once per frame; "Cancel" bumps the stream epoch. When a job finishes, the panel's timing line reads, for example, "Computed in 46 ms · 2 workers · WebAssembly kernels · cached: no", and a cache hit reads "Computed earlier · 0 ms". This line is the "viewshed timing report" of the build plan's demo; the same figures, with nanoseconds per sample, appear in the performance overlay (IMP-18). The status-bar fields "Elev" and "Slope", dashes at M1 (assumed, M1), now show the bilinear ground height and slope band under the pointer from `tk_sample_points`, or a dash over no-data.

---

## 9. Standards and comments

### 9.1 The rules that bite at M2

| Rule | Where it bites | Enforced by |
|---|---|---|
| SIM-DET-02, -04; WASM-23 | Every TypeScript kernel: products above 2^31 must stay in doubles, so `\|0`, `>>` and `>>>` are wrong on wide values; floor division must be `divFloor`, not `/` | M0's determinism lint; the throwing `Math` guard in the `terrain` test set-up; parity vectors at the bounds stated in section 4 (`bounds-*.kcap`) |
| WASM-21, -13 | `tk-core`: integer only, no allocation, no statics, no `HashMap`, no `mul_add` | `#![no_std]`, `#![deny(unsafe_code)]` and `#![deny(missing_docs)]` (M0); Clippy `float_arithmetic` denied in `tk-core` (added at M2); `cargo-deny` bans `libm` and every allocator crate |
| WASM-22 | The built module | M0's module check: imports exactly `env.memory`; no relaxed SIMD; exports equal `abi.json`; SHA-256 recorded |
| WASM-41 review rule | A kernel behaviour change must touch the Rust kernel, the TypeScript reference and a vector together | `tools/src/kernels/triplet-check.ts` in `pnpm check`: a diff to `tk-core/src/<k>.rs` or `kernels/ts/<k>.ts` without the other and without a changed `.kcap` fails, unless the commit carries the trailer `Kernel-Behaviour: unchanged` and every vector still passes |
| IMP-03; PERF-MEM-01 | Offsets into shared memory | `layout:check` regenerates and diffs both generated files. A lint rule bans typed-array views on the shared buffer outside `memory/attach.ts` and `*.gen.ts`, so no hand-written offset exists |
| STD-CMT-05, -06, -21 | Every file of `terrain` and `tk-core` carries a contract header; every kernel states units, complexity and determinism | M0's `module-header` and `comment-tags` rules; `missing_docs` in Rust |
| STD-CMT-06 `ASSUMPTION(<id>):` | Every place that applies a `TER-*` choice | A check that each id in `domain/src/terrain-analysis/assumptions.ts` is cited at least once in code and once in `docs/assumptions/terrain.md`, and that no cited id is unknown |
| STD-SEC-09 | Grid files and GeoTIFF patches come from other machines | Bounds checks in the reader, the inflater and the TIFF parser; fuzz tests (section 10.4) |
| STD-LOG-02 | Kernel and import diagnostics | Codes, counts, durations and page indices only; a `.kcap` stays local (section 11) |

### 9.2 Tags the hot paths need

| Code | Tags |
|---|---|
| `tk-core/src/{ray,los,viewshed_r2,viewshed_r3,window}.rs` and their `.ts` twins | `DETERMINISM:` (integer only, the 2^53 bound and the vector that proves it); `UNITS:` (millimetres, steps, texel bits); `INVARIANT:` (ownership, end cells never block); `ASSUMPTION(TER-…):`; `PERF:` naming a `terrain.*` bench |
| `tk-core/src/{inflate,predictor}.rs` | `SAFETY:`-free by design (slices only); `INVARIANT:` every read and write bounded; `PERF:` naming `terrain.tile.decode-u16` |
| `kernels-wasm/src/mem.rs`, `exports.rs` | `SAFETY:` on every `unsafe` block (the region was validated against the layout and the call's pins) |
| `terrain/src/cache/{page-table,pins,tile-pool}.ts` | `THREAD:` (which threads write each word; `Atomics` only); `INVARIANT:` (pin and evict protocol); `PERF:` naming `terrain.cache.thrash-64` |
| `terrain/src/jobs/*.ts` | `THREAD:` (the scheduler is the only allocator); `DETERMINISM:` (results at fixed places, so who runs a chunk never matters) |
| `layout/*.gen.ts`, `layout_gen.rs`, `trig-table.gen.ts` | `GENERATED:` on the first line, naming generator and source |
| `shared/map-adapter/analysis-layer/*` | `UNITS:` texel layout; `THREAD:` renderer main only; `INVARIANT:` GL state restored; `PERF:` naming `app.frame.viewshed-running` |

### 9.3 Example of well-commented code

The core of the R2 sector walk in `crates/tk-core/src/viewshed_r2.rs` (section 4.7). The export wrapper validates `ViewshedParams` and slices the window and the raster before this runs.

```rust
//! Viewshed R2: the perimeter rays of one sector of one octant (M2 plan, section 4.7).
//!
//! Owns: the ray walk, cell ownership, the required-height texel.
//! Does not own: window building and curvature (`window.rs`), classes and colours (the shader).
//! Runs in: every terrain worker, several at once on disjoint sectors of one job.
//!
//! INVARIANT: cell (k, j) of an octant is written only by ray p* = round(j·R/k), so sectors write
//! disjoint cells and the raster does not depend on sector size, worker count or claim order
//! (tests `r2_every_cell_written_once`, `r2-workers-and-sectors-equal`).
//! DETERMINISM: integers only; every product is below 2^53 (bounds in section 4.7), so
//! `packages/terrain/src/kernels/ts/viewshed-r2.ts` produces the same bytes in doubles (`r2-*.kcap`).
//! ASSUMPTION(TER-R2-OWNER-V1): a cell takes its value from the perimeter ray nearest its direction.

use crate::counters::Counters;
use crate::det::div_ceil;
use crate::layout_gen::{texel, ViewshedParams, REQ_LOWEST, REQ_UNKNOWN, Z_NODATA};
use crate::octant::Octant;
use crate::source::WindowSource;

/// Walks perimeter rays `p0..p1` of octant `oct` and writes the texel of every cell they own.
///
/// UNITS: window heights are absolute millimetres with curvature already subtracted (`i32`);
/// `p.eye_abs_mm` is absolute millimetres; `out` is one `u32` texel per window cell
/// (bits 0-15 required height in cm, 16-23 critical position, 24-27 source rank).
///
/// Complexity: about 7.05·R²/8 samples per octant over a full disc; one `div_ceil` per written cell.
/// Errors: none here; `tk_viewshed_r2_sector` has already returned `BAD_PARAMS` for bad input.
pub fn walk_sector(
    p: &ViewshedParams, oct: Octant, p0: u32, p1: u32,
    win: &WindowSource<'_>, out: &mut [u32], ctr: &mut Counters,
) {
    let r = i64::from(p.radius_cells);
    let eye = i64::from(p.eye_abs_mm);
    for ray in p0..p1 {
        let ray = i64::from(ray);
        let (mut acc, mut j0) = (0_i64, 0_i64);  // minor coordinate as j0 + acc/R, no division
        let mut horizon: Option<(i64, i64)> = None; // (largest S/k seen, as S and k)
        let mut unknown = false;
        for k in 1..=r {
            acc += ray;
            if acc >= r { acc -= r; j0 += 1; }
            if k * k + j0 * j0 > r * r { break; }  // left the disc
            // PERF: two window reads and no division per sample; bench terrain.viewshed.r2-800m.
            let (z0, z1) = win.pair(oct, k, j0);
            unknown |= z0 == Z_NODATA || z1 == Z_NODATA; // no-data is reported, never guessed
            // ASSUMPTION(TER-SAMPLE-V1): bilinear surface on the grid line k, scaled by R.
            let s = i64::from(z0) * (r - acc) + i64::from(z1) * acc - eye * r;
            ctr.r2_samples += 1;

            let j = j0 + i64::from(2 * acc >= r);  // nearest cell to the ray on this line
            if owns(ray, k, j, r) && k * k + j * j <= r * r && oct.inside_limits(p, k, j) {
                let req_cm = match (unknown, horizon) {
                    (true, _) => REQ_UNKNOWN,
                    (false, None) => REQ_LOWEST,    // the first cell outward can never be blocked
                    (false, Some((hs, hk))) => {
                        // UNITS: the sight line over the horizon, extended to step k, minus ground.
                        let req_mm = eye + div_ceil(hs * k, r * hk) - i64::from(win.ground(oct, k, j));
                        clamp_req_cm(div_ceil(req_mm, 10))
                    }
                };
                let crit = horizon.map_or(0, |(_, hk)| crit_byte(hk, k, p));
                out[win.index(oct, k, j)] = texel(req_cm, crit, win.rank(oct, k, j));
                ctr.r2_cells += 1;
            }
            // DETERMINISM: S/k is compared by cross-multiplication, never by dividing (PERF-TER-03).
            // INVARIANT: hk > 0 and k > 0, so the inequality keeps its direction.
            if horizon.map_or(true, |(hs, hk)| s * hk > hs * k) {
                horizon = Some((s, k));
                ctr.r2_horizon_updates += 1;
            }
        }
    }
}

/// True when ray `ray` is the perimeter ray nearest cell (k, j): (2p−1)·k ≤ 2·j·R < (2p+1)·k.
#[inline(always)]
fn owns(ray: i64, k: i64, j: i64, r: i64) -> bool {
    let twice = 2 * j * r;
    (2 * ray - 1) * k <= twice && twice < (2 * ray + 1) * k
}
```

The pin step of the tile pool (`packages/terrain/src/cache/pins.ts`), where the thread rules matter most:

```ts
/**
 * Pins a resident tile so that eviction cannot free its slot while a kernel reads it.
 *
 * @remarks
 * Lock-free; the partner is `tryEvict` in `tile-pool.ts`. O(1) apart from retries, which happen only
 * when an eviction of the same tile runs at the same moment.
 * @returns The half-block index of the slot, or `-1` when the tile is not resident (the caller loads it).
 */
export function pinResident(t: SharedTables, page: PageIndex): number {
  for (;;) {
    // THREAD: any terrain worker or the sim worker may call this. `pageWords`, `pinsA` and `pinsB`
    // are written through Atomics only; the scheduler thread never pins.
    const word = Atomics.load(t.pageWords, page);
    if ((word & STATE_MASK) !== STATE_RESIDENT) return -1;
    const half = word & HALF_MASK;
    const block = half >>> 1;
    const pins = (half & 1) === 0 ? t.pinsA : t.pinsB;
    Atomics.add(pins, block, 1);
    // INVARIANT: re-read after our own write. `tryEvict` swaps the word first and reads the pin count
    // second, so with sequentially consistent Atomics either it sees our pin and backs off, or we see
    // its "being evicted" word here and undo. Model test `pin-and-evict-never-free-a-pinned-slot`.
    if (Atomics.load(t.pageWords, page) === word) {
      Atomics.store(t.refBits, block, 1);   // clock hint only; a lost store costs one extra sweep
      return half;
    }
    Atomics.sub(pins, block, 1);
  }
}
```

### 9.4 Documentation and decision records added

- **README files** (STD-CMT-16): rewritten `packages/terrain/README.md` (entry points `index`, `worker`, `testing`; the service facade; what it must not import) and `crates/README.md` (kernel list, the triplet rule). New: `terrain/src/kernels/README.md` (how to add a kernel: layout entry, Rust, TypeScript, vector, self-test case, counter, bench), `terrain/src/cache/README.md` (page-table states and the pin protocol as a diagram), `domain/src/layout/README.md`, `domain/src/det-math/README.md` (extended with the integer half), `shared/map-adapter/analysis-layer/README.md`, and one per new slice: `features/line-of-sight`, `features/viewshed`, `features/elevation-profile`, `features/import-terrain`, `widgets/terrain-analysis-panel`.
- **`AGENTS.md` changes.** `terrain`: never edit `*.gen.*` (run `pnpm tools layout:gen`); a kernel change is a triplet; `--kernels=ts` works without Rust; ask the owner before changing a `TER-*` assumption, `terrainModelVersion` or a golden. `crates`: `unsafe` only in `mem.rs` and `exports.rs`; replay a failure with `pnpm tools kernel:replay` or `cargo test -p kernels-check -- replay <file>`. `app`: rasters and stations never enter React; the renderer never writes a patch file.
- **Format pages** in `docs/formats/`: `grid-store-v1.md`, `terrain-pack-manifest-v2.md` and `terrain-patch-v1.md` (generated from the schemas), `memory-layout-v2.md` (generated from the layout descriptor), `viewshed-texel.md`, `kernel-capture-v1.md`.
- **Other documents.** `docs/assumptions/terrain.md` (the eight `TER-*` entries in plain words); `docs/performance/terrain-M2.md` (both kernel sets, the R2 against R3 agreement report, the Zstandard measurement); `docs/demos/M2-demo.md`; glossary terms: sight line, viewshed, dead ground, clearance, required target height, marginal, blocking surface, pyramid, virtual tile, patch, seam.
- **Decision records** (MADR; numbered in merge order as M0 section 9.5 says):

| Working title | Decides |
|---|---|
| Grid store v1 | 512-cell tiles, per-tile quantisation shift, sparse levels on a cell ladder, constant tiles, DEFLATE with predictors (changes C3, C5) |
| Shared memory layout v2 and memory classes | One `WebAssembly.Memory`, generated layout, tile pool by bytes, the three classes (C7; replaces M0's spike plan) |
| Sight-line sampling rule | `TER-SAMPLE-V1` and `TER-CURV-V1` (shared decisions 3.7; C2) |
| Viewshed algorithms | R2 by sectors with cell ownership, R3 as oracle and for products, range bands, the stored required height (C6) |
| Marginal class | `TER-MARGIN-V2`, source ranks, the drawing-time estimate (PA-9) |
| Kernel sets, self-test and fallback | `KernelSet`, the triplet rule, capture and replay (IMP-01, -02, -04) |
| Terrain jobs in `terrain` | Job board, priorities, epochs; the pool outside `app` (C9) |
| Analysis overlay | One custom layer, shader colour ramp, uniforms for target height and margins (C11) |
| Zstandard for tiles | The T09 measurement and its outcome (IMP-26) |
| Elevation patches | UTM only, on the ladder, no resampling, stored with the pack, seams reported (C12; open question Q2) |
| Layer cache | Key contents, memory tier, sector invalidation (IMP-07, -08) |

---

## 10. Test plan

**Test allowance** (`test-strategy.md` section 7): up to 145 new tests across all layers, of which up to 5 end-to-end journeys (25 tests and one journey moved here from M3 with saving). `test-strategy.md` is binding and overrides this heading where they differ (shared decision 8): one guard tag per test; kernel tests on the Wasm set only, with one parity test per kernel over the property generators; 100 runs per property on pull requests and 10,000 nightly; the full digest matrix on pull requests that touch engine paths and on `main`, two runtimes on other pull requests; journeys by mouse on every pull request, by touch on a pull request only when they use a gesture, and every journey by touch on `main` and the milestone pull request. The end-to-end flows in this heading are written as at most 5 journeys; more needs reserve released by the owner, or redundant tests removed first.

Names follow STD-TEST-03. Unit, property, parity and golden tests get no retries (STD-TEST-11). Values marked [C] were computed for this plan by a throwaway script that follows section 4 exactly; [A] by hand. Kernel tests run on the Wasm set, the one that ships; the TypeScript set is covered by the parity test of 10.3 and by the start-up self-test (`test-strategy.md` C4).

**Fixtures** (generated by code, fictional, STD-TEST-12):

| Fixture | Content | Where |
|---|---|---|
| `T-analytic` | In-memory grids at 1 m, ground 100.00 m unless stated: plane; tilted plane rising 1 in 10 to the east; plane rising 1 in 1; cone (apex 300 m, flanks 1 in 10); ridge (crest +20 m at x = 500, flanks 400 mm per cell to its feet at 450 and 550); wall (column x = 500, or x = 100 for R2, +10 m, one cell thick); a 10 × 10 no-data hole; a constant sea block. Also written through the real writer as the pack `fixture-analytic` (4 × 4 tiles) | `terrain/src/testing.ts`; `tools fixtures:terrain --analytic` |
| `T-synth-20k` | 20,480 × 20,480 cells at 1 m from a seeded integer midpoint-displacement surface, with surface and canopy layers and 1 % no-data; 2,139 elevation tiles. Built by `pack:grid`, cached in CI by its committed content hash, never committed (about 1 GB) | Benchmarks, open counters, R2 against R3 report, fuzz terrain |
| `fixture-tiny` (assumed, M1) | M1's 4,096 m pack, rebuilt with grids on a 0.5 m frame whose base data sits at level 2 (2 m cells, 4 × 4 tiles). A second copy carries patch `p0001`, made from `fixture-patches/mound-0.5m.tif` by the import code; the import flow starts from the copy without it | End-to-end tests |
| `fixture-patches/` | GeoTIFFs generated in `tools`: `mound-0.5m.tif` (a 256 m square at 0.5 m with a fictional 5 m mound, stated error 0.10 m); wrong zone, off ladder, origin off grid, pixel-is-point, float32 with no-data, LZW and stripped, tiled, three bands, 0.30 m datum offset | Import tests |

### 10.1 Unit tests with known answers

| Case | Input | Expected |
|---|---|---|
| `drop-mm-at-four-distances` | `dropMm` at 1, 2, 5, 20 km | 67, 269, 1,680, 26,878 mm [C] |
| `bulge-is-symmetric` | `bulgeMm(k)` against `bulgeMm(n − k)` for 10,000 random rays | Equal |
| `los-flat-without-curvature` | Plane, A to B 1,000 cells on the x axis, eye 2 m, target 1 m, curvature off | Visible; `minClearMm` 1,001 at `critStep` 999; `requiredMm` −2; `firstBlockStep` 0 [C] |
| `los-wall-hides-target` | Wall +10 m at step 500 of 1,000, eye 2 m, target 1 m | Hidden; `minClearMm` −8,500; `firstBlockStep` 500; `requiredMm` 18,000. With curvature: −8,517 and 18,034 [C] |
| `los-known-ridge` | Ridge fixture, A at x = 0, B at x = 1,000, eye 2 m, target 1 m | Hidden; `minClearMm` −18,500 at step 500; `firstBlockStep` 454; `requiredMm` 38,000; with curvature 38,034 [C]. This is the demo's ridge |
| `los-curvature-horizon` | Plane, eye 2 m, target 0, curvature on; 5,000, 10,000 and 20,000 cells | `requiredMm` 1, 1,389, 14,216 at k* 4,998, 5,462, 5,470 [C]. The continuous answer with coefficient 6/7 is 0, 1,387.6 and 14,214.0 mm (horizon 5,456 m); the kernel is within 3 mm, the cost of 1 mm rounding |
| `los-required-height-is-the-threshold` | 300 random pairs on `T-synth-20k` tiles | Target at `requiredMm` is visible; at `requiredMm − 1` hidden [C for the method, section 4.5] |
| `los-no-data-is-unknown` | Ray through the hole | Unknown flag; no class; `steps` stops at the hole |
| `r2-wall-required-height-exact` | Wall at x = 100, observer at the origin, R = 800, eye 2 m, curvature off | Every written cell with 100 < x and \|y\| < x has `reqCm` = 200 + 8x (1,800 at x = 200); 246,389 cells checked in octant 0 [C] |
| `r2-flat-sees-everything` | Plane, R = 800, eye 2 m, curvature off | `tk_classify_clearance` at target 0: visible 2,010,573 (equal to `r2Cells`), hidden 0, unknown 0, not computed 552,628 [A] |
| `r2-cone-apex-sees-the-flanks` | Observer 2 m above the cone's apex, R = 800 | Every `reqCm` ≤ 1 (the 1 cm quantisation); all visible at a 0.5 m target [A: a straight flank is never above the sight line] |
| `r2-every-cell-written-once` | Each R from 1 to 64, and 800 | A bitmap of writes has each disc cell exactly once |
| `r2-no-data-is-flagged` | Hole 50 cells east of the observer | Cells owned by rays through the hole have `reqCm` −32768; none has a number |
| `r2-azimuth-limits` | Limits 30 to 120 degrees grid | No texel outside the limits differs from 32767; cells inside equal the unlimited run |
| `slope-tilted-plane` | 1 in 10 at 1 m (5.7 degrees) | Interior cells band 2 (Gx = 80, S2 = 6,400 between T = 3,136 and 7,056) [A] |
| `slope-edge-value-goes-up` | 1 in 1 (exactly 45 degrees) | Band 14: S2 = 640,000 equals T for edge 1,000 [A] |
| `slope-frame-edge` | Tilted plane, outermost column | Band 1: the repeated edge column halves Gx to 40, as `TER-SLOPE-V1` documents [A]. A no-data neighbour gives 255 |
| `quantise-rule` | 0.005 m; −0.005 m; tile relief 655.34 m and 655.35 m | 1 cm; 0 cm; shift 0; shift 1 (65,535 is the no-data code) [A] |
| `pyramid-value-and-max` | Children 100, 101, 102 cm and one no-data; parent with base 99 and shift 1 | Value 101 cm (q = 1); max 102 cm stored as q = 2, that is 103 cm, rounded up to the 2 cm step; four no-data children give no-data [A] |
| `crc32-check-value` | ASCII `123456789` | `0xCBF43926` |
| `inflate-conformance` | Stored, fixed and dynamic blocks; zlib's output at levels 1 to 9; truncated and over-long streams; every predictor and both cell widths through filter, compress, decode | Bytes equal; `CORRUPT` with no write past the slot |
| `profile-on-a-tilted-plane` | 1 in 10, A to B 1,000 m east | Station i equals 100,000 + 100 × x(i) mm exactly; 1,000 stations |
| `manifest-v1-to-v2` | Frozen v1 fixture | Committed v2 output byte for byte |

### 10.2 Property and metamorphic tests

fast-check from integer seeds, 100 cases each on pull requests and 10,000 nightly, on the Wasm set; the parity test of 10.3 runs the same generators through both sets (STD-TEST-04, -05; `test-strategy.md` C4, C8):

| Test | Relation |
|---|---|
| `raising-the-observer-never-shrinks-the-visible-set` | Build plan. For R2, R3 and the point kernel: every `reqCm` is non-increasing in eye height |
| `eight-symmetries-are-exact` | Quarter turns and mirrors of the terrain map the raster exactly (C8) |
| `other-rotations-agree` | Rotations by 10 to 80 degrees with nearest resampling: class agreement reported; gate at no less than the first baseline minus 0.5 points |
| `tile-boundaries-do-not-change-output` | Build plan "tile size does not change output": the same terrain with the frame origin shifted by (137, 291) cells, so tile edges fall elsewhere, gives the same raster; `TileCursor` and `WindowSource` give the same sight lines |
| `r2-workers-and-sectors-equal` | 1, 2 and 3 workers; 4 or 8 sectors per octant: identical raster bytes and counters |
| `translation-invariance` | Moving observer and terrain together; adding a constant height to all terrain: identical `reqCm` |
| `raising-a-cell-never-reveals` | Raising any blocking cell never lowers any other cell's `reqCm` |
| `r3-equals-the-point-kernel` | R3 cell (x, y) equals `tk_los_batch` from the observer to that cell |
| `sight-lines-are-reciprocal` | `minClearMm` equal from A and from B with heights swapped |
| `bands-lean-hidden` | On `T-synth-20k`, a banded 5 km run against full-resolution R3 on sampled cells: the share shown visible but hidden at 1 m is reported and must stay below 0.1 % [E] |
| `sector-invalidation-equals-recompute` | Random patch rectangles: the invalidated-and-recomputed raster equals a fresh run |

**R2 against R3 agreement report** (build plan verification): 200 observers on `T-synth-20k` at R = 800, three target heights, each mode of blocking. Reported per class, with the margin of difference in millimetres. First-baseline expectation above 99 % of cells in the same class [E]; thereafter a drop of more than 0.5 points fails.

### 10.3 Parity, golden and fuzz

- **Shared vectors** (WASM-24 item 1): `crates/kernels-check/vectors/*.kcap`, at least five per export, including the 2^53 bounds of section 4. Read by one Vitest test per kernel on the Wasm set (`test-strategy.md` C4) and by `cargo test` natively.
- **Parity on every pull request** (item 2): one parity test per kernel (`test-strategy.md` C4); each property case above runs both sets over two copies of one memory image and compares output bytes and counters.
- **Nightly fuzz** (IMP-02): `kernel:fuzz --minutes 45` on Windows and Linux with fresh seeds; a failure stores the shrunk case as a new vector.
- **Golden viewshed digest** (build plan): SHA-256 of the R2 and R3 rasters for five fixed observers on `fixture-analytic` and a 2,048-cell window of `T-synth-20k`, equal on Node 24, Node 26, an Electron worker and the utility process, on Windows and Linux, with both kernel sets and with `--jitless` (STD-TEST-07). The full matrix runs on pull requests that touch engine paths and on `main`; other pull requests run Node 24 and the utility process (`test-strategy.md` C6).
- **Golden files**: the content hash of `fixture-analytic`; `layout:check`; the trig-table and CORDIC hashes; the generated format pages.
- **De-optimisation check** (PERF-MSR-07) on the TypeScript kernels, and **Stryker** weekly on `kernels/ts` and the integer half of `det-math` (STD-TEST-08).

### 10.4 Storage, concurrency, contract and security tests

- **Reader hardening**: a truncated file, an index entry pointing outside the data region, a payload longer than the slot plus 1,024 bytes, a header CRC mismatch, a tile CRC mismatch, an unknown codec, and 10,000 random byte strings each give a typed error and no write outside scratch.
- **Pin and evict** (`fc.commands`): the model test of section 9.3, then a stress test with three workers and 10^6 random pins, loads and evictions against a 64-block pool; afterwards every resident tile's CRC matches and no pinned slot was freed.
- **One load per tile**: three workers request the same absent tile; `tilesDecoded` is 1 and all three read equal bytes.
- **Scheduler** (`fc.commands`): an `interactive` job submitted behind `background` work starts within one chunk; a superseded epoch never reaches the client; `setConcurrency(1)` is honoured at the next chunk.
- **Memory classes**: attach succeeds on each class; a layout-hash mismatch is refused with `LAYOUT_MISMATCH`.
- **Self-test and fallback**: a module with one flipped byte in a kernel fails a case, the pool runs TypeScript, a `kernel.selftest` record is written and the overlay names the set. A trap injected in a test build retries the job on TypeScript; the third fault switches the session.
- **Capture and replay**: a captured call replays to the same output hash in the TypeScript set, the Wasm set and natively.
- **Layer cache**: a repeat request is a hit with `kernelCalls` 0; a changed tile CRC changes the key; the byte cap evicts least recently used first.
- **Database**: `0001` to `0003` on an empty file and on an M1 file; schema fingerprint; checksums (DB-42). Indexer version 2 re-reads an M1 pack in the background and fills the v2 columns; deleting and rebuilding the catalogue gives the same ordered dump.
- **Import** (against `fixture-analytic`, whose base states a vertical error of 0.10 m): each fixture patch gives its error code, and those that a conversion can mend say so, and the wrong-zone file is accepted after its conversion; the 0.30 m offset patch reports mean, root mean square, 95th percentile and maximum seam offsets of 300 mm and raises the datum warning (twice 0.10 m is below 0.30 m). After import, tiles outside the footprint are byte-identical and the effective terrain hash changes.
- **IPC contract** (STD-TEST-14): every `terrain-patch:*` channel rejects a bad payload and a wrong sender; `append` over 4 MiB or out of sequence is refused; `commit` with a wrong hash leaves no file.

### 10.5 End-to-end, by mouse and by touch

Both Playwright projects, the packaged end-to-end flavour, `fixture-tiny` with grids; each flow ends with axe-core.

| Flow | Asserts |
|---|---|
| Place an observer by click and by tap (build plan) | Preview, then the full raster; legend and summary shares; the timing line names the kernel set |
| Drag the target and watch the profile (build plan) | The chart follows within one frame; zero React commits during the drag; chart stations equal `tk_los_profile` read through a test hook |
| Sight line over the mound | Readout "HIDDEN" with the required height shown; moving the target 50 m changes it to "VISIBLE" |
| Long press | "Viewshed from here" and "Line of sight from here" on the map menu; every item at least 44 by 44 pixels |
| Target height and margins | Moving the slider changes the summary and the map; `kernelCalls` does not change |
| Slope layer | The toggle shows four classes; the status-bar slope reads the band under the pointer |
| Import a patch | Three steps; the seam report; the viewshed over the mound recomputes and its summary changes; the patch is listed |
| Refused patch | The wrong-zone file is offered for conversion, converted and added |
| Keyboard only | `W`, `S`, `P`; arrows move a focused handle by one cell, Shift by ten; the live region announces the class |
| Kernel set | One journey runs with `terrain.kernelSet` = `ts` and passes, and the overlay says so; the other flows are not repeated on `ts` (`test-strategy.md` C9) |
| Offline | Zero non-local requests and zero `csp.violation` while a viewshed, a profile and an import run |

### 10.6 Benchmarks

`pnpm bench terrain` (Node, both kernel sets, `ci-ratio`) runs the kernel cases of section 5.1 on `T-synth-20k`; `pnpm bench m2` (renderer, through Playwright) runs the viewshed, preview, profile-drag and frame-time cases in the packaged app. Counter gates (section 5.5) run in `pnpm check`. The M2 baseline is committed at exit; the 15 % regression rule applies from then on.

---

## 11. Security and offline

| Addition | Threat | Control and check |
|---|---|---|
| Grid files and patches from other machines (STD-SEC-09) | A hostile header, index or compressed stream | Parsed only in sandboxed terrain workers. Header limits (frame at most 65,536 cells a side, 10 levels, `tileCount` equal to the frame's count); index entries bounded by the data region; our inflater bounds every read and write and stops at the slot size; CRC on first load. Tests in section 10.4 |
| Range service gains `.tgs` files (M1's `pack-range.ts`) | Reading files the pack does not name | M1 serves only manifest-named flat file names. M2 extends the allow-list to the files named in `grid.layers[].file` and in `patches/index.json`, each matching `^(grid\|patches/p\d{4})/(elevation\|surface\|canopy\|landcover)\.tgs$`; `.tgs` is served as `application/octet-stream`; M1's one-range, 8 MiB cap stays (the largest read is a tile index, under 1 MiB at the largest frame [A]). Test: `../`, absolute paths and unlisted `.tgs` files give 404 |
| GeoTIFF import | A hostile TIFF; the renderer naming a path | Main owns the dialog and mounts the one file read-only at `app://bundle/~import/<token>/` through M1's `main/import/token-mount.ts`; the token is single-use and unmounted at commit, abort or after 10 minutes. `geotiff` 3.0.5 runs in a terrain worker (no Node access) with limits: 4 GiB file, 65,536 pixels a side, one band, the four codecs of section 4.16. BigTIFF and JPEG are refused with the `gdal_translate` command |
| Patch store in main | A write outside the pack; a torn file | The renderer sends bytes, never a path. Main writes a temporary file, `fsync`, re-reads the headers and content hash, renames, then updates `patches/index.json` the same way. Patch ids come from main's counter. Channels are Zod-checked with sender checks (STD-SEC-06) |
| Kernel capture files | Terrain bytes leaving the machine | Written only to `<userData>/diagnostics/kcap/`, at most 20 files and 200 MB; excluded from M0's diagnostics export unless the person ticks "Include kernel captures", beside a sentence saying they contain terrain data |
| GDAL in the application (T26, T27) | A hostile input file; a swapped program | A separate process per step, by the rules of section 1.6: no shell, reduced environment, no network, timeout; only the drivers the builder needs; programs compared with the build manifest |
| Zipped packs (T28) | A path outside the folder, a link, a zip bomb, a torn copy | The limits of section 1.6, enforced in main while streaming; unpacked under a temporary name and renamed only when every digest agrees |
| Shared memory across workers | A worker overwriting another's region | Same-origin workers only (cross-origin isolation, M0); generated layout; per-worker stack canaries checked after each call in checked builds (WASM-13) |
| The kernel module | A swapped `.wasm` | Loaded from the ASAR (M0); its SHA-256 is compared with the build manifest at load; a mismatch means TypeScript kernels and a diagnostics record |

**Content security policy.** Unchanged from M0: `wasm-unsafe-eval` already admits the module; `DecompressionStream` and `CompressionStream` need nothing; workers stay under `worker-src 'self'`. The end-to-end suite asserts zero `csp.violation` events.

**Offline proof.** M0's zero-request test runs while a viewshed, a profile and a patch import run (section 10.5).

**Supply chain.** `geotiff` 3.0.5 is already a run-time dependency of the app since M1 (the import window, M1 section 11); M2 adds it to the terrain worker bundle; its dependency tree and the codecs it pulls in are checked and listed in the licence report [U]. The shipped crates still have zero third-party dependencies: the inflater and CRC are our own. A Zstandard decoder enters only if T09 adopts it, and then it is vendored, licence-checked by `cargo-deny`, and allowed only if it needs no global allocator. No other run-time dependency is added, except the GDAL of section 1.6 with the libraries it needs (T27), which is checked by `docs/security/supply-chain.md` section 4 and named in the licence report and the third-party notices.

---

## 12. Work breakdown

One branch `milestone/m2`, one pull request, then the owner's review (build plan rule). After T02 three tracks run in parallel: A, kernels and storage (T04 to T14); B, the service and the app (T15 to T22); C, verification (T17, T23, T24). Each task is one commit series with its tests and documentation.

| # | Task | Needs |
|---|---|---|
| T01 | `det-math` integer half: division helpers, `isqrt`, `Bam16`, sine table, CORDIC, curvature; generators, vectors, Rust tables | M1 |
| T02 | Layout descriptor and generator (TypeScript and Rust), `layout:check`; memory factory, classes, attach, work heap, ledger | M0 |
| T03 | Manifest v2 and its migration, patch manifest, grid frame on M1's `PackFrame`; generated format pages | M1 |
| T04 | Grid store writer and reader, content hash, CRC; predictors and inflater in Rust and TypeScript; reader hardening tests | T02 |
| T05 | Builder step `grid` (quantise, tile, pyramid through `tk_pyramid_reduce` in Node, constant tiles); `pack verify` and `pack dump-grid`; fixtures `T-analytic`, `fixture-analytic`, `T-synth-20k` | T03, T04 |
| T06 | Page table, tile pool, pins, eviction, tile source chain, virtual tiles; model and stress tests | T02, T04 |
| T07 | Job board, scheduler, worker loop; inline and `worker_threads` pools; epochs; model tests | T02 |
| T08 | `KernelSet`, Wasm adapter, self-test and fallback, capture and replay, triplet check | T02, T04 |
| T09 | Zstandard measurement on 200 lidar tiles and `T-synth-20k`; decision record (IMP-26) | T04, T05 |
| T10 | Sight line: tile cursor, `tk_los_batch`, `tk_los_profile`, marginal class; vectors and unit tests | T01, T06, T08 |
| T11 | Window build, R2 sectors, range bands, preview; counter gates | T10 |
| T12 | R3 rows, `tk_classify_clearance`; R2 against R3 report | T11 |
| T13 | Slope band tile with `simd128`; derived-tile store | T06, T08 |
| T14 | Profile and point samples | T10 |
| T15 | Terrain service facade, layer cache and invalidation; headless `terrain:*` commands | T07, T11 to T14 |
| T16 | Migration `0003_cache`, pack indexer version 2, settings keys, range allow-list for `.tgs` | T03 |
| T17 | Parity property suite, nightly fuzz job, golden digest matrix | T10 to T14 |
| T18 | App: `terrain-host`, `terrain-client`, worker entry, status-bar readouts, overlay rows | T15, T16 |
| T19 | Analysis layer: custom layer, shaders, LUT textures, mesh, `DisplayLayerPort` | T18 |
| T20 | Sight-line and profile features | T19 |
| T21 | Viewshed feature, analysis panel widget, slope toggle, legend, timing line | T19 |
| T22 | Patch import: worker encoder, seam report, IPC channels, patch store, invalidation, dialog | T15, T16, T19 |
| T23 | Benchmarks, budgets, reference-machine run; tuning in the order of section 5.3 if a gate is missed | T15, T21 |
| T24 | End-to-end suites by mouse and by touch; offline test; axe | T20 to T22 |
| T25 | Decision records, README and `AGENTS.md` changes, assumption page, demo script, performance report, baseline | All |
| T27 | **First task of the milestone:** the GDAL that ships (section 1.6): a small build for Linux and Windows, its size, licences and advisories, where its files lie and how main checks and starts them. If it cannot ship: another built-in way with a similar or better result, compared with it on the sample pack; only then a separately installed GDAL (the owner's order, 24 December 2026). Runs on Linux and on Windows | M1 |
| **Stop A** | The owner decides on the GDAL that ships, or on what takes its place in the order of T27: GEOS (LGPL), the installer size, anything that looks wrong, and Q8. T26 does not start before | T27 |
| T29 | Neighbouring packs as one map (owner, 24 December 2026; ADR-0057; section 1.6): design, cost and mockup of the ways to do it, a less detailed overview map of a large region among them | T03 |
| T30 | Detail follows the screen, for one pack (owner, 24 December 2026; shared decisions 2.17; section 1.6): a limit on map tiles, a margin loaded ahead, memory given back. Proof: the figures of section 1.6 before and after, none worse; the result of an analysis is the same bytes wherever the map stands | T06 |
| T31 | What the owner asked for while trying the second test version (25 December 2026): the ends A and B named in both charts; a pack deleted from the pack window, by way of the system's recycle bin; the analysis colours with smooth edges and a switch for the exact cells; sight lines, profiles and views that are kept on the map with a label and names of their own, in one list with the measurements | T20, T21, T28 |
| T32 | The drawing tools and the heights together (owner, 25 December 2026): the height profile of any drawn distance, straight, curved or along the roads, with climb, descent and steepest part, said to be approximate; a sight line or a view that starts at a drawn point, from the menu. Mockup for the owner first. Exposure of a drawn line is M5, scope 15 | T31 |
| T33 | A point put anywhere on a drawn distance, and taken out again (owner, 25 December 2026): the leg becomes two, each with its own length and bearing; from the menu and by `I`; also on a curve, a bent leg and a line along roads | T32 |
| T34 | The viewshed refined (owner, 25 December 2026, by card with pictures): green for visible, grey stripes for dead ground, the meaning under each word, and "uncertain" within half the stated error in place of twice (`TER-MARGIN-V2`), for sight lines too | T32 |
| T35 | The application used as a planner would, with every tool together, zoomed out and in, on packs of a dense city, of mountain forest and of open country (owner, 25 December 2026): the figures against separate calculations, the viewshed against laser heights with buildings and trees, and the gaps found, fixed or listed (`docs/progress/M2-use-test.md`) | T34 |
| T36 | Heights counted from a spot (owner, 25 December 2026, 09:47 UTC, by card with a picture): the menu of a place makes it the zero of every height that is read, under the pointer, in the charts and in their tables; a typed height does the same; sea level is the default at every start. The elevation always stands beside it, and no calculation changes | T35 |
| T37 | More of the map on a small screen (owner, 25 December 2026, 09:47 UTC, by card with a picture): each card folds to one line that keeps its answer, and on a small screen the card that opens folds the others; the credits of the pack behind "Sources"; a build that is handed out to be tried shows its name, such as "Test 5" | T35 |
| T38 | The kind of ground under the pointer (owner, 25 December 2026, 11:13 UTC, by card with a picture): wood, fields, built-up, water or a building, the shape of the land and the nearest named place, in the status bar after the slope; from the map, and from ESA WorldCover 2021 in the `landcover` layer where the map says nothing (ADR-0072) | T37 |
| T39 | The map in 3D (owner, 25 December 2026, 11:07 to 11:18 UTC; ADR-0073): the ground raised by the heights of the pack in the one map, by a button and `Z`; heights shown at 1, 2 or 3 times, for the eye only and always said beside the scale; slopes, viewshed, imagery, grid and names on the hills; the flat map draws as before | T38 |
| T40 | A sight line in the air in 3D: seen part, the place and height at which it meets the ground, the part behind it, and how high something must stand at the far end; the same gap between line and ground as in the calculation, with the curve of the earth or without | T39 |
| T41 | Everything of M1 and M2 works in 3D: drawing, choosing, moving, bending, joining, the live line on the ground, places by key, menus, touch; a place behind the camera is never drawn | T39 |
| T42 | 3D from every pack: made in the application, opened from a zip, and with better heights added, which then shape the ground too | T39 |
| T43 | A pack from a drone survey: elevation and orthophoto of a public survey, in the application, seen in 3D; what textured models of buildings would need, with cost, for the owner to decide | T42 |
| T44 | Proof of 3D: a journey by mouse and touch, frame times of the flat map unchanged, frame times and memory of 3D on the reference machine, a build for the owner to try | T40 to T43 |
| T60 | The height profile and the sight line improved (owner, 25 December 2026, 11:16 UTC, by card with a picture): the classes of slope along the profile with the length of each; a part of it chosen by pointer, touch or keys, with length, height difference and mean slope; slope, kind of ground and map reference at the pointer, and a strip of the kinds of ground; a view in true scale and how much heights are stretched; the chart saved as a picture or its figures as a table (one new IPC channel); bearing and vertical angle of a sight line | T38 |
| T61 | Seven small improvements (owner, 25 December 2026, 11:31 UTC, by card; a picture first for what changes the look): a place found by its name; the last removed drawing brought back; one drawing hidden and shown; a leg typed as bearing and length; latitude and longitude copied from the menu of a place; long distances in km; a slider for the strength of slope, viewshed and imagery | T60 |
| T100 | The studio, part 1 (owner, 25 December 2026, 12:43 UTC, by card with pictures; section 1.11): the times of the frames, how far each step is at a moment, and what the steps of one thing say of it | T38 |
| T101 | A video written from pictures: VP9 in WebM and H.264 in MP4, with the encoders of Electron and writers of our own (ADR-0080). Proof: files in every size and pace read back by another program, with the right number of frames, length and colors | T100 |
| T102 | A video saved in pieces: the channel `export:video`, the save dialog, the unfinished file and its removal after a stop, an error or the end of the application | T101 |
| T103 | The map drawn at a fixed size, apart from the window: width, height, pixel ratio, view, with or without grid labels in; a complete picture out; saved as PNG at any time, with the drawings, or the drawings alone on a clear ground. The printed map uses it | T102 |
| T104 | SVG in 2D: drawings, labels and grid as shapes with their names, over the map as a picture. The printed map uses it | T103 |
| T105 | The studio's entry in the project file: its schema, looks and views and how two of them blend, "Make from all drawings", steps whose thing is gone | T104 |
| T106 | The studio's screen as in the owner's pictures: the list, the time line, the step's settings, playing from any moment, "Take this view", following a line, the save window; one journey by mouse and by touch that makes a short video | T105 |
| T107 | Videos of the 3D map: the height of the view's centre frozen, 2D to 3D as a step, the line in the air drawn partly; the time for each frame measured and said before a long video starts | T106 |
| T108 | The studio used as a planner would, on Linux and by the owner on Windows; texts in both languages, the demo, and the plans of M12 and M14 true to what exists | T107 |
| T80 | The drawing standard (owner, 25 December 2026, 12:02 UTC, by card "Build all of it", with two pictures; ADR-0074): the look of a line, of its ends and of a fill, and nine colours, for every drawing, the same on the flat map and in 3D | T38 |
| T81 | The drawing tools behind one button and `X`: line, freehand, arrow, corridor, area, freehand area, rectangle, circle, ellipse, sector, wide arrow, marker, note; sizes on the ground, typed or drawn | T80 |
| T82 | What can be done to drawings: undo and redo of every change; move, turn, duplicate, copy the look; split, join, turn the direction round, simplify, convert; several at once and named groups; order, lock | T81 |
| T83 | Types of the planner's own, with a look and a meaning, and the card "What it means". Official meanings are given later (owner, 25 December 2026, 12:14 UTC): until then the card says that none is provided, and they come from one data file | T82 |
| T84 | What a drawing tells: heights, slopes and kinds of ground of areas and lines, a view or a profile started from a drawing; everything tried together, flat and in 3D, by mouse and by touch | T83 |
| T120 | Canonical JSON and the project file in `domain`: manifest, map entry, class of each entry, unknown entries carried, later versions refused (`map-projects.md` section 2) | T31 |
| T121 | The store of projects in main: objects, head and the one before it, versions and which of them stay, recovery (sections 4, 5) | T120 |
| T122 | Drawings, own types and kept items as entries, with the pack they belong to and the last answer (sections 2, 3); after the drawings of T80 on are settled | T120 |
| T123 | Undo and redo for all map work, and autosave on every change (section 4) | T121, T122 |
| T124 | The channels between the window and main; reading and writing the project file through the guarded zip reader | T121 |
| T125 | The top bar, the windows for projects and versions, save, open and recovery, by mouse, touch and keyboard, as the owner's picture shows them | T123, T124 |
| T126 | Another pack or none: the message, the answers that changed, courses along roads, drawings outside (section 3) | T122, T125 |
| T127 | The lint rule that keeps the map part free of the tactical part, with its fixture; the journey of section 6; format pages, READMEs, demo steps | T125, T126 |
| T62 | "Seen from…" on a drawn line (`map-finish.md` section 2): its seen, uncertain and hidden parts on the map, in the height profile and as lengths. Picture for the owner first | T61 |
| T63 | Several observers together (`map-finish.md` section 2): by how many each place is seen, with `tk_exposure_accumulate` in Rust and TypeScript. Picture for the owner first | T62 |
| T64 | What is seen while moving along a drawn line (`map-finish.md` section 2): one place by a slider, and the whole line. Picture for the owner first; what was asked in T62 to T64 is kept in the project | T63, T122 |
| T65 | Accuracy of every figure, from the file it comes from to the screen (owner, 25 December 2026, 14:21 UTC): heights, profiles, slopes, lengths, bearings, areas, coordinates, sight lines and viewsheds held against references that share no code with the application, by a script that can be run again; then once more with all parts in, also in 3D, in a saved project and in exports. `docs/progress/M2-accuracy.md` says in plain words how exact each figure is and where it is not | T64 |
| T128 | Drawings in and out as GeoJSON, KML and GPX (`map-finish.md` section 3): readers, writers and tokenizer in `domain/exchange`, the worker, the channels, the preview | T122, T123, T140 |
| T129 | Named views in the project (`map-finish.md` section 4) | T125 |
| T140 | The printed map as plain data (`map-print.md` sections 2 and 3): sizes, scales, division into sheets, grid lines and figures; the settings `print.json`; `outputMarking`, the one function that says which marking a print, an exchanged file, a picture or a video carries | T31 |
| T141 | The fit of the map picture to the grid (`map-print.md` section 3), with the look for paper and the drawing in strips; after T103 of the studio | T140 |
| T142 | The sheet as SVG (`map-print.md` section 2): margin, foot, overview, neighbours, drawings with their sizes and words on paper (`map-finish.md` section 5); after T104 of the studio | T141 |
| T143 | First the spike S-M6-1 of the M6 plan (Greek in the header of every page); then the hidden window, the channels, the PDF, and the printer if it works offline on both systems (`map-print.md` section 5) | T140 |
| T144 | The print window, by mouse, touch and keyboard, with the entry in the Export menu and the settings in the project | T125, T142, T143 |
| T145 | The journey of printing; memory and time measured on 25 sheets; user guide and demo step; a print of the owner checked with a ruler | T144 |
| T150 | Night map style and day theme (`map-finish.md` section 6). Picture for the owner first | T61 |
| T155 | Greek for the map part, the check for missing keys and the walker for clipped text (`map-finish.md` section 6); after the last English text of M2 | T64, T127, T128, T129, T145, T150 |
| T160 | The guide inside the application (ADR-0086; owner's pictures of 25 December 2026): its button in the top bar, beside the map and over the whole window, search, buttons that start the tools, links from windows and result cards; the chapters on what is in M2 by then: the map, drawing, terrain tools, projects, keys | T125 |
| T161 | The chapters on making map packs: what each tool needs, files and formats, heights and what they are measured from, drone surveys, refused files; the steps inside the application tried with files | T160, T26, T22 |
| T162 | The chapters on what came later: the 3D map, the further drawings, several observers and moving along a line, the studio, print and export; before the Greek of T155 | T160 |
| T170 | Shortcuts, part 1 (owner, 25 December 2026, 14:09 and 14:20 UTC, by cards with pictures; ADR-0087, `docs/design/keys.md`): one list of keys that a planner can change, keys on the buttons, line of sight on `W`, a held key that borrows a tool, `Space` with a drag, north and tilt | T61 |
| T171 | Shortcuts, part 2: the keys of `docs/design/keys.md` for drawings, layers, views, project, files and the side panel, with cut, copy and paste, full screen, and the short line that says what a key did | T170, T127, T129 |
| T172 | The box that finds commands, places and positions (`Ctrl+K`), which shows the key of each command | T171 |
| T173 | The keys of the studio, together with its screen | T106, T171 |
| T180 | Speed and memory of sight lines and viewsheds on 4 m and 8 m cells, and on cells of a drone survey; from them the rule for the cell of an exact pack, the finest cell of the format and the length over which a slope is measured (section 1.9; ADR-0088) | T26 |
| T181 | Manifest version 3: exact or smaller, the measured difference, kept originals, finer cells; format page, digests, `pack verify`; packs of version 2 still open | T180 |
| T182 | Heights without loss: exact positions, cubic where they have to be turned, equal where they lie on the grid; the finest file counts at each place; the difference to the source measured in every build | T180, T181 |
| T183 | Pictures without loss: every pixel of the source, one warp for several files with the finest on top; bands by their names; 16 bits stretched without a cloud spoiling the ground | T181 |
| T184 | Contours as close as the heights allow, and up to 10,000 files in one pack, handed to the programs as a list | T182 |
| T185 | The window, after a picture for the owner: exact or smaller with the size of each, keeping the originals, what a file is, its coordinate system; by mouse, touch and keyboard. A `.prj` beside a picture or grid with a world file is read, a system that no file names is chosen with a warning, and a CSV with columns of longitude and latitude gives named places (owner, 25 December 2026, 18:54 UTC) | T181 |
| T186 | Ground and surface models together, land cover as a raster, and shapes that the planner names, from the file to the pack (ADR-0089) | T185 |
| T187 | A smaller pack out of an exact one, from its kept originals | T182, T183, T185 |
| T188 | A real drone survey (ground, surface, aerial picture) from the files to every tool of M2, in 2D and 3D; an exact and a smaller pack of one area for the owner to compare; new sample pack, journey, READMEs, guide texts | T184, T186, T187 |
| T190 | The icon strip and the side panel that closes and widens, with the panels Layers, in groups, and Pack (`left-panel.md` sections 1 and 2) | T125 |
| T191 | Groups in the project: schema, commands, hidden and locked groups on the map (`left-panel.md` section 3) | T122, T123 |
| T192 | The panel Drawings: the shared grouped list, menu, find, several at once, moving, and the chosen one below the list (`left-panel.md` section 4) | T190, T191 |
| T193 | The panel Views; Text moves from the rail into the Draw card; keys as `docs/design/keys.md` gives them | T129, T192 |
| T194 | Steps in the journey of the drawings by mouse and touch, a window of 1024 px, 1,000 drawings in the list; READMEs and demo step | T193 |
| T200 | Names of the map lie over drawn lines and areas, in 2D, 3D, print and videos (the owner's pictures of 26 December 2026) | T80 |
| T201 | The bar of words with cards: tiles, rows, focus, arrows, `Esc`, the pointer (`top-bar.md` section 2) | T194 |
| T202 | Project, Draw and Measure: their cards, the tool in hand in the bar, commands without a key | T201 |
| T203 | View, Map data and Export: their cards, the layers as switches | T201 |
| T204 | The lists as tabs of one panel, without the icon strip; the tools without the rail (`top-bar.md` section 3) | T202, T203 |
| T205 | The guide in English and Greek: where every function stands, the picture of the window | T204 |
| T206 | The journeys and benchmarks take their tools from the cards; tests of the bar | T204 |
| T207 | Documents: `top-bar.md`, ADR-0101, keys, the plans of later milestones, READMEs, demo | T204 |
| T208 | Every row of `M2-final-check.md` reached by mouse, keys and touch, in English and Greek, at 1280 by 720 and larger | T205, T206 |
| T209 | Speed of the changed parts against before; pictures before and after; independent review | T208 |
| **Stop B** | The owner sees the ways to show neighbouring packs with their cost and mockup, and decides. Nothing of it is built before, and what is chosen gets tasks of its own | T29 |
| T26 | "New pack from files" (owner's card, 23 December 2026; ADR-0044): a screen in the app that builds a terrain pack for a new area from the planner's own files, by running M1's builder steps with the GDAL that ships in the application (owner's card, 24 December 2026; ADR-0057); it runs GDAL with no shell, a reduced environment and a timeout (the rules of IMPT-72), and shows progress and errors in words. Mockup approved first. Proof: a pack for a new area on a machine with no repository and no GDAL installed | T03, T16, StopA |
| T28 | Open a zipped pack, chosen or dropped on the window (owner, 24 December 2026; ADR-0057; section 1.6): guarded streaming reader `main/storage/zip.ts`, unpacking into a library folder, digests, progress and cancel. Proof: a zipped sample pack opens by mouse and by touch; `../`, links, a false size, a full disk and a cancel leave nothing behind | T03 |

**Critical path:** T02, T04, T06, T08, T10, T11, T15, T18, T19, T21, T23. **Internal checkpoints** (not owner stops): after T08, both kernel sets attach and pass the self-test on both systems in all three memory classes; if a class cannot be reserved the owner hears at once, because M5, M7 and M8 lease from the same memory. After T12, the R2 timing on the reference machine is read before interface work begins; a miss starts the section 5.3 sequence beside T18. **Owner review stops:** Stop A (the GDAL that ships, before T26), Stop B (neighbouring packs) and the end, with the demo of section 14.

**Effort** [E]: 45 to 55 working days for one engineer: the build plan's XL plus 20 to 25 % for the second implementation of each kernel (WASM-42; C14). T26 to T30 are not in this figure; T27, T29 and T30 state their own cost.

---

## 13. Risks, open questions and fallbacks

### 13.1 Risks

| # | Risk | Fallback |
|---|---|---|
| 1 | The target class (1,472 MiB, `initial` equal to `maximum`) cannot be reserved, or Windows charges it all at once (WASM-14) | One class down, chosen at start from the M0 probe; the pool shrinks, not the format. Recorded in the hardware profile |
| 2 | The 2 km viewshed misses 400 ms on 2 workers | The section 5.3 sequence, none of which changes a result; the preview keeps the screen responsive; the measured figure goes to the owner with the restated budget (PA-1) |
| 3 | Rust and TypeScript disagree late in the milestone | The triplet rule, vectors on every pull request, nightly fuzz; the TypeScript set ships as the fallback either way |
| 4 | The lock-free pin protocol has a race | Model and stress tests (section 10.4). Fallback: pins taken under `poolLock`, measured with `terrain.cache.thrash-64`; correctness does not depend on the fast path |
| 5 | Seams between a 1 m patch and 30 m base (build plan risk) | Seams are measured, reported and marked; a datum warning; no smoothing. The import dialog shows the `gdalwarp` and `gdal_calc` commands that correct a vertical offset before import |
| 6 | R2 artefacts at long range (build plan risk) | Range bands with the max plane (`TER-BANDS-V1`), the agreement report, R3 for printed products (M6) |
| 7 | PA-3 is declined (build plan risk) | The grid store holds one level at the source resolution with `shift` fixed at 0 and no pyramid; kernels and the pool are unchanged. Full-area 1 m then exceeds the pool, as the build plan warns |
| 8 | WebGL refuses a view on shared memory for texture upload [U] | Rows are copied into a staging buffer first (section 7.5); cost about 1 ms per 10 MB [E] |
| 9 | `geotiff` 3.0.5 cannot read a common variant (BigTIFF, predictor 3, odd tiling) | Refuse with the `gdal_translate` command that writes a readable file; record the variant |
| 10 | Our inflater is slower than the host's | Path (b) of section 4.12 replaces it after T09 |
| 11 | Large windows thrash the pool on the small class | Coarser preview level; a larger band start; the ledger and `terrain.cache.thrash-64` show it |
| 12 | The milestone overruns its XL estimate | Order of delivery inside the branch: kernels and gates first, then the viewshed screen, then import. Nothing is dropped from the exit without the owner's consent |

### 13.2 Not verified

Horn's method as GDAL's default slope operator; the exact MapLibre 6 custom-layer signature; WebGL uploads from views on shared memory; a WebAssembly validator that restricts features (WASM-22); Windows commit behaviour of a large shared memory; native `cargo test` on Windows; `geotiff` 3.0.5's dependency tree and worker behaviour; a pure-Rust Zstandard decoder that needs no allocator; the time and frame figures of section 5.3. Each is settled by the task named in section 12 and written into the milestone report.

### 13.3 Reconciliation with the finished M1 plan

Where this table and an earlier section differ, this table wins.

| This plan assumed | The finished M1 plan says | Resolution |
|---|---|---|
| `TerrainPackManifestV1`, `TerrainSourceV1` in `domain/src/terrain-pack/` | `PackManifestV1`, `PackLayerV1` in `domain/src/schemas/pack-manifest.ts` | Section 3.3's schemas become `PackManifestV2`, `PackLayerV2`, `TerrainSourceV2`, `GridFrame` and `GridLayerV2` in the same file; the patch schema goes to `schemas/terrain-patch.ts`; `grid-frame.ts`, `assumptions.ts`, `requests.ts` and `slope-bands.ts` stay where section 2.2 puts them |
| Float functions in `det-math/fd/` | M1 ships the fdlibm ports in `det-math/{bits,trig,atan,exp-log,hyperbolic}.ts` with vectors in `fixtures/det-math/` | M2 adds only the integer half (T01); `fd/` is dropped; M2's vectors go to `fixtures/det-math/` |
| `Bam32` brand in `det-math/bam.ts` | `Bam32` and the three bearing brands live in `geo/bearing.ts` | `bam.ts` imports `Bam32` and adds `Bam16`, `sinQ15`, `cosQ15`; viewshed limits take M1's `GridBearing` |
| Grid frame written from scratch | `geo/pack-frame.ts` (`PackFrame`, `gridMmFromGeodetic`); frame origin on a multiple of 512 m | `grid-frame.ts` extends `PackFrame` with levels and tiles; the 512 m origin rule already puts the origin on whole cells for every ladder size |
| `main/catalogue/pack-indexer.ts` | `main/storage/indexers/terrain-pack.ts`, version 1; v2 columns exist in `0002_terrain` | Version 2 is written in M1's file; no column is added |
| Commands `pack:grid`, `pack:verify`, `pack:dump-grid` | `pnpm tools pack build \| verify \| info \| synth-inputs`; steps in `tools/src/pack/steps/` | The grid step is `steps/grid.ts`, run by `pack build` after `dem-utm`, configured by a `grid` block in `PackBuildConfig` (`verticalErrorMm`, `verticalErrorBasis`, `acquiredOn`, optional `dsm`, `canopy`, `landcover`, `classes`); `pnpm tools pack grid` runs it alone; `pack dump-grid` is new; `pack verify` is extended. Other M2 commands keep their names |
| `app://bundle/~pack/<id>/…` | `~pack/<mountId>/<file>`, manifest-named flat names only | The allow-list extension of section 11 |
| Long-press map menu | `widgets/map-canvas/ui/map-context-menu.tsx` on `shared/ui/context-menu`; right click and the context-menu key open it too | M2 adds its two items there |
| `entities/terrain-pack`, `features/toggle-layers` | Exist (`model/pack-store.ts`, `model/layer-store.ts`); the layers panel defers "Analysis" and "Elevation source" to M2 | Extended as planned; those two panel sections arrive with the slope toggle and the patch list |
| Tool keys `P`, `W`, `S` | All three are free: M1's "add a leg" is on `E` | Rows in `shortcuts.ts`; all keys are in `docs/design/keys.md` |
| Two new menu items | The map menu begins with the actions on a drawing while they apply (`useMeasureMenu`) | M2's items come after them; the tools follow shared decisions 6.3, so the profile panel and the readouts stand at the edge of the map |
| One feature drags on the map | `MapPointer.setClaim` holds one claimant, and M1's drawings set it | M2's handles need it too: it becomes an ordered list of claimants, as `onWheel` already is |
| `fixture-tiny` | 4,096 m at 2 m cells, zone 34 forced, committed | Rebuilt with grids, plus a copy with patch `p0001`, through `pnpm golden:update` |

### 13.4 Open questions for the owner

1. **Q1 Default blocking surface.** `surface` (bare earth plus the lidar surface, vegetation included) is the default; `structures` ignores vegetation and `bare` ignores both. Should vegetation block sight by default?
2. **Q2 Where a patch lives.** With the pack, keyed by the effective terrain hash (this plan), or inside the scenario package as the mock-up says? Proposed: the pack at M2; from M3 a scenario records the patch ids and the effective hash, and may embed copies.
3. **Q3 The vertical error statistic.** The builder and the import ask for a root-mean-square error; a 90 % linear error is converted by dividing by 1.6449. Is that the right basis, and may a real pack ever state "not stated"?
4. **Q4 The marginal factor.** "Within twice the stated vertical error" (PA-9). Fixed, or a user setting saved with each product? Answered on 25 December 2026 (owner, card): within half of it (ADR-0064), and fixed.
5. **Q5 Viewshed range.** Default 800 m; the interface allows up to 5 km through range bands. Is a longer maximum needed?
6. **Q6 Memory on 8 GB machines.** The target class reserves 1,472 MiB for terrain. Acceptable when other heavy applications share the machine, or should the default be the small class?
7. **Q7 Keys.** Answered on 24 December 2026: line of sight had `L` (`W` since ADR-0087), route `R`, bookmark `B`, and M1 moved its own (shared decisions 2.16).
8. **Q8 Elevation files in another projection.** The import refuses them and shows a `gdalwarp` command (sections 1.3 and 4.16); for a vertical offset, BigTIFF, JPEG and odd variants it shows `gdal_calc` or `gdal_translate` (sections 11 and 13.1). With GDAL in the application nobody has it installed any more, so these commands help no one. Answered on 24 December 2026 (owner, card): the application converts the file itself and then adds it. Where a later section still names a command to copy, this answer replaces it.
9. **Q9 Test allowance.** The 120 tests and 4 journeys of M2 were counted before T26 to T30 existed, and M15 has no row in `test-strategy.md` section 7: M1's row was to cover the sheet import, and all 40 journeys are given out. Neither milestone may test less for that. Proposed: M2 states at its start what T26, T28 and T30 need, and the owner gives M2 and M15 their own allowance from the reserve, or raises the journey limit. The same day's decisions also add tests to M3 (drawings), M4 (drawing to graphic) and M6 (prints in two more systems); each of them states its need at its start in the same way. The strategy gives the reserve as 50 tests in section 3 and as 100 in section 7: settle that first.

---

## 14. Exit checklist

The build plan's exit is "analytic cases pass; budgets met or the WebAssembly decision recorded". Under change C1 the second half becomes "budgets met on the Wasm kernel set, with the TypeScript set's times recorded". In full:

1. `pnpm check` is green on Windows and Linux: counter gates (section 5.5), `layout:check`, the triplet check, the cargo checks, the migration checksum, the documentation and assumption checks, the licence report.
2. Every analytic case of section 10.1 passes on both kernel sets.
3. Vectors and the parity property suite are green; the nightly fuzz job has been green for five consecutive nights.
4. The golden viewshed digest is equal across the whole matrix of section 10.3.
5. The end-to-end suites pass by mouse and by touch; axe-core reports no violation; the zero-request test passes with analysis running.
6. On the reference machine, with the Wasm set: every budget of section 5.1 is met; the TypeScript figures are recorded beside them; no M0 or M1 budget regressed by more than 15 %; the M2 baseline is committed.
7. `docs/performance/terrain-M2.md` holds the R2 against R3 agreement report, the `bands-lean-hidden` rate and the Zstandard measurement; the Zstandard decision record is merged.
8. The self-test fallback and a capture replay have been shown on both systems.
9. Decision records, format pages, the assumption page, README and `AGENTS.md` changes and `docs/demos/M2-demo.md` are merged; every item of section 13.2 has an answer in the milestone report.
10. The owners of the M5, M6 and M7 plans have the changes listed in section 1.5; the owner has seen the demo and answered, or deferred, Q1 to Q9.
11. A pack for a new area is made in the application on a machine without GDAL, and a zipped pack opens directly (T26, T28); the owner has decided on the GDAL that ships (T27) and has seen the ways to show neighbouring packs, with their cost (T29).
12. The map keeps full detail on the screen and in a margin, stays under its memory limit and gives memory back; blank frames, time until sharp and frame times are no worse than before (T30).
13. Map work is saved: a project with drawings and kept sight lines survives the end of the process, goes back to a named version, opens again from its file, and opens on another pack with the changed answers named; undo and redo restore the same bytes (T120 to T127).
14. The map part is complete (T62 to T64, T128, T129, T140 to T145, T150, T155): a drawn line shows the same seen and hidden cells as single sight lines along it; one more observer never lowers a count, and a place seen from the whole line is seen from a place on it; each kind of drawing comes back the same from GeoJSON, KML and GPX; hostile files are refused; a named view is there after a restart; a printed page measures true to the scale it states, and every sheet carries the marking of the project; night, day and dark colours meet the contrast rule; no text of the map part lacks Greek.
15. Every figure that the application shows has been held against an independent reference, with all parts in, and `docs/progress/M2-accuracy.md` states its error; none is wrong beyond the error that the application itself states (T65).
16. An exact pack holds every pixel of its pictures, every height that lies on its grid and, unless switched off, its original files byte for byte; the difference of all other heights is measured and stated. A smaller pack of the same files can be built. A pack from a drone survey with ground, surface and aerial picture works in every tool of M2, in 2D and 3D (T180 to T188).
17. The performance pass has covered every row of `docs/progress/M2-final-check.md`, each feature on its own and all together; each has its time and memory, or the reason why it cannot be measured here, and nothing is slower than it needs to be without a written reason (owner, 26 December 2026).
18. One independent review has covered every row of the same list, each feature on its own and all together, for function, coherence and meaning; no finding is open that the owner has not accepted (owner, 26 December 2026).

**Demo script** (`docs/demos/M2-demo.md`).

1. On a connected machine, rebuild the public sample pack with its `grid` block (`pnpm tools pack build --config packs/sample-public-01.json --out out/sample-public-01.tpack`), run `pnpm tools pack verify`, and note the content hash. Copy it and `fixture-analytic` to the target machine and disconnect every network.
2. Open `fixture-analytic`. Press `W` and draw a sight line across the ridge from x = 0 to x = 1,000 with eye 2 m and target 1 m: the readout says hidden, with a required target height of 38.03 m (38.00 m with curvature off), as the script states [C].
3. Press `P` and drag the target along the ridge, by mouse and then by touch: the profile follows inside a frame.
4. Open the sample pack. Press `S`, place an observer, and run 800 m and then 2 km viewsheds. Read the timing line and the performance overlay; repeat one and see "Computed earlier · 0 ms".
5. Move the target-height slider: dead ground and the marginal band change at once, with no recomputation.
6. Switch on the slope layer and read the slope under the pointer in the status bar.
7. In `fixture-tiny`, import `fixture-patches/mound-0.5m.tif`: check the detected table, enter the vertical error, read the seam report, and watch the viewshed over the mound change inside the footprint only.
8. Set the kernel set to TypeScript in settings: the same summary numbers appear, more slowly; set it back.
9. On the reference machine, run `pnpm bench terrain` and `pnpm bench m2` and read the gate table.
