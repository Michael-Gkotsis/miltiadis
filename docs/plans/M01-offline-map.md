# M1 Offline map: technical plan

Written 10 December 2026. This plan follows `tech-plans/00-shared-decisions.md` (cited as "shared decisions") and the approved build plan (`build-plan/01-milestones.md`, section "M1 Offline map"). Rule and pattern ids (`STD-…`, `PERF-…`, `SIM-…`, `WASM-…`, `GPU-…`, `IMP-…`, `DB-…`) point into the five research files. It reuses the names, paths and signatures of `M00-foundations.md`. No repository exists; every path below is a path to create.

Evidence labels: **[E]** an estimate to be replaced by a measurement in this milestone; **[U]** a fact nobody has verified on Electron 45 or GDAL 3.13, each covered by a task with a fallback (section 13); **[C]** a value computed for this plan on 10 December 2026 with three public reference libraries (PROJ through pyproj 3.8.0, GeographicLib 2.1, and the GEOTRANS-based `mgrs` 1.7.1). [C] values are checked again when the committed reference files are generated (task T05). The npm scope is written `@miltiadis/`, as in M0.

**Addition A1 (10 December 2026).** The owner added a requirement after this plan was written: import maps and overlays made in CorelDRAW and LibreOffice Draw, and their usual exports, with georeferencing for sheets that carry no coordinates. The research is `research/R6-corel-libreoffice-map-import.md` (cited `IMPT-…`) and the binding decisions are shared decisions section 3.10. The addition is written as subsections titled "Addition A1: maps from CorelDRAW, LibreOffice Draw and other drawings" under each heading; nothing above them changes except where a subsection says so. Part 1 (PDF, PNG, JPEG, TIFF and GeoTIFF with georeferencing) is M1 work; part 2 (SVG, `.cdr`, `.odg`, tile sets, scenario overlays) is M4 work and is described here only so that part 1 leaves room for it.

---

## 1. Outcome and scope

### 1.1 Goal

The build plan's goal is kept: **open a terrain pack with no network, then navigate and measure on it.** At the end of M1 a person builds a pack from public data with one command, copies it to a machine with no network, opens it, sees basemap, hillshade, contours, buildings and a Military Grid Reference System (MGRS) grid, reads a correct MGRS reference under the pointer, and measures distance, bearing and area by mouse and by touch.

### 1.2 In scope

| # | Item | Source |
|---|---|---|
| 1 | Terrain pack manifest v1 and the pack folder layout (`domain`) | Work package 1 |
| 2 | Pack builder command line over GDAL: vector basemap and contour PMTiles through GDAL; raster display elevation and optional imagery through a second tool; one forced Universal Transverse Mercator (UTM) working zone; reproducible content hash (`tools`) | Work package 2; SIM-GEO-05, -06; shared decisions 3.7 |
| 3 | PMTiles custom source with ranged reads through `app://bundle/~pack/<mountId>/` (`app:shared/map-adapter`, `app` main) | Work package 3; PERF-IO-04 |
| 4 | MapLibre 6 style, hillshade, contours, buildings, labels in a bundled font, layer toggles (`app:shared/map-adapter`, `app:widgets/map-canvas`, `app:features/toggle-layers`) | Work package 4; PERF-FLY-06, -08 |
| 5 | MGRS, UTM, geodesic, area, bearing and unit helpers on deterministic math; the offline magnetic model (`domain`); formatters (`app:shared/lib`) | Work package 5; SIM-GEO-01 to -03; SIM-DET-07 |
| 6 | Measure tools (distance, bearing, area) and range rings (`app:features/measure`) | Work package 6 |
| 7 | Touch gestures and the long-press menu with 44-pixel targets (`app:shared/lib`, `app:shared/ui`) | Work package 7; STD-A11Y-02, -03 |
| 8 | Synthetic 1,000-point render benchmark on both symbol paths (`tools/bench`, `app:shared/map-adapter`) | Work package 8; PERF-REN-01, -02; PA-7 |
| 9 | Database migration `0002_terrain`, the pack indexer, library folders, recent packs | Shared decisions 3.6; DB-19, DB-58 |
| 10 | Frame-time measurement for the map, new budgets and counter gates | PA-1; PERF-MSR-03, -04; PERF-REN-12 |
| 11 | The pack-open step of the "Import terrain data" screen; the Map workspace without profile and sight-line tools | Build plan "Screens" |

### 1.3 Out of scope

- Analysis grids, elevation profile, line of sight, viewshed, slope (M2). The status bar fields "Elev" and "Slope" of the mock-up show a dash until the grid store exists. Display elevation tiles are never read for a number (section 3.5).
- GeoTIFF patch import (M2). Scenario, units, symbols (M3). Saved graphics (M4): measurements and range rings live for the session only.
- A draped 3D terrain mesh. Tilt and rotate work on a flat map with hillshade (open question 3).
- Greek translations of the interface (M3). Greek place names on the map and the Greek-capable font are in scope.
- Rust or WebAssembly code. No kernel in the M1 scope is on the kernel language table (shared decisions 3.1).
- Model content for engagement outcomes, as everywhere.

### 1.4 What M1 receives and hands on

| From or to | Content |
|---|---|
| From M0 | `app://bundle` with ranged reads on mounted roots and the root registry; `defineChannel` and `registerChannel`; the database thread, `SqlDriver`, migration `0001_foundation` (tables `item`, `library_root`, `index_state`, `index_problem`, `recent_file`, `search_fts`); `MapAdapter` with `mount`, `onFrame`, `onFirstFrame`; the frame ring and counter block in `shared/perf`; `budgets.json` and the gate; `domain/det-math/exact.ts`; `Hasher`; Playwright mouse and touch projects; ICU messages |
| To M2 | Manifest v1 (v2 adds per-layer vertical error and acquisition date); the builder pipeline with its `dem-utm` step and `GdalRunner` port; the pack frame (zone, origin, extent) and `gridMmFromGeodetic`; the float half of `det-math`; pack mounts and the pooled range reader; `0002_terrain` with its v2 columns |
| To M3 | `MapAdapter` with layer groups, pointer events, the live overlay and the instanced point layer; the long-press gesture and context menu; MGRS helpers; the R-1000 results for the PA-7 decision; library folders |
| To M4, M6 | WGS 84 to grid conversion with a stated round-trip bound; three bearing types; declination and convergence in the manifest; the bundled Greek-capable font |

### 1.5 Changes against the approved build plan

Nothing in the build plan's M1 section is dropped.

| # | Build plan text | This plan | Why |
|---|---|---|---|
| 1 | Builder writes "basemap, display elevation and contour PMTiles" over GDAL | GDAL writes the two vector archives. A second tool, our own raster tiler and PMTiles v3 writer in `tools`, writes display elevation and imagery | GDAL's PMTiles driver is vector only (R3 finding C9). R3 suggests the external `pmtiles convert`; our own writer is chosen because elevation must be encoded per tile after the warp in any case, a single-threaded integer writer is reproducible by construction (SIM-GEO-06), and it avoids one more pinned binary. `pmtiles convert` stays the fallback |
| 2 | "MGRS grid and readout", "one forced UTM zone" | Readouts and the grid overlay use each point's true zone and band. The forced zone is an internal working grid | R3 finding C10; shared decisions 3.7 |
| 3 | "Deterministic math with test vectors" is M2 work package 3 | The float half of `det-math` (sine, cosine, arctangent, exponential, logarithm and the hyperbolic functions built on them) moves to M1. The integer half (integer root, CORDIC, binary-angle tables) stays in M2 | UTM and MGRS in `domain` cannot be written without it: the M0 lint allows only the exact `Math` members (SIM-DET-02). About 3 to 4 extra days [E] |
| 4 | Helpers in "`domain`, `app:shared/lib`"; versions table "proj4 only in `app` and `tools`" | All geodesy is in `domain`. `app:shared/lib` formats only. proj4 is a development dependency of `tools`, used as a test oracle; `app` does not import it | One implementation, identical in the app and in Node (DR-1); a smaller renderer bundle |
| 5 | No magnetic model named | World Magnetic Model 2025 (WMM2025) coefficients ship as data; the evaluator is a pure function in `domain`; the manifest stores the value at build time | SIM-GEO-02. R3 placed the evaluator in `tools` or `app` because it needs trigonometry; change 3 removes that reason |
| 6 | Manifest v1: "id, content hash, UTM zone, extent, layers, resolution, vertical datum, sources, licence" | All nine, plus: inputs hash, pack frame origin, per-layer content and file hashes, declination, grid convergence fit, maximum scale error, attribution, builder and GDAL versions | SIM-GEO-02, -03, -06; M6 reads declination and convergence from the manifest |
| 7 | No database | Migration `0002_terrain`, pack indexer, library folders | Shared decisions 3.9 item 3; DB-58 |
| 8 | "Distance, bearing, area" | Distance is geodesic on the WGS 84 ellipsoid; the grid distance is shown as a second figure when it differs by 0.5 m or more. Area uses a local equal-scale projection (section 4.6) | SIM-GEO-03: grid scale error reaches 0.11 % in a forced zone |
| 9 | "Golden: rebuilding from the same inputs gives the same content hash" | Same test. The hash is defined over decoded tile content, not container bytes; a second hash covers inputs | SIM-GEO-06 |
| 10 | Benchmark on "both symbol paths (`tools/bench`)" | The instanced path is written once as a reusable layer in `shared/map-adapter`; M3 wraps it. The harness stays in `tools/bench` | Avoids writing the layer twice if PA-7 is adopted (shared decisions 3.4 already assume it) |
| 11 | Performance gate: two budgets | The two budgets, plus input latency for the measure drag, plus six exact counter gates that run on shared CI runners | PERF-MSR-03 |
| 12 | Slices named: `map-canvas`, `toggle-layers`, `measure` | Adds `entities/terrain-pack`, `features/open-pack`, `widgets/layers-panel`, `widgets/status-bar` | The pack-open step and the status bar need a home. Steiger's single-consumer warning is answered per slice in its `index.ts` header (STD-FSD-03) |
| 13 | Size L | L, at the upper end | Changes 1, 3 and 7 add about 8 to 10 days [E] |

### 1.6 Addition A1: maps from CorelDRAW, LibreOffice Draw and other drawings

**Goal added.** A planner imports a map sheet or an overlay that was drawn in CorelDRAW or LibreOffice Draw and exported as PDF or as an image, georeferences it if it has no coordinates, and sees it on the map as an overlay (with opacity and order) or as the basemap. The import is offline, needs nothing installed beyond the app, and can be redone from the stored control points.

**The work is too large to add whole to M1, so it is split** (IMPT-65).

| Part | Content | Milestone |
|---|---|---|
| 1 (this plan) | In-app import of PDF (one page, layers selectable), PNG, JPEG, TIFF and GeoTIFF; world files and QGIS `.points` read and written; georeferencing by control points, by four corners, or by scale and one point; models similarity, affine, projective, polynomial order 2 with residuals; sheet grids WGS 84 (geographic, UTM, MGRS), ED50 / UTM 34 and 35, Greek Grid TM87 (EPSG:2100); the map sheet record beside a pack; display as overlay or basemap; builder commands `pnpm tools sheet …` (GDAL path for GeoPDF and very large rasters) | M1 |
| 2 | SVG through our own subset reader, conversion of simple vector overlays to editable graphics, `.cdr` and `.odg` through a LibreOffice (or Inkscape) installed by the user, cut sheets (folders of image tiles), XYZ, TMS, MBTiles and PMTiles tile sets, `.aux.xml`, GeoPDF georeferencing read in the app, thin plate spline, scenario overlays and embedding | M4 (see `M04-graphics-and-courses-of-action.md` section 1.6) |

**Out of scope everywhere:** a bundled LibreOffice, Inkscape, GDAL or libcdr (IMPT-20 to -23); a direct `.odg` reader (IMPT-12); the HATT projection (HATT sheets are georeferenced by control points with polynomial order 2, IMPT-44); reading any number from a sheet: sheets are pictures, as the display elevation is (section 3.5).

**Changes against the build plan.** The build plan has no map import beyond GeoTIFF elevation patches (M2). A1 adds one work package to M1: about 45 to 52 developer-days [E] (section 12.1), which takes M1 from L to **XL**. It can run as a fourth track D after T12 and T13 without delaying tracks A to C; the owner may instead move part 1 to a short milestone of its own between M1 and M2 without changing any design below. Part 1 also changes three earlier choices of this plan: the PMTiles header and directory code moves from `tools` to a runtime-neutral module in `domain` (main writes sheet archives too); the transverse Mercator takes an ellipsoid parameter; and M1 introduces the single-use `~import/<token>` mount that M2's patch import was going to add (M2 reuses it).

