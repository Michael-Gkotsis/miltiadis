# M5 Mobility and routes: technical plan

**Part** (shared decisions 2.20, `map-projects.md`): tactical. Where this plan says scenario bundle or `.scn`, it means the project file.

**After M2** (26 December 2026): [`after-M2.md`](after-M2.md) says which names, shapes and limits of M2 differ from the text below, and is right where they do. T00 reads it first.

**Moved to M2 on 25 December 2026** (owner's card, 12:45 UTC; [`map-finish.md`](map-finish.md), which wins over the text below). M2 builds scope 15 (exposure of a drawn line) and the map share of scope 9 (several observers), with `tk_exposure_accumulate`, its twin and its vectors.
- T12 keeps exposure seconds, the least-exposure variant and the exposure gate on the reference machine. T13 keeps observers and conditions that a scenario stores, and the route tool.
- M5 uses the observers, colours and words of M2. A set of observers that a route is worked out against becomes a content entry of M5, copied from the map part's set, because the result depends on it. Exit item 11 is M2's.
- The first task of M5 folds this into the sections, the work breakdown and the exit checklist, and checks the kernel ABI number.

Written 9 December 2026. This plan follows `00-shared-decisions.md` (binding) and the approved build plan (`build-plan/01-milestones.md`, section M5). It describes software only. Every movement, cover and concealment value in it is a placeholder or a public, cited reference; model content for engagement outcomes is the owner's and is out of scope.

Evidence labels, as in the research files: **[F]** sourced fact, **[P]** probe result from R2 or R4 (4-core cloud VM, not the target machine), **[A]** arithmetic shown here, **[E]** estimate to be confirmed by benchmark. Rule and pattern ids (`STD-…`, `PERF-…`, `SIM-…`, `WASM-…`, `GPU-…`, `IMP-…`, `DB-…`) point into `research/R1` to `R5`.

**What this plan assumes from earlier milestones.** The M0, M1 and M3 plans are complete and the M2 plan is written through its heading 8; their names, paths, formats and signatures are reused here (M2's section 1.5 already corrected two early M5 assumptions: derived tiles live in the one tile pool, and route scratch is a work-heap lease). No M4 plan exists, so scenario v2 (graphics, tasks, phases) is taken from the build plan. Whatever is still assumed is marked "(assumed, Mn)" at first use and collected in section 13.2. Abbreviations: LOS (line of sight), LUT (lookup table), tu (time unit, 100 µs), ABI (binary interface of the Wasm module), FSD (Feature-Sliced Design), IPC (inter-process communication), WGSL (WebGPU Shading Language), ADR (architecture decision record), CAS (compare-and-swap).

---

## 1. Outcome and scope

### 1.1 Goal

Show where movement is possible and where it is exposed, and plan routes with honest time ranges. At the end of M5 a planner can switch on mobility, cover and concealment layers for a movement type, draw obstacles and see the layers and routes react, plan a route by clicking or tapping waypoints, drag a waypoint and read the new time range, and compare the fastest route with a least-exposed one against a set of observers.

### 1.2 In scope

| # | Item | Build-plan source |
|---|---|---|
| 1 | Movement tables compiled to flyweight lookup tables; cost lookup by land cover, slope band and ground state | Work package 1 |
| 2 | Public reference functions for slope and speed (Tobler, Naismith with Langmuir's corrections, a table form, flat), selectable, versioned and cited | Work package 2 |
| 3 | Cost tiles derived in Rust/WebAssembly, cached in memory, never stored in the pack; dirty-tile invalidation when an obstacle changes | Technical choices; IMP-08 |
| 4 | Mobility, cover and concealment layers per movement type | Scope |
| 5 | A* route search in Rust/WebAssembly: coarse pass, then full resolution inside a corridor, 16 neighbours, direction-aware slope, integer costs; corridor widening on failure | Work package 3; risk line |
| 6 | The plain full-resolution TypeScript reference search and the parity suite | Tests; shared decision 3.1 |
| 7 | Route cache, cached coarse tier, shared-destination cost fields (kernel and cache; first consumer is M8) | IMP-14, IMP-15 |
| 8 | Per-leg time range, exposure seconds, the least-exposure variant | Data and schema; verification |
| 9 | Exposure count from N observers, one viewshed per worker | Work package 4 |
| 10 | Route tool; obstacle overlay, avenues of approach and key terrain as tagged graphics | Work package 5 |
| 11 | Scenario v3 with a migration from v2 | Data and schema |
| 12 | Idle-time precompute on one worker | IMP-16 |
| 13 | Optional WebGPU display path for viewshed and exposure layers | Shared decisions 2.3 and 3.8; GPU-01 to GPU-12 |
| 14 | Nightly Miri job over the Rust core crates | IMP-28 |
| 15 | Exposure along a line that the planner drew: which parts of it can be seen from one or more positions, without planning a route | The owner's word, 25 December 2026 |

### 1.3 Out of scope

- Simulated movement (M7, M8). M5 hands on the cost tiles, the compiled tables and the cost-field kernel.
- Path smoothing beyond merging collinear steps (section 13.1, R9).
- Persisting derived layers to disk (IMP-17, M6).
- Any GPU use for a stored, printed, exported or recorded result (GPU-02).
- Vehicle dynamics, soil strength, and every engagement outcome value.
- Automatic generation of avenues of approach or key terrain. They are drawn by the planner; M5 only tags them and can copy a route's geometry into an avenue graphic.

### 1.4 What changed against the build plan, and why

| # | Change | Why |
|---|---|---|
| C1 | Cost tiles, A* and exposure accumulation are Rust kernels in `kernels.wasm`, each with a TypeScript twin. The build plan wrote them in TypeScript in `terrain` | Shared decision 3.1 and the kernel table in R4 section 2. Probe gains: 3.0 on cost tiles, 1.25 to 1.3 on A* [P] |
| C2 | An optional WebGPU display path is added | Owner decision 2.3; shared decision 3.8 places the first GPU layers at M5, after the CPU path passes its gates |
| C3 | Route cache, coarse tier cache, cost fields, idle precompute and a nightly Miri job are added | IMP-14, IMP-15, IMP-16, IMP-28 |
| C4 | **New derived layer: a land-cover presence summary** (section 3.6). It is computed in the app from the pack's land-cover tiles, kept in memory, and never stored in the pack | The coarse pass must not lose roads, bridges and fords, which are narrower than a coarse cell. A summary that records which surface classes occur in each coarse cell keeps them. This is consistent with "derived and cached, never stored in the pack", but the build plan did not list it |
| C5 | The search is specified as corridor refinement over a **level schedule**. Two passes (16 m, then 1 m) are the default, as the build plan says. A three-level schedule (32 m, 8 m, 1 m) is built in and is switched on for legs over 5 km if the measured two-pass time at 20 km leaves less than 20 % margin | Arithmetic in section 5.2: two passes are estimated at 1.8 s against a 2 s budget [E]; three levels at 0.8 s [E] |
| C6 | The exposure gate (three observers at 800 m in 300 ms) is planned for two terrain workers on 4 cores, and must also pass on one worker if the M2 viewshed takes 95 ms or less | Shared decision 3.5: one or two terrain workers on 4 cores |
| C7 | The property "adding an obstacle never lowers cost" is asserted for the exact full-resolution search. For the corridor search the assertion is the weaker chain in section 10.3, and the rate of exceptions is reported | A corridor search is not exactly optimal, so strict monotonicity cannot be promised for it |
| C8 | The 2.75 % closed-form tolerance is kept for the named cases. The random-direction property uses 2.76 % | The analytic bound is 2.7486 % [A]; integer rounding of edge costs adds up to 0.01 % [A] |
| C9 | No database migration. Scenario indexer v3 fills `scenario.n_routes`. Cost tiles are **not** written to the disk cache; the cache kinds `exposure`, `cost_field` and `lc_summary` are reserved for M6 | R5 DB-58 lists "cache kinds for cost tiles and exposure" at M5; R4 section 12.3 rejects a disk cache for cost tiles because recomputing costs about what reading does. This plan follows R4 |
| C10 | Exposure seconds of a route come from exact point sight lines along the path, not from the exposure raster. The raster (interactive viewshed kernel) feeds the display layer and the least-exposure weighting | The path needs few sight lines (6,000 for 2 km and three observers [A]), which is exact and needs no raster. Section 4.9 |
| C11 | Scenario v3 also stores exposure observer sets and the mobility conditions (ground state, light, load), because a stored route result depends on them | A result must name every input it was computed from |

Nothing in the build plan's M5 section is dropped.

---

## 2. Architecture

### 2.1 Packages, crates and slices

| Unit | M5 adds | Must not |
|---|---|---|
| `domain` | Movement-type definitions, mobility table schemas, the table compiler, slope-function registry (ids, versions, citations), route and exposure-set schemas, scenario v3 and its migration, the time-range rule, `mobilityRoleOf(graphicType)` | Import `terrain`, the DOM, Node, a database |
| `terrain` | Cost and cover/concealment kinds registered with M2's `DerivedTileStore`, obstacle rasteriser, land-cover summary, coarse tier, route jobs and planner, TypeScript kernel twins in `kernels/ts/`, the full-resolution reference search, exposure job, caches, idle precompute planner | Import `app`, `proj4`, MapLibre. No WebGPU code |
| `crates/tk-core` | `class_tile.rs`, `lc_summary.rs`, `route_blocks.rs`, `astar.rs`, `route_measure.rs`, `exposure.rs` | Allocate, hold statics, use floats, import anything (WASM-04, WASM-13, WASM-21) |
| `crates/kernels-wasm` | Thin exports for the above in `exports.rs`, self-test cases in `selftest.rs` (section 7.3) | Hold logic |
| `crates/kernels-check` | Native tests, golden vector replay, property tests, the Miri target | Ship |
| `tools` | Slope-table generator, `route` command, M5 benchmarks and fixtures, layout schema entries | |
| `symbology` | Nothing new. Obstacle, avenue and key-terrain graphics use the M4 multipoint renderer | |
| `app` (FSD, renderer) | Slices below | Hot state in React (STD-REACT-03) |

FSD slices in `packages/app/src/renderer/` (destinations under STD-FSD-03; code may start in the page and move down when a second consumer exists):

| Slice | Purpose |
|---|---|
| `entities/route` | Renderer view of routes: store, selectors, route line and leg label parts |
| `entities/exposure-set` | Observer sets: store, selectors, observer marker part |
| `features/plan-route` | Route tool state machine, waypoint handles, latest-wins search requests, route commands |
| `features/analyse-exposure` | Place observers, request exposure layers, legend |
| `features/show-mobility-layers` | Movement-type and condition selectors; mobility, cover and concealment layer toggles |
| `features/draw-graphic` (M4, extended) | Obstacle kinds, avenue of approach, key terrain; "copy route to avenue" |
| `widgets/route-panel` | Waypoint list, leg table, variant comparison |
| `widgets/terrain-analysis-panel` (M2, extended) | Hosts the layer and exposure controls |
| `shared/gpu-analysis` | WebGPU worker, WGSL sources, detection, self-test, device-loss handling (GPU-09) |
| `shared/worker-client` (extended) | Typed client methods for the new terrain operations |
| `shared/map-adapter` (extended) | Display-layer port: integer rasters coloured through a lookup texture (PERF-REN-10) |

### 2.2 Module map

```
packages/domain/src/mobility/
  movement-type.ts            MovementTypeDef, MoveClass, conditions
  mobility-tables.ts          Zod schemas of the seven table kinds (section 3.1)
  compile-mobility.ts         rows -> CompiledMobility (flyweight tables)
  slope-functions/registry.ts ids, versions, citations, flat speeds
  slope-functions/*.table.ts  GENERATED integer tables (tools/gen-slope-tables)
  time-range.ts               per-leg and whole-route ranges
  graphic-mobility-role.ts    mobilityRoleOf(graphicType)
packages/domain/src/route/
  route.ts  exposure-set.ts   schemas and pure helpers
  route-inputs-hash.ts        canonical bytes -> SHA-256
packages/domain/src/scenario/migrations/v2-to-v3.ts

packages/terrain/src/mobility/
  mobility-kinds.ts           registers cost and cover/concealment kinds with cache/derived-tiles.ts (M2)
  table-block.ts              writes CompiledMobility into the table region; revision word
  obstacle-raster.ts          supercover lines, scanline polygons -> spans
  lc-summary.ts               presence masks, sweep planner
  coarse-tier.ts              coarse pace grids per level and class
packages/terrain/src/route/
  planner.ts                  level schedule, corridor, widening ladder (both kernel sets)
  corridor.ts                 coarse path -> block set
  route-cache.ts  cost-field-cache.ts
  reference/full-search.ts    plain full-resolution oracle
packages/terrain/src/kernels/ts/
  class-tile.ts  lc-summary.ts  route-blocks.ts  astar.ts  route-measure.ts  exposure.ts
packages/terrain/src/jobs/
  route-job.ts  exposure-job.ts  cost-tile-job.ts  lc-sweep-job.ts   (M2 job-board model)
packages/terrain/src/precompute/idle-plan.ts

crates/tk-core/src/{class_tile,lc_summary,route_blocks,astar,route_measure,exposure}.rs
crates/kernels-wasm/src/exports.rs        new exports; selftest.rs gains M5 cases
tools/src/gen-slope-tables.ts  tools/src/cli/route.ts  tools/bench/m5/*.bench.ts

packages/app/src/renderer/shared/gpu-analysis/
  detect.ts  gpu-worker.ts  self-test.ts  job-queue.ts  sentinel.ts
  shaders/viewshed_r3.wgsl  shaders/exposure_r3.wgsl
```

### 2.3 Processes and threads

No new process. Thread plan for planning screens (the sim worker is not running), from shared decision 3.5 and PERF-MEM-08:

| Thread | 4 cores | 6 cores | M5 use |
|---|---|---|---|
| Renderer main | 1 | 1 | Input, React, MapLibre draw. Never waits on a worker |
| MapLibre worker | 1 | 1 | Unchanged |
| Terrain workers | 2 | 3 | Derivation, searches, viewsheds, sweep |
| GPU analysis worker | 0, or 1 while the toggle is on | same | Mostly idle; waits on the GPU |

Job classes in the terrain pool (PERF-MEM-09; M2 section 4.14): `interactive`, `simulation` (unused until M8), `background`. M5 rules:

- A route leg search runs on one worker. A waypoint drag has two adjacent legs; they run on two workers in parallel when two are free.
- N observers are queued one viewshed per worker; a worker takes the next observer when it finishes (section 4.8).
- The land-cover sweep and idle precompute use at most one worker in the `background` class and stop at the next chunk boundary when an interactive job arrives.
- Never more than cores minus one busy compute threads: on 4 cores that is two terrain workers plus MapLibre's worker.

### 2.4 Ports

| Port | Defined in | Adapters |
|---|---|---|
| `TileSource`, `TileCache`, `KernelSet`, `TerrainPool`, `LayerCachePort`, `DerivedTileStore` (M2 section 7) | `terrain` | Worker, Node, in-memory |
| `MobilityTablesPort`: gives the compiled tables and their revision | `terrain` (interface), `domain` (data) | Scenario store in the app; file loader in `tools` |
| `ObstacleSourcePort`: obstacle footprints in grid cells with a revision | `terrain` | `entities/scenario` selector in the app; scenario file in `tools` |
| `DisplayLayerPort`: accepts an integer raster, a lookup table and legend marks | `app:shared/map-adapter` | CPU overlay path (M2), GPU read-back path (M5) |
| `Settings` (M0, `domain/src/ports/settings.ts`) | `domain` | SQL adapter in main; IPC adapter in `app:shared/api`; in-memory for tests |

### 2.5 Data flow

1. **Tables.** The scenario's capability rows and movement-type definitions are compiled in `domain` into `CompiledMobility` (typed arrays). The app copies them into a table block in the shared memory and sends the terrain workers its offset and revision.
2. **Cost tiles.** A request for tile T and move class m calls `DerivedTileStore.ensure` (M2) for the cost kind of m. For a stale tile the builder reads the land-cover, slope-band and canopy tiles, runs `tk_class_tile` with the class lookup table, stamps obstacle spans, and leaves a `u8` tile in a pool half-block with its stamp.
3. **Layers.** The display-layer port uploads the `u8` tile as a single-channel texture and colours it with a 256-entry lookup texture built from the palette (PERF-REN-10).
4. **Route.** `features/plan-route` sends `RoutePlan` for a leg. The planner (TypeScript, in the worker) snaps the ends, runs the coarse pass on the coarse tier, builds the corridor, materialises corridor blocks, runs the fine pass in chunks, extracts the path, measures it, and returns the result by offset. The feature commits it to the scenario through a command.
5. **Exposure.** `features/analyse-exposure` sends `ExposureCompute`. Each observer's R2 viewshed raster (M2 texels, cached by its layer key, IMP-07) is computed by the pool; `tk_exposure_accumulate` classifies each texel at the movement type's target height and adds it into a count raster.
6. **GPU (optional).** With the toggle on and the self-test passed, the display layer asks `shared/gpu-analysis` first. A GPU result goes only to the display-layer port. Anything stored takes path 4 or 5.

---

## 3. Data design

### 3.1 Movement tables (source form)

Movement tables are ordinary M3 capability tables (M3 section 3.4): a values CSV `capability/<table_key>.csv` with the columns `row_key, col_key, parameter, value, unit, source, status, range_lo, range_hi, note`, and a history CSV `capability/<table_key>.history.csv` written at save time. History is never a field of a row. Keys follow M3's `AsciiKey` rule (`^[a-z0-9][a-z0-9_.-]{0,63}$`, so no `/` or `*`), units come from M3's fixed list, and every table has `rowKeySource: 'free'`. Surface class keys are the pack manifest's (M2 section 3.3: land-cover codes 0 to 254 map to a `ClassKey`; 255 is no-data). M5 adds seven tables:

| `table_key` | `row_key` | `col_key` | Unit (M3 list) | Meaning |
|---|---|---|---|---|
| `mobility-condition` | `<type>` | `base_speed` | `m/s` | Flat speed on the best surface; defaults to the slope function's flat speed |
| | `<type>` | `load.none`, `load.medium`, `load.heavy`, `light.day`, `light.night` | `1` | Condition factors |
| | `<type>` | `slow_go_below` | `1` | Surface factor under which a cell is shown as slow-go |
| | `<type>` | `slow_go_from_band`, `no_go_from_band` | `count` | Slope bands 0 to 15 (M2 `TER-SLOPE-V1`); 16 means never |
| | `<type>` | `max_dir_slope` | `%` | Along-track slope beyond which an edge is no-go |
| | `<type>` | `target_height` | `m` | Height above ground used for exposure |
| | `<type>` | `time_error.section`, `time_error.route` | `%` | Half-width of the time range |
| | `<type>` | `time_error.short_leg` | `m` | Legs shorter than this use the section value |
| `mobility-surface` | `<type>.<classKey>` | `dry`, `wet`, `snow`, `frozen` | `1`; 0 = no-go | Speed factor of a surface |
| `mobility-dirslope` | `<type>` | `slope.p010`, `slope.m005`, … (whole per cent, −100 to +100) | `1`; 0 = no-go | Only for the `table` slope function; interpolated linearly to quarter-per-cent steps at compile time |
| `mobility-obstacle` | `<type>` | `<obstacleKind>` | `1`; 0 = block | Speed factor inside a drawn obstacle |
| `concealment` | `<type>.<classKey>` | `class` | `count` (0 to 3) | Concealment class of a surface |
| `concealment-canopy` | `<type>` | `band.0` … `band.3` | `count` (0 to 3) | Class by canopy-height band; the layer shows the higher of the two |
| `cover` | `<type>.<classKey>` | `class` | `count` (0 to 3) | Cover class of a surface |

`default` is a reserved class key: a row `<type>.default` serves every class with no row of its own. The compiler reports each class that fell back, and the assumptions panel shows the count. Because these are capability rows, they enter M3's assumption document (`bindings`) and therefore the assumption hash with no extra work, and "validated needs a source" applies to them unchanged.

Shipped rows have status `placeholder` and are flagged fictional, with two exceptions that carry status `sourced` and name their source: the 3/5 off-path factor of Tobler's function, and the time-error values 26 % (50 m sections) and 15.5 % (whole routes) from the GPS-track study cited in `02-simulation-accuracy.md` section 4. Their `note` says "recreational walkers, not loaded troops".

Movement types themselves are a small JSON document in the scenario (section 3.5), because a slope-function id is not a number.

### 3.2 Slope functions

```ts
// domain/src/mobility/slope-functions/registry.ts
export interface SlopeFunctionDef {
  readonly id: 'tobler-1993' | 'naismith-langmuir-1984' | 'table' | 'flat';
  readonly version: number;              // bumps when the committed table changes
  readonly citation: string;             // shown in the route panel and the assumptions panel
  readonly flatSpeedMmPerS: number;      // 1399 for Tobler, 1389 for Naismith
  readonly dirFactorQ10: Uint16Array | null;  // 801 entries, null for 'table' (built from rows)
}
```

| Id | Definition | Reference values |
|---|---|---|
| `tobler-1993` v1 | Speed in km/h = 6 exp(−3.5 \|S + 0.05\|), S = rise over run along the track, speed taken over map distance | Flat 5.037 km/h; peak 6 km/h at S = −0.05 [F, accuracy file] |
| `naismith-langmuir-1984` v1 | 5 km/h on the flat; plus 1 h per 600 m of ascent; minus 10 min per 300 m of descent on slopes of 5 to 12 degrees; plus 10 min per 300 m of descent beyond 12 degrees | Flat 720 s/km; +10 %: 1,320 s/km [A]. **Unverified:** I did not re-open the source for Langmuir's constants; check them before the table is committed |
| `table` | Factors from `mobility-dirslope` rows | The form used for vehicles: a speed table per terrain class, no dynamics |
| `flat` | Factor 1 at every slope | Test and comparison |

**Table form.** `dirFactorQ10[i]` is the pace multiplier at slope `(i − 400) / 400` (quarter-per-cent steps from −100 % to +100 %), scaled by 1,024 and normalised so index 400 is exactly 1,024. `0xFFFF` means no-go; a factor above 16,383 (16 times the flat pace) is also stored as no-go and reported, which keeps the edge arithmetic in range (section 4.4). `Math.exp` is banned in engines (SIM-DET-01), so the tables are generated once by `tools/src/gen-slope-tables.ts` with exact rational arithmetic on `BigInt` (a 40-digit Taylor series), committed as integer literals with a `GENERATED:` header, and guarded by a hash test (the pattern of SIM-DET-05). Reference entries [A]: Tobler index 440 (+10 %) = round(1,024 × e^0.35) = 1,453; index 380 (−5 %) = round(1,024 × e^−0.175) = 860.

**ASSUMPTION(MOB-SLOPE-FN).** The chosen function id and version are a named assumption in the assumption set and part of every route's input hash.

### 3.3 Compiled form (flyweight)

```ts
// domain/src/mobility/compile-mobility.ts
export interface CompiledMoveClass {
  readonly moveClass: number;              // dense index 0..15
  /** UNITS: index = (surfaceCode << 4) | slopeBand; value = palette index, 255 = impassable. */
  readonly cellLut: Uint8Array;            // 4,096 entries
  /** UNITS: time units per metre on the flat (1 tu = 100 microseconds); [255] = 0xFFFFFFFF. */
  readonly paletteTu: Uint32Array;         // 256 entries
  readonly paletteMobility: Uint8Array;    // 256 entries: 0 go, 1 slow-go, 2 no-go
  readonly dirFactorQ10: Uint16Array;      // 801 entries; at most 16,383, 0xFFFF = no-go
  /** UNITS: index = (surfaceCode << 2) | canopyBand; value = (cover << 2) | concealment. */
  readonly ccLut: Uint8Array;              // 1,024 entries
  readonly obstaclePalette: Uint8Array;    // palette index per obstacle kind, 255 = block
  readonly minPaceTu: number;  readonly minFactorQ10: number;   // for the heuristic
  readonly targetHeightCm: number;
}
export interface CompiledMobility {
  readonly tableRev: number;               // bumps on any change to rows, conditions or pack
  readonly contentHash: Sha256Hex;         // over the canonical bytes of every array
  readonly classes: readonly CompiledMoveClass[];
  readonly report: CompileReport;          // fallbacks, placeholder count, clamps
}
export function compileMobility(input: MobilityCompileInput): Result<CompiledMobility, MobilityCompileError>;
```

Rules:

- The time unit **tu = 100 µs**. A `u32` holds 119 hours [A: 2^32 × 10^−4 s]. Walking 1 m at 1,399 mm/s is 7,148 tu [A: round(10^7 / 1,399)].
- `paletteTu = round(10^10 / (baseSpeedMmPerS × product of the factors))`, with each factor taken from its scaled integer (M3 `valueScaled`, unit `1`, scale 6) and computed with `BigInt` at compile time (not a hot path). Values are clamped to 64 ≤ pace < 2^20 (2^20 tu is 105 s per metre) and clamps are reported. The 2^20 cap is what keeps every edge product of section 4.4 below 2^53. The palette is **sorted by pace, ascending**, so a larger index is never faster; obstacle stamping relies on this (section 4.3).
- The table is compiled for the **active conditions** (ground state, light, load). This refines PERF-FLY-05, which indexes ground state inside the table: with the state compiled in, a cell needs one byte, and a palette of at most 254 entries holds every distinct pace. Bound [A]: at most 40 surface classes × 2 (go or slow-go by slope band) + 16 obstacle kinds = 96 entries. More than 254 is a `MobilityCompileError` with code `MOB_PALETTE_FULL`.
- Slope band (steepest slope, bands 0 to 15, 255 no-data; M2 section 4.11) decides only no-go and the slow-go display class. A no-data land-cover or slope-band cell maps to 255 (impassable) and is counted, never guessed. Canopy bands come from M2's canopy height (`u8`, 0.25 m steps) through the committed edge table `CANOPY_BAND_EDGES_V1` (2, 8 and 20 steps, that is 0.5, 2 and 5 m; interface defaults flagged as placeholders). The speed effect of slope is direction-aware and comes from `dirFactorQ10` in the search (section 4.4), so it is never counted twice.
- Changing a condition recompiles in microseconds and bumps `tableRev`; every cost tile of that class is then stale, which is correct because every value changed.

### 3.4 Binary layouts in the shared memory

All blocks are little-endian, aligned to 8 bytes, and described in the one layout schema that generates TypeScript views, Rust offsets and the layout hash (IMP-03, PERF-MEM-01). Sizes are per item.

**Mobility table block** (one per move class; writer: renderer main at configure time, then read-only):

| Offset | Type | Field |
|---|---|---|
| 0 | `u32` | magic `MOB1` |
| 4 | `u32` | `tableRev` |
| 8 | `u32` | `moveClass` |
| 12 | `u32` | `minPaceTu` |
| 16 | `u32` | `minFactorQ10` |
| 20 | `u32` | `targetHeightCm` |
| 24 | `u8[4096]` | `cellLut` |
| 4,120 | `u32[256]` | `paletteTu` |
| 5,144 | `u8[256]` | `paletteMobility` |
| 5,400 | `u16[801]` + 2 pad | `dirFactorQ10` |
| 7,004 | `u8[1024]` | `ccLut` |
| 8,028 | `u8[32]` + 4 pad | `obstaclePalette` |
| 8,064 | | end (7.9 KB per class; stays in the L1 or L2 cache) |

**Derived tiles.** Cost tile and cover/concealment tile: `u8[512 × 512]` = 262,144 bytes, row-major, row 0 south, one 256 KiB half-block of M2's tile pool (two share a 512 KiB block). They are derived kinds in M2's one page table (kinds 4 to 51; kind 4 is the slope band): M5 registers `cost.<m>` as kinds 5 to 20 and `cc.<m>` as kinds 21 to 36, one per move class, through `DerivedTileStore.registerKind`. M2's `stamp` column holds a 32-bit hash of the input tile CRCs, `tableRev` and the tile's `obstacleRev`; a stale stamp means rebuild (IMP-08). A constant land-cover tile over a constant slope-band tile with no obstacle span yields a constant derived tile: page-table state `0x4000_0000 | value`, no slot (PERF-FLY-07).

**Exposure raster.** `u16` per cell over the bounding rectangle of the observers' discs at the job level, row-major, a work-heap lease cached in M2's layer cache under its own key (section 3.8): low byte = number of observers that see the cell with clearance above the margin, high byte = number that see it only marginally (PA-9). Counts saturate at 255. It is uploaded as an `RG8` texture.

**Route scratch lease** (a work-heap lease, M2 section 3.6, one per running search; sized from the corridor's block count and capped at 96 MiB):

| Part | Layout |
|---|---|
| Header, 128 bytes | magic `RTS1`; level; mode; flags (bit 0 reverse edges, bit 1 no heuristic, bit 2 no goal: the cost-field mode); block-grid origin (col, row, multiples of 64); `blocksW`, `blocksH`; `blockCount`; start node; goal node; `bestGoalG`; heap length and capacity; `cellMm`; `W[3]` and `S[3]` (edge weights and slope scales of section 4.4, one per length class); `hMul`; `costCap`; expansions so far |
| Block table | `u16[blocksW × blocksH]`; 0 = absent, else slot + 1 |
| Block slot, 53,248 bytes | `g: u32[4096]` (0xFFFFFFFF unreached); `z: i32[4096]` (cm, absolute); `pace: u32[4096]` (effective tu per metre after exposure weighting; 0xFFFFFFFF impassable; 0xFFFFFFFE outside the frame); `meta: u8[4096]` (bits 0 to 3 parent direction, bit 4 closed, bit 6 has parent) |
| Heap | `key: u32[cap]`, `node: u32[cap]`; `cap` = 2^20 entries (8 MiB) |
| Path out | `i32` pairs (col, row) at level 0, simplified vertices |

A block is 64 × 64 cells; a node id is `(slot << 12) | (y << 6) | x`. Slots are assigned in block-table order (row-major over the block grid) before the search starts, so node ids are the same in both kernel sets. Blocks exist only for the corridor, so memory follows the search and not the map (PERF-TER-11). The 20 km case needs about 1,300 blocks, 66 MiB plus the heap [A, section 5.3]. Only the pool's scheduler thread allocates leases (M2); a second concurrent search is admitted only when the heap has room, otherwise its leg waits.

**Request and result blocks.** `RouteLegParams` (64 bytes: start and goal cells, level, mode, table block offset, exposure weight, cost cap), `RouteMeasureOut` (40 bytes per leg: `timeTu u32`, `lengthMm u32`, `ascentCm u32`, `descentCm u32`, `exposedTu u32`, `marginalTu u32`, `cells u32`, `flags u32`, 8 reserved).

### 3.5 Scenario v3

Zod sketches (`domain`; strict objects; `RouteId`, `WaypointId`, `ExposureSetId` and `ObserverId` are `Id` brands from the scenario's one counter `nextId`, as in M3 section 3.3, SIM-EDT-03; `MovementTypeId` is an `AsciiKey` brand, because it is also the `<type>` part of the table keys; positions are M3's `LatLonE8`, integers of 10^−8 degree, SIM-EDT-04; text is M3's `UserText`).

Bundle files added (M3 section 3.2 layout, class `content`, CPF-1): `mobility.json` (conditions and movement types), `routes.json`, `exposure-sets.json`, plus the seven `capability/mobility-*.csv`, `concealment*.csv` and `cover.csv` tables with their history files.

```ts
const WaypointV3 = z.strictObject({ id: WaypointId, pos: LatLonE8 })
  .describe('Stored in WGS 84; snapped to a level-0 cell by MOB-SNAP-V1 when searched');
```

```ts
const SlopeFunctionRef = z.strictObject({
  id: z.enum(['tobler-1993', 'naismith-langmuir-1984', 'table', 'flat']),
  version: z.int().min(1),
}).describe('Slope and speed function used for directional cost');

const MovementTypeV3 = z.strictObject({
  id: MovementTypeId, name: Localised,               // M3 Localised { en, el }
  slopeFunction: SlopeFunctionRef,
  moveClass: z.int().min(0).max(15).describe('Dense index into the compiled tables and the derived-tile kinds'),
});

const MobilityV3 = z.strictObject({
  conditions: z.strictObject({
    groundState: z.enum(['dry', 'wet', 'snow', 'frozen']),
    light: z.enum(['day', 'night']), load: z.enum(['none', 'medium', 'heavy']),
  }),
  movementTypes: z.strictObject({ byId: z.record(MovementTypeId, MovementTypeV3), order: z.array(MovementTypeId) }),
});

const ObserverV3 = z.strictObject({
  id: ObserverId, label: UserText(64),
  source: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('point'), pos: LatLonE8 }),
    z.strictObject({ kind: z.literal('unit'), unitId: UnitId }),   // the unit's or aggregate's position (M3)
  ]),
  eyeHeightCm: z.int().min(0).max(10_000), rangeM: z.int().min(50).max(8_000),
  arc: z.strictObject({ centreBam: z.int().min(0).max(65_535), widthBam: z.int().min(1).max(65_536) }).nullable(),
});
const ExposureSetV3 = z.strictObject({ id: ExposureSetId, name: UserText(64),
  observers: z.strictObject({ byId: z.record(ObserverId, ObserverV3), order: z.array(ObserverId).max(255) }) });

const LegResultV3 = z.strictObject({
  from: WaypointId, to: WaypointId,
  status: z.enum(['ok', 'no-route', 'no-route-found']),
  lengthMm: z.int().nonnegative(), ascentCm: z.int().nonnegative(), descentCm: z.int().nonnegative(),
  timeTu: z.int().nonnegative().describe('Nominal time, exact kernel output, 1 tu = 100 microseconds'),
  timeS: z.strictObject({ min: z.int(), nominal: z.int(), max: z.int() }),
  exposureS: z.strictObject({ visible: z.int(), marginal: z.int() }).nullable(),
  path: z.array(z.int()).max(200_000).describe('Flattened col,row pairs of simplified vertices, level-0 grid cells'),
});

const RouteResultV3 = z.strictObject({
  inputsHash: Sha256Hex, resultHash: Sha256Hex,
  kernel: z.strictObject({ algo: z.literal('astar16-corridor'), version: z.int(), abi: z.int() }),
  policy: z.strictObject({ schedule: z.array(z.int()).min(1).max(3), corridorCells: z.int() }),
  sightLine: z.strictObject({ kernel: z.string(), version: z.int() }).nullable(),
  legs: z.array(LegResultV3),
  totalTimeS: z.strictObject({ min: z.int(), nominal: z.int(), max: z.int() }),
});

const RouteV3 = z.strictObject({
  id: RouteId, name: UserText(64), movementType: MovementTypeId,
  variant: z.enum(['fastest', 'least-exposure']),
  exposureWeight: z.int().min(0).max(64).describe('Extra cost per observer, in multiples of the travel time'),
  exposureSet: ExposureSetId.nullable(),
  waypoints: z.strictObject({ byId: z.record(WaypointId, WaypointV3), order: z.array(WaypointId).min(2).max(64) }),
  result: RouteResultV3.nullable(),
});
```

`ScenarioV3` = `ScenarioV2` plus `mobility: MobilityV3`, `routes` and `exposureSets` (each `{ byId, order }`), and an optional `mobilityOverride` on a graphic (`{ role: 'obstacle' | 'avenue-of-approach' | 'key-terrain' | 'none', obstacleKind?, widthM? }`). Without an override the role comes from `mobilityRoleOf(graphic.type)`, a fixed table in `domain`; the migration therefore guesses nothing.

**Staleness.** `inputsHash` is SHA-256 over the canonical bytes of: waypoint cells, movement type, variant and weight, conditions, `CompiledMobility.contentHash`, slope function id and version, the pack content hash, the canonical obstacle footprint list, the observer set (cells, heights, ranges, arcs), kernel algorithm version and route policy. A route whose stored hash differs from the current one is shown as out of date. It is recomputed only by a user action (or by the drag that edits it), never silently. M6 products use the same idea.

**Migration `v2-to-v3`** (`domain/src/scenario/migrations/v2-to-v3.ts`; SIM-EDT-05, STD-SCHEMA-02): a pure function from `RawBundle` to `RawBundle`, registered in M3's explicit migration list. It adds `mobility.json` with conditions `dry`, `day`, `none` and the built-in movement types `foot` and `wheeled` (placeholders, flagged), empty `routes.json` and `exposure-sets.json`, the mobility capability tables copied from the committed defaults in `domain/src/mobility/defaults/` (status `placeholder` except the two `sourced` rows of section 3.1) with an empty history file each, and bumps `schemaVersion`. It allocates no ids (movement types are keys) and reads no clock. The assumption hash changes, as it must: new rows were bound. A frozen v2 fixture and its golden v3 bundle are committed; M3's loader keeps the `<name>.backup-v2` copy.

**Byte stability.** Routes are written by the canonical writer (sorted keys, LF, integers only). A route result contains no float and no time stamp.

### 3.6 Land-cover presence summary

For a coarse level L (cell size 2^L m) the summary holds one `u64` per coarse cell: bit b is set when at least one level-0 cell inside the coarse cell has a surface code mapped to bit b. The map `codeBit: u8[256]` is built from the pack manifest: the first 63 distinct codes in ascending order get bits 0 to 62; any further codes share bit 63.

- **Level 4 (16 m), whole pack:** built once per pack per session by a background sweep over the land-cover tiles, nearest the viewport first. 20 × 20 km gives 1,250² cells × 8 bytes = 12.5 MB [A]. Level 5 is the OR of four level-4 cells.
- **Level 3 (8 m):** built on demand for the tiles of a corridor (three-level schedule only), 32 KB per tile [A].
- The definition is a pure function of the pack, so the result is the same whether a cell was filled by the sweep or on demand. A search that needs cells the sweep has not reached waits for them; it never substitutes another source.

**ASSUMPTION(MOB-COARSE-OPTIMISTIC).** A coarse cell's pace is the minimum pace over the classes present (bit 63 uses the minimum over its members), so the coarse tier never hides a road or a bridge.

### 3.7 Database and settings

No migration (DB-58). Catalogue work:

- Scenario indexer v3 writes `scenario.n_routes`.
- `CacheKind` gains the reserved names `exposure`, `cost_field`, `lc_summary`. M5 writes no cache file; M6 does (IMP-17).
- New keys in M0's registry (`SettingSchemas` in `domain/src/schemas/settings.ts`), stored per machine in the `setting` table and never in a scenario (GPU-08):

| Key | Shape | Default |
|---|---|---|
| `analysis.gpu.enabled` | `boolean` | `false` |
| `analysis.gpu.state` | `{ status, adapter, driver, reason, lastSelfTestMs, benefitRatioPct }` | `{ status: 'unknown' }` |
| `analysis.gpu.sentinel` | `{ inFlight: boolean }` | `{ inFlight: false }` |
| `analysis.idlePrecompute` | `boolean` | `true` |
| `analysis.mobility` | `{ movementType, layers: { mobility, cover, concealment } }` | `{ 'foot', all false }` |

### 3.8 Cache keys

| Cache | Key | Where | Bound |
|---|---|---|---|
| Cost and cover/concealment tiles | Page index plus M2 `stamp` (input CRCs, `tableRev`, `obstacleRev`) | Tile pool (M2) | Pool clock eviction |
| Coarse tier (IMP-15) | (level, move class, `tableRev`, `obstacleRev` of the summary region) | Work-heap lease | 6.25 MB per class at level 4 over 20 km [A: 1,250² × 4 bytes] |
| Exposure raster | SHA-256 over `TEX1`, the observers' viewshed layer keys in set order, target height, margin table, `mobilityModelVersion` | M2 layer cache | Shared with viewsheds |
| Route legs (IMP-14) | 64-bit fast hash (cache key only, shared decision 3.2) of start and goal cells, move class, `CompiledMobility.contentHash`, footprint hash of obstacles in the leg's search box, exposure layer key or 0, weight, variant, schedule, kernel version | `route-cache.ts`, renderer heap | 32 MiB, least recently used out |
| Cost fields (PERF-TER-13) | (goal cell, move class, `contentHash`, obstacle footprint hash, corridor box) | Work-heap lease | 5 bytes per cell; at most 4 fields |

Every key field has a test that flips it and expects a miss (IMP-07). A stored route is never served from a cache entry: the cache returns a leg result whose `inputsHash` is recomputed and must equal the one the request computed.

### 3.9 Versions

| Thing | Version at M5 | A change means |
|---|---|---|
| Scenario | `schemaVersion` 3 | A migration function |
| Mobility model | `mobilityModelVersion` 1: the `MOB-*` assumptions of section 4.1 | `inputsHash` of every route changes; stored routes show "out of date"; goldens need a written reason |
| Slope tables | `version` per function (section 3.2) | Regenerate, new table hash |
| Kernel ABI | `abi_version()` 4 (M2 is 3) | `abi.json` and the generated TypeScript change together |
| Memory layout | `layoutVersion` 3: table region gains the mobility block; counter slots 32 to 47 (version history and final table: M8 section 3.8) | Attach refused on mismatch; nothing persisted |
| Route kernel | `kernel.version` 1 in `RouteResultV3` | Part of `inputsHash` |
| Catalogue | No migration; scenario indexer 3 | DB-41 |

The 16 mobility table blocks (16 × 8,064 bytes) sit in M2's 10 MiB tables region after the block table. Renderer main writes a block and then stores the new `tableRev` with `Atomics.store`; workers read the revision at job start and refuse a job whose revision differs (status `STALE_TABLES`).

---

## 4. Algorithms and kernels

### 4.1 Summary and named assumptions

| Kernel or step | Fast version | TypeScript version | Cost | Section |
|---|---|---|---|---|
| Table compile | TypeScript only (`domain`, cold path) | It is the implementation | O(rows) | 4.2 |
| Obstacle raster | TypeScript only (`terrain`) | It is the implementation | O(boundary + area cells) | 4.3 |
| Class tile (`tk_class_tile`) | Rust | `kernels/ts/class-tile.ts` | O(cells), one LUT load per cell | 4.3 |
| Land-cover summary (`tk_lc_summary`) | Rust | `lc-summary.ts` | O(cells) | 4.6 |
| Corridor blocks (`tk_route_blocks`) | Rust | `route-blocks.ts` | O(corridor cells) | 4.6 |
| A* search (`tk_astar_run`) | Rust | `astar.ts`; plus `reference/full-search.ts` as oracle | O(E log E) over the corridor | 4.5 |
| Path measure (`tk_route_measure`) | Rust | `route-measure.ts` | O(path) | 4.7 |
| Exposure accumulate (`tk_exposure_accumulate`) | Rust | `exposure.ts` | O(N × cells) | 4.8 |
| GPU viewshed and exposure | WGSL, display only | CPU R3 (M2) is the oracle | O(R³) on the GPU | 4.12 |

All kernel arithmetic is integer; every product is bounded below 2^53 in the text, so the TypeScript twin is exact in doubles where Rust uses `u64` (WASM-23). No kernel allocates, reads a clock or holds a static (WASM-21). Modelling choices are named and versioned; together they are `mobilityModelVersion` 1, cited in code as `ASSUMPTION(<id>)` (STD-CMT-06) and described in `docs/assumptions/mobility.md`.

| Id | Choice |
|---|---|
| `MOB-SLOPE-FN` | Slope function and version per movement type (section 3.2) |
| `MOB-EDGE-V1` | 16 neighbours; edge pace is the length-weighted mean of the cells the segment crosses; slope from the two end-cell heights; integer form of section 4.4 |
| `MOB-PASS-V1` | An edge is passable only if every cell it crosses is passable (no corner cutting) |
| `MOB-COARSE-OPTIMISTIC` | A coarse cell takes the fastest pace present in it; it is impassable only if every level-0 cell in it is (section 3.6) |
| `MOB-CORRIDOR-V1` | Level schedule, corridor radius and widening ladder of section 4.6 |
| `MOB-SNAP-V1` | A waypoint snaps to its level-0 cell; if impassable, to the nearest passable cell within 8 cells in ring order, else the leg fails `START_BLOCKED` or `GOAL_BLOCKED` |
| `MOB-TIME-RANGE-V1` | Time range rule of section 4.7 |
| `MOB-EXPOSURE-V1` | A step's time counts as exposed when the cell it enters is seen (section 4.9) |

### 4.2 Table compile (`domain/src/mobility/compile-mobility.ts`)

Input: the mobility capability rows (M3 `CapRow` with `valueScaled`), the movement types, the active conditions, the pack's surface class list. Steps: resolve each (type, class, ground state) factor with the `default` fallback; multiply the condition factors; compute `paletteTu` with `BigInt`; sort the distinct paces ascending and assign palette indices; fill `cellLut` for every (surface code, band) with the band rules (`no_go_from_band` gives 255; `slow_go_from_band` sets the slow-go display class); build `dirFactorQ10` from the generated table or by linear interpolation of `mobility-dirslope` rows, marking indices beyond `max_dir_slope` and factors above 16,383 as `0xFFFF`; build `ccLut`; take `minPaceTu` and `minFactorQ10` for the heuristic; hash the canonical bytes of every array. Output `CompiledMobility` plus a `CompileReport` (fallback classes, clamps, placeholder count). Cost: under 1 ms for 16 classes [E]. Recompiling is driven by the document revision once per frame, like M3's compile.

### 4.3 Obstacles and class tiles

**Obstacle raster** (`terrain/src/mobility/obstacle-raster.ts`, TypeScript). A graphic with role `obstacle` is projected to UTM millimetres with M1's helpers, then to level-0 cells by `floor((e − originE) / cellMm)`. Lines become a supercover (every cell the segment touches) dilated to `widthM` by a square brush; polygons fill every cell whose centre is inside (even-odd rule, integers) plus the supercover of the boundary. Output: spans `(row, col0, col1, kind)`, sorted and merged; the canonical list hashes to the obstacle footprint hash in `inputsHash`. A tile's `obstacleRev` hashes the spans touching it, so an edit restamps exactly the tiles it touches, before and after (IMP-08). Limits: 4,096 vertices per obstacle, 25 km² filled per scenario, else `OBSTACLE_TOO_LARGE` (section 11).

**`tk_class_tile`.** Inputs: land-cover, slope-band and canopy tiles, the class's table block, the tile's spans. Outputs: cost tile `cellLut[(code << 4) | band]` and cover/concealment tile `ccLut[(code << 2) | canopyBand]`; then each span cell gets `max(cost, obstaclePalette[kind])`. The palette is sorted by pace (section 3.3), so `max` can only keep or slow a cell: this is why "adding an obstacle never lowers cost" holds for the exact search. One LUT load per cell; probe gain 3.0 over TypeScript [P]. Pure function of its inputs.

### 4.4 Edge cost: 16 neighbours and direction-aware slope (`MOB-EDGE-V1`)

Neighbour offsets: four axis `(±1, 0), (0, ±1)`; four diagonal `(±1, ±1)`; eight knight `(±2, ±1), (±1, ±2)`, numbered 0 to 15 in that order; the parent direction in `meta` is this index. Each edge has a length class k (axis, diagonal, knight) and crosses a fixed set of cells:

| Class | True length | Cells crossed (supercover) | n |
|---|---|---|---|
| Axis | c | u, v | 2 |
| Diagonal | c√2 | u, v; the two side cells must be passable but carry no length | 2 |
| Knight (2,1) | c√5 | u, the two middle cells (1,0) and (1,1), v; each carries a quarter of the length | 4 |

With `paceSum` the sum of the effective paces of the n length-carrying cells, `dirF` the direction factor and `W[k] = round(L[k] × 2^24 / (1,024,000 × n))` (L in millimetres, computed once per job with `BigInt`; for 1 m cells W = 8,192, 11,585 and 9,159):

```
slopeIdx = clamp(400 + ((dzCm × S[k] + 2^15) >> 16), 0, 800)     S[k] = round(4,000 × 2^16 / L[k])
dirF     = dirFactorQ10[slopeIdx]                                  0xFFFF -> edge is no-go
edgeTu   = (((paceSum × dirF) >> 6) × W[k]) >> 18
```

This is `paceMean × length × dirF / 1,024` in tu, in fixed point. Bounds [A]: effective pace < 2^22 (exposure weighting included), so `paceSum` < 2^24; `dirF` < 2^14; product < 2^38, shifted < 2^32; `W` at the coarsest searched level (32 m, knight) is 293,088 < 2^18.2; final product < 2^50.2 < 2^53. W is exact for axis edges and within 0.005 % otherwise; with the shift this stays under the 0.01 % of change C8. `g` saturates at `costCap` (reason `COST_CAP`). The edge is direction-aware because `dzCm = z(v) − z(u)`; slope is counted only here, never through the band.

Worked values [A] (Tobler v1, 1 m cells, flat pace 7,148 tu): flat axis edge = 7,148 tu exactly; +10 % (dz 10 cm, index 440, factor 1,453) = 10,142 tu; −5 % (index 380, factor 860) = 6,003 tu.

### 4.5 A* (`tk_astar_run`)

- **State.** Block slots of the scratch lease (section 3.4). `g` starts at `0xFFFFFFFF`; the start node gets 0.
- **Open list.** A binary heap over parallel `key` and `node` arrays ordered by `(key, node)`, so ties break identically in Rust and TypeScript. No decrease-key: improvements push duplicates, stale pops are skipped (`astarStale`). A full heap is compacted in place (drop closed or outdated entries); still full gives `SCRATCH`. A bucket queue (PERF-TER-10, estimated 1.3 to 2 times) is built behind the same interface in T10 and adopted by ADR only if it is at least 1.2 times faster on both gate routes with identical paths.
- **Heuristic.** `h = (isqrt53(dx² + dy²) × hMul) >> 16`, with dx, dy in cells at the search level and `hMul = min(2^35, floor(minPaceTu × minFactorQ10 × cellMm × 2^16 × (1 − 2^−8) / 1,024,000))` computed with `BigInt` per job. The floor of the root, the 2^−8 margin and the cap can only lower h, so it never exceeds the true remaining cost (admissible, with room for the fixed-point rounding of section 4.4); the product stays below 2^17 × 2^35 = 2^52. A node popped again with a better `g` is reopened (`astarReopens`, expected 0 on the fixtures). Cost-field mode (flags bits 0 to 2) sets h = 0, reverses edges and runs to exhaustion: it is Dijkstra with the same code.
- **Relaxation.** For each of 16 directions: neighbour inside an existing block and the frame; every crossed cell passable (`MOB-PASS-V1`); compute `edgeTu`; if `g + edgeTu < g(v)`, store `g`, parent direction, push.
- **Chunks.** One call runs at most `maxExpansions` (32,768, about 10 ms [E]) and returns `MORE` (status 7), state kept in the lease. The job re-queues itself, so an interactive job waits at most one chunk and a stale search stops at the next `cancelEpoch` check (PERF-MEM-09). A search is sequential; two legs run on two workers.
- **End.** Goal popped (`OK`), heap empty (`NO_PATH` in this corridor) or cost cap. The result depends only on the lease and parameters, never on chunk boundaries.

### 4.6 Coarse tier, corridor and level schedule (`terrain/src/route/planner.ts`)

1. **Snap** both ends (`MOB-SNAP-V1`).
2. **Coarse tier** for (level, class): per coarse cell, pace = the minimum palette pace over the surface classes present (from the land-cover summary, section 3.6), elevation from M2's level-L `value` plane, impassable only when every class present is impassable or obstacle spans cover the whole cell. Built once per (class, `tableRev`) and patched per changed tile on an obstacle edit (IMP-15). It never hides a passage, so "no coarse path" proves "no route" (status `no-route`).
3. **Coarse pass**: `tk_astar_run` over the coarse tier (one lease block per 64 × 64 coarse cells), slope no-go not applied (optimistic).
4. **Corridor**: the coarse path's cells dilated by radius r coarse cells (Chebyshev), mapped to 64 × 64 level-0 blocks, deduplicated and sorted row-major (`corridor.ts`).
5. **Materialise** with `tk_route_blocks`: for each block, z from the elevation tiles, `pace` from the cost tile through `paletteTu`, exposure weighting when the variant asks for it (section 4.9), and `0xFFFFFFFE` outside the frame. Tiles are pinned for the job (M2 rule).
6. **Fine pass** and, on `NO_PATH`, the **widening ladder**: r = 2, then 6, then 16 coarse cells, then one search over the start-goal bounding box grown by 25 % if it fits the 96 MiB lease. Failing all: `no-route-found` with the steps tried. Each rung is counted (`corridorWidenings`).

**Level schedule.** Default `[4, 0]` (16 m then 1 m), as the build plan says. `[5, 3, 0]` (32 m, 8 m, 1 m; corridor r = 1 at each finer level) is built and switched on for legs over 5 km if task T14 measures less than 20 % margin on the 20 km gate (change C5). The schedule is part of `RouteResultV3.policy` and of `inputsHash`.

### 4.7 Path, measure and time range

- **Extract** (`tk_route_measure`, first part): walk parent directions from the goal, write cells, reverse, and merge runs of the same direction into one vertex (the only smoothing, risk R9).
- **Measure**: re-cost every step with the edge formula and assert that the sum equals the goal's `g` (an `INVARIANT:` in both languages); sum length (`L[k]` in mm), ascent and descent (positive and negative `dz`), and exposed and marginal time (section 4.9). Output `RouteMeasureOut`.
- **Time range** (`domain/src/mobility/time-range.ts`, `MOB-TIME-RANGE-V1`): nominal seconds = `divRound(timeTu, 10,000)`; e = `time_error.route` if the leg is at least `time_error.short_leg` long, else `time_error.section`; min = `divFloor(nominal × (10^6 − e), 10^6)`, max = `divCeil(nominal × (10^6 + e), 10^6)`, where e is the row's M3 `valueScaled` (unit `%`, scale 4, so 26 % is 260,000); every product stays below 2^53. The whole route applies the route value to the summed nominal time, not the sum of leg ranges, because the study's route error already includes cancellation between sections. The function id, version and citation are shown beside every time (build plan verification).

### 4.8 Exposure from N observers (`exposure-job.ts`, `tk_exposure_accumulate`)

**Built in M2 (T63, ADR-0081):** the kernel and `TerrainService.exposure`, which counts up to 64 viewsheds on one level. M5 adds what routes need of it.

1. Each observer becomes an M2 `ViewshedRequest` (eye height, range, arc limits as integer vectors from `sinQ15`/`cosQ15`, blocking `surface`, curvature on, R2). Cached viewsheds are reused (IMP-07), so moving one observer recomputes one viewshed.
2. Missing viewsheds run as **one job whose sector chunks are listed observer by observer**. With N ≥ workers each worker stays mostly on its own observer (the build plan's "one viewshed per worker"); with fewer observers the sectors of one viewshed are shared. Results are identical either way (M2 ownership rule).
3. **Accumulate** in row chunks after all viewsheds: for each row and each observer in set order, classify the texel at the movement type's `target_height` with M2's margin rule (M2 section 4.6) and add 1 to the visible or marginal byte, saturating. One writer per row, and saturating addition of non-negative counts is order-free, so worker count cannot change the result.

Memory [A]: three 800 m observers hold 69 MB of windows and rasters, then windows are freed; the exposure raster is at most 26 MB.

### 4.9 Exposure seconds and the least-exposure variant

**Exposure seconds** (change C10). Every path cell within an observer's range and arc becomes a `LosPair` (eye height; the movement type's target height) run by M2's `tk_los_batch` on the CPU, at most 6,000 for 2 km and three observers [A]. `tk_route_measure` adds a step's `edgeTu` to `exposedTu` when the entered cell is visible (not marginal) to at least one observer, else to `marginalTu` when marginal to one (`MOB-EXPOSURE-V1`). The result names the sight-line kernel and version; the raster of section 4.8 never feeds a stored number.

**Exposure of a drawn line** (owner, 25 December 2026). A distance that the planner drew, straight, curved or along the roads, is stepped at the cell of the heights and each step becomes a `LosPair` for `tk_los_batch`, as the path of a route does. The answer is the parts of the line that are seen, marginal and hidden, with their lengths and, for each part, which observers see it. It gives lengths and no times: a drawn line knows no movement type. Nothing is written into the drawing.

**Least-exposure variant.** At materialisation each cell's pace becomes `min(pace × (2 + w × (2 × vis + marg)) >> 1, 2^22 − 1)`, with counts from the exposure raster and `w` the route's `exposureWeight` (clamps counted). The heuristic keeps the unweighted minimum, so it stays admissible. Both variants are measured alike, and on F-ridge the test asserts that the least-exposed route has fewer exposed seconds (build plan verification).

### 4.10 Cost fields, route cache and idle precompute

- **Cost fields** (IMP-14, PERF-TER-13): cost-field mode from a goal gives cost-to-go (`g`) and next step (parent direction), `u32 + u8` per cell, cached (section 3.8). Tested and benchmarked here; first consumer M8.
- **Route cache** (IMP-14): checked by `terrain-client` before a leg job is submitted; the key covers every input of the leg's `inputsHash`, so a hit cannot change a result.
- **Idle precompute** (IMP-16; `precompute/idle-plan.ts`): after 500 ms without input, with `analysis.idlePrecompute` on, one `background` job at a time: the land-cover sweep nearest the viewport first; cost and cover tiles of the visible window; the coarse tier; viewsheds of the active exposure set. Each is cancellable on its own stream and writes only to caches. M6 appends items to the same plan.

### 4.11 TypeScript reference search and parity

`terrain/src/route/reference/full-search.ts` is the plain oracle: a textbook A* with the same edge function (it imports the edge helper of `kernels/ts/astar.ts`), over the whole grid in flat typed arrays, with no corridor, no chunks and no levels. It is used only on grids up to 1,024 × 1,024 cells (16 bytes per cell, 16 MB). Two different relations are tested (section 10): the Rust kernels against their TypeScript twins (byte-identical leases and outputs), and the corridor planner against the full search (cost ratio).

### 4.12 GPU display path (`app:shared/gpu-analysis`)

- **Detection** (GPU-03, `detect.ts`, in the GPU worker, only with the toggle on): adapter with `powerPreference: 'high-performance'`; reject fallback adapters and SwiftShader, llvmpipe, lavapipe or Microsoft Basic Render; require `maxStorageBufferBindingSize` ≥ 128 MiB; asynchronous pipeline creation. No unsafe switch is ever added (GPU-01).
- **Shaders.** `viewshed_r3.wgsl` walks M2's R3 ray once per output cell over the window in storage buffers and writes M2's `u32` texel bit for bit. GPU-04 expected `i32` products; M2's exact formulation reaches about 2^43 [A: 2^30 × 2^13], so the shader uses exact 64-bit helpers (`mul_i32_wide`, `cmp_wide` on `vec2<u32>`) built from 16-bit partial products. `exposure_r3.wgsl` classifies and accumulates the two counts in one pass. Radius above 2,048 cells goes to the CPU.
- **Self-test and parity** (GPU-06): on enabling and at each start with the toggle on, the analytic fixtures and two seeded 257 × 257 windows with three observers each must match CPU R3 with zero mismatched cells, else the path is disabled with the reason and adapter name; every 20th result has 256 seeded cells re-checked with CPU sight lines in idle time. **Benefit test**: the GPU layer must arrive at least 1.5 times sooner than the CPU R2 layer, else "Available, no benefit on this machine".
- **Device loss** (GPU-07): in-flight jobs go back to the CPU (they are keyed and idempotent); one re-initialisation; a second loss disables the path for the session. The sentinel `analysis.gpu.sentinel.inFlight`, found set at start, turns the toggle off and tells the person.
- **Use rule** (GPU-02). A GPU result goes only to `DisplayLayerPort`, marked "GPU" in the legend; being a reference-method layer it can differ from the CPU R2 layer. Everything stored, printed, exported or run in `tools` takes the CPU path; a brand `DisplayOnly<Raster>` makes GPU output unassignable to stored-result types, and a lint rule bans importing `shared/gpu-analysis` outside display slices.

---

## 5. Performance design

### 5.1 Budgets (`packages/tools/src/bench/budgets.json`, M0 format)

Wall-clock budgets are judged on the reference machine with the Wasm kernel set; the TypeScript set runs the same cases and is recorded. Pre-condition for route cases: pack open, elevation and land-cover tiles of the area resident, land-cover summary built; cost tiles and coarse tier **cold**.

| Budget id | Budget | Measured as |
|---|---|---|
| `route.leg.2km` | p95 200 ms | Leg request to measured result, T-synth-20k, five fixed start-goal pairs |
| `route.leg.20km` | p95 2,000 ms | Same, corner to corner pairs |
| `exposure.3obs-800m` | p95 300 ms | Request to exposure raster ready, no cached viewshed, pool of the machine class |
| `route.drag.preview` | p95 100 ms | New waypoint position to coarse preview line drawn |
| `app.frame.route-drag` | p95 16.7 ms | Frame time while dragging a waypoint with two legs searching |
| `route.cache-hit` | p95 1 ms | Repeat of an identical leg |
| Recorded, no limit yet | | `mobility.layers.window-5km`, `route.exposure-seconds.2km-3obs`, `route.cost-field.2km`, `lc-summary.sweep-20km`, `gpu.exposure.3obs-800m`, `gpu.selftest` |

Each case also has a `ci-ratio` entry (15 % regression) and counter entries (section 5.5).

### 5.2 Time arithmetic [E unless marked]

Per-expansion cost is the probe's 410 ns in TypeScript divided by the probe's Rust gain of 1.25, about 330 ns [P].

| Step | 2 km | 20 km, `[4, 0]` | 20 km, `[5, 3, 0]` |
|---|---|---|---|
| Coarse pass | 20,000 expansions, 7 ms | 300,000, 100 ms | 75,000 at 32 m plus 160,000 at 8 m, 80 ms |
| Corridor blocks [A] | about 130 | about 1,300 | about 630 |
| Cost tiles (0.4 ms each, cold) | 9 tiles, 4 ms | 80 tiles, 16 ms on two workers | same |
| Materialise (4 ns per cell) | 0.53 M cells, 2 ms | 5.3 M, 21 ms | 2.6 M, 10 ms |
| Fine pass, worst (every corridor cell expanded) | 176 ms | 1,750 ms | 850 ms |
| Fine pass, typical (40 to 60 % expanded) | 70 to 105 ms | 0.7 to 1.05 s | 0.35 to 0.5 s |
| Extract and measure | 1 ms | 5 ms | 5 ms |
| **Total, worst / typical** | **190 / 120 ms** | **1.9 / 1.1 s** | **0.96 / 0.55 s** |

Both worst cases leave only 5 % margin: hence change C5 and the ordered fallbacks of section 13. **Exposure** (M2: 72 ms per 800 m viewshed on one thread): 216 ms of work, 108 ms on two workers, plus windows 12 ms, accumulate 8 ms, upload 5 ms: about 135 ms; about 240 ms on one worker (change C6). **Exposure seconds**, 2 km and three observers: 6,000 sight lines × 800 steps × 20 ns = 96 ms on one worker. **Cache hit**: under 0.1 ms.

### 5.3 Memory [A unless marked]

| Item | Bytes | Where |
|---|---|---|
| Mobility table blocks | 16 × 8,064 = 129 KB | Tables region |
| Cost and cover tiles, 5 × 5 km, two movement types | 2 kinds × 2 types × 100 tiles × 256 KiB = 100 MiB | Tile pool (evictable; M2's 1,024 MiB pool) |
| Land-cover summary, level 4, 20 km | 12.5 MB | Work-heap lease |
| Coarse tier, level 4, per class, plus coarse elevation | 6.25 + 6.25 MB | Work-heap lease |
| Route lease | 15 MiB (2 km), about 74 MiB (20 km: 1,300 × 52 KiB + 8 MiB heap); cap 96 MiB | Work heap (416 MiB on the target class) |
| Exposure job | 69 MB transient (three 800 m windows and rasters) plus a raster of at most 26 MB | Work heap |
| Route cache | 32 MiB cap | Renderer heap |
| GPU path | Window buffers up to 80 MB, output 16 MB, read-back ring 3 × 16 MB [E] | GPU process |

The worst concurrent case, two 20 km legs during a drag, uses 148 MiB of route leases; with the 160 MiB reserve M2 keeps for job windows, admission control queues a third search rather than evict cached layers. Every item registers with M2's memory ledger.

### 5.4 Patterns applied

PERF-FLY-05 (refined: ground state compiled in, one byte per cell), PERF-FLY-07; PERF-TER-10 (heap now, bucket queue measured), -11 (memory follows the corridor), -12 (two-pass kept; jump point search, Theta* and bidirectional skipped; weighted heuristic not used), -13 (cost fields), -14 (derived tiles, no Morton order); PERF-MEM-07, -08, -09; PERF-REN-10, -12; PERF-MSR-03, -07; IMP-07, -08, -14, -15, -16; GPU-01 to GPU-12.

### 5.5 Operation counters and gates

Context-block slots 32 to 47 (M2 owns 8 to 31): `classCells`, `spanCells`, `lcSummaryCells`, `coarseTierCells`, `astarExpansions`, `astarPushes`, `astarStale`, `astarReopens`, `heapCompactions`, `blocksMaterialised`, `corridorWidenings`, `routeMeasureEdges`, `routeLosRays`, `exposureCells`, `paceClamps`, `routeChunks`.

| Case | Counter | Expected |
|---|---|---|
| Class tile | `classCells` | 262,144 [A] |
| F-flat, Tobler, start (1,024, 1,056), goal (3,024, 1,056), level-0 cells | `routeMeasureEdges`; `blocksMaterialised`; `corridorWidenings`; `astarReopens` | 2,000; 66; 0; 0 [A] |
| Same leg twice | `astarExpansions` on the second | 0 (cache hit) |
| Exposure, three observers, R = 800 | `exposureCells` | 3 × 2,563,201 = 7,689,603 [A], over the three windows |
| Every case with 1, 2 and 3 workers | all | Equal |

Other counters (expansions, pushes, stale pops on T-synth-20k) take their expected value from the first green baseline and are then held equal (PERF-MSR-03).

### 5.6 How it is measured

As M2 section 5.6 (M0 harness, warm-up per worker, median of medians over five processes, checksum asserted). App cases run in the packaged app through Playwright; `route.drag.preview` scripts 60 pointer moves. The overlay gains rows for the last route (expansions, blocks, milliseconds, cache hit), the exposure job, idle precompute and GPU state (IMP-18).

---

## 6. Design patterns used

| Pattern | Where | Why | Deliberately not used |
|---|---|---|---|
| **Flyweight** (STD-PAT-01; PERF-FLY-05, -07) | `CompiledMobility`: one table block per move class shared by every tile, search and worker; cells hold a one-byte palette index, never a pace; constant derived tiles as a page-table word; generated slope tables; one LUT texture per layer palette | 7.9 KB per class serves 400 million cells | Not for search state (`g`, `z`, `pace` are per-cell and mutable, copied into blocks for locality); not for route results; cover/concealment is a separate kind, not folded into the cost tile, so each stamp stays honest |
| **Strategy** (STD-PAT-03) | Slope functions; `KernelSet`; open list (heap or bucket queue, by ADR); display exposure source (CPU R2 or GPU R3) | Chosen per movement type, process or toggle | No virtual call in the relaxation loop |
| **Ports and adapters** (STD-PAT-06) | `MobilityTablesPort`, `ObstacleSourcePort`, `DisplayLayerPort`, `Settings` | Same planner in worker, `tools` and tests | No port per cell or edge |
| **Template method** | `planner.ts`: snap, coarse, corridor, materialise, search, widen, measure | One planner for both kernel sets and cost fields | |
| **Command** (STD-PAT-02) | Route, observer, exposure-set, condition and override edits; drag plus result coalesce by gesture id | Undo, journal, goldens | Search jobs are not commands |
| **Content-addressed cache** | Route cache, coarse tier, exposure layer, cost fields (section 3.8) | Work only when an input changed (IMP-07, -14, -15) | Never for stored results, which are recomputed and hash-checked |
| **Dirty flag** (STD-PAT-19) | Derived-tile stamps; coarse-tier patches; route staleness | Work in proportion to the edit (IMP-08) | No silent recompute of a stored route |
| **State** (STD-PAT-04) | Route tool, observer tool, GPU status | Model-tested transitions | Not for layer toggles |
| **Object pool, arena** (STD-PAT-09) | Route leases, heap arrays, tile pool | No allocation in kernels (PERF-DOD-05) | No pooling of JavaScript objects |

---

## 7. Interfaces

### 7.1 `domain` (named exports)

```ts
export function compileMobility(input: MobilityCompileInput): Result<CompiledMobility, MobilityCompileError>;
export function mobilityRoleOf(graphicType: GraphicTypeId): MobilityRole;           // fixed table
export function legTimeRange(timeTu: number, lengthMm: number, err: TimeErrorRows): TimeRangeS;
export function routeTimeRange(legs: readonly LegResultV3[], err: TimeErrorRows): TimeRangeS;
export function routeInputsHash(input: RouteHashInput, sha256: Sha256): Hex64;     // section 3.5
export function routeResultHash(result: Omit<RouteResultV3, 'resultHash'>, sha256: Sha256): Hex64;
export function snapToCell(pos: LatLonE8, frame: GridFrame): GridCell;              // MOB-SNAP-V1, first step
export const migrateV2ToV3: BundleMigration;                                        // listed in migrations/index.ts
export const SLOPE_FUNCTIONS: Readonly<Record<SlopeFunctionId, SlopeFunctionDef>>;
```

### 7.2 `terrain`: mobility service (added to M2's `TerrainService` as `mobility`)

```ts
export interface MobilityService {
  /** Writes the table blocks and publishes `tableRev`. THREAD: renderer main only. */
  setTables(compiled: CompiledMobility): void;
  /** Replaces the obstacle spans; returns the tiles whose stamps changed (IMP-08). */
  setObstacles(spans: ObstacleSpans, footprintHash: Hex64): readonly TileRef[];
  ensureTiles(kind: 'cost' | 'cc', moveClass: number, tiles: readonly TileRef[], o?: JobOptions): TerrainJob<void>;
  planLeg(req: RouteLegRequest, o?: JobOptions): TerrainJob<RouteLegResult>;
  previewLeg(req: RouteLegRequest, o?: JobOptions): TerrainJob<CoarsePath>;          // coarse pass only
  exposure(req: ExposureRequest, o?: JobOptions): TerrainJob<ExposureLayer>;
  costField(req: CostFieldRequest, o?: JobOptions): TerrainJob<CostFieldHandle>;
  lcSummarySweep(o?: JobOptions): TerrainJob<void>;
}
export interface RouteLegRequest {
  readonly from: GridCell; readonly to: GridCell; readonly moveClass: number;
  readonly tableRev: number; readonly variant: 'fastest' | 'least-exposure'; readonly exposureWeight: number;
  readonly exposureLayer: LayerKey | null;          // weighting source, least-exposure only
  readonly observers: readonly ObserverSpec[] | null;   // exact exposure seconds (section 4.9)
  readonly schedule: readonly number[];             // [4, 0] or [5, 3, 0]
}
export type RouteLegResult =
  | { status: 'ok'; measure: RouteMeasure; path: Int32Array; widenings: number; kernelSet: 'wasm' | 'ts' }
  | { status: 'no-route' | 'no-route-found'; reason: RouteFailCode; widenings: number };
```

`RouteFailCode` is `START_BLOCKED | GOAL_BLOCKED | DISCONNECTED | CORRIDOR_EXHAUSTED | COST_CAP | LEASE_FULL`. Engines return codes and integers; the interface formats them (STD-I18N-05).

### 7.3 Kernel set and Wasm exports (ABI version 4)

`KernelSet` (M2 section 7.2) gains: `classTile(ctx, params)`, `lcSummary(ctx, params)`, `routeBlocks(ctx, params, block0, block1)`, `astarRun(ctx, params, maxExpansions)`, `routeMeasure(ctx, params)`, `exposureAccumulate(ctx, params, row0, row1)`. `KernelStatus` gains 7 `MORE`, 8 `NO_PATH`, 9 `STALE_TABLES`, 10 `COST_CAP`.

| Export | Arguments | Note |
|---|---|---|
| `tk_class_tile` | `ctx, params` | Writes one cost and one cover/concealment half-block |
| `tk_lc_summary` | `ctx, params` | One land-cover tile into level-4 masks |
| `tk_route_blocks` | `ctx, params, b0, b1` | Materialises blocks `[b0, b1)`; chunkable across workers |
| `tk_astar_run` | `ctx, params, maxExpansions` | Returns `MORE` until done |
| `tk_route_measure` | `ctx, params` | Extract, simplify, re-cost, exposure attribution |
| `tk_exposure_accumulate` | `ctx, params, row0, row1` | One writer per row |

`abi.json`, `abi.generated.ts` and the layout hash change together; `tk_selftest` gains cases 20 to 25 (a class tile, the F-flat leg, an F-maze widening, a measure, an accumulate, a cost field).

### 7.4 Scenario commands (added to M3's `ScenarioCommand` union)

`mobility/set-conditions`; `movement-type/upsert`, `/delete` (only when unused); `route/add` (ids explicit); `route/update` (name, movement type, variant, weight, exposure set); `route/set-waypoints` (whole list, coalesced per drag); `route/set-result` (result plus the `inputsHash` it was computed for; refused if the route's current inputs hash differs, so a late result never lands on an edited route); `route/delete`; `exposure-set/add`, `/update`, `/delete`; `observer/upsert`, `/delete`; `graphic/set-mobility-override`. A waypoint drag dispatches `route/set-waypoints` on release and `route/set-result` with the same gesture id when the search ends; M3's coalescing makes them one undo entry.

### 7.5 Worker messages, IPC and diagnostics

Terrain jobs use M2's job board; no new message kinds. The GPU worker takes `init { memory }` (Zod-checked, STD-TS-17), `selftest`, `viewshed { paramsOff, outOff, epoch }`, `exposure { …, observers }`, `dispose`, and answers `status { state, adapter, reason }`, `done { epoch, outOff }`, `lost { reason }`. No new IPC channel (settings use M0's `settings:get`, `settings:set`). M0's `DiagnosticEvent` union gains `gpu.selftest`, `gpu.device-lost`, `gpu.sentinel-tripped`, `mobility.compiled`.

### 7.6 Commands (`pnpm tools <command>`)

| Command | Does |
|---|---|
| `route plan <bundle> --route <id> [--kernels ts\|wasm]` | Recomputes one route headless; prints its result hash and leg table |
| `route verify <bundle>` | Recomputes every stored route; exit 1 if any `resultHash` differs (the golden check across runtimes) |
| `mobility compile <bundle>` | Prints the compile report: fallbacks, clamps, placeholders, palette size |
| `mobility gen-slope-tables [--check]` | Regenerates the committed slope tables; `--check` fails on any byte difference |
| `fixtures:terrain --mobility` | F-flat, F-plane-10, F-ridge, F-maze (section 10.1) |
| `kernel:fuzz` (M2, extended) | Adds the six M5 kernels to the parity fuzz |

---

## 8. User interface

**Screen.** "Terrain analysis and routes" from the approved mock-up is completed: the Mobility and Exposure rows, the route planner and "Combine all observers" that M2 left disabled become active. Obstacles, avenues of approach and key terrain are drawn with M4's graphic tools.

| Component | Slice | Notes |
|---|---|---|
| Movement type, conditions, layer toggles Mobility / Cover / Concealment, legend | `features/show-mobility-layers` in `widgets/terrain-analysis-panel` | No-go is hatched, so colour is never the only cue; a data line names the movement type, the function and the placeholder count |
| Observers (add by click or tap; eye height, range, arc), "Combine all observers", counts | `features/analyse-exposure` | Legend: seen by 0, 1, 2, 3+ observers, marginal hatched (PA-9); "GPU" mark on GPU layers |
| Route planner: waypoints, leg table (length, time range, exposure seconds, status), totals, variant and weight, "Compare fastest and least exposed", "Copy to avenue of approach" | `widgets/route-panel`, `features/plan-route` | Times always as a range with nominal value and function, for example "24–33 min (nominal 28) · Tobler 1993" |
| Exposure of a drawn line: "Seen from…" in the menu and the card of a drawn distance; the seen parts are marked on the line by colour and pattern, in its height profile (M2-T32), and as lengths | `features/analyse-exposure` through a port of `features/measure` | Works without a scenario and without a route |
| Route line, leg labels, handles, observer markers | `entities/route`, `entities/exposure-set` through `shared/map-adapter` | Out-of-date routes dashed, with a text badge |
| Settings, Performance: the GPU toggle with the five GPU-08 states and Retry | `features/edit-settings` (M3) | Default off |

**State.** Zustand vanilla stores read with `useSyncExternalStore`: `route-tool-store` (idle, placing, dragging, searching, showing), `exposure-store`, `mobility-layer-store`, `gpu-status-store`. Routes live in the scenario document. Pointer positions, the preview line and rasters never enter React; the preview is drawn through M1's live overlay (STD-REACT-06).

**Mouse, touch and keyboard.** Route tool `R`: click or tap adds a waypoint; double-click or "Finish" ends. Dragging a handle shows the coarse preview within 100 ms and the full result after a 120 ms rest or on release (latest wins). Tap a handle, then tap its new place, is the drag-free path. The route tool follows shared decisions 6.3. The M1 long-press menu gains "Route from here", "Add waypoint here", "Add observer here", "Mark as key terrain". Handles are 44-pixel targets (STD-A11Y-02); a focused waypoint moves one cell per arrow key, ten with Shift.

**Languages and accessibility.** Namespaces `plan-route`, `analyse-exposure`, `show-mobility-layers`, `route-panel`, English and Greek, whole-sentence ICU messages (STD-I18N-02, -03). The leg table is a real table; the new time after a drag is announced in a polite live region; axe-core runs in every flow (STD-A11Y-01). Each `RouteFailCode` maps to a sentence saying what to do, for example `GOAL_BLOCKED`: "The end point is in an impassable area; move it."

---

## 9. Standards and comments

### 9.1 Rules that bite in this milestone

| Rule | How M5 meets it |
|---|---|
| STD-CMT-06 | Every `MOB-*` id is declared in `domain/src/mobility/assumptions.ts`; the tag lint fails on an undeclared `ASSUMPTION(...)` |
| SIM-DET-01, -02 | Slope tables generated with `BigInt` and committed; the only root is M2's `isqrt53` |
| WASM-21 to -24 | No allocation, float or static in the six kernels (M0's module check lists them); each has a TypeScript twin; every product carries its 2^53 bound in a `DETERMINISM:` note |
| GPU-02 | `DisplayOnly<T>` brand and a `no-restricted-imports` rule with a failing fixture |
| STD-REACT-03, -06; STD-SCHEMA-02; STD-I18N-05; STD-LOG-02 | Hot state outside React; pure golden-tested migration; engines return codes; diagnostics carry counts only |

### 9.2 Files added

- **README.md** (purpose, public interface, must-not-import): `entities/route`, `entities/exposure-set`, `features/plan-route`, `features/analyse-exposure`, `features/show-mobility-layers`, `widgets/route-panel`, `shared/gpu-analysis`; module READMEs for `terrain/src/route` and `terrain/src/mobility`.
- **AGENTS.md** updates: `packages/terrain/AGENTS.md` (run `pnpm tools kernel:fuzz --minutes 5` before touching a route kernel; "done" includes parity and counter gates; ask the owner before changing any `MOB-*` assumption, because stored routes go out of date); `packages/app/AGENTS.md` (the GPU use rule); the crates' `AGENTS.md` (Miri job, no `unsafe` outside the memory-access module).
- **Docs:** `docs/assumptions/mobility.md`, `docs/formats/route-scratch.md`, `docs/formats/mobility-tables.md`, `docs/demos/m5.md`.
- **Decision records** (MADR, numbered at merge as M0 section 9.5 says): open-list structure (heap or bucket queue, from T10); level schedule (two or three levels, from T14); cost tiles as pool kinds with no disk cache (R4 12.3 over DB-58); exposure seconds by exact sight lines (C10); GPU display path with emulated 64-bit products; the time-range rule and its sources.

### 9.3 Example of a well-commented hot path (`crates/tk-core/src/astar.rs`)

```rust
//! Edge relaxation for the corridor search behind `tk_astar_run`.
//! Pattern: the "search" step of the template in `terrain/src/route/planner.ts`.
//! ASSUMPTION(MOB-EDGE-V1), ASSUMPTION(MOB-PASS-V1): see docs/assumptions/mobility.md.
//! THREAD: the scratch lease belongs to the one worker that claimed this chunk; no other
//! thread reads it until the job's `done` store (M2 job board).

/// Cost in time units (1 tu = 100 µs) of one edge of the 16-neighbour lattice.
///
/// - `pace_sum`: sum of the effective paces (tu per metre) of the cells that carry length
///   for this edge class; each pace is below 2^22, so `pace_sum < 2^24`.
/// - `dz_cm`: height of the destination cell minus the origin cell, in centimetres.
/// - `k`: length class (0 axis, 1 diagonal, 2 knight); `w` and `s` come from the lease header.
/// - Returns `None` when the along-track slope is no-go for this move class.
///
/// DETERMINISM: integer only. The TypeScript twin `edgeTu` in `kernels/ts/astar.ts` gives the
/// same value in doubles, exact because every product is below 2^53 (M5 plan, section 4.4).
#[inline(always)]
pub fn edge_tu(pace_sum: u32, dz_cm: i32, k: usize, t: &MobilityTable, w: &[u32; 3], s: &[i32; 3]) -> Option<u32> {
    // UNITS: slope index in quarter per cent, 400 = flat; s[k] = round(4,000 × 2^16 / L[k] mm).
    let idx = (400 + ((dz_cm as i64 * s[k] as i64 + (1 << 15)) >> 16)).clamp(0, 800) as usize;
    let dir_f = t.dir_factor_q10[idx];
    if dir_f == NO_GO_U16 {
        return None;
    }
    // PERF: two shifts instead of a 64-bit division per edge; w[k] folds in the length, the
    // 1/1000 and 1/1024 scales and 1/n (bench `route.leg.2km`; R2 PERF-TER-10).
    let a = (pace_sum as u64 * dir_f as u64) >> 6; // < 2^32
    Some(((a * w[k] as u64) >> 18).min(COST_CAP_U64) as u32) // < 2^32.2 before the cap
}

/// Relaxes the 16 edges leaving node `u`; pushes every improved neighbour.
/// Sets `Status::Scratch` and stops if the heap is full after compaction.
pub(crate) fn relax(s: &mut Search<'_>, u: Node) {
    let gu = s.g(u);
    for dir in 0..16 {
        let Some(v) = s.neighbour(u, dir) else { continue }; // outside the corridor or the frame
        // INVARIANT: an edge is passable only if every cell it crosses is (MOB-PASS-V1);
        // `CROSSED[dir]` lists them, so the path can never cut the corner of a wall.
        let Some(pace_sum) = s.pace_sum_if_passable(u, dir) else { continue };
        let Some(e) = edge_tu(pace_sum, s.z(v) - s.z(u), LEN_CLASS[dir], s.table, &s.w, &s.s) else { continue };
        let gv = gu.saturating_add(e).min(s.cost_cap);
        if gv < s.g(v) {
            s.set_g(v, gv);
            s.set_parent(v, dir as u8);
            // DETERMINISM: heap order is (key, node id); node ids follow block-table order,
            // which both kernel sets assign identically before the search starts.
            if !s.heap.push(gv.saturating_add(s.h(v)), v) {
                s.status = Status::Scratch;
                return;
            }
            s.counters.astar_pushes += 1;
        }
    }
}
```

---

## 10. Test plan

**Test allowance** (`test-strategy.md` section 7): up to 70 new tests across all layers, of which up to 2 end-to-end journeys. `test-strategy.md` is binding and overrides this heading where they differ (shared decision 8): one guard tag per test; kernel tests on the Wasm set only, with one parity test per kernel over the property generators; 100 runs per property on pull requests and 10,000 nightly; the full digest matrix on pull requests that touch engine paths and on `main`, two runtimes on other pull requests; journeys by mouse on every pull request, by touch on a pull request only when they use a gesture, and every journey by touch on `main` and the milestone pull request. The end-to-end flows in this heading are written as at most 2 journeys; more needs reserve released by the owner, or redundant tests removed first.

### 10.1 Unit tests with expected values [A]

Fixtures, generated by code (STD-TEST-12): **F-flat** (4,096² cells at 1 m, one surface class, flat); **F-plane-10** (same, rising 10 % to the east); **F-ridge** (a ridge with three observers on one side and a covered approach behind it); **F-maze** (a 2 km wall with one 1-cell gap); plus M2's T-synth-20k. Tobler v1, surface factor 1, no load or light factor unless stated.

| Id | Case | Expected |
|---|---|---|
| T-SLOPE-01 | Generated Tobler table | Index 400 = 1,024; 440 = 1,453; 380 = 860; 360 = 1,024 (−10 % is as fast as flat); table hash equals the committed hash |
| T-COMP-01 | Palette | Sorted ascending; 255 distinct paces gives `MOB_PALETTE_FULL`; a `default` row fills every missing class and is reported |
| T-EDGE-01 | Flat edges | Axis 7,148; diagonal 10,108; knight 15,983 tu (true 7,148, 10,108.8, 15,983.4) |
| T-EDGE-02 | Sloped axis edges | +10 %: 10,142 tu; −5 %: 6,003 tu; slope beyond `max_dir_slope`: no-go |
| T-ROUTE-01 | F-flat, 2,000 cells east | 14,296,000 tu = 1,429.6 s; closed form 1,429.6 s (0.00 %) |
| T-ROUTE-02 | F-flat, 1,414 cells on the diagonal | 1,414 × 10,108 = 14,292,712 tu; closed form 14,293,691 tu (−0.007 %) |
| T-ROUTE-03 | F-flat, (2,000, 1,000) | 1,000 knight steps = 15,983,000 tu; closed form 15,983,400 (−0.003 %) |
| T-ROUTE-04 | F-flat, worst lattice angle (13.28 degrees) | Ratio to the closed form at most 1.0275 |
| T-ROUTE-05 | F-plane-10, 2,000 cells east (uphill) and west (downhill) | East 20,284,000 tu against the closed form 2,028.55 s (−0.008 %); west 14,296,000 tu; east ≠ west proves direction awareness |
| T-ROUTE-06 | F-maze | Route passes the gap; `corridorWidenings` ≥ 1; cost equals the full search |
| T-TIME-01 | Nominal 14,296,000 tu, route error 15.5 % | 1,430 s nominal; range 1,208 to 1,652 s; a leg shorter than `short_leg` uses 26 % |
| T-OBS-01 | Obstacle raster | A diagonal line's cells are 4-connected; an axis-aligned 100 × 50 m polygon with corners on cell centres fills 101 × 51 = 5,151 cells |
| T-SNAP-01 | Waypoint in a lake | Snaps to the first passable cell in ring order; none within 8 cells gives `GOAL_BLOCKED` |
| T-MIG-01 | Frozen v2 bundle | Equals the golden v3 bundle byte for byte |
| T-HASH-01 | `inputsHash` | Flipping each field of section 3.5 changes the hash; reordering JSON keys does not |
| T-EXP-01 | F-ridge exposure | Counts on the covered approach are 0; on the crest 3 |

### 10.2 Property and metamorphic tests (fast-check; STD-TEST-04, -05)

- No route crosses an impassable cell: the supercover of every step is passable (exact and corridor search).
- Exact search: adding an obstacle never lowers cost.
- The eight symmetries of the square grid (with the slope field transformed alike) leave the exact cost unchanged.
- On a flat surface cost(A→B) = cost(B→A); on any surface, the forward A* cost equals the cost-field value at the start computed backward from the goal.
- Uniform cost in a random direction: ratio to the straight line at most 1.0276 (change C8).
- Result and counters are identical for `maxExpansions` 1,000 and 32,768, and for 1, 2 and 3 workers.
- Exposure: adding an observer never lowers a count; permuting observers changes nothing.
- `min ≤ nominal ≤ max` for every time range.
- The command sequence "edit waypoint, undo" restores identical bundle bytes, including when a late `route/set-result` arrives after the undo (it is refused).

### 10.3 Two-pass against full search, and the obstacle chain

On random grids of 256² and 1,024² cells (mixed classes, slopes, obstacles; 200 cases per pull request, 5,000 nightly), with the full search as oracle (STD-TEST-05, differential):

- Corridor cost ≥ full cost, always (asserted).
- Corridor cost ≤ 1.02 × full cost in at least 95 % of cases and never above 1.10 (initial thresholds [E]; T15 calibrates them and the ADR records them).
- **Obstacle chain** (change C7): with obstacle O added, `C_cor(after) ≥ C_full(after) ≥ C_full(before)` is asserted; the rate of cases where `C_cor(after) < C_cor(before)` is reported in the benchmark output and must stay under 1 % [E].

### 10.4 Parity, golden and nightly jobs

- Kernel sets (`test-strategy.md` C4): the kernel tests of 10.1 to 10.3 run on the Wasm set only; the TypeScript set is covered by one parity test per kernel over the property generators and by the start-up self-test.
- Rust against TypeScript: after each kernel call the touched lease or tile bytes are identical; the M2 parity fuzz gains the six kernels; any miss saves a `.kcap` vector (IMP-02, IMP-04).
- Golden: `route verify` on the committed fixtures gives the same `resultHash` on Node 24, Node 26, the Electron terrain worker, and both kernel sets (STD-TEST-07); the full matrix on pull requests that touch engine paths and on `main`, two runtimes on other pull requests (`test-strategy.md` C6).
- Self-test cases 20 to 25 pass at attach; a forced failure switches to the TypeScript set.
- Nightly Miri over `tk-core` on a pinned nightly toolchain, CI only (IMP-28).

### 10.5 GPU path

In CI the shaders run on a software adapter accepted only by a test-build override (GPU-10): zero mismatched cells against CPU R3 on the self-test fixtures. Simulated device loss (`device.destroy()`) re-issues jobs to the CPU; a second loss disables the path. The sentinel test starts the app with `inFlight: true` and expects the toggle off and a notice. A type test proves `DisplayOnly<Raster>` is not assignable to `RouteResultV3` inputs. Real-GPU checks are manual on the reference machine.

### 10.6 End-to-end (mouse and keyboard; touch) and benchmarks

1. Plan a route on F-ridge by clicks, then by taps; the leg table shows a range and the function name.
2. Drag a waypoint (mouse drag; touch long-press drag; tap-then-tap) and read the new time; the preview appears first.
3. Draw an obstacle across the route; the route goes out of date, recompute goes around it; undo restores the bytes.
4. Place three observers by long-press; "Combine all observers"; compare fastest and least exposed: the least-exposed route has fewer exposed seconds.
5. Toggle mobility, cover and concealment layers; switch to Greek; axe-core passes.
6. Settings: GPU toggle shows "Unavailable" on CI with its reason.

Benchmarks: every entry of section 5.1 and the counter gates of 5.5.

---

## 11. Security and offline

| Addition | Risk | Check |
|---|---|---|
| WebGPU in a worker | Driver faults can take down Chromium's GPU process, which MapLibre shares | Off by default; software adapters rejected; no unsafe switch ever added (GPU-01); crash sentinel; `webglcontextlost` restore on the map (GPU-07) |
| Our own WGSL shaders | Compiled from bundled strings only | No shader text from files or scenarios; CSP unchanged |
| Obstacle geometry from scenarios and imports | A huge polygon could stall a worker | Vertex and area limits with `OBSTACLE_TOO_LARGE`; rasterisation in a worker with cancellation |
| Route results in scenario files | A crafted file could claim false times | Results are shown as stored but marked "unverified" until `inputsHash` matches the current inputs; `route verify` recomputes |
| Kernel inputs from shared memory | Out-of-range offsets | Checked builds assert every offset is inside its lease (`NOT_PINNED`, `BAD_PARAMS`); fuzzing covers parameter blocks |
| Nightly toolchain for Miri | Supply chain | Used only in one CI job, pinned by date, never in a product build |
| No new npm package or crate | | Licence report and `cargo-deny` unchanged; the offline zero-request test runs the route and exposure flows, the GPU detection included |

---

## 12. Work breakdown

Each task is one pull-request-sized commit series on `milestone/m5`. Size in working days [E].

| Task | Content | Depends on | Days |
|---|---|---|---|
| T1 | Mobility table schemas, defaults, compile, slope-table generator, `MOB-*` declarations | M3 | 3 |
| T2 | Scenario v3 schemas, `v2-to-v3`, commands, indexer v3 | T1, M4 | 3 |
| T3 | Layout v3: table blocks, derived kinds, counters, ABI 4, generated files | T1, M2 | 1.5 |
| T4 | `tk_class_tile` and twin; obstacle raster; derived-tile integration and stamps | T3 | 3 |
| T5 | Mobility, cover and concealment layers in the panel (CPU display path) | T4 | 2 |
| T6 | Land-cover summary kernel, sweep job, coarse tier | T3 | 2.5 |
| T7 | Edge function, `tk_astar_run` with heap, twin, F-* fixtures, T-EDGE and T-ROUTE tests | T3 | 4 |
| T8 | Full-search oracle; two-pass and obstacle-chain property suites | T7 | 2 |
| T9 | Planner: snap, corridor, `tk_route_blocks`, widening ladder, chunks, cancellation | T6, T7 | 3 |
| T10 | Bucket-queue variant and decision (ADR) | T9 | 1.5 |
| **Review stop A** | Owner reviews the 2 km and 20 km numbers, the open-list ADR and the slope tables (Langmuir constants checked) | T10 | |
| T11 | `tk_route_measure`, time range, `inputsHash`, route cache, cost fields | T9 | 2.5 |
| T12 | Exposure job and `tk_exposure_accumulate`; exposure seconds; least-exposure variant; exposure of a drawn line (scope 15) | T11, M2 | 3.5 |
| T13 | Route tool (`R`), route panel, observers, obstacle roles, "copy to avenue", "Seen from…" on a drawn line (mouse and touch) | T5, T11, T12 | 5.5 |
| T14 | Benchmarks and gates; three-level schedule decision (ADR) | T13 | 2 |
| T15 | Threshold calibration for section 10.3; parity fuzz additions; Miri job | T8, T12 | 1.5 |
| T16 | Idle precompute | T12 | 1 |
| T17 | GPU path: detection, shaders, self-test, benefit test, device loss, toggle, CI adapter | T14 | 6 |
| T18 | Greek, accessibility pass, docs, AGENTS, ADRs, demo script | all | 2 |
| **Review stop B** | End-of-milestone review: gates, demo, the out-of-date and GPU behaviours | T18 | |

Total about 49 days [E], L plus the GPU path (GPU-09: 5 to 8 days) and the second implementation of each kernel. T17 starts only after T14 shows the CPU path passing its gates (shared decision 3.8).

---

## 13. Risks, open questions and fallbacks

### 13.1 Risks

| Id | Risk | Fallback |
|---|---|---|
| R1 | 2 km worst case at 190 ms leaves 5 % margin [E] | Bucket queue (T10); first corridor r = 1; then three levels for legs over 1 km |
| R2 | 20 km two-pass at 1.9 s [E] | Three-level schedule (built in; change C5); then cost-field reuse for repeated goals |
| R3 | The corridor misses a narrow gap | Widening ladder to a bounding-box search; F-maze test; status says how far it widened |
| R4 | Two-pass cost exceeds the 1.02 threshold too often | Wider first corridor; thresholds are calibrated and shown to the owner, never silently loosened |
| R5 | Optimistic coarse tier steers into slope no-go areas | Widening handles it; if T-synth shows frequent widenings, add a coarse "steepest band" bit to the summary |
| R6 | Exposure gate on one worker if the M2 viewshed exceeds 95 ms | Two workers on 4 cores (change C6); preview tier first |
| R7 | WebGPU unavailable or no benefit on most target machines (GPU-12) | Nothing depends on it; the CPU path is the product |
| R8 | 64-bit emulation in WGSL slows the GPU path below the benefit threshold | The path reports "no benefit" and stays off |
| R9 | Merging collinear steps leaves lattice zigzags that look odd | Any-angle smoothing with re-costing is a later change behind a new `MOB-*` version; times are already honest |
| R10 | Langmuir's constants unverified (section 3.2) | Checked at review stop A before the table is committed |

### 13.2 Assumptions about work this writer could not read

| From | Assumed |
|---|---|
| M2 (headings 9 to 14 unwritten) | `DerivedTileStore.ensure` builds stale tiles inside a pool job, and `registerKind` accepts 32 new kinds; the job board lets a sequential job re-queue itself after a chunk (`MORE`); status codes 7 to 10 are free |
| M4 (no plan) | Scenario v2 holds graphics with a type id, geometry in `LatLonE8` and an open properties slot for `mobilityOverride`; graphics for obstacles, avenues of approach and key terrain exist in the M4 coverage table; M4's command union is extended the same way as M3's |
| M1 | The long-press menu accepts new items from features; the live overlay draws the preview line |
| M0 | The module check can list kernel functions that must hold no float opcode |

### 13.3 Open questions for the owner

1. Which movement types ship as placeholders: only `foot` and `wheeled`, or also `tracked`?
2. Are the GPS-study time errors (26 % and 15.5 %, recreational walkers) acceptable defaults until you supply your own?
3. Should the least-exposure weight be a free number or three named presets (low, medium, high)?
4. The Route key is `R` (owner's card, 24 December 2026; shared decisions 2.16); M1's range rings are on `C`.
5. A line that M1 draws along the map's roads (ADR-0058) is not a planned route: it knows no load, slope, exposure or time. The interface never calls it a route, and the route panel offers "Start from this line", which takes its points as waypoints; whether that is built is decided at T00 with the owner.

---

## 14. Exit checklist

- [ ] `pnpm check` green on Windows and Linux; offline zero-request test and licence report green.
- [ ] Budgets of section 5.1 met on the reference machine with the Wasm set; TypeScript set recorded; no regression over 15 %.
- [ ] Counter gates of section 5.5 equal; equal for 1, 2 and 3 workers.
- [ ] T-ROUTE-01 to -06 pass (closed forms within 2.75 %); property, differential and obstacle-chain suites pass at their calibrated thresholds.
- [ ] Parity fuzz clean; `route verify` hashes equal on Node 24, Node 26 and Electron; self-test cases 20 to 25 pass; Miri nightly green.
- [ ] Least-exposure route has fewer exposed seconds than the fastest on F-ridge.
- [ ] v2 to v3 migration golden passes; the aggregate-company fixture loads and renders.
- [ ] GPU self-test passes on the CI software adapter; device-loss and sentinel tests pass; GPU state "Unavailable" handled.
- [ ] End-to-end flows of section 10.6 pass by mouse and by touch, in English and Greek, with axe-core.
- [ ] READMEs, AGENTS updates, `docs/assumptions/mobility.md` and the ADRs merged.
- [ ] A drawn line over F-ridge shows the same seen and hidden cells as single sight lines along it (scope 15).

**Demo script** (`docs/demos/m5.md`). Open the sample pack and the fictional platoon scenario. Choose "foot", conditions dry, day, no load; switch on the mobility, cover and concealment layers. Plan a route of three waypoints across the sample area; read each leg's time range and the function named beside it. Drag the middle waypoint and read the new time. Draw an obstacle across the route; see the route go out of date, recompute, and pass around it. Place three observers on the ridge, combine them, plan the least-exposed variant and compare it with the fastest: travel time and exposed seconds side by side. Open the performance overlay and read the last route's expansions and time. Finally, run `pnpm tools route verify` on the saved scenario and show the matching hashes.