**Hands on.** To M2: the `~import` mount and token, the sheet store pattern (M2's patch store follows it), the `sheet.<id>` rows in `terrain_layer` (indexer v2 keeps them). To M4: the import window, `MapSheetV1`, the georeferencing workspace and `domain/georef` for SVG sheets and scenario overlays. To M6: sheets as a possible base under printed overlays (M6 question 3). To M14: the export guide in the documentation set and the import window in the security review.

---

## 2. Architecture

### 2.1 Packages, slices and crates

| Package | Gains at M1 | Must not |
|---|---|---|
| `@miltiadis/domain` | `det-math` float functions; `geo/` (transverse Mercator, UTM, MGRS, geodesic, area, bearings, pack frame, MGRS grid lines, magnetic model); `schemas/pack-manifest.ts`; the `PackCatalogue` port | Call any `Math` member outside the allow-list; read a clock; format for people |
| `@miltiadis/terrain`, `@miltiadis/sim`, `@miltiadis/symbology` | Nothing | |
| `@miltiadis/app` main | Pack mounts and the pooled range reader; migration `0002`; pack indexer and library scan; channels `library:*`, `packs:*`, `clipboard:writeText` | Serve any pack file the manifest does not list |
| `@miltiadis/app` renderer | The slices of section 2.3 | Import MapLibre or `pmtiles` outside `shared/map-adapter` |
| `@miltiadis/tools` | `pack/` (builder), `pmtiles/` (writer), reference-data generators, bench scenarios | Import `app`; call GDAL except through `GdalRunner` |
| `crates/` | Nothing | |

### 2.2 Processes and threads on a 4-core machine

| Thread | Work at M1 | Note |
|---|---|---|
| Main process | `app://` handler: positional reads from open pack files; IPC; dialogs | Never blocks: file reads are asynchronous, the database is on its own thread (DB-14) |
| Database thread (in main) | Migration, library scan, pack indexing, catalogue queries | One `BEGIN IMMEDIATE` transaction per pack (DB-18) |
| Renderer main thread | React, MapLibre drawing, measure tool, MGRS readout and grid generation, live overlay | Per-frame work budgeted in section 5.2 |
| MapLibre worker (one) | Vector tile parsing, symbol layout, GeoJSON tiling | One worker is MapLibre's default on Chromium (R2 thread table). A second is measured on 6 cores and recorded, not adopted without evidence |
| GPU process | Compositing, raster decode | Not ours |
| Builder (separate program) | Node 24 running GDAL child processes one at a time | Single-threaded on purpose (SIM-GEO-06) |

No terrain, sim or symbology worker runs at M1, so the map has three cores to itself. The gates must still hold when those workers arrive; the R-1000 benchmark is the first evidence.

### 2.3 Module map

`packages/domain`.

| Path | Content |
|---|---|
| `src/det-math/bits.ts`, `trig.ts`, `atan.ts`, `exp-log.ts`, `hyperbolic.ts` | Ports of the fdlibm routines built only from exact operations (section 4.1). Sub-path `@miltiadis/domain/det-math` |
| `src/geo/ellipsoid.ts` | WGS 84 constants and the committed Krüger series literals |
| `src/geo/transverse-mercator.ts` | Forward and inverse projection with convergence and point scale |
| `src/geo/utm.ts`, `mgrs.ts` | Zone and band rules; MGRS format and parse |
| `src/geo/geodesic.ts`, `area.ts` | Inverse and direct geodesic; polygon area and perimeter |
| `src/geo/bearing.ts` | `Bam32`, the three bearing brands, conversions, mils |
| `src/geo/pack-frame.ts` | `PackFrame`, WGS 84 to grid millimetres and back, convergence fit |
| `src/geo/mgrs-grid.ts` | Grid lines and labels for a view rectangle |
| `src/geo/magnetic/wmm.ts`, `wmm2025.generated.ts` | Evaluator; `GENERATED:` coefficient table |
| `src/schemas/pack-manifest.ts` | Zod schema, manifest v1 |
| `src/ports/pack-catalogue.ts` | Repository port (STD-PAT-11) |
| `src/testing/geo-arbitraries.ts`, `pack-builders.ts` | fast-check arbitraries; `aPackManifest()` builder |
| `fixtures/geo/*.v1.csv`, `fixtures/det-math/*.vec` | Reference sets with a provenance header |

`packages/app`.

| Path | Content |
|---|---|
| `src/main/packs/mounts.ts`, `open-pack.ts`, `read-manifest.ts` | Mount table (`mountId` to open file handles), open and close, manifest read with size limit |
| `src/main/protocol/pack-range.ts` | Range answers for `~pack` from pooled handles (section 4.10); registered in `roots.ts` |
| `src/main/storage/migrations/0002_terrain.sql` | Section 3.7 |
| `src/main/storage/indexers/library-scan.ts`, `terrain-pack.ts` | Reconcile pass (DB-19); pack indexer version 1 |
| `src/main/storage/queries/packs.ts`, `library.ts`; `repos/pack-repo.ts` | Typed statements (DB-44); `PackCatalogue` adapter |
| `src/main/ipc/handlers/library.ts`, `packs.ts`, `clipboard.ts`; `src/ipc-contract/library.ts`, `packs.ts`, `clipboard.ts` | Section 7.4 |
| `src/renderer/app/map-host/` | Creates the one map (M0); now also registers the tile protocol and waits for the bundled font |
| `src/renderer/shared/map-adapter/adapter.ts`, `camera.ts`, `layer-groups.ts`, `pointer.ts`, `frame-probe.ts` | The facade and its parts (section 7.2) |
| `src/renderer/shared/map-adapter/style/build-style.ts`, `style/fragments/*.ts` | Style assembly from frozen fragments |
| `src/renderer/shared/map-adapter/pmtiles/app-range-source.ts`, `protocol.ts` | The custom source and the protocol registration |
| `src/renderer/shared/map-adapter/overlay/live-overlay.ts`, `geojson-overlay.ts` | Canvas overlay for transient drawing; typed owner of one GeoJSON source and its layers |
| `src/renderer/shared/map-adapter/points/instanced-layer.ts`, `shaders.ts`, `mercator-grid.ts`, `geojson-path.ts`, `point-path.ts` | The two symbol paths behind `PointPath` |
| `src/renderer/shared/lib/gesture/recognizer.ts`, `use-gesture.ts` | Pointer state machine: tap, double tap, long press, drag |
| `src/renderer/shared/lib/format/number-formats.ts`, `distance.ts`, `angle.ts`, `area.ts`, `scale.ts` | Cached formatters (PERF-FLY-06) |
| `src/renderer/shared/ui/context-menu/`, `toolbar/`, `popover/`, `list-row/` | New base components |
| `src/renderer/shared/api/packs.ts`, `library.ts`, `clipboard.ts` | Typed bridge clients |
| `src/renderer/entities/terrain-pack/` | `model/pack-store.ts`, `ui/pack-card.tsx` |
| `src/renderer/features/open-pack/` | `ui/open-pack-dialog.tsx`, `model/open-pack.ts` |
| `src/renderer/features/toggle-layers/` | `model/layer-store.ts`, `ui/layer-row.tsx` |
| `src/renderer/features/measure/` | `model/tool-machine.ts`, `measure-store.ts`, `compute.ts`; `ui/measure-readout.tsx`, `measure-list.tsx`, `range-ring-editor.tsx`; `lib/draw-live.ts` |
| `src/renderer/widgets/map-canvas/` | `ui/map-canvas.tsx`, `map-controls.tsx`, `scale-bar.tsx`, `tool-rail.tsx`, `map-context-menu.tsx`; `model/mgrs-grid-controller.ts` |
| `src/renderer/widgets/layers-panel/`, `widgets/status-bar/` | Section 8 |
| `src/renderer/app/perf-scenarios/` | Lazy chunk with the scripted camera path, pack-open timing and R-1000; never imported by product code |
| `assets/fonts/` | The bundled font files and their licence |

`packages/tools`.

| Path | Content |
|---|---|
| `src/pack/cli.ts`, `config.ts`, `pipeline.ts`, `steps/*.ts` | Commands, the build configuration schema, the explicit step list (STD-PAT-07) |
| `src/pack/gdal/runner.ts`, `process-runner.ts`, `recorded-runner.ts` | `GdalRunner` port; child-process adapter; recorded adapter for tests |
| `src/pack/raster/dem-tiler.ts`, `terrarium.ts`, `png-encode.ts`, `imagery-pack.ts` | The second tool, raster side |
| `src/pmtiles/writer.ts`, `hilbert.ts`, `directory.ts`, `node-file-source.ts` | PMTiles v3 writer; a Node source so the builder can verify with the same `pmtiles` reader the app uses |
| `src/pack/content-hash.ts`, `datacard.ts`, `verify.ts`, `synth-inputs.ts` | Section 3.3; data card; verification; synthetic inputs for the fixture pack |
| `src/geo-data/gen-wmm.ts`, `gen-geo-reference.md`, `gen-det-math-vectors.md` | Coefficient generator; the recorded procedures that produced the reference files |
| `src/bench/cases/geo.bench.ts`, `m1-app.ts` | Node kernel cases; renderer cases |
| `ci/pack-builder.image` | The container image digest that pins GDAL and PROJ |

### 2.4 Ports

| Port | Defined in | Adapters | Why a port |
|---|---|---|---|
| `PackCatalogue` | `domain/src/ports/pack-catalogue.ts` | SQL in `app` main; IPC in `shared/api`; in-memory in `domain/testing` | `domain` knows no SQL (DB-46) |
| `MapAdapter` | `shared/map-adapter` | MapLibre; a recording fake for slice tests | The only MapLibre importer (STD-FSD-07) |
| `PointPath` | `shared/map-adapter/points/point-path.ts` | GeoJSON source; instanced custom layer | The PA-7 decision needs both behind one interface |
| `GdalRunner` | `tools/src/pack/gdal/runner.ts` | Child process; recorded outputs | Unit tests run where GDAL is not installed |
| `Source` (from `pmtiles`) | The library | `AppRangeSource` in the renderer; `NodeFileSource` in `tools` | Same reader on both sides |

### 2.5 Data flow

**Opening a pack.** The person picks a pack in `features/open-pack` (a catalogue row) or asks for a folder dialog, which main shows. The renderer sends an opaque item id, never a path. Main reads `manifest.json` (at most 1 MiB), parses it, checks that every listed file exists with the listed size and a PMTiles v3 header, opens one file handle per archive, registers a mount whose id is the first 16 hexadecimal digits of the content hash, writes `recent_file`, and returns `{ mountId, manifest }`. The renderer stores the frozen manifest in `pack-store`, asks `MapAdapter.setBasePack()` to build the style, and the map loads tiles. On the map's first `idle` event the renderer marks `pack-open-full-frame`.

**A tile.** MapLibre asks the registered protocol for `pmtiles://<mountId>/<file>/{z}/{x}/{y}`. The `pmtiles` reader looks up the tile in its cached directories and calls `AppRangeSource.getBytes`, which issues `fetch('app://bundle/~pack/<mountId>/<file>', { headers: { Range } })`. Main answers `206` from the open handle. The bytes go to MapLibre's worker for parsing.

**The pointer readout.** `pointer.ts` records the latest pointer position. Once per frame the frame bus unprojects it, `domain` formats the MGRS reference in the point's true zone, and `widgets/status-bar` writes one text node. React does not render.

**A measurement.** The gesture recognizer turns pointer events into `tap`, `drag` and `longPress`. `tool-machine.ts` is a pure transition function over those events. While a drag is live, `draw-live.ts` paints the rubber band on the canvas overlay each frame and writes the readout by ref. On commit the store receives the finished measurement, `geojson-overlay` updates one GeoJSON source, and the measurement list renders once.

**Indexing.** At start-up, on window focus and after `library:rescan`, the database thread compares each `*.tpack/manifest.json` fingerprint with `item.fp_size` and `item.fp_mtime_ms`, indexes what changed, marks what vanished, and emits one `catalogue:changed { kinds: ['terrain_pack'] }` (DB-19).

**Building a pack.** Section 4.9. The manifest is written last, so a folder without one is an unfinished build.

### 2.6 Addition A1: maps from CorelDRAW, LibreOffice Draw and other drawings

**Packages.**

| Package | Gains for A1 | Must not |
|---|---|---|
| `@miltiadis/domain` | `geo/datum.ts`, `geo/crs.ts` (closed list of sheet grids), an ellipsoid parameter in `transverse-mercator.ts`; `georef/` (models, fit, residuals, inverse, world files, QGIS `.points`, GDAL command text); `pmtiles/` (header and directory encoding moved from `tools`, pure bytes); `schemas/map-sheet.ts` | Decode images, touch files, import pdf.js |
| `@miltiadis/terrain` | `sheet/` (warp lattice, block planner, bilinear sampler, 2 x 2 pyramid reduce): runs in the import window's workers and in `tools` | Import `app`, pdf.js, the DOM |
| `@miltiadis/app` main | `main/import/` (file pick, single-use `~import/<token>` mount, format sniffing), `main/sheets/` (import window lifecycle, sheet store, `sheets/index.json`), sheet rows in the pack indexer, the `~pack` allow-list extension | Parse a drawing or decode an image |
| `@miltiadis/app` import window | A separate renderer entry `src/import-host/`: pdf.js, image and TIFF decoding, preview pixels, block rendering, two warp workers | Reach the network, Node, the catalogue or the map window's state |
| `@miltiadis/app` renderer | Slices below; the `sheets` layer group in `shared/map-adapter` | Receive anything from a drawing except raw preview pixels and numbers |
| `@miltiadis/tools` | `sheet/` commands (`import`, `info`, `verify`, `synth`); GDAL path for GeoPDF and rasters above the in-app limits | |

**Slices** (each with its `README.md`): `entities/map-sheet` (sheet list of the open pack, display state, `ui/sheet-row.tsx`); `features/import-map-sheet` (the import wizard: file, page and layers, resolution, description, build progress); `features/georeference` (control points, fit, residuals, the split workspace, coordinate entry, loupe); `widgets/layers-panel` gains a "Map sheets" section. `features/georeference` is the slice M4 extends for SVG sheets; its `index.ts` header names that second consumer (STD-FSD-03).

**Processes and threads.** The import window is a hidden `BrowserWindow` created per import and destroyed after it (IMPT-61, IMPT-71). It runs pdf.js's own worker and renderer worker, and one warp worker on 4 cores or two on 6 (never more threads than cores minus one for the interface, shared decisions 3.5). MapLibre's worker and the map window are untouched, so the pan and zoom gate holds during an import (section 5.6).

**Module map.**

| Path | Content |
|---|---|
| `domain/src/geo/datum.ts`, `crs.ts` | Geocentric three-parameter shifts (EPSG:1272, EPSG:1133); `SheetGridId` and its definitions |
| `domain/src/georef/models.ts`, `fit.ts`, `qr.ts`, `residuals.ts`, `inverse.ts` | Section 4.13 |
| `domain/src/georef/world-file.ts`, `qgis-points.ts`, `gdal-commands.ts`, `coordinate-text.ts` | Exchange formats; parsing of typed MGRS, UTM, TM87, ED50 and degrees |
| `domain/src/pmtiles/header.ts`, `directory.ts`, `hilbert.ts` | Moved from `tools/src/pmtiles/`; `tools` keeps `writer.ts` and `node-file-source.ts` on top of them |
| `domain/src/schemas/map-sheet.ts` | `MapSheetV1`, `SheetIndexV1` |
| `terrain/src/sheet/lattice.ts`, `block-plan.ts`, `sample.ts`, `pyramid.ts` | Section 4.13 |
| `app/src/main/import/pick.ts`, `token-mount.ts`, `sniff.ts` | Dialog, mount, format by magic bytes |
| `app/src/main/sheets/import-window.ts`, `sheet-store.ts`, `sheet-index.ts`, `pmtiles-assemble.ts` | Window lifecycle and watchdog; temporary data file, clustering, `fsync`, rename |
| `app/src/main/storage/indexers/terrain-pack.ts` | Gains sheet rows (section 3.12) |
| `app/src/import-host/index.html`, `main.ts`, `pdf-source.ts`, `image-source.ts`, `tiff-source.ts`, `preview.ts`, `build.ts`, `workers/warp.worker.ts` | The import window; `SheetSource` adapters |
| `app/src/renderer/entities/map-sheet/`, `features/import-map-sheet/`, `features/georeference/` | Slices |
| `app/src/renderer/shared/map-adapter/sheets.ts` | Raster sources and layers of group `sheets`; the preview image source |
| `tools/src/sheet/cli.ts`, `gdal-source.ts`, `synth-pdf.ts` | Commands; GDAL rasterising; the fixture sheet writer |

**Ports.** `SheetSource` (Strategy: `pdf`, `image`, `tiff`; M4 adds `svg`, `tile-set`): `describe()`, `preview(maxPx)`, `renderWindow(rect, scale)`. `SheetStorePort` (IPC in the app, Node writer in `tools`), as M2's `PatchStorePort`. `DeflatePort` (`CompressionStream` in the import window, `zlib` in `tools`) for the PNG encoder.

**Data flow.** (1) The map window calls `sheets:pick`; main shows the dialog, sniffs the file, mounts it at `app://bundle/~import/<token>/` and returns a token, base name, size and format. (2) `sheets:open-source` makes main create the import window, hand it the token, and link it to the map window by a `MessageChannelMain`; the import window opens the file, reports pages, page sizes and PDF layers, and sends preview pixels (at most 2,048 pixels on the long side, plus on-demand detail windows for the loupe) through the port. The map window shows pixels only. (3) The person places control points in `features/georeference`; `domain` fits on every change. (4) `sheets:build` sends the validated draft to main, which forwards the transform to the import window; the import window renders source windows, warps blocks in its workers, encodes tiles and streams them to main, which appends them to a temporary data file. (5) At the end main lays the archive out in tile-id order, writes `sheet.json`, `fsync`s, renames, updates `sheets/index.json`, re-indexes the pack and destroys the import window. (6) `sheets:changed` makes the map window add the raster source.

---

## 3. Data design

Every persisted text file has `kind` and an integer `schemaVersion`, is UTF-8 without a byte-order mark, uses LF, sorted keys and integers only (STD-SCHEMA-01, -03). Each format gets a page in `docs/formats/`.

### 3.1 Pack folder layout, v1

```
<name>.tpack/
  manifest.json        kind 'terrain-pack', schemaVersion 1; written last
  basemap.pmtiles      vector tiles (Mapbox Vector Tile, gzip), written by GDAL
  contours.pmtiles     vector tiles, written by GDAL
  elevation.pmtiles    display elevation: 512-pixel PNG tiles, Terrarium encoding, written by our tiler
  imagery.pmtiles      optional: 256-pixel image tiles cut by GDAL, packed by our writer
  datacard.md          generated from the manifest: sources, licences, dates, datum, known limits
  build-report.json    tool versions, step timings, per-input hashes; under no hash
  licences/            licence texts of the sources
```

A pack is a folder. A zipped pack is not supported at v1, because ranged reads would need stored (uncompressed) entries and a second reader. All archives are PMTiles v3 in Web Mercator, which is what MapLibre draws. The forced UTM zone does not shape these display tiles; it is recorded in the manifest as the frame that M2's analysis grids will use, and it already drives grid coordinates in `domain`.

### 3.2 Manifest v1

```ts
// packages/domain/src/schemas/pack-manifest.ts   (sub-project with isolatedDeclarations off, STD-TS-12)
const IsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const E7 = z.number().int();                                         // UNITS: WGS 84 degrees x 10^7, as in the catalogue
const FileName = z.string().regex(/^[a-z0-9-]+\.pmtiles$/);          // a name in the pack root; no separators

export const PackLayerV1 = z.strictObject({
  key: z.enum(['basemap', 'contours', 'elevation', 'imagery']),
  format: z.literal('pmtiles'),
  encoding: z.enum(['mvt', 'terrarium-png', 'png', 'webp', 'jpeg']),
  path: FileName,
  bytes: z.number().int().positive(),
  fileSha256: Sha256Hex,                       // container bytes; checked by the indexer and by `pack verify`
  contentHash: Sha256Hex,                      // decoded content, section 3.3
  minZoom: z.number().int().min(0).max(22),
  maxZoom: z.number().int().min(0).max(22),
  tileSizePx: z.union([z.literal(256), z.literal(512)]).nullable(),    // null for vector tiles
  tileCount: z.number().int().positive(),      // addressed tiles
  sourceCellMm: z.number().int().positive().nullable(),  // finest source cell behind a raster layer
  vectorLayers: z.array(z.string().max(32)).max(16),     // layer names inside the tiles; [] for raster
  demStepInv: z.number().int().positive().nullable(),    // elevation only: heights are multiples of 1/demStepInv m
  noDataFilled: z.boolean(),                   // elevation only: no-data cells were filled for display
});

export const PackManifestV1 = z.strictObject({
  kind: z.literal('terrain-pack'), schemaVersion: z.literal(1),
  id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).min(3).max(48),   // stable across rebuilds; the catalogue uid
  name: z.string().min(1).max(120), description: z.string().max(2000),
  fictional: z.boolean(),                      // synthetic terrain; drives the status bar notice
  contentHash: Sha256Hex, inputsHash: Sha256Hex,
  builtOn: IsoDate,                            // given to the builder; never read from a clock
  builder: z.strictObject({ version: z.string(), gdal: z.string(), proj: z.string() }),
  frame: z.strictObject({                      // the one forced working zone (SIM-GEO-03)
    utmZone: z.number().int().min(1).max(60), hemisphere: z.enum(['N', 'S']),
    originEastingM: z.number().int(), originNorthingM: z.number().int(),   // south-west corner, multiples of 512
    widthM: z.number().int().positive().multipleOf(512),
    heightM: z.number().int().positive().multipleOf(512),
  }),
  extentE7: z.strictObject({ minLonE7: E7, minLatE7: E7, maxLonE7: E7, maxLatE7: E7 }),  // WGS 84, rounded outward
  grid: z.strictObject({
    maxScaleErrorPpm: z.number().int(),        // largest |k - 1| x 10^6 inside the frame
    convergence: z.strictObject({              // gamma(x, y) = c0 + cE x east_km + cN x north_km, in micro-degrees
      c0: z.number().int(), cE: z.number().int(), cN: z.number().int(), maxFitError: z.number().int() }),
  }),
  magnetic: z.strictObject({
    model: z.literal('WMM2025'), validUntil: IsoDate, evaluatedOn: IsoDate,
    declinationMicroDeg: z.number().int(),     // at the frame centre, east positive
    annualChangeMicroDeg: z.number().int(),
  }),
  resolution: z.strictObject({ finestCellMm: z.number().int().positive() }),
  verticalDatum: z.string().regex(/^[A-Za-z0-9:._-]{2,40}$/),          // one datum for the whole pack
  sources: z.array(z.strictObject({
    id: z.string().max(40), title: z.string().max(200), role: z.enum(['elevation', 'vector', 'imagery']),
    licence: z.string().max(120), attribution: z.string().max(300),
    acquiredOn: IsoDate.nullable(), fileSha256: Sha256Hex,
  })).min(1).max(64),
  licence: z.string().max(200), attribution: z.string().max(400),
  layers: z.array(PackLayerV1).min(1).max(8),
});
export type PackManifest = z.infer<typeof PackManifestV1>;
```

Every field carries `.describe()` text in the real file, so the format page is generated from the schema (STD-CMT-21). Cross-field rules run in `parsePackManifest` after the Zod parse: layer keys are unique; `basemap` and `elevation` are present; `minZoom <= maxZoom`; the `extentE7` box contains the frame's four corners. The frame origin is a multiple of 512 m so that M2's 512-cell tiles of every pack lie on one lattice [E: M2 may tighten this in manifest v2].

### 3.3 Two hashes (SIM-GEO-06)

**Layer content hash.** SHA-256 over this byte stream, tiles in ascending PMTiles tile id:

| Bytes | Content |
|---|---|
| 4 | ASCII `TPL1` |
| 1 + n | Length of the layer key, then the key in ASCII |
| per tile: 8 | Tile id, `u64` little-endian |
| per tile: 4 | Payload length, `u32` little-endian |
| per tile: n | Payload: for `mvt` the tile after gunzip; for `terrarium-png` the decoded pixels, 3 bytes per pixel, row-major; for imagery the stored bytes |

Decoded payloads make the hash independent of the deflate implementation and of directory layout. Tiles shared by several ids (PMTiles run lengths) are hashed once per id.

**Pack content hash.** SHA-256 of the canonical JSON text `{ "frame": …, "layers": [{ "contentHash", "key", "maxZoom", "minZoom" }, … sorted by key], "schemaVersion": 1 }`. Name, description, dates and the magnetic block are outside it, so editing a description does not change the pack's identity.

**Inputs hash.** SHA-256 of the canonical JSON of the build configuration with every input path replaced by that file's SHA-256, plus the builder, GDAL and PROJ versions.

The same inputs hash with a different content hash on another system is reported in `build-report.json`, not an error (build plan). The mount id is the first 16 hexadecimal digits of the content hash, so a rebuilt pack never shares a URL with its predecessor.

### 3.4 Archives

| Key | Writer | Zooms (20 km pack at 1 m, latitude 39) | Tile | Notes |
|---|---|---|---|---|
| `basemap` | GDAL `ogr2ogr -f PMTiles` | 8 to 15 | 4,096-unit vector tiles | Layers below. MapLibre overzooms past 15 |
| `contours` | `gdal_contour`, then GDAL PMTiles | 11 to 15 | Vector | Layers `contour_100` (from zoom 11), `contour_25` (13), `contour_5` (14); attribute `elev_m` (integer). Interval and index come from the build configuration; 5 m and 25 m are the mock-up's defaults |
| `elevation` | Our tiler | 8 to `zMax` | 512 px PNG, RGB | `zMax` is the largest zoom whose pixel is not finer than the source cell: 15 for 1 m data (1.86 m per pixel), 11 for 30 m data (29.7 m per pixel) [A: 156,543.03 x cos 39 / 2^z / 2] |
| `imagery` | `gdal raster tile`, packed by our writer | 8 to `zMax` | 256 px | Optional. Lossy formats allowed; it is a picture, not data |

Vector layers of `basemap`. The mapping from source tags to `class` is SQL in the build configuration; the app's style reads `class` only.

| Layer | Geometry | Attributes | From zoom |
|---|---|---|---|
| `landcover` | Polygon | `class`: wood, scrub, field, open, built, rock, sand, wetland | 8 |
| `water` | Polygon | `class`: sea, lake, river | 8 |
| `waterway` | Line | `class`: river, stream, canal; `intermittent` | 11 |
| `road` | Line | `class`: motorway, primary, secondary, minor, track, path; `bridge`, `tunnel`, `name`, `ref` | 8 to 13 by class |
| `building` | Polygon | none at v1 | 13 |
| `place` | Point | `class`: city, town, village, hamlet, locality, peak; `name`, `name_el`, `name_en`, `ele_m` | 8 to 12 by class |
| `boundary` | Line | The frame outline | 8 |

### 3.5 Display elevation encoding

Terrarium encoding, in integers. For a height `h` in metres read from the warped Float32 raster:

```
q = Math.round(h * demStepInv)                 // demStepInv = 64: steps of 15.6 mm
t = q * (256 / demStepInv) + 8_388_608         // 8,388,608 = 32,768 x 256
R = t >> 16;  G = (t >> 8) & 255;  B = t & 255 // decoder: h = R x 256 + G + B / 256 - 32,768
```

A step of 1/64 m is a slope step of 0.84 % at 1.86 m per pixel [A: 0.0156 / 1.856], fine enough that hillshade shows no terraces, while the blue channel keeps only four values, which helps PNG compression. No-data cells are filled before tiling (small holes by `gdal_fillnodata`, the rest with 0 m) and `noDataFilled` is set. INVARIANT: no code reads this archive for a number. Analysis (M2) reads the grid store, where no-data stays no-data. A lint rule bans imports of `pmtiles` outside `shared/map-adapter` and `tools`, which makes the invariant structural.

### 3.6 Build configuration

```ts
// packages/tools/src/pack/config.ts
export const PackBuildConfig = z.strictObject({
  kind: z.literal('pack-build-config'), schemaVersion: z.literal(1),
  id: PackManifestV1.shape.id, name: z.string(), description: z.string(), fictional: z.boolean(),
  builtOn: IsoDate,                                           // also the magnetic evaluation date
  extent: z.strictObject({ minLon: z.number(), minLat: z.number(), maxLon: z.number(), maxLat: z.number() }),
  utmZone: z.union([z.literal('auto'), z.number().int().min(1).max(60)]),   // auto: zone of the extent centre
  elevation: z.array(z.strictObject({ path: z.string(), verticalDatum: z.string(),    // datum is required (SIM-GEO-04)
    acquiredOn: IsoDate.nullable(), licence: z.string(), attribution: z.string(), title: z.string() })).min(1),
  vector: z.strictObject({ path: z.string(), layers: z.record(z.string(), z.strictObject({ sql: z.string(), minZoom: z.number().int() })),
    licence: z.string(), attribution: z.string(), title: z.string() }),
  imagery: z.strictObject({ path: z.string(), format: z.enum(['webp', 'jpeg', 'png']),
    licence: z.string(), attribution: z.string(), title: z.string() }).nullable(),
  contours: z.strictObject({ intervalM: z.number().int().positive(), indexEvery: z.number().int().positive(),
    fromCellM: z.number().positive() }),                      // contours are cut from a smoothed raster of this cell size
  demStepInv: z.number().int().positive().default(64),
  licence: z.string(),
});
```

The builder refuses a configuration whose elevation inputs name different vertical datums (build plan accuracy rule; SIM-GEO-04).

### 3.7 Catalogue database: migration `0002_terrain`

R5's DDL, unchanged in structure; only the comments name this plan's layer keys.

```sql
-- 0002_terrain (M1). See tech-plans/M01-offline-map.md section 3.7 and R5 section 4.
-- Columns marked v2 are filled from manifest v2 (M2) and stay NULL at M1.
CREATE TABLE terrain_pack (               -- [I] source of truth: the pack's manifest.json
  item_pk          INTEGER PRIMARY KEY REFERENCES item(item_pk) ON DELETE CASCADE,
  utm_zone         INTEGER NOT NULL CHECK (utm_zone BETWEEN 1 AND 60),   -- the pack's one forced zone
  finest_cell_mm   INTEGER NOT NULL CHECK (finest_cell_mm > 0),         -- manifest.resolution.finestCellMm
  vertical_datum   TEXT    NOT NULL,
  licence          TEXT    NOT NULL,
  acquired_on      TEXT CHECK (acquired_on IS NULL OR acquired_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),  -- v2
  n_layers         INTEGER NOT NULL,
  sources_json     TEXT    NOT NULL CHECK (json_valid(sources_json))    -- display only: never filtered on
) STRICT;

CREATE TABLE terrain_layer (              -- [I]
  item_pk           INTEGER NOT NULL REFERENCES terrain_pack(item_pk) ON DELETE CASCADE,
  layer_key         TEXT    NOT NULL,     -- M1: 'basemap', 'contours', 'elevation', 'imagery'; M2 adds grid-store layers
  format            TEXT    NOT NULL CHECK (format IN ('pmtiles','gridstore')),
  cell_mm           INTEGER,              -- manifest sourceCellMm; NULL for vector layers
  vertical_error_mm INTEGER,              -- v2
  acquired_on       TEXT,                 -- v2
  rel_path          TEXT    NOT NULL,     -- inside the pack
  bytes             INTEGER NOT NULL,
  content_hash      BLOB    NOT NULL CHECK (length(content_hash) = 32),
  PRIMARY KEY (item_pk, layer_key)
) STRICT, WITHOUT ROWID;
```

No new index: the pack list is served by `item_kind_recent` and `item_kind_name`, and the extent query scans `item` (DB-31, DB-33 rows 2, 3 and 6). `checksums.json` gains the migration's SHA-256 (DB-39).

**Indexer version 1** (`indexers/terrain-pack.ts`). One `BEGIN IMMEDIATE` transaction per pack; dependent rows are deleted and re-inserted (DB-18).

| Row | Filled from |
|---|---|
| `item` | `kind = 'terrain_pack'`; `rel_path` of the `.tpack` folder; `uid = id`; `content_hash`; `schema_version`; `container = 'folder'`; `name`; `sort_name = fold(name)`; `description`; `bytes` = sum of layer bytes; `fp_size`, `fp_mtime_ms` of `manifest.json`; `modified_at_ms`; the four `*_e7` columns from `extentE7`; `indexer_version = 1`; `status` |
| `terrain_pack` | `frame.utmZone`, `resolution.finestCellMm`, `verticalDatum`, `licence`, `layers.length`, `sources` as JSON |
| `terrain_layer` | One row per layer |
| `search_fts` | `rowid = item_pk * 2`; folded name, description and source titles |
| `index_problem` | `parse`, `schema`, `newer_schema` (a manifest with `schemaVersion` above 1), `hash_mismatch` (a file hash differs), `io` |

`fold` is the function of DB-30. M1 creates it at `packages/app/src/common/text-fold.ts`, the path M3's plan names, so M3 extends one function instead of adding a second. File hashes (`fileSha256`) are verified in the background after the row is written, in the database thread, with Node `crypto` at a few hundred megabytes per second [E]; a mismatch sets `status = 'invalid'` and writes `index_problem`. Opening a pack does not wait for it.

### 3.8 Settings and diagnostics events added

```ts
// added to SettingSchemas (M0 section 3.6)
'map.layers.visible': z.record(LayerGroupId, z.boolean()),
'map.bearing.reference': z.enum(['grid', 'true', 'magnetic']),      // default 'grid'
'map.angle.unit': z.enum(['deg', 'mil']),                           // default 'deg'; mils are 6,400 to the circle
'map.mgrs.digits': z.union([z.literal(3), z.literal(4), z.literal(5)]),   // default 5: one metre
'map.rings.radiiM': z.array(z.number().int().min(1).max(100_000)).max(8), // default [300, 600]
'library.lastPack': z.strictObject({ uid: z.string(), contentHash: Sha256Hex }).nullable(),
```

Diagnostic events added to the closed union: `pack.opened`, `pack.open-failed`, `pack.closed`, `library.scanned`, `pack.indexed`, `pack.hash-mismatch`. Data keys are counts, sizes, durations and codes only; never a path, a name or a coordinate (STD-LOG-02).

### 3.9 Reference data

| File | Content | Produced by |
|---|---|---|
| `domain/src/geo/magnetic/wmm2025.generated.ts` | Degree-12 coefficients as integers in 0.1 nT and 0.1 nT per year, epoch 2025.0, valid until 31 December 2029 | `pnpm tools geo:gen-wmm <WMM.COF>`; the source file is public domain and its SHA-256 is recorded in the header |
| `domain/fixtures/geo/utm-reference.v1.csv` | Latitude, longitude, zone, easting and northing to 0.1 mm | PROJ, procedure in `gen-geo-reference.md` |
| `domain/fixtures/geo/mgrs-reference.v1.csv` | Latitude, longitude, MGRS at 1 m | GeographicLib `GeoConvert`; a second column from GEOTRANS (section 10.2) |
| `domain/fixtures/geo/geodesic-reference.v1.csv` | Inverse and direct cases; polygon areas | GeographicLib |
| `domain/fixtures/geo/wmm2025-test-values.csv` | The model's published test values | Copied from the model distribution |
| `domain/fixtures/det-math/<fn>.vec` | 10,000 inputs and correctly rounded outputs per function, as raw little-endian `f64` pairs | A high-precision tool, procedure in `gen-det-math-vectors.md` |

Reference files are generated once, on a connected development machine, and committed. Each starts with `#` lines naming the tool, its version and the command. CI never regenerates them.

### 3.10 Instance buffer of the point layer (binary)

Used by the R-1000 benchmark now and extended by M3's unit layer. One interleaved buffer, 24 bytes per instance, little-endian.

| Offset | Type | Field | UNITS |
|---|---|---|---|
| 0 | `f32` x 2 | `prev` | Web Mercator world units (0 to 1) minus the layer origin, at the previous tick |
| 8 | `f32` x 2 | `curr` | Same, at the current tick |
| 16 | `u16` | `prevHeading` | Binary angle, 65,536 per turn |
| 18 | `u16` | `currHeading` | Same |
| 20 | `u8` | `icon` | Index into the benchmark's four-icon atlas |
| 21 | `u8` | `flags` | Bit 0: no interpolation this tick; bit 1: hidden |
| 22 | `u16` | padding | Zero |

1,000 instances are 24,000 bytes per published tick. Offsets within 20 km of the origin are below 5 x 10^-4 world units, where a `f32` resolves about 1.2 mm on the ground [A: 5 x 10^-4 x 2^-24 x 40,075 km] (PERF-REN-02).

### 3.11 Versions and migration

| Thing | Version at M1 | Rule |
|---|---|---|
| Manifest | 1 | M2 writes v2. The app reads every older version through the migration chain and refuses a newer one with a clear message (STD-SCHEMA-02). Packs are never rewritten by the app |
| Layer content hash stream | `TPL1` | A change of the stream gets a new tag |
| Pack indexer | 1 | A higher code version re-reads packs in the background (DB-41) |
| Catalogue schema | `user_version = 2` | Forward-only (DB-39) |
| Build configuration | 1 | Read by `tools` only |

### 3.12 Addition A1: maps from CorelDRAW, LibreOffice Draw and other drawings

**Layout.** A map sheet is a record of its own beside a pack, in the arrangement M2 uses for patches (IMPT-60):

```
<name>.tpack/sheets/index.json          kind 'map-sheet-index', schemaVersion 1: ordered sheet ids; under no hash
<name>.tpack/sheets/s0001/sheet.json    kind 'map-sheet', schemaVersion 1; written last
<name>.tpack/sheets/s0001/raster.pmtiles  256-pixel raster tiles, Web Mercator, PNG (with alpha) or JPEG
```

When the pack folder is read-only the same tree lives under `<userData>/map-sheets/<packId>/`, and the pack's mount serves whichever location holds it. Sheet ids `s0001`, `s0002`… come from main's counter in `index.json`; no clock and no random id. **The pack manifest gains no field and the pack content hash is unchanged**: sheets are display-only, never read for a number (the rule of section 3.5), and packs are never rewritten by the app (section 3.11). M4 adds scenario references and embedding (IMPT-80, -81).

**Sheet record** (`domain/src/schemas/map-sheet.ts`):

```ts
// UserText is M3's definition (`z.string().max(n)`, NFC, no spreadsheet formula lead), created here at M1
// in `domain/src/schemas/text.ts` because sheet records carry free text from other people; M3 imports it.
const SheetGridId = z.enum(['wgs84-geo', 'wgs84-utm', 'ed50-utm', 'ggrs87-tm87', 'pack-frame']);  // IMPT-44
const ModelId = z.enum(['similarity', 'affine', 'projective', 'poly2']);   // M4 adds 'tps'
const ControlPointV1 = z.strictObject({
  id: z.number().int().min(1).max(999),              // stable; fits sort by id (section 4.13)
  pxMilli: z.tuple([z.number().int(), z.number().int()]),   // UNITS: source pixels x 1,000 at the reference resolution; column right, row down
  typed: UserText(64),                               // as the person entered it, for the table and for redoing
  gridMm: z.tuple([z.number().int(), z.number().int()]),    // UNITS: the sheet grid in millimetres (E8 degrees for 'wgs84-geo')
  enabled: z.boolean(),
});
export const MapSheetV1 = z.strictObject({
  kind: z.literal('map-sheet'), schemaVersion: z.literal(1),
  sheetId: z.string().regex(/^s\d{4}$/),
  title: UserText(120), attribution: UserText(300), licence: UserText(120),
  marking: UserText(120),                            // handling or classification text, shown with the sheet; never interpreted
  source: z.strictObject({
    format: z.enum(['pdf', 'png', 'jpeg', 'tiff']),  // M4 adds 'svg', 'cdr-via-pdf', 'odg-via-pdf', 'tile-set'
    baseName: UserText(200), bytes: z.number().int().positive(), fileSha256: Sha256Hex,
    page: z.number().int().min(1).nullable(),        // PDF only
    pdfLayersOff: z.array(z.string().max(120)).max(64),
    refWidthPx: z.number().int().positive(), refHeightPx: z.number().int().positive(),   // the reference resolution
    renderDpi: z.number().int().min(50).max(1200).nullable(),          // PDF only
    converter: z.strictObject({ name: z.string().max(40), version: z.string().max(40) }),  // 'pdf.js 6.5.438', 'chromium', 'geotiff 3.0.5'
  }),
  georef: z.strictObject({
    grid: SheetGridId, utmZone: z.number().int().min(1).max(60).nullable(),
    method: z.enum(['points', 'corners', 'scale-and-point', 'world-file', 'geotiff']),
    model: ModelId,
    points: z.array(ControlPointV1).max(200),
    scale: z.strictObject({ denominator: z.number().int().positive(), dpi: z.number().int().positive() }).nullable(),
    neatline: z.array(z.tuple([z.number().int(), z.number().int()])).max(64).nullable(),  // pxMilli polygon; null = image edge
    coefficients: z.array(z.string().regex(/^-?\d+\.\d{12}e[+-]\d{2}$/)).max(12),        // fixed-format text of the doubles, for reading by people and tools
    rmseMm: z.number().int().nonnegative(), maxResidualMm: z.number().int().nonnegative(),
  }),
  output: z.strictObject({
    path: z.literal('raster.pmtiles'), encoding: z.enum(['png', 'jpeg']),
    minZoom: z.number().int().min(0).max(22), maxZoom: z.number().int().min(0).max(22),
    tileCount: z.number().int().positive(), bytes: z.number().int().positive(),
    fileSha256: Sha256Hex, contentHash: Sha256Hex,
    groundPixelMm: z.number().int().positive(),      // source ground pixel at the sheet centre
    extentE7: z.strictObject({ minLonE7: E7, minLatE7: E7, maxLonE7: E7, maxLatE7: E7 }),
  }),
  display: z.strictObject({ role: z.enum(['overlay', 'basemap']), opacityPct: z.number().int().min(0).max(100),
    whiteTransparent: z.boolean() }),
});
```

Coordinates and residuals are integers (millimetres) so the file is byte-stable in canonical JSON (STD-SCHEMA-03); the coefficients are kept as fixed-format text because they are doubles, are recomputed from the points on load, and must match that text (a mismatch is an `index_problem` of kind `schema`). Cross-field rules in `parseMapSheet`: point ids unique; enough enabled points for the model (2, 3, 4, 6); `utmZone` present exactly for the UTM grids; `minZoom <= maxZoom`.

**Content hash.** M1's `TPL1` stream (section 3.3) with the layer key `sheet`; payloads are the decoded RGBA pixels for PNG tiles (so the deflate implementation of the app and of `tools` does not matter) and the stored bytes for JPEG tiles (IMPT-53). `fileSha256` covers the container.

**Catalogue: no migration.** `0002_terrain` already allows what is needed, and no released migration is edited. Indexer version 1 (`indexers/terrain-pack.ts`) adds, for each id in `sheets/index.json`, one `terrain_layer` row: `layer_key = 'sheet.<sheetId>'`, `format = 'pmtiles'`, `cell_mm = output.groundPixelMm`, `rel_path = 'sheets/<sheetId>/raster.pmtiles'` (or the `userData` path's key), `bytes`, `content_hash`. Sheet titles are appended to the pack's folded text in `search_fts`. `terrain_pack.n_layers` stays the count of manifest layers. A sheet that fails to parse writes `index_problem` and no row. The change of `sheets/index.json` changes no fingerprint column, so main asks for a re-index of that pack after every sheet write.

**Settings and diagnostics added.**

```ts
'map.sheets.display': z.record(z.string().max(80),                 // key '<packUid>/<sheetId>'
  z.strictObject({ visible: z.boolean(), role: z.enum(['overlay', 'basemap']), opacityPct: z.number().int().min(0).max(100), order: z.number().int().min(0).max(255) })),
'import.lastSheetGrid': SheetGridId,                               // default 'ed50-utm' for Greek military sheets (open question A1-3)
```

Diagnostic events: `sheet.import.started { format, bytes }`, `sheet.import.finished { tiles, ms }`, `sheet.import.failed { code }`, `sheet.import.killed { reason: 'timeout' | 'memory' | 'cancel' }`, `net.blocked` (existing) from the import session. Counts, sizes, durations and codes only (STD-LOG-02).

**Versions.** `map-sheet` 1 and `map-sheet-index` 1, migrated by functions like every file (STD-SCHEMA-02); pack indexer stays version 1 because M1 is not released; `user_version` stays 2.

---

## 4. Algorithms and kernels

Everything at M1 is TypeScript. Nothing here is on the kernel language table, so there is no Rust twin; each `domain` function is its own reference, and its identity across runtimes is tested directly (section 10.3).

### 4.1 Deterministic float functions (`domain/det-math`)

| Function | Port of | Asserted domain | Used by |
|---|---|---|---|
| `sin`, `cos`, `tan`, `sinCos(x, out)` | fdlibm `k_sin`, `k_cos`, `k_tan` with a three-part Cody-Waite reduction | \|x\| <= 10^6 | Projection, geodesic, magnetic model |
| `atan`, `atan2` | `s_atan`, `e_atan2` | Finite | All of `geo` |
| `exp`, `expm1`, `log`, `log1p` | `e_exp`, `s_expm1`, `e_log`, `s_log1p` | \|x\| <= 700; `log` of a positive number | The hyperbolic functions |
| `sinh`, `cosh`, `asinh`, `atanh` | `e_sinh`, `e_cosh`, `s_asinh`, `e_atanh` | \|x\| <= 700; \|x\| < 1 for `atanh` | Projection |

- **Inputs and outputs.** Doubles in, doubles out. Cost: one to two times the native call [E; R3 reports 1.10 for `sin`]. No allocation.
- **DETERMINISM.** Each routine uses only `+ - * /`, comparisons, `Math.sqrt`, `Math.abs`, `Math.floor`, and reads and writes of the high and low words of a double through one module-level `Float64Array(1)` with a `Uint32Array` view (`bits.ts`). JavaScript cannot contract a multiply and an add into one fused operation, so the ports are bit-stable by construction (SIM-DET-07). The little-endian assertion of M0 guards the word order.
- **Two pass marks, kept apart** (SIM-DET-07). Identity: the SHA-256 of all outputs over the vector file is equal on every runtime of the matrix. Accuracy: every output is within one unit in the last place of the committed correctly rounded value.
- **Domain.** The huge-argument reduction of fdlibm is not ported; arguments outside the table throw `InvariantError('det.domain')`. Callers in `geo` validate latitude and longitude first and return a `Result`, so the throw marks a bug, never bad data.

M2 adds the integer half (integer root, CORDIC arctangent, binary-angle tables; SIM-DET-05, -06) to the same folder.

### 4.2 Transverse Mercator (`geo/transverse-mercator.ts`)

Krüger's series to the sixth power of the third flattening, in Karney's 2011 formulation (the method behind the geodesy scripts cited in SIM-GEO-01).

- **Inputs.** Latitude and longitude in degrees (WGS 84), a central meridian. **Outputs**, written into a caller's `Float64Array(4)`: easting and northing in metres (scale 0.9996, false easting 500,000 m, false northing 0 or 10,000,000 m), grid convergence in radians, point scale.
- **Constants** (`ellipsoid.ts`), committed as literals [C]: a = 6,378,137 m; 1/f = 298.257223563; n = 0.0016792203863837047; rectifying radius A = 6,367,449.145823415 m; forward coefficients 8.377318206244698e-4, 7.608527773572307e-7, 1.1976455033294527e-9, 2.4291706072013587e-12, 5.711757677865804e-15, 1.4911177312583895e-17; six inverse coefficients likewise. A test recomputes each from n and compares bits.
- **Forward.** (1) `tau = tan(lat)`, `sigma = sinh(e * atanh(e * tau / sqrt(1 + tau^2)))`, `tau' = tau * sqrt(1 + sigma^2) - sigma * sqrt(1 + tau^2)`. (2) `xi' = atan2(tau', cos(dLon))`, `eta' = asinh(sin(dLon) / sqrt(tau'^2 + cos^2(dLon)))`. (3) Six-term sums in `sin`, `cos` of `2j xi'` and `sinh`, `cosh` of `2j eta'`, evaluated by one Clenshaw recurrence from a single `sinCos` and a single `sinh`, `cosh` pair, so the order of operations is fixed. (4) Convergence `atan(tan(xi') * tanh(eta')) + atan2(q, p)` and scale from the same sums.
- **Inverse.** The mirrored series, then Newton steps on `tau`. DETERMINISM: exactly four steps, no early exit.
- **Validity.** \|dLon\| <= 6 degrees, which covers a forced zone extended by a full zone width; beyond it the function returns `geo.out-of-zone`.
- **Complexity.** O(1), about ten `det-math` calls, under 1 microsecond [E].
- **Accuracy.** A prototype of exactly this formulation agreed with PROJ to better than 0.0001 mm in easting and northing, and to 10^-6 degree in convergence, at ten points across Greece and one in zone 38 [C].

`getTm(lon0)` returns one frozen projection object per central meridian from a 60-entry table (Flyweight, section 6).

### 4.3 UTM zone, band and MGRS (`geo/utm.ts`, `geo/mgrs.ts`)

- **Zone.** `floor((lon + 180) / 6) + 1` on a longitude normalised to [-180, 180), with the Norway exception (zone 32 for latitude 56 to 64, longitude 3 to 12) and the four Svalbard zones. **Band.** The letter at index `floor((lat + 80) / 8)` of `CDEFGHJKLMNPQRSTUVWX`; band X runs from 72 to 84. Outside -80 to 84 the result is `mgrs.polar` (out of scope).
- **100 km square.** Column letter: index `floor(E / 100,000) - 1` in the set `ABCDEFGH`, `JKLMNPQR` or `STUVWXYZ` chosen by `(zone - 1) mod 3`. Row letter: index `(floor(N / 100,000) + (zone even ? 5 : 0)) mod 20` in `ABCDEFGHJKLMNPQRSTUV`.
- **Truncation rule** (build plan verification). `fe = Math.floor(E)` and `fn = Math.floor(N)` on the projected doubles; the digits are `floor((fe mod 100,000) / 10^(5 - digits))`. Nothing is rounded before the floor. INVARIANT: the reference names the cell that contains the point.
- **True zone** (shared decisions 3.7). `formatMgrs` always projects in the point's own zone. A pack forced into zone 34 shows `35S…` references east of 24 degrees east, as every other system does.
- **Parse.** Accepts spaces and lower case. The northing is `rowBase + k x 2,000,000 m`; `k` is the one value in 0 to 4 for which the cell's latitude span meets the band's span. Returns the cell's south-west corner and its size. Errors are data: `mgrs.syntax`, `mgrs.zone`, `mgrs.band`, `mgrs.letters`, `mgrs.digits`, `mgrs.polar`.
- **Complexity.** One forward projection plus integer work; one to five inverse projections for a parse.

A prototype of these rules matched the GEOTRANS-based library on 39,966 of 40,000 random points (half over Greece). All 34 differences were one metre in the last digit, at points within 0.5 mm below a whole metre: that library rounds to the millimetre before it truncates [C]. Our rule is the build plan's; section 10.2 and open question 2 deal with the difference.

### 4.4 Pack frame (`geo/pack-frame.ts`)

- `gridMmFromGeodetic(frame, lat, lon)` projects with the frame's central meridian (`zone x 6 - 183`), whatever the point's true zone, and returns `Math.round((E - originEastingM) x 1,000)` and the same for northing. One declared rounding rule: nearest, halves toward plus infinity. Results fit `int32` (the frame is at most 100 km wide; asserted).
- `geodeticFromGridMm` is the inverse.
- **Round-trip bound** [A]. Rounding to a millimetre moves a point at most 0.5 mm on each axis. One unit of the 10^-8 degree integers M3 stores is 1.11 mm of latitude and 0.86 mm of longitude at latitude 39. So WGS 84 integers to grid and back differ by at most one unit, about 1.1 mm: nine times inside M4's 1 cm requirement, but not always exact, and the property test says so.
- **Convergence fit.** Least squares of the exact convergence on a 9 by 9 lattice over the frame; the largest residual is stored. Across 20 km east to west at latitude 39, three degrees from the central meridian, convergence runs from 1.816 to 1.962 degrees [C].
- **Scale.** `maxScaleErrorPpm` is the largest \|k - 1\| on the lattice: 431 parts per million at three degrees from the central meridian and 1,078 at four degrees, latitude 39 [C], which matches the 0.04 % and 0.11 % of SIM-GEO-03.

### 4.5 Geodesic (`geo/geodesic.ts`)

Vincenty's inverse and direct formulas on WGS 84 over `det-math`.

- **Inverse.** Inputs two points in degrees; outputs distance in metres and the initial and final true bearings. Iterates until the longitude difference changes by less than 10^-12 radian, at most 30 times; no convergence returns `geo.no-convergence` (near-antipodal pairs only, tested, unreachable inside a pack). Coincident points give zero distance and bearing zero.
- **Direct.** Start, true bearing, distance; outputs the end point. Used for range rings: 96 vertices per ring.
- **Complexity.** About three iterations of ten calls; 2 microseconds [E].
- **DETERMINISM.** The data-dependent exit is safe because every operation is exact or a `det-math` call; the same inputs take the same path on every runtime.

### 4.6 Area (`geo/area.ts`)

Vertices are projected with a transverse Mercator centred on their mean longitude at scale 1, then summed by the shoelace formula; the perimeter is the sum of geodesic lengths. Against GeographicLib's polygon area the relative error was 1.0 x 10^-9 for a 1 km square and 3.9 x 10^-7 for a 17 by 22 km quadrilateral at latitude 38.4 [C]. The tool accepts up to 200 vertices, flags a self-intersecting outline (an O(n^2) segment test) and then reports the absolute signed area with a warning.

### 4.7 Bearings and the magnetic model (`geo/bearing.ts`, `geo/magnetic/wmm.ts`)

- **Types.** `Bam32` is an unsigned 32-bit binary angle (2^32 per turn). `GridBearing`, `TrueBearing` and `MagneticBearing` are three brands over it (SIM-GEO-02); a 32-bit angle is used because these bearings are projected over kilometres (SIM-DET-05).
- **True** is the geodesic's initial bearing. **Grid** is `atan2(dE, dN)` in the start point's true zone, with the end point projected into that zone; it is computed directly, not as true minus convergence, because the two differ by the arc-to-chord correction (0.0015 degree on a 10.8 km line near Athens [C]). **Magnetic** is true minus declination.
- **Sign conventions**, checked numerically [C]: `true = grid + convergence`, convergence positive east of the central meridian in the northern hemisphere; `magnetic = true - declination`, declination positive east.
- **Declination.** `wmmDeclination(lat, lon, heightM, decimalYear)` converts to geocentric coordinates, builds Schmidt semi-normalised Legendre functions to degree 12 by recurrence, applies the linear secular change from epoch 2025.0 and returns `atan2(Y, X)`. About 90 terms, 3 microseconds [E]. `domain` reads no clock: the caller passes the decimal year. A date outside 2025.0 to 2030.0 returns the value with `outsideValidity: true`, and the interface warns.
- **Display.** Whole degrees as three digits, or mils at 6,400 to the circle; 88 degrees is 1,564 mils. Every bearing on screen carries its reference word (build plan verification).

### 4.8 MGRS grid lines (`geo/mgrs-grid.ts`)

- **Inputs.** A view rectangle in WGS 84 (the caller pads it by half its size), and the map zoom. **Outputs.** Line vertices as longitude and latitude pairs in one `Float64Array`, line starts in a `Uint32Array`, a label list, and exact counters (lines, vertices).
- **Level.** The finest spacing that stays at least 40 pixels apart: 100 m from zoom 14.6, 1 km from 11.3, 10 km from 8, else 100 km [A: 60,826 m per pixel / 2^z at latitude 39 with 512-pixel tiles].
- **Method.** For each true zone that meets the view (two at most in a Greek pack) and each latitude band: clip the view to the zone, project its corners and edge midpoints, walk eastings and northings on multiples of the spacing, sample each line every kilometre, invert to WGS 84, and clip at the zone meridian by linear interpolation. A 1 km chord of a grid line sags 0.016 m against the true curve [A: 1,000 m x 1.27 x 10^-4 rad / 8], far below a pixel.
- **Complexity.** O(lines x vertices). An 8 by 5 km view at 100 m spacing is 130 lines and at most 1,170 inversions, about 1.2 ms [E]. It runs on `moveend` only, and only when the padded view or the level changed (dirty flag, STD-PAT-19).

### 4.9 Builder steps (`tools/src/pack/steps`)

| Step | Tool | Command or method | Output |
|---|---|---|---|
| `validate` | GDAL | `gdalinfo -json`, `ogrinfo -json` on every input; SHA-256 of every input; refuse mixed vertical datums | Inputs hash |
| `frame` | `domain` | Zone of the extent centre unless forced; project corners and edge midpoints; snap outward to 512 m; compute fit and scale | `frame`, `grid`, `extentE7` |
| `dem-utm` | GDAL | `gdalwarp -t_srs EPSG:326zz -tr <cell> <cell> -tap -te … -r bilinear -ot Float32` | `work/dem_utm.tif`; M2's grid-store step starts here |
| `contours` | GDAL | Resample to `fromCellM` by average; `gdal_contour -a elev_m -i <interval>`; three `ogr2ogr -sql … ORDER BY elev_m, fid` selections; `ogr2ogr -f PMTiles` | `contours.pmtiles` |
| `basemap` | GDAL | One `ogr2ogr -spat … -sql … ORDER BY` per layer into a GeoPackage; `ogr2ogr -f PMTiles -dsco MINZOOM=8 -dsco MAXZOOM=15 -dsco CONF=…` | `basemap.pmtiles` |
| `elevation` | GDAL, then ours | Per zoom: `gdalwarp -t_srs EPSG:3857 -te <tile-aligned> -ts <multiples of 512> -ot Float32`, bilinear at `zMax`, average below; then section 3.5 and the PNG encoder, one 512 by 512 block in memory at a time | `elevation.pmtiles` |
| `imagery` | GDAL, then ours | `gdal raster tile` to an XYZ folder; packed in tile-id order | `imagery.pmtiles` |
| `magnetic` | `domain` | Section 4.7 at the frame centre on `builtOn` | `magnetic` |
| `hash`, `manifest`, `datacard` | Ours | Section 3.3; canonical JSON; Markdown from the manifest | The last files written |
| `verify` | `pmtiles` reader | Reads every tile back through `NodeFileSource`; recomputes all hashes | Exit code |

The exact GDAL option names (`CONF`, the `gdal raster tile` flags) are [U] and are fixed against the GDAL 3.13 documentation at task T10.

**Reproducibility controls** (SIM-GEO-06): `GDAL_NUM_THREADS=1`, `LC_ALL=C`, `TZ=UTC`, `SOURCE_DATE_EPOCH` derived from `builtOn`; every vector selection has `ORDER BY`; GDAL and PROJ are pinned by the container digest in `ci/pack-builder.image`; our writers are single-threaded integer code.

**PMTiles v3 writer** (`tools/src/pmtiles`). Tiles are appended in ascending tile id (zoom base plus Hilbert index). A payload whose SHA-256 was seen before is stored once, and consecutive ids with the same payload become one run-length entry, so a sea of identical tiles costs one tile. Directories are delta-encoded varints, gzip-compressed; the root directory and the 127-byte header fit in the first 16,384 bytes, with leaf directories when the root would not. The PNG encoder writes 8-bit RGB with the "up" filter on every row and one `zlib` stream at level 9. Complexity O(tiles); memory is one tile plus the directory.

### 4.10 Range service (`main/protocol/pack-range.ts`)

SECURITY: section 11. `.pmtiles` joins M0's extension table as `application/octet-stream`. Steps: resolve `~pack/<mountId>/<file>`; the file must be one of the mount's manifest paths; parse one range with M0's `parseRange`; a request with no range, several ranges or more than 8 MiB answers `416`, because no caller needs a whole archive (M0's "200 with the whole file" stays for other roots); read with `handle.read(buffer, 0, length, offset)` on the mount's open handle (PERF-IO-04); answer `206` with `Content-Range`, `Cache-Control: no-store` and M0's isolation headers. `no-store` keeps Chromium from copying gigabytes of pack into its disk cache (PERF-IO-04: do not cache compressed bytes twice). Two `u32` counters, requests and bytes, feed the overlay.

In the renderer the `pmtiles` reader fetches the first 16,384 bytes of an archive once (header and root directory), then leaf directories on demand, and caches them. `AppRangeSource` forwards MapLibre's `AbortSignal`, so a tile cancelled during a zoom cancels its read.

### 4.11 Gesture recognizer (`shared/lib/gesture/recognizer.ts`)

A pure function `step(state, event): { state, out }` over pointer events that carry their own time stamp (State pattern, STD-PAT-04).

| State | Event | Next | Output |
|---|---|---|---|
| `idle` | down | `pressed` | |
| `pressed` | move beyond slop (8 px touch and pen, 3 px mouse) | `dragging` | `dragStart` |
| `pressed` | `timeout` at 500 ms | `held` | `longPress` |
| `pressed` | up | `idle` or `tapped` | `tap` |
| `tapped` | down within 300 ms and 24 px, then up | `idle` | `doubleTap` |
| `dragging` | move, up | `dragging`, `idle` | `dragMove`, `dragEnd` |
| any | second pointer down, cancel, `Esc` | `idle` | `cancel` |

The machine owns no timer: the hook `use-gesture.ts` arms a timeout and feeds a `timeout` event, which keeps the machine testable by model (section 10.4). A second pointer cancels, because two-finger gestures belong to MapLibre. A right click and the context-menu key produce `longPress` directly, so one menu serves mouse, touch and keyboard.

### 4.12 The two point paths for R-1000 (`shared/map-adapter/points`)

- **Path A, GeoJSON.** One source with `promoteId`; `updateData` with a diff per tick, each call awaited before the next (back-pressure, PERF-REN-01); `icon-allow-overlap` and `icon-ignore-placement` on; no text; source `maxzoom` 14.
- **Path B, instanced.** One static quad, the instance buffer of section 3.10 uploaded once per published tick, one interpolation uniform per frame, one `drawArraysInstanced` (PERF-REN-02). Grid millimetres become Web Mercator through a 65 by 65 bilinear lattice built once with `domain`'s inverse projection; its error is 1.5 mm [A: 312 m cells; 312^2 / 8 x tan 38 degrees / 6,371 km]. Display code: floats are fine and nothing returns to an engine.
- **Motion.** `seededInts(seed)` gives each of 1,000 points a start inside a 5 by 5 km window and a velocity of 1 to 15 m/s; positions advance in integer millimetres and reflect at the window edge. Tick rates 1, 10 and 60 per second.

### 4.13 Addition A1: maps from CorelDRAW, LibreOffice Draw and other drawings

All of it is TypeScript; nothing is on the kernel language table. The georeferencing code is display-side, but it is written to the `domain` rules (exact `Math` members, `det-math`, no clock) so that the app and `tools` produce the same tiles from the same inputs.

**Sheet grids and datums** (`geo/crs.ts`, `geo/datum.ts`). `tmForward` and `tmInverse` take an ellipsoid: WGS 84, GRS 1980 and International 1924, each with committed Krüger literals that a test recomputes from n and compares bit for bit (as `tm-coefficients`). A datum shift converts geodetic to geocentric coordinates in closed form, adds the three translations, and converts back by Bowring's method with exactly three iterations (DETERMINISM: fixed count, no early exit). Grids: `wgs84-utm` (zones 34 and 35 named by the person), `ed50-utm` (International 1924, EPSG:1133 translations −87, −98, −121 m, stated accuracy 10 m), `ggrs87-tm87` (EPSG:2100: central meridian 24° E, k0 0.9996, false easting 500,000 m, GRS 1980, EPSG:1272 translations −199.87, 74.79, 246.62 m, accuracy 1 m), `wgs84-geo`, and `pack-frame` (the pack's forced zone, used when the sheet's grid is unknown). The accuracy of the chosen transformation is shown beside the residuals, because no fit can be better than it. Reference values [C, PROJ 9.8.1]: 37.9715 N, 23.7267 E is E 475,846.006, N 4,202,400.189 in TM87 and E 739,573.936, N 4,206,343.003 in ED50 UTM 34 (WGS 84 UTM 34: E 739,511.762, N 4,206,160.915, so ED50 grid values typed as WGS 84 would misplace the sheet by 62 m east and 182 m north, IMPT-44); 38.4 N, 24.05 E is E 504,216.379, N 4,249,910.868 in TM87 and E 766,412.160, N 4,254,785.653 in ED50 UTM 34.

**Coordinate text** (`georef/coordinate-text.ts`). Accepts MGRS (M1's `parseMgrs`, cell centre at the typed precision, and the precision's half-cell becomes the point's stated uncertainty), easting and northing with or without a zone, degrees in decimal or degrees-minutes-seconds with N, S, E, W or Greek Β, Ν, Α, Δ, and decimal commas. Errors are data (`coord.syntax`, `coord.range`, `coord.zone`, `coord.grid-mismatch` when a typed zone disagrees with the sheet grid).

**Models and fit** (`georef/models.ts`, `fit.ts`, `qr.ts`).

| Model | Equations (x column, y row; X, Y sheet grid) | Unknowns | Minimum points |
|---|---|---|---|
| `similarity` | X = a x + b y + c; Y = b x − a y + d (row down) | 4 | 2 |
| `affine` | X = a0 + a1 x + a2 y; Y = b0 + b1 x + b2 y | 6 | 3 |
| `projective` | X = (a0 + a1 x + a2 y) / (1 + c1 x + c2 y), Y likewise | 8 | 4 |
| `poly2` | X and Y each a full second-degree polynomial in x and y | 12 | 6 |

- **Inputs.** Enabled control points sorted by `id` (DETERMINISM: entry order cannot change a bit of the result). Pixel coordinates are centred on their mean and divided by their largest span; grid coordinates are centred on their mean and divided by 1,000 m. Without this, northings near 4.2 x 10^6 m make the projective and polynomial systems ill-conditioned.
- **Solve.** Householder QR on the design matrix (at most 400 rows by 12 columns), one column order, one row order, sums in index order; only `+ - * /` and `Math.sqrt`. Projective is linearised (the standard direct linear form) and solved the same way. A rank-deficient matrix (collinear points, all points on one line) returns `georef.degenerate` with the points named. Complexity O(n k^2) with k at most 12: under 1 ms for 200 points [E].
- **Inverse** (grid to pixel, needed by the warp). Closed form for similarity, affine and projective. For `poly2` a second fit in the reverse direction from the same points, as GDAL does (IMPT-42); its round trip at every control point must be under 0.5 source pixel, else `georef.inverse-poor`.
- **Residuals.** Per point, fitted minus observed, in grid millimetres (integers, nearest) and in source pixels; RMSE over enabled points; leave-one-out residuals for `affine` and above (refit without the point), shown beside them because a point that pulls the fit hides its own error. Warnings [E, open question A1-4]: RMSE above 1 source pixel for a PDF or a clean export; above 2 source pixels or 1 mm at sheet scale for a scan; any leave-one-out residual above three times the RMSE marks the point as a likely typing error.
- **Quick methods.** *Corners*: four typed corners become four points (affine by default, projective offered). *Scale and one point*: ground pixel = 0.0254 / dpi x denominator metres (4.2333 m at 1:50,000 and 300 dpi [C]), north up, so a similarity with b = 0 and the given point; the dialog says the sheet is assumed north-up on the grid. *World file*, *GeoTIFF tags*, *QGIS `.points`*: read into points or a transform.

**Worked values** (the unit tests of section 10.7, [C] with NumPy least squares). Exact model E = 730,000 + 4 x + 0.08 y, N = 4,220,000 + 0.08 x − 4 y. Three points (0, 0), (5,000, 0), (0, 7,000) fit `affine` with zero residuals. Adding (5,000, 7,000) observed at (750,563, 4,192,398), 3 m east and 2 m south of its true place, gives E = 729,999.25 + 4.0003 x + 0.0802142857 y and N = 4,220,000.5 + 0.0798 x − 4.0001428571 y, residuals ±750 mm in E and ±500 mm in N at all four corners (901 mm each), RMSE 901 mm: the error spreads evenly and cannot be located from four corners. A fifth point at the exact centre gives residuals (−900, 600) mm at the two corners on the faulty diagonal and (600, −400) mm elsewhere, RMSE 883 mm, and its leave-one-out residuals point at the faulty corner. `similarity` from (0, 0) and (5,000, 7,000) returns a = 4, b = 0.08 exactly. The inverse of the one-error affine maps grid (740,000, 4,200,000) to pixel (2,398.781, 5,047.800).

**Warp** (`terrain/sheet/lattice.ts`, `sample.ts`). Output tiles are 256-pixel Web Mercator tiles from `minZoom` to `maxZoom`. `maxZoom` is the smallest zoom whose pixel at the sheet's centre latitude is not coarser than the source ground pixel (z15 for 4.23 m at latitude 38: 3.76 m per pixel [C]); `minZoom = max(8, maxZoom − 7)`, as M1's imagery. For each tile a 17 x 17 lattice of pixel centres is mapped exactly: Web Mercator to WGS 84 (`det-math` `atan`, `exp`), datum shift, sheet grid projection, inverse model, giving source pixel positions; pixels between lattice nodes are interpolated bilinearly in double precision. The exact map is also evaluated at the tile centre and the four quarter points; if any differs from the interpolation by more than 0.125 source pixel (GDAL's default, IMPT-45) the tile uses a 33 x 33 lattice. Sampling is bilinear on premultiplied RGBA, nearest for palette images; outside the neatline polygon (default the image rectangle) alpha is 0. "White is transparent" (for overlays exported on a white page) sets alpha 0 where R, G, B are all at least 250, as a declared rule.

**Blocks and PDF rendering** (`terrain/sheet/block-plan.ts`, `import-host/pdf-source.ts`). The maximum zoom is cut into blocks of 8 x 8 tiles (2,048 x 2,048 output pixels) in Hilbert order of the blocks. For each block the planner maps the block outline to the source and takes the bounding rectangle plus 2 pixels. `PdfSheetSource.renderWindow` renders exactly that rectangle at the chosen resolution with pdf.js into an `OffscreenCanvas` (`willReadFrequently: true`) by a viewport transform that shifts the page, with the chosen layers off. Raster sources return the rectangle from the decoded bitmap (PNG, JPEG) or read the TIFF strips or tiles that cover it. No full-page raster exists at any time.

**Pyramid and encoding** (`terrain/sheet/pyramid.ts`). Each block's 64 tiles at `maxZoom` are reduced 2 x 2 (box filter on premultiplied RGBA, rounding half up) to 16, 4 and 1 tiles; parents that straddle blocks wait in a map keyed by tile id until their four children exist (at most a few hundred tiles, about 64 MB at worst [A: 256 KB each]). Tiles that are fully transparent are not stored. Encoding: PNG with alpha (our encoder of section 4.9, behind `DeflatePort`) for overlays and vector exports; JPEG at quality 85 through `OffscreenCanvas.convertToBlob` for scans used as basemaps (no alpha; transparent pixels become white). Main writes payloads in arrival order to a temporary data file; at commit `pmtiles-assemble.ts` copies them in ascending tile id into the final archive with the shared `domain/pmtiles` header and directory code (clustered archive, identical payloads stored once, as section 4.9).

---

## 5. Performance design

### 5.1 Budgets added to `budgets.json`

| Id | Stat and unit | Budget | Gate | Basis |
|---|---|---|---|---|
| `map.pan-zoom.base-layers` | p95, ms | 16.7 | ref-machine | Build plan gate; 1,000 / 60 |
| `map.pan-zoom.base-layers` | p99, ms | 33.3 | ref-machine | Two frames (`03-performance.md`) |
| `pack.open.first-full-frame` | p50 of 5, ms | 2,000 | ref-machine | Build plan gate |
| `measure.drag.input-latency` | p95, ms | 50 | ref-machine | `03-performance.md`: pointer to visible response |
| `map.r1000.path-a.frame`, `map.r1000.path-b.frame` | p95 and p99, ms, at 1, 10 and 60 ticks per second | none (recorded) | ref-machine | Build plan: recorded, not gated; decided at M3 (PA-7) |
| `map.r1000.path-a.update-turnaround` | p95, ms | none (recorded) | ref-machine | PERF-REN-01 |
| `geo.tm.forward`, `geo.mgrs.format`, `geo.geodesic.inverse` | p50, ns | 1,500; 3,000; 5,000 | ci-ratio | Estimates from section 4 |
| `geo.mgrs-grid.view-8x5km-100m` | p50, ms | 3 | ci-ratio | Estimate, section 4.8 |
| `pack.open.header-reads` | count | 3 on the fixture pack | counter, eq | One 16,384-byte read per archive before the first tile [U: the constant is confirmed at T13 and then frozen] |
| `map.idle.frames-in-5s` | frames | 0 | counter, eq | PERF-REN-12 |
| `map.r1000.path-b.draws-per-frame` | calls | 1 | counter, eq | PERF-REN-02 |
| `map.r1000.path-b.upload-bytes-per-tick` | bytes | 24,000 | counter, eq | 1,000 x 24 |
| `mgrs-grid.fixture-view.vertices` | vertices | frozen at first run | counter, eq | Exact output size of section 4.8 |
| `pack.fixture.tiles` | tiles per layer | frozen at first build | counter, eq | Exact output of the builder |

M0's `app.cold-start.first-map-frame` and `app.bundle.entry-chunk` stay in force: MapLibre, `pmtiles` and the style live in the map chunk, and the perf scenarios in a chunk nothing imports.

### 5.2 Arithmetic

**Pack open to first full frame, 2,000 ms.** All terms [E], measured by task T22: manifest read, parse and file checks 10 ms; mount and four file handles 5 ms; style build and `setStyle` 30 ms; three header reads at about 3 ms each, 10 ms; leaf directories 15 ms; 36 tiles in a 1,440 by 900 view (12 per source at 512 pixels, three sources) at 2 ms per ranged read, mostly in parallel, 40 ms; vector parse and layout in the one worker, 24 tiles at 10 to 25 ms, 240 to 600 ms; 12 elevation tiles decoded and prepared for hillshade at 10 ms, 120 ms; about 200 glyphs drawn locally at 0.3 ms, 60 ms; first upload and draw 50 ms. Sum 580 to 940 ms, a margin of two or more. A cold disk adds seek time that the probe's `rangedRead` figures bound.

**Pan and zoom frame, 16.7 ms.** MapLibre's draw of about 26 style layers 5 to 8 ms; tile uploads 1 to 3 ms in frames where tiles arrive; our frame bus under 0.1 ms (one unproject, one MGRS format at about 2 microseconds, one text write); the rest is the compositor's. The costs we control, and how:

| Cost | Control |
|---|---|
| Fill | Device pixel ratio capped at 2 (PERF-REN-12) |
| Label placement | Few label layers; `fadeDuration` 0; place labels from one layer with data-driven size |
| Style weight | One layer per feature class with data-driven expressions (PERF-FLY-06): 26 layers, not one per road type |
| Hillshade | One pass; elevation `maxzoom` matched to the data, so no tile is finer than its source |
| Work in handlers | Pointer and `move` handlers record and return; work runs once per frame (PERF-UI-07). The MGRS grid is rebuilt on `moveend` only |
| Idle | No animation loop: zero frames when nothing changes (PERF-REN-12), a counter gate |

### 5.3 Patterns applied

| Pattern | Use at M1 |
|---|---|
| PERF-REN-01, -02 | Both paths built and measured (section 4.12) |
| PERF-REN-12 | Repaint on change only; pixel ratio cap |
| PERF-FLY-06, -08 | Style fragments and formatters as shared constants; MapLibre's local glyph cache; one font stack so one glyph atlas |
| PERF-IO-04 | Open handles, positional reads, `no-store` |
| PERF-UI-01, -03, -07 | Tier 2 state for readouts and the rubber band; one frame bus; handlers record only |
| PERF-UI-06 | `contain: strict` on the map container and fixed panels |
| PERF-MSR-03, -04, -06 | Counter gates; frame ring; GPU timer queries around Path B where the driver offers them |
| PERF-BLD-01 | Map chunk and perf-scenario chunk kept out of the entry chunk |

### 5.4 Memory

| Consumer | Arithmetic | Size |
|---|---|---|
| Elevation tiles | (12 visible + 32 cached) x (1 MB texture + 1 MB prepared hillshade) | 88 MB |
| Vector tiles, two sources | 2 x (12 + 48) x 0.5 MB of buffers [E] | 60 MB |
| Imagery, if present | (48 + 96) x 0.26 MB | 38 MB |
| Glyph atlas, overlays, directory caches | | under 10 MB |
| Point layer in the benchmark | 24 KB buffer and a 64 x 64 x 4 atlas | negligible |
| **Total** | | **about 200 MB** |

This sits inside the 0.4 GB that the 8 GB table gives to MapLibre tiles and textures (shared decisions 3.5). The per-source tile cache sizes are set explicitly so the figure does not grow with window size. Main holds four file handles and no tile bytes.

### 5.5 What is measured and how

- **Frames.** `frame-probe.ts` writes the interval between consecutive MapLibre `render` events into M0's frame ring; a gap above 100 ms ends a motion segment and is not a frame (PERF-MSR-04).
- **Scripted camera path `M1-pan-zoom`**, 30 s on the sample pack, a pure function of elapsed time so every machine draws the same views: 10 s pan east at 400 pixels per second at zoom 14; 10 s zoom 12 to 16 and back; 5 s rotate 90 degrees at pitch 45; 5 s pan at zoom 16. All base layers and the MGRS grid are on.
- **Input-driven runs.** Playwright drags by mouse and by touch; a `PerformanceObserver` for `event` entries gives input latency (PERF-UI-07).
- **Pack open.** From the `packs:open` call to the first `idle`, five launches, cold and warm reported separately.
- **Attribution on a miss.** A Chromium trace through `contentTracing`, split into script, MapLibre and GPU (build plan profiling method).
- **Where.** Counter gates on CI runners on both systems in every pull request; `ref-machine` gates on the reference machine at the milestone exit; `ci-ratio` gates as M0 defines.

### 5.6 Addition A1: maps from CorelDRAW, LibreOffice Draw and other drawings

**Budgets added** (`since: "M1"`; all [E] until task T38 measures them).

| Id | Stat and unit | Budget | Gate | Basis |
|---|---|---|---|---|
| `sheet.import.a0-pdf-300dpi` | p50 of 3, s | 180 | ref-machine | The A0 benchmark sheet below, from "Build" to the sheet on the map |
| `sheet.import.png-64mpx` | p50 of 3, s | 60 | ref-machine | The largest in-app PNG |
| `sheet.georef.fit-200-points` | p50, ms | 2 | ci-ratio | QR of 400 x 12 |
| `sheet.georef.preview-update` | p95, ms | 50 | ref-machine | From a point change to the preview overlay repainted |
| `map.pan-zoom.base-layers` during an import | p95, ms | 16.7 | ref-machine | The M1 gate must hold while the import window works |
| `sheet.import.peak-private-bytes` | MiB | 1,024 | ref-machine, max | Import window process; the watchdog kills at 1,536 |
| `sheet.import.requests-outside-bundle` | count | 0 | counter, eq | Session blocking (section 11) |
| `sheet.fixture.tiles` | tiles | frozen at first build | counter, eq | Exact output for the fixture sheet |

**Arithmetic for the A0 benchmark** (a dense vector sheet at 1:50,000, 841 x 1,189 mm, rendered at 300 dpi). Source 9,933 x 14,043 pixels, 4.2333 m on the ground each, 42.0 x 59.4 km; `maxZoom` 15 at latitude 38 (3.765 m per pixel), so the output at z15 is about 11,170 x 15,792 pixels, 176.4 million, 2,691 tiles, and about 3,590 tiles with the lower zooms [C]. Time [E]: 48 blocks; pdf.js renders each 2,048-pixel window in 0.5 to 2 s, 24 to 96 s on one renderer worker; warping 176 million pixels at about 15 ns each, 2.6 s, split over the warp workers; PNG encoding of about 940 MB of raw tiles at 50 to 100 MB/s, 10 to 19 s; main's writes and the clustering copy of 100 to 400 MB, 2 to 4 s. Sum 40 to 125 s against 180 s. Rendering dominates, so a slow sheet is a pdf.js cost, and the progress bar shows blocks done.

**Memory** [A unless marked]. Import window: pdf.js document and caches 50 to 300 MB [E] for a dense map PDF; two render windows 2 x 16 MiB; the preview 16 MiB; per warp worker a source window and an output block, 32 MiB; waiting parent tiles up to 64 MiB; total about 200 to 500 MB, within the 1,024 MiB budget, and released when the window closes. Decoded PNG or JPEG inputs are limited to 64 million pixels (256 MiB) [E] and larger ones are decoded at a reduced size or must be tiled TIFF (IMPT-31). Map window: each visible sheet is one more raster source, (12 visible + 48 cached) x 256 KB of textures, about 15 MB [A]; at most four sheets are visible at once (a setting cap), so 60 MB, inside the 0.4 GB MapLibre line of shared decisions 3.5 together with section 5.4's 200 MB.

**Threads.** The import window runs pdf.js's worker (busy only while parsing), its renderer worker, and one warp worker on 4 cores or two on 6. The map window keeps its main thread and MapLibre's worker. The gate row above checks the claim.

**Measured how.** `pnpm bench m1-sheets` (renderer, Playwright): imports the committed A0 benchmark PDF (a synthetic dense sheet written by `tools/src/sheet/synth-pdf.ts`, several megabytes [E]) and the 64-megapixel PNG, three times each, and plays `M1-pan-zoom` during the first import. Peak memory comes from `process.getProcessMemoryInfo` of the import window, sampled every 500 ms by main.

---

## 6. Design patterns used

| Pattern | Where | Why | Deliberately not used |
|---|---|---|---|
| Flyweight (STD-PAT-01) | (a) **Styles**: paint and layout fragments are frozen module constants shared by every style build; one layer per class reads `class` through expressions (PERF-FLY-06). (b) **Glyphs**: MapLibre's glyph cache holds one signed-distance glyph per font stack and code point for all labels, grid labels included, because the style uses one font stack (PERF-FLY-08). (c) **Tile metadata**: one decoded PMTiles header and directory per archive, shared by every tile request; one frozen manifest object shared by the store, the adapter and the panels. (d) **Projections**: one frozen `TmProjection` per central meridian; the MGRS letter tables. (e) **Formatters**: one `Intl.NumberFormat` per locale and option set. (f) **In the file**: identical tiles stored once and addressed by run length | Each removes per-use allocation or duplication named in section 5 | Measurements and rings (a handful, mutable). The instance buffer (per-entity changing state is the extrinsic part and stays in a typed array). MapLibre's own tile objects (not ours to share) |
| Ports and adapters (STD-PAT-06) | Section 2.4 | Same code in app, Node and tests; MapLibre behind one door | A port per tile or per pointer event: ports stay coarse |
| State (STD-PAT-04) | Gesture recognizer; measure tool machine; pack store status | Explicit states make touch and mouse flows testable by model | Layer visibility (two-state flags) |
| Strategy (STD-PAT-03) | `PointPath` with two implementations | The PA-7 decision | Bearing reference: a three-way `switch`, never varying per call site |
| Builder (STD-PAT-14) | `buildStyle(manifest, options)`; `aPackManifest()` in tests | Style assembly from parts | Production manifests: literals checked by the schema |
| Factory and registry (STD-PAT-07) | The builder's explicit step list; the layer group table | Fixed order, no registration by import | |
| Repository (STD-PAT-11) | `PackCatalogue` | Hides SQL and IPC | |
| Observer (STD-PAT-05) | Store subscriptions; `onViewSettled`, `onGesture`; `catalogue:changed` | Loose coupling of slices; every subscribe returns an unsubscribe | Per-frame data: the frame bus calls a fixed list in a fixed order |
| Facade (STD-PAT-10) | `MapAdapter`; `pnpm tools pack` | Small public surface | |
| Dirty flag (STD-PAT-19) | MGRS grid rebuild; repaint on change | Work only when inputs change | |
| Command (STD-PAT-02) | Not at M1 | | Measurements are session view state, not document edits; undo arrives with the document at M3 |
| Object pool (STD-PAT-09) | The two scratch arrays of the frame bus; the grid line buffers, grown and reused | No allocation per frame | Grid rebuilds and measurement commits (rare; the collector handles them) |
| Structure of arrays (STD-PAT-16) | Grid line output (coordinates, line starts) | Transfer-friendly, no object per vertex | The instance buffer is interleaved, because the GPU reads one instance at a time |

**Addition A1: maps from CorelDRAW, LibreOffice Draw and other drawings.**

| Pattern | Where | Why | Deliberately not used |
|---|---|---|---|
| Strategy (STD-PAT-03) | `SheetSource` (`pdf`, `image`, `tiff`; M4 adds `svg`, `tile-set`); `TransformModel` (four models, one interface: `fit`, `apply`, `invert`, `minPoints`) | One import flow and one warp for every input and model | A class per sheet grid: grids are a closed data table in `crs.ts` |
| Ports and adapters (STD-PAT-06) | `SheetStorePort`, `DeflatePort`; the import window behind one message protocol | Same pipeline in the app and in `tools`; the window is replaceable by a worker if spike A1-S1 allows | |
| State (STD-PAT-04) | Import wizard (`picking`, `opening`, `describing`, `georeferencing`, `building`, `done`, `failed`); point placement (`idle`, `onImage`, `onMap`, `typing`) | Mouse, touch and keyboard differ only in events | |
| Flyweight (STD-PAT-01) | One frozen definition per sheet grid and ellipsoid with its Krüger literals; one parsed PDF document and operator list per import, shared by every window render; identical tiles stored once (section 4.9) | No per-tile or per-point re-creation | Control points (few, mutable) |
| Builder (STD-PAT-14) | `aMapSheet()` in tests; the sheet record assembled by main from the draft and the build report | | Production records: schema-checked literals |
| Dirty flag (STD-PAT-19) | The fit and the preview overlay recompute only when a point, the model or the grid changed | Preview budget of section 5.6 | |
| Command (STD-PAT-02) | Not at M1 | | Sheets are files beside a pack, not document edits; M4's scenario overlays are commands |

---

## 7. Interfaces

### 7.1 `@miltiadis/domain` (geo)

```ts
export type Bam32           = Brand<number, 'Bam32'>;            // u32 binary angle, 2^32 per turn, clockwise from north
export type GridBearing     = Brand<number, 'GridBearing'>;      // Bam32 from grid north of the start point's true zone
export type TrueBearing     = Brand<number, 'TrueBearing'>;
export type MagneticBearing = Brand<number, 'MagneticBearing'>;
export type GridConvergence = Brand<number, 'GridConvergence'>;  // signed Bam32 (int32); true = grid + convergence
export type Declination     = Brand<number, 'Declination'>;      // signed Bam32 (int32); magnetic = true - declination
export type UtmZone         = Brand<number, 'UtmZone'>;          // 1..60

export interface Geodetic { readonly latDeg: number; readonly lonDeg: number }      // WGS 84
export interface UtmPoint { readonly zone: UtmZone; readonly south: boolean; readonly eastingM: number; readonly northingM: number }
export interface PackFrame { readonly utmZone: UtmZone; readonly hemisphere: 'N' | 'S';
  readonly originEastingM: number; readonly originNorthingM: number; readonly widthM: number; readonly heightM: number }
export type GeoError = { readonly code: 'geo.range' | 'geo.out-of-zone' | 'geo.no-convergence' | 'mgrs.polar' };
export const GeoStatus = { Ok: 0, Range: 1, OutOfZone: 2 } as const;               // hot-path outcome, no allocation (STD-TS-08)
export type GeoStatus = (typeof GeoStatus)[keyof typeof GeoStatus];

// Hot paths: results go into the caller's array. out = [eastingM, northingM, convergenceRad, scale].
export function tmForward(lon0Deg: number, south: boolean, latDeg: number, lonDeg: number, out: Float64Array): GeoStatus;
export function tmInverse(lon0Deg: number, south: boolean, eastingM: number, northingM: number, out: Float64Array): GeoStatus;
export function gridMmFromGeodetic(f: PackFrame, latDeg: number, lonDeg: number, out: Int32Array): GeoStatus;
export function geodeticFromGridMm(f: PackFrame, xMm: number, yMm: number, out: Float64Array): GeoStatus;

export function utmZoneOf(p: Geodetic): Result<UtmZone, GeoError>;
export function utmFromGeodetic(p: Geodetic, zone?: UtmZone): Result<UtmPoint, GeoError>;   // default: the true zone
export function geodeticFromUtm(u: UtmPoint): Result<Geodetic, GeoError>;

export interface MgrsRef { readonly zone: UtmZone; readonly band: string; readonly square: string;
  readonly easting: number; readonly northing: number; readonly digits: 0 | 1 | 2 | 3 | 4 | 5 }
export interface MgrsCell { readonly ref: MgrsRef; readonly southWest: Geodetic; readonly sizeM: number }
export type MgrsParseError = { readonly code: 'mgrs.syntax' | 'mgrs.zone' | 'mgrs.band' | 'mgrs.letters' | 'mgrs.digits' | 'mgrs.polar' };
export function mgrsFromGeodetic(p: Geodetic, digits: MgrsRef['digits']): Result<MgrsRef, GeoError>;
export function mgrsToText(ref: MgrsRef, spaced: boolean): string;                 // '34SGH3951106160' or '34S GH 39511 06160'
export function parseMgrs(text: string): Result<MgrsCell, MgrsParseError>;

export function geodesicInverse(a: Geodetic, b: Geodetic): Result<{ distanceM: number; initial: TrueBearing; final: TrueBearing }, GeoError>;
export function geodesicDirect(a: Geodetic, bearing: TrueBearing, distanceM: number): Result<Geodetic, GeoError>;
export function gridBearing(a: Geodetic, b: Geodetic): Result<GridBearing, GeoError>;
export function gridConvergenceAt(p: Geodetic, zone?: UtmZone): Result<GridConvergence, GeoError>;
export function polygonArea(ring: readonly Geodetic[]): Result<{ areaM2: number; perimeterM: number; selfIntersecting: boolean }, GeoError>;
export function wmmDeclination(p: Geodetic, heightM: number, decimalYear: number):
  { readonly declination: Declination; readonly annualChange: Declination; readonly outsideValidity: boolean };

export function trueFromGrid(b: GridBearing, c: GridConvergence): TrueBearing;
export function gridFromTrue(b: TrueBearing, c: GridConvergence): GridBearing;
export function magneticFromTrue(b: TrueBearing, d: Declination): MagneticBearing;
export function trueFromMagnetic(b: MagneticBearing, d: Declination): TrueBearing;
export function bearingToWholeDegrees(b: GridBearing | TrueBearing | MagneticBearing): number;   // 0..359, nearest
export function bearingToMils(b: GridBearing | TrueBearing | MagneticBearing): number;           // 0..6399, nearest

export interface MgrsGridBuffers { coords: Float64Array; lineStart: Uint32Array; labels: MgrsGridLabel[] }
export function mgrsGridLines(view: { west: number; south: number; east: number; north: number }, zoom: number,
  out: MgrsGridBuffers): { readonly lines: number; readonly vertices: number; readonly levelM: number };

export function parsePackManifest(bytes: Uint8Array): Result<PackManifest, DataError>;
export function packFrameOf(m: PackManifest): PackFrame;

export interface PackCatalogue {
  list(q: { sort: 'recent' | 'name'; after?: PackCursor; limit: number }): Promise<Result<{ rows: readonly PackSummary[]; next: PackCursor | null }, CatalogueError>>;
  get(item: ItemId): Promise<Result<PackDetail, CatalogueError>>;
  intersecting(extent: ExtentE7): Promise<Result<readonly PackSummary[], CatalogueError>>;
}
```

Sub-path `@miltiadis/domain/det-math` exports `sin`, `cos`, `tan`, `sinCos`, `atan`, `atan2`, `exp`, `expm1`, `log`, `log1p`, `sinh`, `cosh`, `asinh`, `atanh` beside M0's exact members. `PackSummary` holds the columns of section 3.7 that the list shows (item id, uid, name, content hash, zone, finest cell, datum, licence, bytes, extent, status, modified time); `PackDetail` adds layers and sources.

### 7.2 Map adapter (extends M0 section 7.8)

```ts
export type LayerGroupId = 'imagery' | 'landcover' | 'water' | 'hillshade' | 'contours' | 'roads' | 'buildings'
                         | 'labels' | 'mgrs-grid' | 'measure' | 'range-rings';
export interface ViewState { readonly west: number; readonly south: number; readonly east: number; readonly north: number;
  readonly zoom: number; readonly bearingDeg: number; readonly pitchDeg: number; readonly metresPerPixel: number }

export interface MapAdapter {                       // M0's members stay as they are
  /** Builds the style for a mounted pack, or clears it. Resolves on the first `idle` after the change. */
  setBasePack(pack: { mountId: string; manifest: PackManifest; labelLocale: 'en' | 'el' } | null): Promise<void>;
  setGroupVisible(group: LayerGroupId, visible: boolean): void;
  readonly camera: MapCamera;
  readonly pointer: MapPointer;
  readonly live: LiveOverlay;
  createGeoJsonOverlay(id: string, group: LayerGroupId, layers: readonly OverlayLayerSpec[]): GeoJsonOverlay;
  addPointPath(kind: 'geojson' | 'instanced', opts: PointPathOptions): PointPath;
  onViewSettled(listener: (view: ViewState) => void): () => void;     // MapLibre `moveend`
  onIdle(listener: () => void): () => void;
}
export interface MapCamera {
  zoomBy(delta: number): void; rotateBy(deg: number): void; resetNorth(): void; setPitch(deg: number): void;
  flyTo(p: Geodetic, zoom?: number): void; fitFrame(): void; jumpTo(pose: CameraPose): void;   // jumpTo: benchmarks
  view(): ViewState;
  project(lonDeg: number, latDeg: number, out: Float64Array): void;      // CSS pixels
  unproject(xPx: number, yPx: number, out: Float64Array): void;          // [lonDeg, latDeg]
}
export interface MapPointer {
  onGesture(listener: (g: MapGesture) => void): () => void;   // recognizer output plus lon, lat and pointer type
  latest(out: Float64Array): boolean;                         // latest pointer position; false when off the map
  setMode(mode: 'navigate' | 'draw'): void;                   // draw: a one-pointer drag draws; two-finger pan and zoom stay
}
export interface LiveOverlay { draw(paint: (ctx: CanvasRenderingContext2D, camera: MapCamera) => void): void; clear(): void }
export interface GeoJsonOverlay { setData(data: GeoJSON.FeatureCollection): void; remove(): void }
export interface PointPath {
  publish(tick: { readonly buffer: ArrayBuffer; readonly count: number; readonly tickId: number }): Promise<void>;
  setAlpha(alpha: number): void;                               // 0..1 between the two published ticks; Path A ignores it
  counters(): { readonly draws: number; readonly uploads: number; readonly uploadBytes: number; readonly droppedTicks: number };
  remove(): void;
}
```

### 7.3 Tile source

```ts
// shared/map-adapter/pmtiles/app-range-source.ts
import type { RangeResponse, Source } from 'pmtiles';
export class AppRangeSource implements Source {
  constructor(url: string, counters: Uint32Array);            // url: app://bundle/~pack/<mountId>/<file>
  getKey(): string;                                           // '<mountId>/<file>': the key inside pmtiles:// URLs
  getBytes(offset: number, length: number, signal?: AbortSignal): Promise<RangeResponse>;   // throws DataError unless status is 206
}
// shared/map-adapter/pmtiles/protocol.ts
export function registerPackProtocol(): { add(mountId: string, file: string): string /* source URL */; removeMount(mountId: string): void };
```

### 7.4 IPC contract

| Channel | Request | Response |
|---|---|---|
| `library:listRoots` | `{}` | `{ roots: LibraryRoot[] }` (id, kind, label, status; no absolute path) |
| `library:addRoot` | `{}`; main shows the folder dialog | `{ root: LibraryRoot }` or `user.cancelled` |
| `library:removeRoot` | `{ rootId }` | `{}` |
| `library:rescan` | `{}` | `{ scanned, indexed, problems }` |
| `library:listProblems` | `{ after?, limit <= 200 }` | `{ rows: { rootId, relPath, code }[], next }` |
| `packs:list` | `{ sort: 'recent' \| 'name', after?, limit: 1..200 }` | `{ rows: PackSummary[], next }` |
| `packs:get` | `{ item: ItemId }` | `PackDetail` |
| `packs:recent` | `{ limit: 1..20 }` | `{ rows: PackSummary[] }` |
| `packs:open` | `{ item: ItemId }` | `{ mountId, manifest: PackManifest }` |
| `packs:openFolder` | `{}`; main shows the dialog and adds an `external` root | `{ item, mountId, manifest }` or `user.cancelled` |
| `packs:close` | `{ mountId }` | `{}` |
| `clipboard:writeText` | `{ text: string, at most 200 characters }` | `{}` |

One event is added: `catalogue:changed { kinds: ItemKind[] }`, coalesced per write transaction (DB-16). Failures of `packs:open` are data with codes `pack.missing`, `pack.invalid`, `pack.newer-schema`, `pack.file-missing`, `pack.size-mismatch`, `pack.not-pmtiles`. No channel takes a path; sort order is an enum mapped to a fixed clause in main. The bridge gains `library`, `packs` and `clipboard` groups with one function per channel, and the API report shows the growth (STD-SEC-07).

Database thread operations added to `DbRequest`: `library.roots`, `library.add`, `library.remove`, `library.scan`, `packs.list`, `packs.get`, `packs.recent`, `recent.touch`. Worker messages and Wasm exports: none at M1.

### 7.5 Commands

| Command | Does | Exit codes |
|---|---|---|
| `pnpm tools pack build --config <file> --out <folder> [--work <dir>] [--keep-work] [--gdal-bin <dir>]` | Section 4.9; refuses to write into a folder that holds a manifest | 0 built; 1 step failed; 2 bad configuration |
| `pnpm tools pack verify <pack>` | Re-reads every tile, recomputes all hashes, checks the manifest's cross-field rules | 0; 1 mismatch |
| `pnpm tools pack info <pack>` | Prints the manifest summary and data card | 0 |
| `pnpm tools pack synth-inputs --seed <n> --out <dir>` | Writes the synthetic GeoTIFF and GeoPackage the fixture pack is built from | 0 |
| `pnpm tools geo:gen-wmm <WMM.COF>` | Regenerates the coefficient table | 0; 1 unexpected file |
| `pnpm bench geo`, `pnpm bench m1` | Node cases; renderer cases through Playwright | As M0 |

### 7.6 Addition A1: maps from CorelDRAW, LibreOffice Draw and other drawings

**`@miltiadis/domain`** (sub-paths `@miltiadis/domain/georef` and `@miltiadis/domain/pmtiles`):

```ts
export type SheetGridId = 'wgs84-geo' | 'wgs84-utm' | 'ed50-utm' | 'ggrs87-tm87' | 'pack-frame';
export interface SheetGrid { readonly id: SheetGridId; readonly utmZone: UtmZone | null; readonly accuracyMm: number }  // accuracy of the datum transformation
export type ModelId = 'similarity' | 'affine' | 'projective' | 'poly2';
export interface ControlPoint { readonly id: number; readonly px: readonly [number, number]; readonly grid: readonly [number, number]; readonly enabled: boolean }
export interface FitResult {
  readonly model: ModelId; readonly coefficients: Float64Array;            // forward, pixel to grid
  readonly inverse: Float64Array;                                          // grid to pixel
  readonly residualsMm: Int32Array; readonly residualsPx: Float64Array;    // 2 per point, in id order
  readonly leaveOneOutMm: Int32Array | null;                               // affine and above
  readonly rmseMm: number; readonly worstPointId: number;
}
export type GeorefError = { readonly code: 'georef.too-few-points' | 'georef.degenerate' | 'georef.inverse-poor'; readonly pointIds: readonly number[] };
export function fitTransform(model: ModelId, points: readonly ControlPoint[]): Result<FitResult, GeorefError>;
export function applyForward(fit: FitResult, px: number, py: number, out: Float64Array): void;   // out = [gridX, gridY]
export function applyInverse(fit: FitResult, gx: number, gy: number, out: Float64Array): void;   // out = [px, py]
export function gridFromGeodetic(grid: SheetGrid, latDeg: number, lonDeg: number, out: Float64Array): GeoStatus;
export function geodeticFromGrid(grid: SheetGrid, x: number, y: number, out: Float64Array): GeoStatus;
export function parseCoordinateText(text: string, grid: SheetGrid): Result<{ grid: readonly [number, number]; uncertaintyM: number }, CoordError>;
export function groundPixelM(scaleDenominator: number, dpi: number): number;                  // 0.0254 / dpi x denominator
export function readWorldFile(text: string): Result<FitResult, DataError>;  export function writeWorldFile(fit: FitResult): string;
export function readQgisPoints(text: string): Result<{ points: ControlPoint[]; crsText: string }, DataError>;
export function writeQgisPoints(points: readonly ControlPoint[], grid: SheetGrid): string;
export function gdalCommands(sheet: MapSheet): { translate: string; warp: string };            // shown in the dialog, copied by the person
export function parseMapSheet(bytes: Uint8Array): Result<MapSheet, DataError>;
// @miltiadis/domain/pmtiles: header and directory encoding moved from tools (section 2.6)
export function encodeDirectory(entries: readonly PmEntry[]): Uint8Array;  export function encodeHeader(h: PmHeader): Uint8Array;
```

**`@miltiadis/terrain/sheet`**: `planBlocks(fit, grid, source, maxZoom): readonly SheetBlock[]`; `warpBlock(block, sourceRgba, srcRect, fit, grid, out: Uint8ClampedArray): void` (DETERMINISM: lattice and sampling as section 4.13); `reduce2x2(children, out)`.

**IPC channels** (`ipc-contract/sheets.ts`, Zod on both sides, sender checked; no channel takes a path).

| Channel | Request | Response |
|---|---|---|
| `sheets:pick` | `{}`; main shows the dialog | `{ token, baseName, bytes, format: 'pdf' \| 'png' \| 'jpeg' \| 'tiff' }` or `user.cancelled`; errors `sheet.too-large`, `sheet.not-recognised`, `sheet.native-format` (a `.cdr` or `.odg` before M4: the message links the export guide) |
| `sheets:open-source` | `{ token, page?, dpi?, layersOff? }` | `{ sessionId, pages, pageSizePt, layers, refWidthPx, refHeightPx, geo: 'none' \| 'world-file' \| 'geotiff' \| 'geopdf-detected' }`, plus a `MessagePort` for preview pixels |
| `sheets:build` | `{ sessionId, pack: ItemId, draft: MapSheetDraft }` | `{ sheetId }` when committed |
| `sheets:cancel` | `{ sessionId }` | `{}` |
| `sheets:list` | `{ pack: ItemId }` | `{ rows: MapSheetSummary[] }` |
| `sheets:get` | `{ pack, sheetId }` | `MapSheet` (for "Edit georeference") |
| `sheets:remove` | `{ pack, sheetId }` | `{}` |
| `sheets:export-points` | `{ pack, sheetId, format: 'qgis-points' \| 'world-file' }`; main shows the save dialog | `{}` |
| `sheets:progress` (event) | | `{ sessionId, blocksDone, blocksTotal }` |
| `sheets:changed` (event) | | `{ pack }` |

**Import window protocol** (one `MessagePort` to main, one to the map window; every message parsed with Zod at the receiving end, because the window holds untrusted content): `open`, `opened`, `preview { rgba (transferred), width, height }`, `detail { rect, rgba }`, `build { fit, grid, zooms, encoding, neatline, whiteTransparent }`, `tile { tileId, bytes (transferred), encoding }`, `built { tileCount, contentHash, extentE7 }`, `failed { code }`. The window never receives a path, an item id or settings.

**Map adapter.** `LayerGroupId` gains `'sheets'`; `setSheets(list: readonly { mountId: string; file: string; role: 'overlay' | 'basemap'; opacity: number; order: number; visible: boolean }[]): void` (one raster source and layer per sheet, below graphics and units; `basemap` hides the vector basemap groups); `setSheetPreview(image: ImageBitmap | null, corners: readonly [Geodetic, Geodetic, Geodetic, Geodetic]): void` (a MapLibre image source used only while georeferencing).

**Commands.**

| Command | Does | Exit codes |
|---|---|---|
| `pnpm tools sheet import --pack <pack> --input <file> [--page n] [--dpi n] [--points <file.points>] [--world-file <f>] --grid <id> [--zone n] --model <id> [--encoding png\|jpeg] [--role overlay\|basemap] [--gdal-bin <dir>]` | Same pipeline as the app; GDAL rasterises GeoPDF and rasters above the in-app limits | 0; 1 failed; 2 bad arguments |
| `pnpm tools sheet info <pack> [<sheetId>]`, `sheet verify <pack>` | Prints the record and residuals; re-reads every tile and recomputes the hashes | 0; 1 mismatch |
| `pnpm tools sheet synth --seed <n> --out <dir>` | Writes the fixture sheet PDF and PNG with known control points | 0 |

---

## 8. User interface

**Screens** (build plan): the Map workspace without the profile and sight-line tools, and the pack-open step of "Import terrain data". Layout follows the approved Map workspace mock-up.

| Region | Slice | Content at M1 |
|---|---|---|
| Left panel, 272 px | `widgets/layers-panel` with `features/toggle-layers` | "Base terrain": hillshade, contours, land cover, roads and tracks, water, buildings, labels, MGRS grid, each a 44-pixel row with a switch and a one-line detail ("5 m, index 25 m"). "Imagery" when the pack has it. "Overlays": measurements, range rings. "Terrain pack": name, attribution, vertical datum, an "Open…" button. The mock-up's "Analysis" and "Elevation source" sections arrive at M2 |
| Tool rail | `widgets/map-canvas` hosting `features/measure` | Select (V), Distance (D), Bearing (B), Area (A), Range rings (R). The three later tools are not shown as disabled icons; they appear when they exist |
| Map controls | `widgets/map-canvas` | Zoom in, zoom out, reset north, tilt (0, 45, 60 degrees in turn), scale bar |
| Readout chip | `features/measure` | Beside the live segment, as the mock-up: "570 m · 088° grid" and "1564 mils"; the grid distance is added when it differs by 0.5 m or more. The height difference of the mock-up arrives at M2 |
| Measurement list | `features/measure` in the left panel | Every committed measurement and ring as text, with a remove button: the non-map route to each map fact (STD-A11Y-01) |
| Status bar | `widgets/status-bar` | MGRS under the pointer ("34T FL 48213 73562" style, digits by setting); elevation and slope as dashes until M2; scale as "1:12 500"; the bearing reference in use; "Offline · no network"; "Fictional terrain" when the manifest says so; the pack's source line |
| Open pack | `features/open-pack`, `entities/terrain-pack` | A dialog: recent packs, then all catalogued packs as cards (name, extent, finest cell, datum, licence, size, status), "Add library folder…", "Open folder…", and a list of files the indexer could not read. Shown at start when no pack is open |
| Long-press menu | `shared/ui/context-menu`, composed in `widgets/map-canvas` | "Copy MGRS", "Measure from here", "Range rings here", "Centre here" |
| Go to | `widgets/status-bar` | Activating the MGRS readout opens a field; a valid reference moves the map there (keyboard route to a position) |

**State** (STD-REACT-03, -04). Zustand vanilla stores, one per slice: `packStore` (`none`, `opening`, `open`, `failed`; mount id; frozen manifest), `layerStore` (group visibility, persisted as `map.layers.visible`), `measureStore` (tool, committed measurements and rings, bearing reference, angle unit). Camera, pointer position, the rubber band and the readout text are tier 2: refs and direct writes from the frame bus (PERF-UI-01). The manifest is loaded once per open and passed by reference.

**Mouse, touch and keyboard.**

| Action | Mouse | Touch | Keyboard |
|---|---|---|---|
| Pan | Drag | One-finger drag | Arrows |
| Zoom | Wheel, double click, buttons | Pinch, double tap, buttons | `+`, `-` |
| Rotate | Right-button drag, compass button to reset | Two-finger twist | `Shift` + left or right arrow |
| Tilt | `Ctrl` + drag, tilt button | Two-finger vertical drag, tilt button | `Shift` + up or down arrow |
| Measure two points | Press, drag, release; or click, click | Drag; or tap, tap | Tool key, then `Enter` to drop a point at the centre cross-hair |
| Measure a path or an area | Click each point; double click or "Done" ends | Tap each point; double tap or "Done" ends | `Enter` per point; `Shift+Enter` ends; `Backspace` removes the last point |
| Range rings | Click the centre | Tap the centre | `Enter` at the cross-hair |
| Context menu | Right click | Long press, 500 ms | Context-menu key or `Shift+F10` |
| Cancel | `Esc` | "Cancel" chip beside the readout | `Esc` |

Every drag has a tap alternative and every multi-finger gesture a single-pointer one (STD-A11Y-03). In a drawing tool a one-pointer drag draws and two fingers still pan and zoom. Nothing appears on hover only; hover styles sit inside `@media (hover: hover)`. Every control is at least 44 by 44 CSS pixels through `--size-target-min`; draggable end points of a live measurement have a 44-pixel hit area around a smaller mark.

**Languages.** Namespaces added: `layers-panel`, `toggle-layers`, `measure`, `open-pack`, `terrain-pack`, `status-bar`, and new keys in `map-canvas` and `errors`. English is complete; Greek text of the interface arrives at M3 as the build plan says. Map labels follow `ui.locale` through the `labelLocale` option (`name_el`, else `name`, else `name_en`). MGRS references, bearings, mils and scale ratios are never localised; distances and areas use cached `Intl` formatters with the interface locale (STD-I18N-04). The bundled font covers Latin, Greek and Greek Extended and serves the interface and, through MapLibre's local-font mode (style without a `glyphs` URL), the map.

**Accessibility.** The tool rail is a `toolbar` with roving focus and `aria-pressed`; switches are native checkboxes with the `switch` role; the dialog traps and restores focus; the readout chip is `aria-live="polite"` and updates at most twice a second while a drag is live; committed results are announced once. The menu is a `menu` with arrow-key navigation. axe-core runs on the workspace, the open dialog and the open menu.

### 8.1 Addition A1: maps from CorelDRAW, LibreOffice Draw and other drawings

No approved mock-up covers this screen; the layout below follows the Map workspace's style and needs a mock-up before T35 starts (open question A1-6).

**Entry points.** "Import map sheet…" in the layers panel's new "Map sheets" section and in the "Import terrain data" screen; dropping a file on the window does the same (main still shows nothing the renderer named: a drop yields a token through the same pick path).

**Flow.**

1. **Choose.** The file dialog lists PDF, PNG, JPEG, TIFF, world-file companions and QGIS `.points`. A `.cdr` or `.odg` file is recognised and answered, before M4, with "Export this drawing as PDF or TIFF from CorelDRAW or LibreOffice Draw" and a link to the guide (IMPT-22).
2. **Page and resolution** (PDF). Page thumbnails; a layer list with switches when the PDF has layers; resolution in dpi with the resulting ground pixel shown once the scale is known ("1:50 000 at 300 dpi: 4.2 m per pixel"); "White is transparent" (on by default for PDFs, off for scans).
3. **Describe.** Title, source, licence, marking (shown on the sheet's row and in the status bar while it is visible), role (overlay or basemap).
4. **Georeference.** Skipped when a world file, GeoTIFF tags or `.points` file already give a fit; offered for review. Otherwise the split workspace: the sheet on the left (preview pixels, pan and zoom), the map on the right, a point table below. First question: "What grid is printed on this map?" (WGS 84 UTM or MGRS; ED50 UTM, usual on Greek military sheets; Greek Grid TM87 (ΕΓΣΑ87); latitude and longitude; "I don't know", which uses the pack's grid). Then points, corners, or scale and one point. The table shows per point the typed text, residual in metres and pixels, leave-one-out residual, an enable switch and a delete button; above it the model selector (models without enough points are disabled with the reason), RMSE, the datum accuracy, and the worst point. The map shows the live preview at 60 % opacity with a slider.
5. **Build.** Progress in blocks, "Cancel"; the map stays usable.
6. **Done.** The sheet appears in "Map sheets": a 44-pixel row with a visibility switch, opacity slider (0 to 100 % in steps of 5), "Move up" and "Move down" buttons, a "Use as basemap" switch, and a menu with "Edit georeference", "Export control points (QGIS)", "Export world file" (similarity and affine), "Show GDAL commands", "Remove".

**Placing a point.**

| Action | Mouse | Touch | Keyboard |
|---|---|---|---|
| Point on the sheet | Click | Long press (500 ms) opens a loupe at 4 x above the finger; lift to place | Arrow keys move a cross-hair on the sheet, `Enter` places |
| Fine adjustment | Drag the point; `Shift` + arrows nudge one source pixel | Drag inside the loupe; nudge buttons (44 px) beside the table row | Arrows nudge one source pixel |
| Its position | Type in the row's field, or click on the map | Type, or tap on the map (long press for the loupe) | Type; `Tab` to the field |
| Pan and zoom either side | Drag, wheel | One-finger drag, pinch | `Ctrl` + arrows, `+`, `-` |
| Undo the last point | `Ctrl+Z` within the workspace | "Undo point" button | `Ctrl+Z` |

Every action has a typed or button route (STD-A11Y-03); handles have 44-pixel hit areas; the residual of a newly placed point is announced once (`aria-live="polite"`).

**English and Greek.** New namespaces `import-map-sheet`, `georeference`, `map-sheet`. English is complete at M1. Greek product text arrives at M3 with the owner's glossary, as for the rest of M1; the proposed Greek terms go into the glossary now: map sheet "φύλλο χάρτη", import map sheet "Εισαγωγή φύλλου χάρτη", georeference "γεωαναφορά", control point "σημείο ελέγχου", residual "υπόλοιπο", root-mean-square error "μέσο τετραγωνικό σφάλμα", opacity "αδιαφάνεια", use as basemap "χρήση ως υπόβαθρο", "What grid is printed on this map?" "Ποιον κάναβο έχει τυπωμένο ο χάρτης;", white is transparent "το λευκό ως διαφανές". Coordinates, MGRS and residual numbers are never localised; decimal commas are accepted on input in both languages.

**State.** `sheetListStore` (per open pack: records and display state, persisted as `map.sheets.display`); `importStore` (the wizard machine and session id); `gcpStore` (points, model, grid, last fit). Preview pixels, the loupe and the rubber line between a sheet point and its map point are tier 2 (refs, canvas), never React state (PERF-UI-01).

---

## 9. Standards and comments

### 9.1 The rules that bite at M1

| Rule | Where it bites | Enforced by |
|---|---|---|
| SIM-DET-02: exact `Math` members only, no `**` | All of `det-math` and `geo`; a port that slips in `Math.sin` would pass review by eye | M0's lint; `installThrowingMath()` in the `domain` test set-up; the identity golden |
| STD-TS-05: brands for units | Three bearing types, convergence, declination, zone | Type tests: adding a grid bearing to a true bearing does not compile (SIM-GEO-02) |
| STD-TS-08: `Result` for bad data, status codes on hot paths, throws for bugs | `geo` public functions; `tmForward`; `det-math` domain asserts | Review; `require-throws` lint on engines |
| STD-FSD-07: one importer of MapLibre | `pmtiles` joins MapLibre behind `shared/map-adapter`; proj4 is banned from `app` | `no-restricted-imports` entries, each with a failing fixture (STD-TEST-15) |
| STD-FSD-03: single-consumer slices | The seven slices of section 2.3 | Steiger; each `index.ts` header states the second consumer expected and the milestone |
| STD-REACT-02, -06; PERF-UI-01 | Readout, rubber band, status bar | React Profiler check in the end-to-end run: zero commits during a drag and during a pan |
| STD-SEC-06, -09 | New channels; manifests and archives from other machines | Contract test over every channel; schema with limits |
| STD-I18N-04, -05 | MGRS, bearings and mils never localised; `domain` returns codes and numbers | Lint ban on `Intl` in `domain`; unit tests under the `el` locale |
| STD-CMT-05, -21 | A contract header on every `domain` file; `.describe()` on every manifest field | M0's comment lint; the format page is generated and diffed |
| STD-LOG-02 | No coordinate, name or path in a diagnostic event | The closed event union; a test scans a session's log for digits that look like a reference |
| DB-44, DB-51 | New statements | `defineQuery`; M0's SQL lint |

### 9.2 Tags the hot paths need

| Code | Tags |
|---|---|
| `det-math/*` | `DETERMINISM:` on every function (the exact operations used and the vector test); `SAFETY:` on word reads |
| `geo/transverse-mercator.ts`, `mgrs.ts` | `DETERMINISM:` (fixed iteration count, fixed summation order); `INVARIANT:` (truncation); `UNITS:` on every out-array layout |
| `geo/pack-frame.ts` | `UNITS:` millimetres and the rounding rule; `INVARIANT:` int32 range |
| `points/instanced-layer.ts` | `UNITS:` instance layout; `PERF:` naming `map.r1000.path-b.frame`; `THREAD:` renderer main only; `INVARIANT:` GL state restored |
| `pointer.ts`, frame bus | `PERF:` naming `measure.drag.input-latency`; `THREAD:` |
| `main/protocol/pack-range.ts` | `SECURITY:` allow-list and length cap; `PERF:` naming the probe's ranged-read figures |
| `tools/pmtiles/writer.ts`, `pack/content-hash.ts` | `UNITS:` byte layouts; `DETERMINISM:` single thread, tile-id order |

### 9.3 Documentation and decision records added

- **README files.** Shared decisions section 4 asks for one per package and per slice, so each new slice gets a short one (purpose, public interface, what it must not import): `entities/terrain-pack`, `features/open-pack`, `features/toggle-layers`, `features/measure`, `widgets/map-canvas`, `widgets/layers-panel`, `widgets/status-bar`. Also `shared/map-adapter/README.md` (the boundary, the layer group table, how a page adds an overlay), `packages/domain/src/geo/README.md` (sign conventions, units, the truncation rule, which functions are hot paths) and `packages/tools/src/pack/README.md` (the step list, how to run the builder in the pinned container).
- **`AGENTS.md` changes** (each stays under 200 lines). `domain`: reference files are never regenerated in CI; ask the owner before changing the truncation rule, a sign convention or a reference file. `tools`: GDAL only through `GdalRunner`; the fixture pack changes only through `pnpm golden:update`. `app`: MapLibre and `pmtiles` only in `shared/map-adapter`; no channel takes a path.
- **Format pages** in `docs/formats/`: `terrain-pack-manifest-v1.md` (generated from the schema), `terrain-pack-layout-and-hashes.md`, `point-instance-buffer.md`, `pack-build-config-v1.md`.
- **Other documents.** `docs/demos/M1-demo.md`; `docs/performance/r1000-M1.md` (the recorded numbers for both paths); the glossary gains MGRS, grid, true and magnetic bearing, convergence, declination, mil, each with an empty Greek cell for the owner's glossary.
- **Decision records** (MADR; numbers are allocated in merge order, as M0 section 9.5 says):

| Working title | Decides |
|---|---|
| Terrain pack v1 | A folder of PMTiles archives; display tiles in Web Mercator; identity by a hash of decoded content |
| Raster tiles by our own writer | Change 1 of section 1.5, with `pmtiles convert` as the recorded fallback |
| MGRS readouts | True zone; truncation of unrounded coordinates; which reference tool is the oracle (open question 2) |
| Float `det-math` at M1 | Change 3; the fdlibm ports; restricted domains |
| Distances and bearings | Geodesic distance; three bearing brands; sign conventions; WMM2025 in `domain` |
| Display elevation is display only | Terrarium at 1/64 m; no-data filled; never read for a number |
| Map labels in a bundled local font | One font stack; no glyph files |
| R-1000 at M1 | The recorded figures; input to M3's symbol path record |

### 9.4 Example of well-commented code

A `domain` function with its module header (STD-CMT-05, -06, -08):

```ts
/**
 * MGRS references for WGS 84 positions, in each point's true zone.
 *
 * @remarks
 * Owns: zone and band rules, 100 km square letters, truncation, parsing.
 * Does not own: projection (`transverse-mercator.ts`); wording for people beyond the reference itself.
 * Runs in: every runtime. No DOM, `Date` or `Intl`; exact `Math` members only.
 *
 * INVARIANT: a reference names the grid cell that contains the point. Digits are truncated, never rounded.
 * DETERMINISM: projection goes through `det-math`; `mgrs.golden.test.ts` proves identical output on
 * Node 24, Node 26 and Electron.
 *
 * @see ADR-0003 (determinism rules) and the "MGRS readouts" record
 */
import { tmForward, GeoStatus } from './transverse-mercator.ts';

const COLUMN_SETS = ['ABCDEFGH', 'JKLMNPQR', 'STUVWXYZ'] as const;
const ROW_LETTERS = 'ABCDEFGHJKLMNPQRSTUV';       // I and O are never used
const CELL_M = [100_000, 10_000, 1_000, 100, 10, 1] as const;

// PERF: one scratch array per realm, reused by every call, so the pointer readout allocates only its
// result object. Bench: geo.mgrs.format (budget 3,000 ns).
// THREAD: module state is per realm; the function is synchronous and cannot be re-entered.
const scratch = new Float64Array(4);

/**
 * Computes the MGRS reference of a position.
 *
 * @remarks
 * The zone is the point's own, whatever zone a terrain pack is forced into. O(1): one forward projection.
 *
 * @param digits - Digits per axis. 5 names a 1 m cell; 0 names only the 100 km square.
 * @returns `mgrs.polar` outside 80 S to 84 N; `geo.range` for an input that is not a valid position.
 */
export function mgrsFromGeodetic(p: Geodetic, digits: MgrsRef['digits']): Result<MgrsRef, GeoError> {
  const zone = utmZoneOf(p);
  if (!zone.ok) return zone;
  const status = tmForward(zone.value * 6 - 183, p.latDeg < 0, p.latDeg, p.lonDeg, scratch);
  if (status !== GeoStatus.Ok) return err({ code: 'geo.range' });

  // INVARIANT: floor the projected value itself. Rounding to the millimetre first moves a point that
  // lies within 0.5 mm below a metre line into the next cell (test `mgrs-floor-not-round`).
  // SAFETY: tmForward returned Ok, so slots 0 and 1 hold finite metres.
  const fe = Math.floor(scratch[0]!);
  const fn = Math.floor(scratch[1]!);

  // UNITS: fe and fn are whole metres below 10^8, so `%` and the divisions below are exact in a double.
  // SAFETY: zone is 1..60 and fe is 100,000..899,999 inside a zone, so both indexes are in range.
  const column = COLUMN_SETS[(zone.value - 1) % 3]!.charAt(Math.floor(fe / 100_000) - 1);
  const rowShift = zone.value % 2 === 0 ? 5 : 0;  // even zones start the row alphabet at F
  const row = ROW_LETTERS.charAt((Math.floor(fn / 100_000) + rowShift) % 20);
  const cell = CELL_M[digits];
  return ok({ zone: zone.value, band: bandLetterOf(p.latDeg), square: column + row,
              easting: Math.floor((fe % 100_000) / cell), northing: Math.floor((fn % 100_000) / cell), digits });
}
```

A renderer hot path (the instanced point layer):

```ts
// UNITS: instance layout (docs/formats/point-instance-buffer.md), 24 bytes, little-endian:
//   prev.xy f32 x 2 | curr.xy f32 x 2 | prevHeading u16 | currHeading u16 | icon u8 | flags u8 | pad u16.
//   Positions are Web Mercator world units minus (originX, originY).
// THREAD: renderer main thread only. `tick.buffer` is read during this call and not kept.
publish(tick: PointTick): Promise<void> {
  const gl = this.gl;
  gl.bindBuffer(gl.ARRAY_BUFFER, this.instances);
  // PERF: one upload per published tick, never per frame; the vertex shader interpolates between prev
  // and curr. Bench: map.r1000.path-b.frame. Gate: map.r1000.path-b.upload-bytes-per-tick.
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Uint8Array(tick.buffer, 0, tick.count * INSTANCE_BYTES));
  gl.bindBuffer(gl.ARRAY_BUFFER, null);
  this.count = tick.count;
  this.requestRepaint();                          // PERF: repaint on change only (PERF-REN-12)
  return RESOLVED;
}

render(gl: WebGL2RenderingContext, args: CustomRenderMethodInput): void {
  // PERF: a float32 cannot place absolute Mercator coordinates better than about 2.4 m, so the origin
  // is folded into the matrix here, in float64, and the buffer holds small offsets (PERF-REN-02).
  translateF64(this.matrix, args.defaultProjectionData.mainMatrix, this.originX, this.originY);
  gl.useProgram(this.program);
  gl.bindVertexArray(this.vao);
  gl.uniformMatrix4fv(this.uMatrix, false, this.matrix);
  gl.uniform1f(this.uAlpha, this.alpha);
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.count);
  this.draws += 1;                                // counter gate: map.r1000.path-b.draws-per-frame
  // INVARIANT: MapLibre's GL state is left as found; it assumes nothing stays bound after a custom layer.
  gl.bindVertexArray(null);
  gl.useProgram(null);
}
```

### 9.5 Addition A1: maps from CorelDRAW, LibreOffice Draw and other drawings

| Rule | Where it bites | Enforced by |
|---|---|---|
| SIM-DET-02, SIM-DET-07 | `georef/*`, `geo/datum.ts`, `terrain/sheet/*`: fixed point order, fixed QR order, fixed iteration counts | M0 lint; `georef-order-invariance` and the cross-runtime golden (section 10.7) |
| STD-SEC-09 | Every drawing is parsed only in the import window; main sniffs and copies bytes | `no-restricted-imports`: pdf.js and `geotiff` only under `src/import-host/` and `terrain`; a lint fixture that imports pdf.js from `renderer/` fails |
| STD-SEC-06 | The import window's messages | Zod on both sides of both ports; contract tests |
| STD-DEP-03, -04 | pdf.js and its Wasm decoders | Admission note; licence report; a check that `@napi-rs/canvas` and `quickjs-eval.wasm` are absent from the package |
| STD-FSD-07 | MapLibre stays behind `shared/map-adapter` | `setSheets`, `setSheetPreview` are the only new doors |
| STD-LOG-02 | No file name, title or coordinate in a sheet diagnostic | The closed event union |

**Tags.** `georef/fit.ts`, `qr.ts`: `DETERMINISM:` (sorted points, column order, no early exit), `UNITS:` (pixels x 1,000, grid millimetres), `INVARIANT:` (normalisation is undone exactly once). `terrain/sheet/lattice.ts`, `sample.ts`: `PERF:` naming `sheet.import.a0-pdf-300dpi`, `DETERMINISM:`, `UNITS:` (premultiplied RGBA). `main/import/sniff.ts`, `main/sheets/sheet-store.ts`, `import-host/main.ts`: `SECURITY:` naming the limit or the isolation each line relies on. `geo/datum.ts`: `UNITS:` metres, `DETERMINISM:` three Bowring iterations.

**Documents.** README files for `entities/map-sheet`, `features/import-map-sheet`, `features/georeference`, `src/import-host/`, `domain/src/georef/`, `terrain/src/sheet/`, `tools/src/sheet/`. Format pages: `map-sheet-v1.md` and `map-sheet-index-v1.md` (generated from the schemas). `docs/user/import-map-sheets.md`: the export guide for CorelDRAW and LibreOffice Draw (IMPT-22, R6 section 11), in English now and Greek at M3. `AGENTS.md` changes: `app`: "a drawing is opened only in `src/import-host/`; never import pdf.js elsewhere"; `domain`: "ask the owner before adding a sheet grid or a datum transformation".

**Decision records** (numbers in merge order): "Map sheets beside packs, outside the content hash" (IMPT-60); "pdf.js in a sandboxed import window" (IMPT-30, -61, -71); "No bundled converter for `.cdr` and `.odg`" (IMPT-20 to -23); "Georeferencing models, fit and sheet grids" (IMPT-41 to -44).

---

## 10. Test plan

**Test allowance** (`test-strategy.md` section 7): up to 110 new tests across all layers, of which up to 4 end-to-end journeys. `test-strategy.md` is binding and overrides this heading where they differ (shared decision 8): one guard tag per test; kernel tests on the Wasm set only, with one parity test per kernel over the property generators; 100 runs per property on pull requests and 10,000 nightly; the full digest matrix on pull requests that touch engine paths and on `main`, two runtimes on other pull requests; journeys by mouse on every pull request, by touch on a pull request only when they use a gesture, and every journey by touch on `main` and the milestone pull request. The end-to-end flows in this heading are written as at most 4 journeys; more needs reserve released by the owner, or redundant tests removed first.

Names follow STD-TEST-03. Expected values marked [C] were computed for this plan and are re-derived when the reference files are generated.

**The fixture pack** `fixture-tiny` serves every app test. It is built by the real builder in the pinned container from inputs that code generates (`pack synth-inputs --seed 1`, STD-TEST-12): a 4,096 m square whose frame is forced to zone 34 although it straddles 24 degrees east; an analytic surface (a plane and two smooth hills) at 2 m cells; a road lattice, a few buildings and named landmarks at coordinates fixed by construction, two of them exactly 1,000 m apart on the ellipsoid. It is marked `fictional`, is a few megabytes [E], and is committed under `packages/app/e2e/fixtures/packs/` as binary. It changes only through `pnpm golden:update`.

### 10.1 Unit tests with known answers (`domain`)

| Case | Input | Expected |
|---|---|---|
| `tm-forward-athens` | 37.9715 N, 23.7267 E, zone 34 | E 739,511.7625 m, N 4,206,160.9153 m, within 0.1 mm; convergence 1.678452 degrees; scale 1.00030660 [C] |
| `tm-forward-zone-edge` | 38.0 N at 23.9999999 E and at 24.0 E | Zone 34: E 763,421.3673, N 4,210,063.0337. Zone 35: E 236,578.6240, N 4,210,063.0340 [C] |
| `tm-forced-zone` | 38.4 N, 24.05 E projected with central meridian 21 | E 766,349.8121, N 4,254,603.1682; scale 1.00047376; convergence 1.89561 degrees [C] |
| `tm-coefficients` | Recompute the series literals from n | Bit-equal to the committed literals |
| `mgrs-athens-ladder` | Athens point, digits 5 to 0 | `34SGH3951106160`, `34SGH39510616`, `34SGH395061`, `34SGH3906`, `34SGH30`, `34SGH` [C] |
| `mgrs-floor-not-round` | Athens point: northing 4,206,160.9153 | Northing digits `06160`, not `06161` |
| `mgrs-24-east` | 38.0 N at 23.9999999 E and at 24.0 E | `34SGH6342110063`; `35SKC3657810063` [C] |
| `mgrs-band-40-north` | 22.0 E at 39.9999999 N and at 40.0 N | `34SEK8536028236`; `34TEK8536028236` [C] |
| `mgrs-four-designators` | 40.0 N, 24.0 E; 39.5 N, 20.5 E; 36.2 N, 28.0 E; 38.4 N, 24.05 E | `35TKE4390032069`; `34SDJ5701072383`; `35SNA8990006595`; `35SKC4238454318` [C] |
| `mgrs-parse-1km` | `38SMB4488` | South-west corner zone 38 N, E 444,000, N 3,688,000; size 1,000 m; cell centre 33.33424 N, 44.40363 E within 10^-5 degree [C] |
| `mgrs-parse-errors` | A reference with the letter I; an odd digit count; zone 61; band B | `mgrs.letters`; `mgrs.digits`; `mgrs.zone`; `mgrs.polar` |
| `geodesic-flinders-buninyong` | 37°57′03.72030″ S, 144°25′29.52440″ E to 37°39′10.15610″ S, 143°55′35.38390″ E | 54,972.271 m within 1 mm; initial bearing 306.86816 degrees (306°52′05.37″) [C, and the published worked example] |
| `geodesic-greek-parallel` | 38.0 N, 23.9 E to 38.0 N, 24.1 E | 17,566.489 m; initial 89.93843, final 90.06157 degrees. The grid distance in a forced zone 34 is 17,574.482 m, so the readout shows both figures [C] |
| `geodesic-meridian` | 38.0 N to 38.1 N at 24.0 E | 11,099.742 m; bearing 0 [C] |
| `geodesic-direct-600` | From 38.4 N, 24.05 E, 600 m at 90 degrees, then at 0 degrees | 38.399999799 N, 24.056868663 E; 38.405405205 N, 24.05 E, within 10^-9 degree [C] |
| `grid-bearing-baseline` | 38.0 N, 23.7 E to 38.0 N, 23.9 E | True 89.93843; grid 88.27528 degrees (1,569 mils); convergence at the start 1.66306 degrees [C] |
| `area-small`, `area-large` | The two polygons of section 4.6 | 969,590.456 m^2 within 0.01 m^2; 387,862,308.449 m^2 within 10^-6 relative [C] |
| `bearing-display` | 88.0 degrees; 359.6 degrees | `088` and 1,564 mils; `000` |
| `wmm-published-values` | Every row of the model's test-value file | Declination within the precision of the published table |
| `wmm-outside-validity` | Decimal year 2030.5 | A value, with `outsideValidity` true |
| `convergence-fit` | The fixture frame | Residual below the stored `maxFitError`; `maxScaleErrorPpm` equals the lattice maximum |
| `terrarium-encode` | 0 m; 287.5 m; -12.25 m | RGB (128, 0, 0); (129, 31, 128); (127, 243, 192) [A] |

Other unit suites: manifest schema (round trip, every cross-field rule, a 1 MiB limit, unknown keys rejected, a v2 file refused as `newer_schema`); PMTiles writer (header fields, Hilbert ids for known tiles such as zoom 0 = id 0 and zoom 1 = ids 1 to 4, run-length merging, a root directory that overflows into leaves); PNG encoder (decodes to the same pixels); range parsing for pack mounts (no range, two ranges and 8 MiB + 1 all give 416); style build (every source is `pmtiles://`, no `http`, no `glyphs`, no `sprite`); formatters under `en` and `el`; the text fold.

### 10.2 Reference sets

- `utm-reference` (at least 5,000 rows: a lattice over 34 to 42 N and 19 to 30 E plus worldwide points): easting and northing within 0.1 mm.
- `geodesic-reference` (at least 2,000 inverse and 500 direct rows up to 200 km, plus 100 polygons): distance within 0.1 mm plus 10^-10 relative, bearings within 10^-7 degree, area within 10^-6 relative.
- `mgrs-reference` (at least 20,000 rows, half over Greece): the reference from GeographicLib must match exactly. The GEOTRANS column must match except on rows whose easting or northing lies within 1 mm below a whole metre; those rows are counted, must number under 0.2 % of the file, and are asserted against our rule instead. The count is printed in the test report so the difference stays visible (open question 2).

### 10.3 Property, metamorphic and golden tests

| Kind | Test |
|---|---|
| Property | Forward then inverse projection returns the point within 10^-9 degree for any latitude in -80 to 84 and any longitude within 6 degrees of the central meridian |
| Property | WGS 84 integers (10^-8 degree) to grid millimetres and back differ by at most one unit per axis; grid millimetres to WGS 84 integers and back by at most 1 mm (section 4.4) |
| Property | `parseMgrs(mgrsToText(ref))` returns a cell that contains the original point, at every digit count, including points generated within 1 m of the 24 degree meridian, of the 40 degree parallel, and of 100 km square edges |
| Property | A reference at `d` digits is a prefix-truncation of the reference at 5 digits (truncation is consistent across precisions) |
| Property | Zone is 34 for every longitude in [18, 24) and 35 in [24, 30) at Greek latitudes, for integer inputs of 10^-8 degree on both sides of 24 |
| Metamorphic | Geodesic distance is symmetric; the final bearing of A to B equals the initial bearing of B to A plus half a turn; direct then inverse returns the distance and bearing |
| Metamorphic | Polygon area is unchanged by rotating the vertex list and by reversing it; splitting a polygon by a diagonal gives two areas that sum to the whole within 10^-6 relative |
| Metamorphic | `true = grid + convergence` holds within 0.01 degree for lines under 20 km; shifting a pack frame's origin by 512 m shifts every grid coordinate by exactly 512,000 mm |
| Type | A grid bearing passed where a true bearing is expected is a compile error; so is swapping convergence and declination (STD-TEST-17) |
| Golden, identity | SHA-256 of all `det-math` outputs over the vector files, and of 10,000 projected points, MGRS strings and geodesic results as integers, equal on Node 24, Node 26, the Electron renderer and the utility process, on Windows and Linux, with and without `--jitless` (SIM-DET-01) |
| Golden, accuracy | Every `det-math` output within one unit in the last place of the committed value, with domain edges, subnormals and exact halves in the file |
| Golden, pack | Building the fixture pack twice from the same inputs gives the same content hash and the same manifest bytes (required, Linux container). The Windows result is written to the build report and compared, not required (build plan) |
| Golden | The MGRS grid for a fixed view straddling 24 E; the built style for the fixture manifest; the generated format page |
| Mutation | Stryker on `domain/src/geo` and `det-math`, weekly, 80 % target (STD-TEST-08): a surviving `<` to `<=` at a zone or band edge marks a missing edge case |

### 10.4 Model-based, contract and storage tests

- **Gesture recognizer** (`fc.commands`): for any event sequence, at most one of `tap`, `longPress`, `dragStart` follows a `down`; `dragEnd` or `cancel` follows every `dragStart`; a second pointer always yields `cancel`; the state is always one of the table's.
- **Measure machine**: any sequence of taps, drags, `Backspace` and `Esc` leaves a valid state; a committed distance has at least two points and an area at least three; tap-tap and drag between the same two points commit equal measurements.
- **Contract**: every new channel rejects a bad payload and a wrong sender (STD-TEST-14); `PackCatalogue` runs one suite against the SQL, IPC and in-memory adapters; `AppRangeSource` and `NodeFileSource` read the same bytes from the fixture archives.
- **Migration** (DB-42): `0001` then `0002` on an empty file and on an M0 file with settings; the schema fingerprint; checksums.
- **Indexer**: a fixture library with a good pack, a pack with a v2 manifest, a truncated archive, a manifest with an unknown key and a folder without a manifest gives one `ok` row, one `newer_schema`, one `invalid` with `hash_mismatch`, one `index_problem` with `schema`, and nothing. Deleting the database and rescanning reproduces an ordered dump of `item`, `terrain_pack` and `terrain_layer` byte for byte (DB-21).
- **Security**: `packs:open` on a manifest that lists `../x.pmtiles`, an absolute path or a 2 MiB manifest fails with `pack.invalid`; a range request for a file the manifest does not list is 404.

### 10.5 End-to-end, by mouse and by touch

Each flow runs in both Playwright projects against the end-to-end flavour with the fixture pack, and ends with an axe-core check.

| Flow | Asserts |
|---|---|
| Open a pack offline | From the dialog, by click and by tap; the map reaches `idle`; zero non-local requests; zero `csp.violation`; the status bar shows the pack line |
| Toggle each layer | Each of the eight base rows off and on; a screenshot region differs when off and returns when on; the setting survives a restart |
| Read MGRS at a known point | Pointer (or tap) on a fixture landmark whose coordinates are fixed by construction; the status bar equals the expected reference; "Copy MGRS" from the long-press menu puts the same text on the clipboard |
| Go to a reference | Typing a reference centres the map on its cell |
| Measure by drag and by taps | The fixture baseline (two landmarks exactly 1,000 m apart on the ellipsoid) reads "1 000 m" within 1 m in both modes; the bearing shows its reference word; switching reference changes the number by the convergence |
| Measure an area | Four taps on a fixture square give its area within 0.1 % |
| Range rings | A tap places rings at the configured radii; a point on the 600 m ring measures 600 m within 1 m |
| Navigate | Drag pans; wheel and pinch zoom; right-drag and two-finger twist rotate; the compass resets north; the tilt button and a two-finger vertical drag pitch |
| Long press | 500 ms opens the menu; a moving finger does not; every item is at least 44 by 44 pixels (measured) |
| Keyboard only | Tool key, arrows, `Enter` twice commits a distance; the measurement appears in the list |
| Zone edge | With the fixture frame forced to zone 34, a point east of 24 E reads a `35` reference |
| Bad pack | A pack with a missing archive shows the translated error and leaves the previous pack open |

### 10.6 Benchmarks

`pnpm bench geo` (Node, `ci-ratio`): the four `geo.*` budgets. `pnpm bench m1` (renderer, through Playwright): `map.pan-zoom.base-layers`, `pack.open.first-full-frame`, `measure.drag.input-latency`, and R-1000 on both paths at three tick rates with a static camera and with the scripted path, including a visual check at maximum zoom for jitter on Path B. Counter gates run in `pnpm check`. The 15 % regression rule applies to every budget with a baseline; the M1 baseline is committed at exit.

### 10.7 Addition A1: maps from CorelDRAW, LibreOffice Draw and other drawings

**Fixtures** (generated by code, committed, changed only through `pnpm golden:update`): `fixture-sheet.pdf`, one page written by `pnpm tools sheet synth --seed 1` with our minimal PDF writer: a 1 km grid of the fixture pack's area drawn in ED50 UTM 34 coordinates, filled areas, lines and two layers ("grid", "overlay"); `fixture-sheet.png`, the same at 200 dpi; `fixture-sheet.points` with eight exact control points and `fixture-sheet.pgw`; a 64-megapixel PNG and the A0 benchmark PDF for section 5.6. Each carries its expected georeferencing, so every expected position is known by construction.

**Unit tests with known answers** ([C] as section 4.13).

| Case | Input | Expected |
|---|---|---|
| `georef-affine-exact` | (0, 0), (5,000, 0), (0, 7,000) to (730,000, 4,220,000), (750,000, 4,220,400), (730,560, 4,192,000) | Coefficients (730,000, 4, 0.08), (4,220,000, 0.08, −4); residuals 0 mm |
| `georef-affine-one-error` | The three plus (5,000, 7,000) to (750,563, 4,192,398) | E = 729,999.25 + 4.0003 x + 0.0802142857 y; N = 4,220,000.5 + 0.0798 x − 4.0001428571 y; residuals (−750, 500), (750, −500), (750, −500), (−750, 500) mm; RMSE 901 mm |
| `georef-affine-five` | The four plus (2,500, 3,500) to (740,280, 4,206,200) | Residuals (−900, 600), (600, −400), (600, −400), (−900, 600), (600, −400) mm; RMSE 883 mm; the largest leave-one-out residual is at point 4 |
| `georef-similarity-two` | (0, 0) and (5,000, 7,000), exact | a = 4, b = 0.08, shifts 730,000 and 4,220,000 |
| `georef-inverse` | Grid (740,000, 4,200,000), one-error affine | Pixel (2,398.781, 5,047.800) within 0.001 |
| `georef-projective-four`, `georef-poly2-six` | Points generated from a known projective and a known second-degree model | Coefficients within 10^-9 relative; residuals 0 mm |
| `georef-degenerate` | Three collinear points, affine | `georef.degenerate` naming the three |
| `georef-order-invariance` | The five points of `georef-affine-five` in all 120 orders | Bit-identical coefficients and residuals |
| `scale-and-point` | 1:50,000 at 300 dpi | 4.2333 m per pixel |
| `crs-tm87-athens`, `crs-ed50-athens` | 37.9715 N, 23.7267 E | TM87 E 475,846.006, N 4,202,400.189; ED50 UTM 34 E 739,573.936, N 4,206,343.003; within 1 mm of PROJ |
| `crs-tm87-evia`, `crs-ed50-evia` | 38.4 N, 24.05 E | TM87 E 504,216.379, N 4,249,910.868; ED50 UTM 34 E 766,412.160, N 4,254,785.653 |
| `coord-text` | `34S GH 39511 06160`, `37°58′17.4″Β 23°43′36.1″Α`, `37,9715 23,7267`, `E 475846 N 4202400` with grid TM87 | One parsed position each; a zone-35 UTM text on a `ed50-utm` zone-34 sheet gives `coord.grid-mismatch` |
| `world-file-roundtrip`, `qgis-points-roundtrip` | Write then read | Equal points and coefficients; QGIS sample files from the QGIS documentation read correctly [U: header format, R6 section 12] |
| `sheet-schema` | Every cross-field rule; a coefficient text that disagrees with the points | Rejected with the rule's code |

**Property and metamorphic.** For random exact models and 3 to 50 random points, every model recovers its own coefficients within 10^-9 relative and zero residuals; translating all pixel coordinates changes only the offset terms; scaling all grid coordinates by 2 doubles every residual; disabling a point equals deleting it; `applyInverse(applyForward(p))` returns p within 10^-6 pixel for similarity, affine and projective. The warp of a sheet whose model is the identity onto Web Mercator tiles reproduces the source pixels exactly; reducing four constant tiles gives the constant.

**Golden and parity.** The fixture PDF and PNG imported in the app (by the end-to-end flavour) and by `pnpm tools sheet import` give the same sheet content hash for the PNG (required, both systems) and for the PDF on one machine (required); the PDF across machines is reported, not required (IMPT-32). `sheet.fixture.tiles` is a counter gate.

**Security tests.** A PDF corpus: a font matrix carrying script (the CVE-2024-4367 pattern), `/OpenAction` JavaScript, `/Launch`, an external URI image, an embedded file, XFA, a 14,400-inch page, a page tree loop, a 600 MB file; each either renders page content only or fails with a code, with zero non-`app://bundle` requests and no window other than the import window. A PNG of 100,000 x 100,000 pixels (header only), a TIFF with tile offsets past the end, a JPEG truncated in the middle: refused or decoded at a reduced size, never above the memory budget. A `.cdr` and an `.odg` (renamed or real) give `sheet.native-format`; a ZIP with 100,000 entries named `.odg` is identified through the guarded reader without unpacking. Killing the import window mid-build leaves no `sheets/` change; a hostile `sheet.json` (path in `output.path`, 10,000 points) fails the schema. The `~pack` range service returns 404 for `sheets/../manifest.json` and for a sheet not in `index.json`.

**End-to-end, by mouse and by touch.**

| Flow | Asserts |
|---|---|
| Import the fixture PDF by control points | Choose the "overlay" layer only; grid `ed50-utm` zone 34; place five points (clicks on the sheet, typed MGRS; then taps with the loupe and taps on the map); the table shows RMSE under 1 source pixel; build; the sheet appears; a fixture landmark on the sheet lies within 2 m of the same landmark on the basemap |
| Import the fixture PNG with its world file | No georeferencing step; same placement within 1 m |
| Corners and scale-and-point | Four typed corners give the same placement within 2 m; scale 1:25,000 at 200 dpi and one point give it within 5 m |
| Display | Opacity slider by drag and by the keyboard; "Move up"; "Use as basemap" hides the vector basemap and shows the sheet; the settings survive a restart |
| Edit and redo | "Edit georeference" reopens with the stored points; disabling one and rebuilding changes the content hash; "Export control points (QGIS)" writes the expected file |
| Cancel and kill | Cancel at 50 % leaves no sheet; a test hook that stalls the window triggers the watchdog and the translated error |
| Offline | The zero-request test passes while an import runs |
| Native file | Choosing a `.cdr` shows the guide link |

**Benchmarks.** `pnpm bench m1-sheets` (section 5.6); `sheet.georef.fit-200-points` in `pnpm bench geo`.

---

## 11. Security and offline

| Addition | Threat | Control and check |
|---|---|---|
| Packs come from other machines (STD-SEC-09) | A hostile manifest or archive | The manifest is read in main under a 1 MiB limit and a strict schema; file names match one pattern with no separators; unknown keys are rejected. Archives are parsed only inside the sandboxed renderer and MapLibre's worker, which hold no Node access; the worst case is a renderer error caught by the widget's error boundary. Tests in section 10.4 |
| `~pack` mounts on `app://bundle` | Reading files outside a pack; reading a whole multi-gigabyte file | M0's path algorithm (section 4.5 there) plus an allow-list: only paths the mounted manifest names are served. One range, at most 8 MiB, else `416`. Mount ids are derived by main; the renderer cannot mount a path |
| Library folders and the open dialog | The renderer naming a path | Main owns every dialog and the id-to-path table. `LibraryRoot` carries a label (the folder's base name and its parent's name), never the absolute path. Contract test: no response schema has a field that can hold an absolute path |
| `clipboard:writeText` | A wider clipboard surface | Write only, 200 characters, text only. There is no read channel |
| Text from a manifest on screen | Markup injection | Rendered as text by React; `dangerouslySetInnerHTML` stays banned by lint; `datacard.md` is not rendered in the app |
| Diagnostics | Position or name leakage | Section 3.8: counts and codes only |
| The builder | A build that reaches the network, or input paths that do | The builder makes no request. Input paths that start with `/vsi` are refused; the container runs with networking off. Inputs are fetched by a person beforehand, as the data card describes |

**Content security policy.** Unchanged from M0: `connect-src 'self'` covers ranged tile reads, `img-src 'self' blob: data:` covers decoded tile images, `font-src 'self'` the bundled font, `worker-src 'self'` MapLibre's worker. The end-to-end suite asserts zero `csp.violation` events with a pack open.

**Offline proof.** M0's zero-request test now runs with a real pack open while the scripted camera path plays, so tiles, labels and glyphs are all exercised (build plan exit). A unit test walks the built style and fails on any `http` URL, `glyphs` or `sprite` entry.

**Supply chain.** New run-time dependency of `app`: `pmtiles` 4.5.0 (its own dependency tree is checked at T13 [U]). New in `tools`: `geotiff` 3.0.5; proj4 2.23.0 as a development dependency. All are pinned, vendored and in the licence report. New assets: the font (SIL Open Font License) and the WMM2025 coefficients (public domain), both with their source hash recorded. GDAL and PROJ are external tools of the builder, pinned by container digest and not shipped. The installer carries no pack. The sample pack's data licences (for example the Open Database License of OpenStreetMap and the Copernicus DEM licence) are recorded in its manifest and data card, and shown as attribution in the layers panel.

### 11.1 Addition A1: maps from CorelDRAW, LibreOffice Draw and other drawings

| Addition | Threat | Control and check |
|---|---|---|
| PDF, PNG, JPEG and TIFF from other machines (STD-SEC-09) | A hostile file exploiting pdf.js, an image decoder or `geotiff`; a decompression or memory bomb; a file that fetches or runs something | Main only sniffs magic bytes and sizes (PDF 512 MB, images 2 GiB, IMPT-70) and mounts the file read-only under a single-use token, unmounted at commit, cancel or after 10 minutes. Parsing happens only in the import window: `sandbox: true`, context isolation, no Node, no preload beyond a port handshake, its own session partition in which every request outside `app://bundle/` is cancelled and logged as `net.blocked`, every permission denied, navigation and new windows denied, policy `default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; img-src 'self' blob: data:; connect-src 'self'; style-src 'self'` (IMPT-71). pdf.js runs with `isEvalSupported: false`, `enableScripting: false`, `enableXfa: false`, `useSystemFonts: false`, no annotation or form layer (IMPT-30). The watchdog kills the window at 1,536 MiB private memory, after 10 minutes without progress, or on cancel. Tests in section 10.7 |
| Pixels and records coming back | A compromised import window sending crafted messages | Zod on every message at both receivers; the map window accepts only RGBA buffers with declared sizes under the preview limit and numbers; main accepts only tiles with an id inside the planned range and a payload under 1 MiB, and builds `sheet.json` itself from the validated draft and the build report; it re-reads the archive header and directory before rename (IMPT-78) |
| Sheet files in a pack | A hostile `sheets/index.json` or `sheet.json` from another machine | Schema with limits; ids match `^s\d{4}$`; the `~pack` allow-list adds exactly `sheets/s\d{4}/raster.pmtiles` for ids listed in `index.json`; one range, 8 MiB, as section 4.10 |
| Native `.cdr` and `.odg` before M4 | Opening an unsupported, complex format | Recognised by magic bytes (and the ZIP central directory through M3's guarded reader at M3, a header check at M1), never opened; the person is sent to the export guide. M4 adds conversion through a user-installed LibreOffice under IMPT-72 |
| Imported text (title, attribution, marking, PDF layer names) | Markup injection | `UserText`, rendered as text; the marking is shown, never interpreted |
| The builder's `sheet import` | GDAL reading a hostile PDF | Same container with networking off as `pack build`; `/vsi` paths refused |

**Supply chain.** New run-time dependency of `app`: pdfjs-dist 6.5.438 (Apache-2.0), admitted with a STD-DEP-03 note; only the minified library, its worker and renderer worker, `openjpeg.wasm` (BSD-2-Clause), `jbig2.wasm` (BSD-3-Clause, from PDFium), `qcms_bg.wasm` (MIT), the standard fonts and character maps are bundled, about 4.5 MB (IMPT-30); `quickjs-eval.wasm` and the viewer are excluded; the optional native dependency `@napi-rs/canvas` is refused by the pnpm configuration and asserted absent. `geotiff` 3.0.5 moves from `tools` into the import window bundle (M2 later uses it in the terrain worker). No converter is bundled: LibreOffice, Inkscape, GDAL and libcdr stay outside the installer (IMPT-20, shared decisions 3.10). pdf.js receives security fixes often; the planned dependency batch each milestone (STD-DEP-06) includes it, and a pdf.js advisory is an out-of-band update.

**Offline.** The zero-request test runs during an import (section 10.7). No step of the import reaches the network; the builder's `sheet import` runs in the networkless container.

---

## 12. Work breakdown

One branch `milestone/m1`, one pull request, then the owner's review (build plan rule). Three tracks can run in parallel after M0: A is `domain` (T01 to T07), B is the builder (T08 to T11), C is the app (T12 to T24). Each task is one commit series with its tests.

| # | Task | Needs |
|---|---|---|
| T01 | `det-math` float ports, vector files, identity and accuracy tests | M0 |
| T02 | Ellipsoid constants; transverse Mercator forward and inverse with convergence and scale | T01 |
| T03 | Zone and band rules; MGRS format and parse | T02 |
| T04 | Geodesic inverse and direct; area; bearing brands and conversions; type tests | T01 |
| T05 | Generate and commit the reference files; reference tests; proj4 oracle test in `tools` | T02 to T04 |
| T06 | WMM generator and evaluator; published test values | T01 |
| T07 | Pack frame, convergence fit, scale; MGRS grid lines with counters | T02, T03 |
| T08 | Manifest schema, `parsePackManifest`, builders, generated format page | M0 |
| T09 | PMTiles writer, Hilbert ids, directories, `NodeFileSource`; read-back test with the `pmtiles` reader | M0 |
| T10 | `GdalRunner` with both adapters; steps `validate`, `frame`, `dem-utm`, `contours`, `basemap`; pinned container; GDAL option names confirmed | T07, T08 |
| T11 | Raster tiler, PNG encoder, imagery packer, hashes, manifest, data card, `verify`; synthetic inputs; the committed fixture pack; rebuild golden | T09, T10 |
| T12 | Main: mounts, pooled range reader, `packs:open`, `packs:close`; contract and security tests | T08 |
| T13 | Renderer: `AppRangeSource`, protocol, `setBasePack` with the basemap only; first offline map of the fixture pack; header-read constant frozen | T11, T12 |
| T14 | Style fragments for hillshade, contours, buildings, labels in the bundled font; layer groups; toggles and their setting | T13 |
| T15 | Migration `0002`; text fold; library scan and pack indexer; `library:*` and `packs:list` channels; rebuild golden | T08 |
| T16 | Open-pack dialog, pack store, recent packs, error states | T12, T15 |
| T17 | Gesture recognizer with model tests; context menu, toolbar, popover | M0 |
| T18 | Pointer pipeline and frame bus; status bar with MGRS readout, scale, go-to; clipboard channel | T03, T13, T17 |
| T19 | MGRS grid controller and overlay | T07, T14 |
| T20 | Measure tool: machine, store, live overlay, readout, list; range rings | T04, T17, T18 |
| T21 | Map controls, tilt and rotate, scale bar, keyboard paths, accessibility pass | T14 |
| T22 | Frame probe, perf-scenario chunk, new budgets and counter gates; pan-zoom and pack-open scenarios | T14, T16 |
| T23 | Point paths A and B; R-1000 scenario; results document | T13, T22 |
| T24 | End-to-end suites by mouse and by touch; offline test with a pack; axe | T16 to T21 |
| T25 | Public sample pack: configuration, data card, build on a connected machine, verify; reference-machine gates | T11, T22 |
| T26 | Format pages, README and `AGENTS.md` changes, decision records, demo script, baseline committed | All |

Internal checkpoints, not owner stops: after T11 (the builder produces a pack that verifies) and after T16 (a pack opens offline in the packaged app). The owner's review stop is at the end, with the demo of section 14.

### 12.1 Addition A1: maps from CorelDRAW, LibreOffice Draw and other drawings

Track D. Effort per task in developer-days [E]; the sum is the addition's cost.

| # | Task | Needs | Days |
|---|---|---|---|
| T27 | Spike A1-S1: pdf.js 6.5 in a sandboxed hidden window under the policy of section 11.1; windowed rendering of a dense A0 page; `willReadFrequently` and canvas limits on both systems; `createImageBitmap` resize on a 140-megapixel JPEG. Decides window against worker and fixes the memory figures | T12 | 3 |
| T28 | Ellipsoid parameter for the transverse Mercator; `geo/datum.ts`; `geo/crs.ts`; coordinate text parsing; reference values from PROJ committed | T02, T03, T05 | 4 |
| T29 | `georef/`: four models, normalisation, QR, inverse, residuals, leave-one-out; world files, QGIS `.points`, GDAL commands; `MapSheetV1` and the format pages | T28 | 5 |
| T30 | Move the PMTiles header and directory code to `domain/pmtiles`; `DeflatePort`; sheet content hash | T09 | 2 |
| T31 | `terrain/sheet`: block planner, lattice, sampler, pyramid; Node and worker parity | T29, T30 | 4 |
| T32 | Main: pick, sniff, `~import` token mount; sheet store, index, assembly; `~pack` allow-list; indexer rows; `sheets:*` channels with contract and security tests | T12, T15, T30 | 5 |
| T33 | Import window: lifecycle, sandbox, session blocking, watchdog; `PdfSheetSource`, `ImageSheetSource`, `TiffSheetSource`; preview and detail ports | T27, T32 | 5 |
| T34 | Build pipeline: blocks, warp workers, encoders, tile streaming, commit, cancel, progress | T31, T33 | 4 |
| T35 | Georeference workspace: split view, point placement by mouse, touch and keyboard, loupe, grid question, table with residuals, models, quick methods, live preview | T18, T29, T33, mock-up (question A1-6) | 8 |
| T36 | Import wizard; "Map sheets" section, display, opacity, order, basemap role, settings | T14, T34, T35 | 4 |
| T37 | `pnpm tools sheet import, info, verify, synth`; minimal PDF writer; GDAL route for GeoPDF and large rasters | T29, T31 | 3 |
| T38 | Fixtures, PDF and image security corpus, end-to-end suites by mouse and by touch, `pnpm bench m1-sheets`, budgets; export guide (English), decision records, READMEs | T34 to T37 | 5 |
| | **Total** | | **52** (45 to 52 with overlap of T28 to T31 with track A) |

Checkpoint D1 (not an owner stop): after T34, the fixture PDF becomes a sheet that verifies, from the command line and from the app. The owner's review of A1 is part of the M1 review, with steps 10 to 12 of the demo.

---

## 13. Risks, open questions and fallbacks

### 13.1 Risks

| # | Risk | Fallback |
|---|---|---|
| 1 | Ranged reads through `app://` are slow or unreliable (build plan risk; M0's spike decides) | (a) A whole-tile endpoint `~pack/<mountId>/<file>/<z>/<x>/<y>`, where main resolves the tile with the `pmtiles` reader over `NodeFileSource`; (b) a `MessagePort` that carries tile buffers by transfer. Only `AppRangeSource` changes |
| 2 | GDAL's PMTiles vector writer drops features at its tile-size limit, is not reproducible, or its options differ (build plan risk: contour pipeline) [U] | GDAL writes a plain vector-tile folder and our writer packs it (the packer exists for imagery); or tippecanoe pinned in the container |
| 3 | Contours cut from 1 m data are noisy and heavy | `fromCellM` smoothing; fewer levels at low zoom; `verify` warns on any tile above 500 KB |
| 4 | Hillshade is coarse when the map is zoomed past the data (build plan risk) | The layer row states the source resolution; hillshade fades three zooms past `zMax`; one extra cubic-resampled zoom is a builder option at four times the tiles of that level |
| 5 | Local-font rendering of Greek labels is blurry or slow, or MapLibre 6 treats a missing `glyphs` entry differently from the documented 5.11 behaviour [U] | Pre-built glyph ranges for the bundled font, served from `app://bundle`; still offline; adds one pinned conversion tool |
| 6 | A `det-math` port is wrong at an edge | Vector files with edges, mutation testing, the PROJ and GeographicLib reference sets. No functional fallback is acceptable in `domain`; the schedule fallback is to ship the forward projection and MGRS first |
| 7 | Our PMTiles writer has a format bug | Every build is read back by the official reader; `pmtiles verify` where installed; the external `pmtiles convert` as a replacement writer |
| 8 | GDAL output differs between builds or systems | Pinned container; content hash over decoded content; cross-system equality is reported, not required |
| 9 | The pan and zoom gate is missed on integrated graphics | In order: buildings from zoom 14 only; one label layer fewer; hillshade `zMax` lowered by one; pixel ratio cap 1.5. Each is a style or builder constant |
| 10 | Pack open exceeds 2 s on a cold or slow disk | Send each archive's first 16,384 bytes with the `packs:open` reply (saves three round trips); request centre tiles first; restore the last camera |
| 11 | Long press, pinch or twist cannot be injected reliably in end-to-end tests | M0's touch-injection fallbacks; the recognizer is covered by model tests, and pinch and twist are MapLibre's own code; the affected flows get one retry and are reported |
| 12 | The tile protocol on the main thread costs frame time | Register it inside MapLibre's worker [U: availability in version 6]; measured at T22 before any change |
| 13 | `gdal raster tile` or tiled Float32 reading in `geotiff` 3.0.5 does not behave as assumed [U] | `gdal2tiles`; or GDAL writes a raw float raster that the tiler reads directly |
| 14 | The sample pack's data licences restrict redistribution | The pack is built by the user from public sources following the data card; the repository holds only the synthetic fixture |
| 15 | WMM2025 expires on 31 December 2029 | The generator accepts the next coefficient file; the manifest's `model` field widens in a later manifest version; the interface already warns outside the validity period |

### 13.2 Unverified items

GDAL 3.13 option names for PMTiles and for raster tiling; the exact number of reads `pmtiles` 4.5.0 issues before the first tile; MapLibre 6 hillshade paint properties and per-source tile cache options; the behaviour of local fonts for Greek at small sizes; the dependency tree of `pmtiles`; the precision of the published WMM test table; pack-open time on the owner's disk. Each is settled by the task named in section 12 and written into the milestone report.

### 13.3 Open questions for the owner

1. **Sample pack.** Proposed: about 10 by 10 km that straddles 24 degrees east (for example eastern Evia), from Copernicus GLO-30 elevation and OpenStreetMap vectors, so the demo shows both zones. Is that area and are those sources acceptable?
2. **The last metre of MGRS.** Our rule and GeographicLib truncate the exact coordinate. The GEOTRANS-based library rounds to the millimetre first, which changed the last digit at 34 of 40,000 test points. Should the tool match GEOTRANS-derived systems instead? Default: keep the build plan's rule.
3. **Tilt.** A flat map with hillshade (this plan), or a draped 3D surface? The second makes every overlay, and M3's unit layer, follow elevation, at a frame-time cost.
4. **Bearing defaults.** Grid bearing in degrees with mils (6,400) beside it, switchable to true and magnetic. Is that the right default?
5. **Font.** A Greek-capable open font (Noto Sans proposed) until the GreekArmy project's standards are readable.
6. **Elevation and slope readouts** stay blank until M2, so that no number ever comes from display tiles. Acceptable?
7. **Imagery.** The path for orthophotos or scanned sheets exists but the sample pack has none. Are such layers expected in the first real packs?
8. **Library location.** Default `<userData>/library`, plus folders the user adds. Are packs on removable or shared drives a real case? The catalogue itself always stays local (DB-20).

### 13.4 Addition A1: maps from CorelDRAW, LibreOffice Draw and other drawings

**Risks.**

| # | Risk | Fallback |
|---|---|---|
| A1-R1 | pdf.js cannot run, or runs too slowly, in a sandboxed hidden window under the strict policy (spike T27) [U] | pdf.js's own worker plus our renderer in a dedicated Web Worker of the map window with `OffscreenCanvas`, keeping the session blocking through the map window's existing policy; the watchdog then terminates the worker instead of a process |
| A1-R2 | CorelDRAW PDFs use features pdf.js draws differently (overprint, spot colours, PDF/X CMYK, knockout groups) [U] | The guide asks for RGB output and text as curves; the builder's GDAL route (PDFium) as a second renderer; the owner's sample files decide (question A1-1) |
| A1-R3 | Rendering a dense A0 sheet exceeds 180 s or 1 GiB | Lower default dpi (200) for sheets at 1:50,000 and smaller scales, since z15 needs about 4 m per pixel only; larger blocks to reduce repeated page interpretation; the budget is restated with a record |
| A1-R4 | Large JPEG scans cannot be decoded at a reduced size without a full-size buffer [U] | The in-app limit stays at 64 megapixels; the dialog offers the builder route or asks for a tiled TIFF export |
| A1-R5 | People type ED50 grid values as WGS 84 (or the reverse), misplacing a sheet by about 190 m with small residuals | The grid question comes first and is remembered per pack; the preview on the map shows the offset against the basemap before building; the status bar of the georeference workspace states the grid in words |
| A1-R6 | Old HATT sheets fit poorly with polynomial order 2 | Thin plate spline at M4; more points; the residual table shows where |
| A1-R7 | The import window's renderer competes with the map for CPU on 4 cores | One warp worker on 4 cores; the gate row in section 5.6; import pauses while the map window is in a pan gesture if the gate fails |
| A1-R8 | Track D delays the M1 review | Track D is separable: M1 can be reviewed without it and A1 delivered as its own short milestone |

**Unverified items** (each settled by T27 or T38 and written into the milestone report): pdf.js 6.5 in a sandboxed window under our policy; Chromium's canvas limits and `willReadFrequently` behaviour in Electron 45; JPEG decode-at-size memory; the current QGIS `.points` header; whether CorelDRAW and LibreOffice write layers as PDF optional content; JPEG encoder stability across Chromium versions.

**Open questions for the owner.**

1. **A1-1 Sample files.** Can the owner provide three to five real sheets and overlays as made today (native `.cdr` or `.odg` and their PDF or TIFF exports), with permission to use them as private test fixtures, and say whether any carry handling restrictions?
2. **A1-2 LibreOffice on the machines.** Is LibreOffice installed, or allowed, on the planners' machines? If not, part 2's `.cdr` and `.odg` conversion only helps data-preparation staff, and the export guide becomes the main route.
3. **A1-3 Grids on the sheets.** Which grids are printed on the organisation's sheets: ED50 UTM (military series), Greek Grid TM87, WGS 84, HATT? Proposed default `ed50-utm`.
4. **A1-4 Accuracy thresholds.** Warnings at RMSE above 1 source pixel for exports, above 2 pixels or 1 mm at sheet scale for scans. Acceptable?
5. **A1-5 Where sheets live.** Beside the pack (this plan, like M2's patches), with scenarios referring to them from M4 and embedding copies on request. Acceptable, or must a sheet always travel inside the scenario?
6. **A1-6 Mock-up.** A mock-up of the georeference workspace before T35, in the approved style?
7. **A1-7 Schedule.** Track D inside M1 (M1 becomes XL), or part 1 as a short milestone of its own after M1?

---

## 14. Exit checklist

The build plan's exit is "reference sets pass; offline test passes with a real pack". In full:

1. `pnpm check` is green on Windows and Linux, including the counter gates of section 5.1, the migration checksum, the lint fixtures, the documentation checks and the licence report.
2. The three reference sets pass (section 10.2), and the identity golden is equal on Node 24, Node 26, the Electron renderer and the utility process on both systems.
3. The fixture pack rebuilds to the same content hash in the pinned Linux container; the Windows comparison is in the report.
4. The end-to-end suites pass by mouse and by touch; axe-core reports no violation.
5. The zero-request test passes on both systems with the public sample pack open and the scripted camera path playing.
6. On the reference machine: `map.pan-zoom.base-layers` p95 at most 16.7 ms and p99 at most 33.3 ms; `pack.open.first-full-frame` at most 2,000 ms; `measure.drag.input-latency` p95 at most 50 ms; no M0 budget regressed by more than 15 %.
7. R-1000 figures for both paths at three tick rates are in `docs/performance/r1000-M1.md`; the M1 baseline is committed.
8. The fuse read-back and the release smoke test still pass.
9. Decision records, format pages, README and `AGENTS.md` changes, the sample pack's data card and `docs/demos/M1-demo.md` are merged; every [U] item of section 13.2 has an answer in the milestone report.
10. The owner has seen the demo and answered, or deferred, the questions of section 13.3.

**Addition A1: maps from CorelDRAW, LibreOffice Draw and other drawings.**

11. The A1 unit, property, golden, parity and security tests of section 10.7 pass on Windows and Linux; the PNG fixture sheet has the same content hash from the app and from `pnpm tools sheet import` on both systems; the PDF result across machines is in the report.
12. The A1 end-to-end flows pass by mouse and by touch, including the zero-request test during an import; axe-core reports no violation on the import wizard and the georeference workspace.
13. On the reference machine: `sheet.import.a0-pdf-300dpi` at most 180 s, `sheet.import.png-64mpx` at most 60 s, `sheet.import.peak-private-bytes` at most 1,024 MiB, and `map.pan-zoom.base-layers` p95 at most 16.7 ms during an import.
14. The licence report lists pdfjs-dist and its three Wasm decoders under allowed licences and shows `@napi-rs/canvas` and `quickjs-eval.wasm` absent; the decision records of section 9.5, the `map-sheet` format pages and the English export guide are merged; the A1 questions of section 13.4 are answered or deferred.

**Demo script** (`docs/demos/M1-demo.md`).

1. On a connected machine, fetch the inputs the data card lists, then run `pnpm tools pack build --config packs/sample-public-01.json --out out/sample-public-01.tpack` in the pinned container, and `pnpm tools pack verify` on the result. Note the content hash.
2. Run the build again into a second folder and compare the two content hashes: they are equal.
3. Copy the pack to the target machine and disconnect it from every network.
4. Start the app. In "Open terrain pack" add the folder, see the pack's card (extent, finest cell, datum, licence), open it, and read the pack-open time in the performance overlay.
5. Switch each layer off and on. Zoom, rotate and tilt, once by mouse and once by touch.
6. Put the pointer on the landmark the script names and compare the status bar with the reference printed in the script (computed independently with GeographicLib). Move east across 24 degrees east and watch the reference change from zone 34 to zone 35.
7. Measure the baseline between the two landmarks the script names, by drag and then by two taps; compare the distance with the script's value. Switch the bearing between grid, true and magnetic and read three labelled numbers.
8. Measure an area, place range rings, and copy an MGRS reference from the long-press menu.
9. On the reference machine run `pnpm bench m1` and read the gate table and the R-1000 report for both symbol paths.
10. (A1) Still offline, choose "Import map sheet…" and pick an overlay exported as PDF from CorelDRAW or LibreOffice Draw (the owner's sample if available, else the fixture). Switch off a PDF layer, answer the grid question, place five control points (two by mouse on printed grid crossings with typed MGRS, three by touch with the loupe and taps on the map), read the residual table and the RMSE, and build while panning the map.
11. (A1) Set the sheet's opacity to 50 %, move it above another sheet, then switch "Use as basemap" and see the vector basemap give way. Choose "Edit georeference", disable the worst point, rebuild, and export the control points for QGIS.
12. (A1) Pick a `.cdr` file and read the message that points to the export guide; open the guide in English.
