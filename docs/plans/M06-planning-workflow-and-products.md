# M6 Platoon planning workflow and products: technical plan

Written 9 December 2026. This plan is bound by `tech-plans/00-shared-decisions.md` (cited as "shared decisions") and follows its 14 headings. It implements milestone M6 of `build-plan/01-milestones.md`. Rule and pattern ids (`STD-…`, `PERF-…`, `SIM-…`, `WASM-…`, `GPU-…`, `IMP-…`, `DB-…`) refer to the research files R1 to R5. Figures are labelled **[A]** arithmetic shown here, **[E]** estimate to be confirmed by benchmark, **[F]** taken from a cited file.

The tool is a planning and analysis aid. This plan covers software only. Fire control elements are planning records and drawings placed by the planner; the plan covers their data model, drawing and printing, and nothing else. Model content for engagement outcomes belongs to the owner and appears nowhere below.

Abbreviations used: FSD (Feature-Sliced Design), IPC (inter-process communication), CSP (content security policy), ADR (architecture decision record), DTG (date-time group), UTC (Coordinated Universal Time), MGRS (Military Grid Reference System), UTM (Universal Transverse Mercator), SVG (Scalable Vector Graphics), PNG (Portable Network Graphics), ICU (International Components for Unicode, here its message format), R2 and R3 (the two viewshed algorithms of M2: R2 walks one ray per perimeter cell, R3 one ray per cell).

---


**Foundation review additions (10 December 2026).** Owner decisions in `00-shared-decisions.md` sections 2.10, 2.11 and 6 add these items to this milestone. The plan's first reconcile task folds them into its headings, work breakdown and exit checklist:
- The append-only, hash-chained export and import log (shared decisions 2.10, sensitive data c); every print carries the scenario `marking`.
- Review S4 (complete order package, echelons) is an owner item for this milestone.

## 1. Outcome and scope

### 1.1 Goal

Take a fictional mission from receipt to a printed order package, in English and Greek, with no network, on the 4 to 6 core, 8 GB target.

### 1.2 In scope

1. Scenario version 4: workflow state, time plan, mission analysis, task organisation, movement legs, positions, fire control elements, battle drill assignments, product records.
2. The doctrine pack format, version 1: an editable bundle that carries the guided workflow as data, time-plan milestones, order and product templates in English and Greek, and battle drill templates. A fictional sample pack ships first.
3. Catalogue migration `0005_doctrine` and scenario indexer version 4.
4. The guided workflow as an explicit state machine, with a proof obligation that no undefined state is reachable.
5. The one-third, two-thirds time plan and light data (sun and moon), computed offline with deterministic math.
6. Screens: Troop leading procedures; Task organisation and movement; Fire control; Generated products.
7. Ten generated products behind one generator interface (table below), each with a stored hash of its inputs so that a stale product is flagged.
8. The print pipeline: Electron print-to-PDF in a hidden window, banner on every page, bundled fonts that cover Greek.
9. A disk cache for reference rasters only (IMP-17) and idle-time precompute (IMP-16).
10. A radio check between two places, as advice: what the ground does to the link, and an estimate of the signal if it passes its test (owner, 25 December 2026; [`radio-check.md`](radio-check.md), binding).

The build plan says "ten products" in its risk line and names seven families in its scope line. This plan fixes the ten as follows. Rows 8 to 10 are direct sheets of data the workflow already holds; they are my reading of the count and are listed as an open question in section 13.

| # | Kind key | Subject | Terrain compute | Source of layout |
|---|---|---|---|---|
| 1 | `range-card` | one position | sector viewshed, sight lines | fixed layout |
| 2 | `sector-sketch` | one unit (squad or platoon) | composes its positions' rasters | fixed layout, SVG |
| 3 | `fire-plan` | mission | none | fixed table |
| 4 | `casevac-plan` (casualty evacuation plan) | mission | none | doctrine pack template |
| 5 | `comms-plan` (communications plan) | mission | radio links (`radio-check.md`) | doctrine pack template |
| 6 | `order` | mission, per language | none | doctrine pack template |
| 7 | `overlay` | mission | none | fixed layout, SVG at true scale |
| 8 | `time-plan` | mission | none | fixed table |
| 9 | `task-organisation` | mission | none | fixed chart |
| 10 | `movement-table` | mission | none | fixed table |

### 1.3 Out of scope

Animation and simulation (M7, M8). Any model of engagement outcomes. Execution of battle drills (M11 executes the templates that M6 stores). A basemap raster under the printed overlay (section 13, question 3). A full in-app editor for workflow transition tables: M6 edits pack text in the app and pack structure as files with validation. Networking. Free-form document layout: every product is a fixed template, as the build plan states.

### 1.4 What M6 receives, and what it assumes about it

The M0, M1 and M3 plans are complete and their names are used below. The M2 plan is written through its heading 8, the M5 plan through its section 3.7, and no M4 plan exists yet; for those the names come from the parts written, the build plan and the shared decisions. Task T00 (section 12) checks each row against the merged code and records differences before work starts.

| From | Interface used (source) |
|---|---|
| M0 | `defineChannel` and `registerChannel` (M0 7.4); the root registry of `app://bundle` (`main/protocol/roots.ts`); `budgets.json` and `pnpm bench:gate` (M0 3.2, 5.5); ICU messages (STD-I18N-01); database thread, migration runner, `0001_foundation` (DB-39); the `Hasher` port and TypeScript SHA-256 (`domain/src/hash/`) |
| M1 | `mgrsFromGeodetic` in the point's true zone, `gridBearing`, `gridConvergenceAt`, `wmmDeclination`, `magneticFromTrue`, `bearingToMils` (M1 7.1); `PackFrame` and `gridMmFromGeodetic`; the bundled interface font under `assets/fonts/`, which covers Greek; the long-press gesture recognizer |
| M2 | `TerrainService.viewshed()` with `algorithm: 'r2' \| 'r3'`, optional azimuth limits and `targetHeightMm`, and `losBatch()` (M2 7.1); `KernelSet.viewshedR2Sector`, `viewshedR3Rows`, `classifyClearance` (M2 7.2); the viewshed texel `reqCm`, `crit`, `rank`, `cls` (M2 3.6); job classes and `cancelEpoch` streams (M2 4.14); `LayerCachePort` with a disk tier reserved for M6 (M2 2.4); `domain/det-math` with `sin`, `cos`, `atan2`, `asin`, `acos` built from the exact subset (SIM-DET-07); `0003_cache` and `cache_entry` (M2 3.10) |
| M3 | Bundle v1, CPF-1 canonical writer, `ScenarioStore.dispatch` with Immer inverse patches, journal (IMP-19); ids from the scenario counter `nextId`; positions as `LatLonE8`; capability rows with status `placeholder`, `sourced`, `validated`; the assumption hash; the export banner setting; `0004_scenario` with the `template` table and the reserved columns `workflow_step` and `n_stale_products` |
| M4 | Graphics with geometry in WGS 84 integers; phases, tasks and courses of action; multipoint rendering to GeoJSON in the symbology worker; the virtualised synchronisation matrix (assumed, no plan yet) |
| M5 | Scenario v3 routes with `LegResultV3.timeS` ranges and the slope function used; `migrations/v2-to-v3.ts`; the idle precompute plan (`terrain/src/precompute/idle-plan.ts`) and the `analysis.idlePrecompute` setting (M5 3.5, 3.7) |

M2's `ViewshedParams` already carries left and right limit vectors and an inner radius for both R2 and R3 (M2 3.7, 4.7, 4.8), and `tk_classify_clearance` already returns a class raster with counts (M2 4.6). M6 therefore adds no Rust kernel.

### 1.5 What M6 hands on

- To M7: `MovementLeg` records with start and end times, route reference, formation id and technique id; H-hour from the time plan; fire control elements with active times; and the doctrine pack slot `formations.json`, whose schema is the one in M7 section 3.1. M7 raises a conflict when a leg is planned faster than its route estimate; M6 already computes and shows that flag.
- To M8: `lightBandAt(utcS, point)` in `domain`, the "conditions" stage of the accuracy file, section 5.
- To M11: `BattleDrillTemplate` with ordered steps and structured completion conditions (R3 SIM-RUL-01: rules choose, templates sequence).
- To M12 and M14: the print port and the static print document builder, reused for reports.

### 1.6 Changes against the approved build plan

| # | Build plan text | Change | Why |
|---|---|---|---|
| 1 | Work package 2: state machine in `app:entities/workflow` | The pure reducer and its definition schema live in `domain/src/workflow/`. `app:entities/workflow` holds selectors and hooks only | STD-FSD-05: entity slices are thin and rules live in `domain`. The catalogue indexer in the main process and the `tools` validator need the same reducer, and neither may import the renderer |
| 2 | "Workflow state machine" with no library named | A hand-written, table-driven reducer. XState 5 is rejected | Section 4.1 and R3 SIM-WFL-02 |
| 3 | No database | Migration `0005_doctrine`; scenario indexer version 4 | Shared decisions 3.6 and 3.9 item 3; R5 DB-58 |
| 4 | Work package 5: generator in `terrain` and `app:features/generate-product` | Split in three: raster and sight-line data in `terrain`; pure product builders in `domain/src/products/`; the sketch SVG tree in `symbology`, built in its worker | Keeps string building for nine sketches off the main thread and makes the "cell for cell" test a Node unit test |
| 5 | "Sketches are SVG" | Unchanged, with one refinement: the dead-space layer inside each SVG is an embedded 2-bit indexed PNG at one pixel per terrain cell | Exactness and size (section 4.7). A vector trace of noisy 1 m terrain would be megabytes per sketch [E] |
| 6 | Gate "nine range cards in 500 ms" | Measured on the draft tier (R2 by sector plus batched sight lines). A reference tier (R3 by sector) follows in the background and is the default for print | `03-performance.md` names R3 as the source for printed products. Nine R3 sectors at 800 m cost about 4 s of CPU [E, section 5.2], which cannot fit 500 ms. The split keeps both statements true. Owner question 1 |
| 7 | Not in the build plan | Disk cache for reference rasters (IMP-17) and idle precompute (IMP-16) | Shared decisions 2 item 1; R4 section 14 |
| 8 | Not in the build plan | Products are always computed on the CPU, even when a GPU layer is on screen | GPU-02 |
| 9 | Not in the build plan | Local time offsets are resolved in `app` and stored in the scenario, so `domain` computes civil time with integers | `Intl` and `Date` are banned in `domain` (STD-TS-13); Greece changes offset twice a year |
| 10 | One review at the end | Two review stops (PA-10), defined in section 12 | The milestone is XL |

No build-plan item is dropped.

---

## 2. Architecture

### 2.1 Packages and responsibilities

| Package or slice | Adds at M6 | Must not |
|---|---|---|
| `domain` | Scenario v4 schemas and migration; workflow definition, reducer and validator; time plan; civil time and DTG; light data; doctrine pack schemas; product generators (collect, hash, build); render-neutral product documents | Import `terrain`, the DOM, Node, a database. Use `Date`, `Intl`, banned `Math` |
| `terrain` | Range-card batch job (draft and reference tiers), classification, sector composition, reference raster codec; radio check (`radio-check.md`) | Format text; know about products beyond `RangeCardData` |
| `symbology` | Sketch and overlay SVG node trees; indexed PNG encoder; fire control element geometry to GeoJSON | Import `terrain`. Run on the main thread |
| `crates/tk-core`, `crates/kernels-wasm` | Nothing new. M6 calls `tk_viewshed_r2_sector`, `tk_viewshed_r3_rows`, `tk_los_batch` and `tk_classify_clearance` from M2 | Gain an export for product layout or text |
| `app` main | `0005_doctrine.sql`; doctrine pack indexer and repository; scenario indexer v4; print service with hidden window; layer cache disk tier | Let the renderer name a path |
| `app` renderer | Four screens; product layouts; print composer; generation orchestrator | Hold document state outside the scenario command store |
| `tools` | `doctrine:validate`, `doctrine:pack`, `products:hash`, `products:build`, `light:table`, `light:import-reference`; benchmarks | Open the catalogue (DB-15) |

### 2.2 Module map

```
packages/domain/src/
  planning/schema.ts                  Zod schemas for every v4 collection (schema sub-project, STD-TS-12)
  planning/ids.ts                     LegId, PositionId, FceId, AnalysisItemId, DrillAssignmentId brands
  scenario/migrations/v3-to-v4.ts     pure migration step, added to the M3 registry
  scenario/validate.ts                (M3, extended) referential checks for the v4 collections
  workflow/definition.ts              WorkflowDef schema and validateWorkflowDef()
  workflow/state.ts                   WorkflowState, WorkflowEvent, Effect
  workflow/transition.ts              transition(), wellFormed(), rebase()
  workflow/table.ts                   transitionTable() for tests and documents
  time/civil.ts                       daysFromCivil(), civilFromDays(), localCivil()
  time/dtg.ts                         formatDtg(), parseDtg()
  time/time-plan.ts                   computeTimePlan()
  light/sun.ts  light/moon.ts         positions from det-math
  light/events.ts                     lightForDay(), lightBandAt()
  doctrine/schema.ts                  DoctrinePackV1 and its parts
  doctrine/load.ts                    parse, cross-file checks, content hash
  products/kinds.ts                   ProductKind, ProductRecord, ProductDataBlock
  products/generator.ts               ProductGenerator interface, generateProduct() pipeline
  products/registry.ts                the explicit list of ten generators
  products/radio-check.ts             RadioCheckCompute port and its result (radio-check.md)
  products/generators/<kind>.ts       one file per kind
  products/inputs-hash.ts             canonInputs to SHA-256, group hashes
  products/stale.ts                   staleProducts()
  products/range-card-data.ts         RangeCardData, SectorClass (shared by terrain and symbology)
  products/product-doc.ts             ProductDoc: language-neutral document model
packages/terrain/src/radio/           ground check, signal model (radio-check.md sections 2, 3)
packages/terrain/src/products/
  range-card-batch.ts                 planRangeCards(), runRangeCards(): viewshed and losBatch jobs, result collection
  compose-sectors.ts                  union of position class rasters for a unit sketch
  reference-raster-codec.ts           TKVR file encode and decode
packages/symbology/src/sketch/
  svg-node.ts                         SvgNode type, serializeSvg()
  sketch-tree.ts                      buildRangeCardSketch(), buildSectorSketch()
  overlay-tree.ts                     buildOverlay()
  png-indexed.ts                      encodeIndexedPng2bit(), decode for tests
  fire-control-geojson.ts             sector wedge and reference point features
packages/app/src/
  ipc-contract/doctrine.ts  print.ts  layer-cache.ts
  main/storage/migrations/0005_doctrine.sql
  main/storage/indexers/doctrine-pack-indexer.ts  scenario-indexer.ts (version 4)
  main/ipc/handlers/doctrine.ts  print.ts  layer-cache.ts
  main/storage/repos/doctrine-repo.ts
  main/print/print-service.ts         hidden window, printToPDF, save
  main/print/print-root.ts            one-shot app://bundle/~print/<token>/ root in the M0 root registry
  main/cache/layer-cache-disk.ts      files under userData/cache, cache_entry rows
  renderer/pages/plan/                routes to the four screens
  renderer/widgets/tlp-steps/         step list, step panel, time plan, mission analysis
  renderer/widgets/task-organisation/ tree, drag, movement legs
  renderer/widgets/fire-control/      element list, map tools, position panel
  renderer/features/generate-product/ orchestrator, layouts, preview, product list
  renderer/features/print-package/    package dialog, progress, export
  renderer/features/manage-doctrine-pack/  pick, import, duplicate, edit text
  renderer/entities/workflow/         selectors, useWorkflow(), dispatchWorkflow()
  renderer/entities/product/          product selectors, stale badge
  renderer/entities/position/         position selectors, marker
  renderer/shared/print/              PNode, toHtmlString(), PNodeView, print CSS, PrintPort adapter
  renderer/shared/api/doctrine.ts  layer-cache.ts
packages/tools/src/doctrine/  products/  light/  bench/products/
doctrine/sample-fictional/            the built-in pack (source form)
```

`entities/product` and `entities/position` each have two consumers from the start (a widget and a feature), so they pass Steiger's `fsd/insignificant-slice`. `features/manage-doctrine-pack` starts with one consumer (the Troop leading screen); under STD-FSD-03 its code may begin in `pages/plan` and move when the library screen at M14 becomes the second consumer.

### 2.3 Processes and threads

| Where | Work |
|---|---|
| Renderer main thread | React screens, command dispatch, workflow transitions, time plan and light data (under 3 ms [E]), input hashes in idle tasks, print document composition yielding every 5 ms (PERF-MEM-10) |
| Terrain workers (1 to 2 on 4 cores, 3 on 6; PERF-MEM-08) | Range-card batches; reference rasters at background priority |
| Symbology worker (on demand) | Sketch and overlay node trees, PNG encoding, unit icons |
| Main process | IPC handlers, save dialogs, the print service |
| Catalogue worker thread in main | `doctrine_pack` rows, scenario indexer v4, `cache_entry` accounting (DB-14) |
| Hidden print window (a second renderer process, created on demand, destroyed after 30 s idle) | Lays out the static print document; runs no script |

The sim worker is not started on planning screens (R2 section 0), which frees a core for a second terrain worker while a package is generated.

### 2.4 Ports

| Port (interface in) | Adapters |
|---|---|
| `DoctrineRepository` (`domain`) | preload bridge in `shared/api`; SQL plus files in main; in-memory for tests (STD-PAT-11) |
| `RangeCardCompute` (`domain/products`) | terrain worker client; direct in-process kernel for Node tests and `tools` |
| `RadioCheckCompute` (`domain/products`) | terrain worker client; in-process for Node tests and `tools` (`radio-check.md` section 6) |
| `SketchRenderer` (`domain/products`) | symbology worker client; in-process for tests |
| `LayerCachePort` (`terrain`) | memory tier (M2); disk tier through IPC; no-op for tests |
| `PrintPort` (`shared/print`) | IPC to the main print service; a fake that records the document for tests |
| `ProductClock` (`domain/products`) | wall clock in `app`; fixed value in tests. Used only for the "printed at" line |

### 2.5 Data flow

**Editing.** A form or a drop creates a command. The M3 command store applies it to the scenario document, journals it and pushes an undo entry. A workflow event is one such command (`workflow/dispatch`): its handler calls `transition()` and stores the returned state, so undo restores the previous workflow state byte for byte. After each committed command a coalesced idle task recomputes the input hashes of the products whose collections the command touched and updates the stale flags.

**Generating.** `generatePackage()` asks each selected generator for its inputs and hash. Products whose stored hash still matches are reused. Terrain-based products become one batch: `planRangeCards()` turns every position into one sector `ViewshedRequest` and all target reference points into one `LosPair` block, and `runRangeCards()` submits them to the M2 `TerrainService` in the `interactive` class on one cancel stream. The workers claim sectors and rows from the shared job board, so nine cards spread over every worker with no message per chunk (M2 4.14). Each finished raster is classified by `tk_classify_clearance` at the position's target height. Class rasters go to the symbology worker, which returns SVG node trees. Template-based products are built on the main thread from the document alone.

**Printing.** The composer turns each `ProductDoc` and SVG tree into one static HTML document string through `toHtmlString()`, which escapes all text. The string goes to main over IPC. Main registers it once under a one-shot root `app://bundle/~print/<token>/` in the M0 root registry, loads it in the hidden window, calls `printToPDF` with the banner in the page header and footer, shows a save dialog and writes the file. The renderer never sees a path.

**Staleness.** Each product record stores the SHA-256 of its canonical inputs. After a committed command, an idle task recomputes only the group hashes of the collections the command touched (section 4.9), then the products that read those groups, and updates the stale badges and the `n_stale_products` count written at the next save. Nothing is regenerated without a user action.

**Caching.** Reference rasters are looked up by their M2 layer key: memory tier first, then the disk tier through `layer-cache:get`, and only then computed. A computed reference raster is written to the disk tier by main and recorded in `cache_entry`. Draft rasters stay in memory. When the person has been idle for 500 ms, the M5 idle plan gains one item: reference rasters for positions whose card is stale or draft (IMP-16).

### 2.6 Kernels and jobs used

| Product step | Call (M2) | Class and stream | Tier |
|---|---|---|---|
| Sector visibility per position | `TerrainService.viewshed({ algorithm: 'r2', limits, radiusMm })` | `interactive`, stream `products` | Draft |
| Same, for print | `viewshed({ algorithm: 'r3', limits, targetHeightMm })`, rows chunked | `interactive` when asked, `background` when idle | Reference |
| Class raster and counts | `classifyClearance` with the margin table, run as a last job phase that M6 adds to `viewshed-job.ts` behind a new request field `classifyAtTargetMm` | inside the same job | Both |
| Reference point lines | one `losBatch` of every position and point pair, both directions | `interactive`, stream `products` | Both (exact either way) |
| Profile strip on a card (optional field) | `profile` | `interactive` | Both |

---

## 3. Data design

### 3.1 Scenario bundle v4

Version 4 adds eleven content files and one capability table to the M3 bundle layout (M3 3.2); all are CPF-1, integers only, no time stamps, sorted by id, and inside the content hash. `scenario.json` gains one field, `doctrine`.

| Path | Content |
|---|---|
| `planning/workflow.json` | Workflow state (null until a doctrine pack is chosen) |
| `capability/weather-effects.csv` and its history file | Limits of the weather effects chart (`weather-and-conditions.md` sections 2.3, 6), placeholder defaults added by `v3-to-v4` |
| `conditions/fog-areas.json` | Local fog areas (`weather-and-conditions.md` section 2.2) |
| `planning/time-plan.json` | Receipt time, H-hour, zone offsets, milestone overrides, light point |
| `planning/mission.json` | Mission statement and analysis items with map links |
| `planning/task-organisation.json` | Command relationships and roles per course of action |
| `planning/movement-legs.json`, `planning/positions.json`, `planning/fire-control.json`, `planning/drills.json` | As named |
| `planning/radio-links.json` | Radio links that the planner checks (`radio-check.md` section 5); left out when there are none |
| `products/records.json` | One record per generated product: inputs hash, output hash, tier |

Zod sketches. Ids come from the scenario counter (M3 3.3, SIM-EDT-03); collections are `{ byId, order }` as in M5. `.describe()` texts are omitted for space (STD-CMT-21).

```ts
const UtcS   = z.int().min(0).max(4_102_444_800);       // UNITS: seconds since 1970-01-01T00:00:00Z; leap seconds ignored
const Bam32  = z.int().min(0).max(0xffff_ffff);          // UNITS: grid bearing, 2^32 per turn, clockwise (M1 GridBearing)
const PackRef = z.strictObject({ uid: z.string(), contentHash: Hex64, version: z.string().max(32) });

export const ScenarioHeaderV4 = ScenarioHeaderV3.extend({ schemaVersion: z.literal(4), doctrine: PackRef.nullable() });

export const StepStatus = z.enum(['locked', 'available', 'active', 'done', 'skipped', 'review']);
export const WorkflowStateV4 = z.strictObject({
  def: z.strictObject({ id: AsciiKey, version: z.int().min(1), hash: Hex64 }),
  steps: z.array(z.strictObject({ key: AsciiKey, status: StepStatus, note: UserText(200) })).max(32),   // definition order
  focus: AsciiKey.nullable(),
  seq: z.int().min(0),                                   // accepted events; every accepted event changes the bytes
}).nullable();

export const TimePlanV4 = z.strictObject({
  receivedUtcS: UtcS.nullable(), hHourUtcS: UtcS.nullable(),
  zone: z.strictObject({ name: z.string().max(64),        // 'Europe/Athens', for display only
    offsets: z.array(z.strictObject({ fromUtcS: UtcS, offsetMin: z.int().min(-720).max(840) })).min(1).max(16) }),
  overrides: z.array(z.strictObject({ key: AsciiKey, atUtcS: UtcS })).max(64),   // milestones moved by the planner
  lightPointE8: LatLonE8.nullable(),                     // null = scenario origin
});

const MapLink = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('graphic'), id: GraphicId }), z.strictObject({ kind: z.literal('route'), id: RouteId }),
  z.strictObject({ kind: z.literal('position'), id: PositionId }), z.strictObject({ kind: z.literal('unit'), id: UnitId }),
  z.strictObject({ kind: z.literal('point'), posE8: LatLonE8 }),
]);
export const AnalysisItemV4 = z.strictObject({ id: AnalysisItemId, category: AsciiKey,   // from the pack's analysis.json
  text: UserText(2000), links: z.array(MapLink).max(32) });
export const MissionV4 = z.strictObject({ statement: UserText(2000), coaId: CoaId.nullable(),
  items: z.strictObject({ byId: z.record(AnalysisItemId, AnalysisItemV4), order: z.array(AnalysisItemId).max(500) }) });

export const TaskOrgRowV4 = z.strictObject({ unitId: UnitId,
  commandedBy: UnitId.nullable(),                        // null = as in the order of battle
  relationship: AsciiKey,                                // from the pack's relationship list
  roleKey: AsciiKey.nullable(), taskIds: z.array(TaskId).max(16) });
export const TaskOrganisationV4 = z.record(CoaId, z.array(TaskOrgRowV4).max(1024));   // rows sorted by unitId

export const MovementLegV4 = z.strictObject({
  id: LegId, coaId: CoaId, unitId: UnitId, routeId: RouteId, phaseId: PhaseId.nullable(),
  startUtcS: UtcS, endUtcS: UtcS,                        // INVARIANT: endUtcS > startUtcS (checked in validate)
  formationId: z.string().regex(/^fmn\.[a-z0-9.-]+$/), techniqueId: z.string().regex(/^tech\.[a-z0-9.-]+$/),
  childFormations: z.record(z.string().regex(/^\d+$/), z.string().regex(/^fmn\.[a-z0-9.-]+$/)).optional(),
});

export const PositionV4 = z.strictObject({
  id: PositionId, coaId: CoaId, label: UserText(30),
  holder: z.discriminatedUnion('kind', [z.strictObject({ kind: z.literal('unit'), id: UnitId }),
                                        z.strictObject({ kind: z.literal('entity'), id: EntityId })]),
  role: z.enum(['primary', 'alternate', 'supplementary']),
  posE8: LatLonE8, eyeHeightCm: z.int().min(0).max(1000), targetHeightCm: z.int().min(0).max(1000),
  sector: z.strictObject({ left: Bam32, right: Bam32 }), // clockwise from left to right; equal values = full circle
  maxRangeM: z.int().min(50).max(4000),
  rangeFrom: z.discriminatedUnion('kind', [z.strictObject({ kind: z.literal('manual') }),
    z.strictObject({ kind: z.literal('capability'), table: AsciiKey, row: AsciiKey, col: AsciiKey })]),
  trps: z.array(FceId).max(8), fpl: FceId.nullable(),
});

export const FceKind = z.enum(['trp', 'priority-target', 'trigger-line', 'engagement-area', 'fpl', 'no-fire-area']);
export const FireControlElementV4 = z.strictObject({
  id: FceId, coaId: CoaId, kind: FceKind, label: UserText(30), number: z.int().min(0).max(9999),
  ownerUnitId: UnitId.nullable(), positionId: PositionId.nullable(),
  geometry: z.discriminatedUnion('type', [
    z.strictObject({ type: z.literal('point'), c: LatLonE8 }),
    z.strictObject({ type: z.literal('line'), c: z.array(LatLonE8).min(2).max(64) }),
    z.strictObject({ type: z.literal('area'), c: z.array(LatLonE8).min(3).max(256) })]),
  sidc: Sidc.nullable(),                                 // drawn through the M4 multipoint path when set
  activeFromUtcS: UtcS.nullable(), activeToUtcS: UtcS.nullable(), note: UserText(500),
});

export const DrillAssignmentV4 = z.strictObject({ id: DrillAssignmentId, coaId: CoaId, unitId: UnitId,
  drillId: z.string().regex(/^drill\.[a-z0-9.-]+$/), drillVersion: z.int().min(1), enabled: z.boolean() });

export const ProductRecordV4 = z.strictObject({
  id: ProductId, kind: ProductKind, lang: z.enum(['en', 'el']),
  subject: z.discriminatedUnion('kind', [z.strictObject({ kind: z.literal('mission'), coaId: CoaId }),
    z.strictObject({ kind: z.literal('position'), id: PositionId }), z.strictObject({ kind: z.literal('unit'), id: UnitId })]),
  generator: z.strictObject({ kind: ProductKind, version: z.int().min(1) }),
  inputsHash: Hex64, outputHash: Hex64,                  // SHA-256 of the canonical ProductDoc plus its raster bytes
  tier: z.enum(['none', 'draft', 'reference']),
  rasterKeys: z.array(Hex64).max(16),                    // M2 layer keys; lets the disk tier pin what a product used
});
```

Rules checked by `scenario/validate.ts` beyond shape: geometry type matches the element kind (point for `trp` and `priority-target`, line for `trigger-line` and `fpl`, area otherwise); an `fpl` element names a position; every link, leg, position and assignment names an existing record in the same course of action; leg times are ordered; a capability `rangeFrom` names an existing cell; formation, technique and drill ids exist in the chosen pack (a `ValidationIssue`, not a hard error, so a scenario still opens when its pack is missing). Product records are written only by the `product/record` command, never edited.

### 3.2 Doctrine pack v1

A doctrine pack is an editable bundle in the M3 style: a folder `<name>.dpack/` or a zip `<name>.dpackz`, CPF-1 files, one manifest with a SHA-256 per file and a content hash over the content files. The built-in pack `doctrine/sample-fictional/` is copied into the ASAR archive and catalogued under the built-in library root. It is flagged `fictional: true`: every step name, milestone fraction, template text and drill in it is a neutral placeholder. Real doctrine is the owner's content, supplied as another pack.

| Path | `kind` | Content |
|---|---|---|
| `manifest.json` | `doctrine-pack-manifest` | uid, name (English and Greek), version text, `fictional`, licence, source, file list, content hash |
| `workflow.json` | `doctrine-workflow` | The guided workflow definition (below) |
| `time-plan.json` | `doctrine-time-plan` | The one-third rule and the milestone rules |
| `analysis.json` | `doctrine-analysis` | Analysis categories and command relationship keys, with names |
| `orders/<key>.<lang>.json` | `doctrine-order-template` | Order template, one file per language (`en`, `el`) |
| `products/<kind>.<lang>.json` | `doctrine-product-template` | Casualty evacuation and communications plan templates |
| `drills.json` | `doctrine-drills` | Battle drill templates and the action keys they use |
| `formations.json` | `doctrine-formations` | Formation and movement technique templates, schema owned by M7 section 3.1 |

```ts
export const ExitCheck = z.enum(['mission-statement-set', 'time-plan-set', 'analysis-has-items', 'coa-selected',
  'task-org-complete', 'legs-cover-units', 'positions-have-sectors', 'products-fresh', 'order-generated']);
export const WorkflowDefV1 = z.strictObject({
  kind: z.literal('doctrine-workflow'), schemaVersion: z.literal(1), id: AsciiKey, version: z.int().min(1),
  steps: z.array(z.strictObject({
    key: AsciiKey, name: Localised,
    screen: z.enum(['tlp', 'task-organisation', 'fire-control', 'products']),
    after: z.array(AsciiKey).max(8),                     // prerequisites; the graph must be acyclic
    exitChecks: z.array(ExitCheck).max(8),               // all must hold before `complete` is accepted
    skippable: z.boolean(), productKinds: z.array(ProductKind).max(10),
  })).min(1).max(32),
});

const Offset = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('fraction'), num: z.int().min(0).max(100), den: z.int().min(1).max(100) }),
  z.strictObject({ kind: z.literal('minutes'), value: z.int().min(-2880).max(2880) })]);
export const TimePlanRulesV1 = z.strictObject({
  kind: z.literal('doctrine-time-plan'), schemaVersion: z.literal(1),
  own: z.strictObject({ num: z.int().min(1).max(9), den: z.int().min(2).max(10) }),   // 1/3 in the sample pack
  roundTo: z.enum(['minute', 'five-minutes']),
  milestones: z.array(z.strictObject({ key: AsciiKey, name: Localised,
    anchor: z.enum(['received', 'own-end', 'h-hour']), offset: Offset })).max(32),   // fraction = of own planning time
});

// Order and product templates are data, never script. A block is text with named ICU arguments bound from a closed field list.
const FieldKey = z.enum(PRODUCT_FIELD_KEYS);              // 'mission.statement', 'timePlan.hHour', 'unit.designation', ...
const CollectionKey = z.enum(['tasks', 'legs', 'positions', 'fireControl', 'taskOrg', 'milestones', 'analysisItems', 'radioLinks']);
type Block = { text: string } | { field: FieldKey } | { table: { collection: CollectionKey; columns: { heading: string; field: FieldKey }[] } }
           | { repeat: CollectionKey; item: Block[] } | { ifPresent: FieldKey; then: Block[] };
export const OrderTemplateV1 = z.strictObject({
  kind: z.literal('doctrine-order-template'), schemaVersion: z.literal(1), key: AsciiKey, lang: z.enum(['en', 'el']),
  title: z.string().max(200), sections: z.array(z.strictObject({ id: AsciiKey, heading: z.string().max(200),
    blocks: z.array(BlockSchema).max(200) })).max(40),   // BlockSchema: z.lazy over Block, depth at most 3
});

export const BattleDrillTemplateV1 = z.strictObject({
  id: z.string().regex(/^drill\.[a-z0-9.-]+$/), version: z.int().min(1), name: Localised,
  echelon: z.enum(['team', 'squad', 'section', 'platoon']), fictional: z.boolean(), source: z.string().max(200),
  trigger: AsciiKey,                                     // one of the pack's trigger keys; M11 binds it to perceived events
  steps: z.array(z.strictObject({ key: AsciiKey, name: Localised, actorRole: SlotRole, action: AsciiKey,
    done: z.discriminatedUnion('kind', [
      z.strictObject({ kind: z.literal('elapsed'), seconds: z.int().min(1).max(3600) }),
      z.strictObject({ kind: z.literal('steps-done'), steps: z.array(AsciiKey).min(1).max(8) }),
      z.strictObject({ kind: z.literal('manual') })]) })).min(1).max(24),
});
```

Cross-file checks in `doctrine/load.ts`: the workflow graph is acyclic and every `after` key exists; every order and product template exists in both languages with the same section ids and the same field keys in the same blocks (structure parity, so the two languages cannot drift); every ICU text parses with the arguments its fields supply; drill action and trigger keys are declared in `drills.json`; formation ids follow M7's patterns. The pack's identity is `uid` plus `contentHash`; a scenario stores both (`PackRef`), so a changed pack marks every product that used it stale.

### 3.3 Catalogue: migration `0005_doctrine`

R5's DDL, unchanged except the header comment:

```sql
-- 0005_doctrine (M6). See tech-plans/M06-planning-workflow-and-products.md section 3.3 and R5 DB-58.
-- One row per doctrine pack; its templates are `item` rows of kind 'template' whose parent is the pack's item,
-- with sub_key = template id, and one `template` row each (kinds 'battle_drill', 'order', 'product', 'formation').
CREATE TABLE doctrine_pack (              -- [I] source of truth: the doctrine pack file
  item_pk     INTEGER PRIMARY KEY REFERENCES item(item_pk) ON DELETE CASCADE,
  version     TEXT    NOT NULL,
  fictional   INTEGER NOT NULL CHECK (fictional IN (0,1)),
  licence     TEXT    NOT NULL DEFAULT '',
  n_templates INTEGER NOT NULL
) STRICT;
```

- **Doctrine pack indexer, version 1** (DB-19): loads the pack through `doctrine/load.ts` (the same code the renderer runs), writes one `item` (kind `doctrine_pack`, `sort_name` folded as in M3), one `doctrine_pack` row and one sub-document `item` plus `template` row per drill, order template, product template and formation. A pack that fails a check is listed with status `invalid` and an `index_problem` row naming the file and field.
- **Scenario indexer, version 4**: fills `scenario.workflow_step` (key of the step in focus) and `scenario.n_stale_products`, computed by `staleProducts()` with the pack's content hash from the catalogue; a missing pack counts every product as stale.
- **`cache_entry`**: M6 writes the first rows, kind `range_card` (reference rasters) and `exposure` (M5's maps, when the person saves them to disk). Slope and cost tiles stay excluded (R4 12.3).

### 3.4 Reference raster file (`.tkvr`), version 1

Disk tier files sit at `<userData>/cache/<first two hex digits>/<key>.tkvr`, as M2's migration comment fixes. Little-endian.

| Offset | Type | Field |
|---|---|---|
| 0 | `u8[4]` | Magic `TKVR` |
| 4, 6 | `u16` × 2 | `version` = 1; `headerBytes` = 96 |
| 8 | `u8[32]` | Layer key (M2 3.8); must equal the file name |
| 40, 42 | `u16` × 2 | `kernelId`; `terrainModelVersion` |
| 44 | `u8` | `texelKind`: 1 viewshed texel `u32` (M2 3.6), 2 class `u8` |
| 45 | `u8` | `codec`: 0 none, 1 raw DEFLATE |
| 46 | `u16` | `level` |
| 48, 52 | `u32` × 2 | `width`, `height` |
| 56, 60 | `i32` × 2 | `originCol`, `originRow` at the level |
| 64 | `u32` | `cellMm` |
| 68 | `u32` | `rawBytes` = width × height × texel size |
| 72 | `u32` | `storedBytes` |
| 76 | `u32` | CRC-32 of the raw texels |
| 80 | `u8[12]` | Reserved, zero |
| 92 | `u32` | CRC-32 of bytes 0 to 91 |
| 96 | `u8[storedBytes]` | Payload |

A file is trusted only if both CRCs match, the key equals its name and the header fields equal the request's; otherwise it is deleted and recomputed. Deflate output is not promised stable across zlib builds, so nothing hashes the payload; the raw CRC and the key carry identity.

### 3.5 Product document model

`ProductDoc` is a language-neutral tree in `domain`: engines return codes and arguments, the interface formats them (STD-I18N-05).

```ts
export type DocBlock =
  | { t: 'heading'; level: 1 | 2 | 3; msg: MsgRef }
  | { t: 'para'; msg: MsgRef }                           // MsgRef = { key: AppMessageKey; args } or { icu: string; args } from a pack template
  | { t: 'kv'; rows: readonly { label: MsgRef; value: DocValue }[] }
  | { t: 'table'; columns: readonly MsgRef[]; rows: readonly (readonly DocValue[])[]; repeatHeader: true }
  | { t: 'figure'; svg: SketchRef; caption: MsgRef }
  | { t: 'pageBreak' };
export type DocValue =                                    // typed, so formatting is chosen by type in the interface
  | { v: 'text'; s: string } | { v: 'int'; n: number; unit?: 'm' | 'cm' | 's' } | { v: 'dtg'; utcS: number }
  | { v: 'position'; posE8: LatLonE8; system: DatumId; digits: 4 | 5 }   // M1's setting; named in print
  | { v: 'bearing'; bam32: number; ref: 'grid' | 'magnetic'; as: 'mils' | 'deg' }
  | { v: 'status'; s: 'placeholder' | 'sourced' | 'validated' };
export interface ProductDoc {
  readonly kind: ProductKind; readonly version: number; readonly lang: 'en' | 'el';
  readonly title: MsgRef; readonly blocks: readonly DocBlock[]; readonly data: DataStatement;
}
export interface DataStatement {                          // "products name their data": printed on every product
  readonly pack: { name: string; hash12: string; cellMm: number; level: number; verticalErrorMm: number | null };
  readonly heights: { eyeCm: number; targetCm: number } | null; readonly blockMode: string | null;
  readonly curvature: boolean | null; readonly algorithm: 'r2' | 'r3' | null; readonly tier: 'none' | 'draft' | 'reference';
  readonly terrainModelVersion: number | null; readonly assumptionIds: readonly string[];
  readonly placeholders: { count: number; keys: readonly string[] };   // capability cells with status 'placeholder'
  readonly doctrine: { name: string; version: string; fictional: boolean } | null;
  readonly capSetHash12: string; readonly assumptionHash12: string; readonly inputsHash12: string;
  readonly generator: { kind: ProductKind; version: number };
}
```

`RangeCardData` (in `domain/products/range-card-data.ts`, shared by `terrain` and `symbology`) holds the position frame (origin cell, level, cell size), sector vectors, range rings in cells, the class raster handle and its five counts, and one row per reference point: distance in millimetres, grid and magnetic bearing as `Bam32`, elevation difference in centimetres, class, and required target height. All integers.

### 3.6 Settings added

| Key | Shape | Default |
|---|---|---|
| `doctrine.activePack` | `{ uid, contentHash } \| null` | the built-in pack |
| `print.paper` | `'A4' \| 'Letter'` | `'A4'` |
| `print.bearings` | `'mils' \| 'degrees'` | `'mils'` |
| `products.printTier` | `'reference' \| 'draft'` | `'reference'` |
| `cache.disk.maxBytes` | integer | 2 GiB (about 1,000 reference rasters [E]) |

The export banner (M3) is read, not added. Settings are per machine and never enter a scenario or a hash, except that the printed banner text is part of the print document.

### 3.7 Versions and migration

| Thing | Version | A change means |
|---|---|---|
| Scenario bundle | `schemaVersion` 4 | `migrations/v3-to-v4.ts`, a frozen v3 fixture and its golden v4 output |
| Doctrine pack | manifest 1; each file `schemaVersion` 1 | A migration function per file kind in `doctrine/migrations/` |
| Workflow definition | `version` inside the pack | `rebase()` maps the stored state by step key (section 4.1) |
| Product generator | `version` per kind | Every product of that kind becomes stale; nothing is rewritten |
| Product field list | `PRODUCT_FIELD_KEYS` version 1 | Additive only; a removed key is a breaking pack change |
| Reference raster file | 1 | Old files are ignored and evicted |
| Catalogue | `user_version` 5; doctrine pack indexer 1; scenario indexer 4 | DB-39, DB-41 |

`migrateV3ToV4` is pure (SIM-EDT-05): it sets `doctrine: null`, `workflow: null`, a time plan with null times, one zone offset taken from `zoneOffsetMin` of `conditions.json`, the placeholder table `weather-effects` with its entry in the table list, and empty collections (`planning/radio-links.json` is left out while it is empty), allocates no id and reads no clock. Choosing a pack later is an undoable command that also creates the initial workflow state. As in M3, the original is copied to `<name>.backup-v3` before the first save.

---

## 4. Algorithms and kernels

Everything in this section is TypeScript. The only kernels are M2's, called through `TerrainService` (section 2.6). Code in `domain` uses integers and `@miltiadis/domain/det-math` only; `Date`, `Intl` and banned `Math` members are lint errors there (STD-TS-13, SIM-DET-02).

### 4.1 Workflow reducer (`domain/src/workflow/`)

**Decision: a hand-written, table-driven reducer; XState 5 is rejected** (SIM-WFL-02, STD-PAT-04; ADR "Workflow as data with a hand-written reducer"). Reasons, in order of weight: (1) the workflow is data in the doctrine pack, and a table read by a reducer is that data directly, while XState guards and actions are code references the pack cannot carry; (2) the state is stored in the scenario and undone byte for byte through the M3 command store, which needs a small plain value, not a library snapshot; (3) the troop leading steps overlap but need no hierarchy, parallel regions or history: a prerequisite graph covers the overlap; (4) XState 6 is in beta, so pinning 5 now buys an API change later; (5) test paths come from a 30-line breadth-first search over the table (SIM-WFL-04). XState is revisited only if a workflow needs parallel regions or history states.

**Inputs:** the definition (`WorkflowDefV1`), the state (`WorkflowStateV4`), an event, and `checks: ReadonlySet<ExitCheck>`, the exit checks that hold now, computed by `evaluateChecks(doc)` in `domain`. **Output:** `{ state, effects }` or `{ rejected: RejectCode }` with the state unchanged. Events: `open`, `complete`, `skip`, `reopen`, `acknowledge`, `focus`.

| From | Event | Guard | To | Also |
|---|---|---|---|---|
| `available` | `open` | | `active` | Effect `show-screen` |
| `review` | `open` | prerequisites done or skipped | `active` | |
| `active` | `complete` | every exit check of the step holds | `done` | Effect `offer-products` with the step's kinds |
| `active` | `complete` | a check fails | unchanged | Rejected `checks-failed` with the failing keys |
| `available`, `active` | `skip` | `skippable` | `skipped` | Note stored |
| `done`, `skipped` | `reopen` | | `active` | Transitive dependents: `done`, `skipped`, `active` become `review`; `available` become `locked` |
| `review` | `acknowledge` | prerequisites done or skipped, checks hold | `done` | |
| any but `locked` | `focus` | | unchanged | `focus` set |

After every accepted event, `derive()` unlocks each `locked` step whose prerequisites are all `done` or `skipped`, and `seq` increases by one. **Well-formed** (`wellFormed(def, state)`) means: W1 the steps are exactly the definition's keys in its order; W2 a step that is `active`, `done` or `skipped` has every prerequisite `done` or `skipped`; W3 so does an `available` step; W4 a `locked` step has at least one prerequisite that is not; W5 `focus` is null or names a step that is not `locked`. "The state machine never reaches an undefined state" is the property that every reachable state is well formed and every event either moves to a well-formed state or is rejected with no change. Cost: O(steps × prerequisites) ≤ 32 × 8 per event.

`rebase(state, newDef)` keeps the status of every key present in both definitions, starts new keys `locked`, drops removed keys, then demotes any step that breaks W2 to `review` and runs `derive()`. A property test checks that the result is always well formed.

### 4.2 Time plan (`domain/src/time/time-plan.ts`)

All values are integer seconds; `q` is 60 or 300 from `roundTo`.

```
available = H − R                               rejected 'timeplan.h-not-after-received' when ≤ 0
own       = floor(floor(available × num / den) / q) × q        planner's own time, rounded down
ownEnd    = R + own;   subordinates = H − ownEnd
milestone = anchor + (fraction: floor(floor(own × n / d) / q) × q;  minutes: value × 60)
```

An override replaces a computed milestone and is flagged when it falls before R or after H. Products stay below 2^53 (available is at most 10^9 s). Midnight needs no rule: times are epoch seconds and only the display splits them into days. Local display looks up the offset in effect by binary search over `zone.offsets`.

**Offsets.** `domain` cannot read time zone rules (no `Intl`), so `app` resolves them: for the window from one day before R to two days after H it samples the zone's offset hourly with `Intl.DateTimeFormat(..., { timeZoneName: 'longOffset' })`, bisects each change to the second, and writes the list into the same `timeplan/update` command that changed R or H. Replaying a command therefore needs no `Intl`, and the bytes are the same on every runtime.

### 4.3 Civil dates and date-time groups (`domain/src/time/civil.ts`, `dtg.ts`)

`daysFromCivil(y, m, d)` and `civilFromDays(z)` are Hinnant's integer algorithms (era of 400 years, March-based year), exact over the whole `UtcS` range. `formatDtg(utcS, offsetMin)` returns `DDHHMM` + zone letter + ` MON YY`, for example `250240Z OCT 26`; the letter comes from whole-hour offsets (A to M east without J, N to Y west, Z for 0), and a non-whole-hour offset prints the UTC group. Month abbreviations are the English three letters in both languages: a date-time group is a technical format and is never localised (STD-I18N-04). `parseDtg` accepts the same form, with or without spaces.

### 4.4 Light data (`domain/src/light/`)

Named assumption `LIGHT-V1`: sea-level horizon, standard refraction, no terrain horizon, a fixed ΔT of 69 s [E for 2020 to 2030].

- **Sun.** The NOAA formulation of Meeus's low-precision theory: Julian centuries from the epoch seconds; mean longitude and anomaly; equation of the centre; apparent longitude; obliquity; declination and equation of time. Event altitudes: rise and set −0.8333°, civil twilight −6°, nautical −12° (begin morning and end evening nautical twilight), astronomical −18°.
- **Moon.** Meeus chapter 47 with the series truncated to the largest terms (committed integer coefficient tables, generated once and hashed), topocentric parallax, rise and set at `0.7275 × π − 0.5667°` with π the horizontal parallax; illuminated fraction `(1 + cos i) / 2` from the phase angle, returned in per mille.
- **Events.** For each local day the altitude is sampled every 600 s; each sign change is refined by exactly ten bisection steps (600 / 2^10 < 1 s) and floored to the second. A fixed iteration count keeps the work and the result identical on every runtime.
- **Determinism.** Only `det-math` functions (bit-identical on every runtime, SIM-DET-07) and `+ − × ÷` are used, so a light table is the same in the renderer, the catalogue indexer and Node.
- `lightForDay(dayStartUtcS, pointE8)` returns the event times (or `null` for an event that does not occur) and the illumination at local midnight. `lightBandAt(utcS, pointE8)` returns `{ band: 'day' | 'civil' | 'nautical' | 'night', moonUp: boolean, moonPermille }`, the "conditions" input M8 reads. `lightUlxAt` adds the night light estimate with cloud (`weather-and-conditions.md` section 4.4).
- **Cost** [E]: 144 samples of sun and moon at about 2 µs each per day; the three days of a time plan cost under 3 ms.

### 4.5 Range card data (`terrain/src/products/range-card-batch.ts`)

For each position: the cell of `posE8` in the pack frame (`gridMmFromGeodetic`); the job level from `TER-LEVEL-V1`; `radiusMm = maxRangeM × 1000` (the capability value when `rangeFrom` names a cell, with its status carried to the data statement). Sector limits are stored as grid bearings in the position's true zone (M1's convention, what the planner reads); before the request they are moved into the pack's forced zone by adding the difference of the two grid convergences at the position (zero inside one zone).

- **Draft tier:** `viewshed({ algorithm: 'r2', limits, classifyAtTargetMm: targetHeightCm × 10 })`.
- **Reference tier:** `viewshed({ algorithm: 'r3', limits, targetHeightMm })`, which also fills the exact `cls` field (M2 4.8).
- **Reference points:** one `losBatch` holds a `LosPair` for every (position, reference point) pair. Distance comes from `isqrt53` of the squared millimetre offsets, grid bearing from `atan2Bam32`, magnetic bearing through `wmmDeclination` at the decimal year of H-hour (received time if H is unset), elevation difference from the two profile stations. Every value is an integer.
- **Dead space** is the set of cells whose class from `tk_classify_clearance` is hidden or marginal-hidden; marginal-visible is drawn separately (PA-9). The sketch therefore shows exactly the M2 viewshed's classes; nothing is smoothed, traced or resampled.

**Cost:** R2 for a 45° sector of radius R is about 7.05 R² / 8 samples (M2 4.7); R3 about 2πR³ / 24 steps. Section 5.2 has the arithmetic.

### 4.6 Sector composition (`terrain/src/products/compose-sectors.ts`)

A unit sketch shows every position of the unit. Inputs: the class rasters of the positions, at one level. Output: one class raster over the union of their windows. Each cell takes the strongest class by the fixed precedence visible > marginal-visible > marginal-hidden > hidden > unknown > not computed, so the union never hides what any position sees. When positions sit at different levels (a position on a patch), composition runs at the finest level and coarser rasters are replicated by nearest cell, which is exact for the coarse cells; the sketch's data statement then lists both levels. It runs on a terrain worker as a small job over the shared rasters: O(total cells), about 4.5 million cell reads for nine sectors, 5 ms [E].

### 4.7 Sketch SVG and indexed PNG (`symbology/src/sketch/`)

- **Frame.** Coordinates are integers in 0.1 mm of paper. The scale is the smallest of 1:2,500, 1:5,000, 1:10,000 and 1:25,000 at which the sector's bounding box fits the 170 × 120 mm figure area of A4. Integer coordinates make the SVG string identical on every runtime.
- **Layers.** Dead space and marginal ground: one PNG image at one pixel per cell with `image-rendering: pixelated`, placed at the raster origin. Dead ground is also hatched: a 1-bit PNG of the dead cells masks an SVG hatch pattern, so the class is not carried by colour alone (STD-A11Y-03). Sector limit lines; range arcs at a fixed ring step with labels; reference points as one `<symbol>` per kind used by `<use>` (Flyweight); the position symbol from mil-sym-ts as an SVG fragment (the library is already loaded in this worker); grid and magnetic north arrows with the declination value; legend.
- **PNG encoder.** Colour type 3 (indexed), bit depth 2, palette of four entries with a `tRNS` chunk (0 transparent outside the sector or not computed, 1 visible and transparent, 2 marginal, 3 dead), filter type 0 on every row, `IDAT` through `CompressionStream('deflate')` (the zlib wrapper PNG needs), CRC-32 from M2's `crc32` reference. Raw size per row is `ceil(2w / 8) + 1` bytes. The PNG bytes are not hashed (deflate output may change with Chromium); the product's output hash covers the class raster instead.

### 4.8 Input hashes and staleness (`domain/src/products/inputs-hash.ts`, `stale.ts`)

Each generator's `collect()` returns exactly what it reads, as a canonical value. Whole collections are referred to by their group hash; per-subject products put their own records inline.

```
groupHash(c)  = SHA-256(canonCompact(c))                   memoised per (collection, document revision)
inputsHash    = SHA-256(canonCompact({ v: 1, kind, gen: version, lang, subject, inputs }))      // inputs hold the chosen coordinate system of a product that prints positions
range-card inputs = { position, its reference points, effective pack hash, terrainModelVersion,
                      kernel ABI version, timePlan.hHourUtcS (for declination), settings.print.bearings }
comms-plan inputs = its template's collections and, for the radio links, those of radio-check.md section 6
```

Every product also includes the doctrine `PackRef`, the capability set hash and the assumption hash. The tier is not an input: a draft card is fresh but draft, shown with its own badge. `staleProducts()` recomputes the hashes of the products whose groups changed and returns the record ids that differ. Cost [E]: canonical bytes of a 1,000-entity scenario are about 300 KB, so a full rehash takes about 3 ms; a position drag rehashes one group and one card.

### 4.9 Template resolution (`domain/src/products/generators/order.ts` and others)

`resolveTemplate(tpl, scope)` walks the blocks in order. A `text` block becomes `{ icu, args }` with the fields of the current scope as typed `DocValue` arguments; `field` becomes a key-value row; `table` and `repeat` iterate a collection in its canonical order with the item in scope; `ifPresent` tests a field. Depth is at most 3 and the output at most 5,000 blocks, else the generator returns `DataError('template.too-large')`. Formatting happens in `app`: each ICU pattern is compiled once per language and cached (Flyweight, PERF-FLY-06), and `DocValue`s are formatted by type with the M1 formatters (MGRS in the point's true zone, bearings in mils or degrees, the date-time group).

### 4.10 Print document and pipeline

1. `composePackage(docs, sketches, lang, settings)` (renderer, yielding every 5 ms, PERF-MEM-10) builds one `PNode` tree: a contents page, then each product from a new page.
2. `toHtmlString(tree)` writes `<!DOCTYPE html>`, a link to `print.css`, and the body. Text is escaped; SVG comes only from typed `SvgNode`s serialised with an allow-list of elements and attributes; no string from a pack or a scenario is ever inserted as markup. Fonts are inlined in `print.css` as `data:` URLs with `font-display: block`.
3. Layout CSS: `@page { size: A4; margin: 20mm 14mm }`, `break-inside: avoid` on figures and table rows, repeated table headers.
4. Main serves the string at `app://bundle/~print/<token>/index.html` with the policy `default-src 'none'; style-src 'self'; font-src 'self' data:; img-src data:` and the isolation headers, then removes the root after the load.
5. `webContents.printToPDF({ pageSize, printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true, headerTemplate, footerTemplate })`. Header and footer carry the export banner text, escaped, and the footer adds page *n* of *m*. If spike S-M6-1 shows that Greek glyphs fail in header templates, the banner moves to CSS page-margin boxes (`@top-center`), which Chromium supports [U: from Chromium 131]; the "banner on every page" test decides.
6. Main shows the save dialog and writes the bytes to a temporary name, syncs and renames.

### 4.11 Disk tier of the layer cache (IMP-17)

- **Put.** When a reference raster is complete, the terrain worker encodes a `.tkvr` file in its scratch block (`CompressionStream('deflate-raw')`) and transfers the bytes to the renderer, which sends `layer-cache:put`. Main writes temporary file, sync, rename, then the database thread inserts the `cache_entry` row.
- **Get.** `layer-cache:get { key }` returns the file bytes (at most 64 MiB) or `null`; the worker checks both CRCs and the header, then inflates straight into a work-heap lease (`DecompressionStream`). A corrupt file is deleted through `layer-cache:drop`.
- **Evict.** After each put, if the total exceeds `cache.disk.maxBytes`, the database thread deletes rows in `cache_lru` order (unpinned only) and main removes the files. `last_used_at_ms` is written at most once per entry per minute (M2).
- Only reference rasters (and exposure maps the person saves) go to disk; draft rasters, slope and cost tiles never do (R4 12.3).

### 4.12 Idle precompute (IMP-16)

M6 adds one item kind to M5's idle plan: for each position whose card is stale or only draft, nearest the viewport first, one reference raster at `background` priority on one worker, written to the disk tier. It stops at the next chunk when input arrives (M2 4.14), obeys `analysis.idlePrecompute`, and never writes a product record: records change only when the person generates. When they do, the reference raster is usually already cached.

---

## 5. Performance design

### 5.1 Budgets added to `budgets.json`

Fixture **F-platoon-defence**: the M3 platoon on T-synth-20k (M2), nine positions with 45° sectors of 800 m, eight reference points, three movement legs, a filled time plan and mission analysis. Wall-clock budgets are judged on the reference machine with the Wasm kernel set and the pool of the machine class (two terrain workers on 4 cores).

| Budget id | Budget | Measured as |
|---|---|---|
| `m6.products.range-cards-9` | p95 500 ms | "Generate" on nine cards to the last preview drawn; draft tier; tiles warm. The 500 ms gate applies to the draft tier only (change 6, owner question 1) |
| `m6.products.range-cards-9-reference` | Recorded and reported at every milestone close, not gated (estimate about 4 s for nine cards: 4.2 s of CPU, 2.1 s on two workers, section 5.2) | Same nine cards on the reference tier, tiles warm, empty memory and disk tiers; reported beside the draft figure so the owner sees both |
| `m6.products.package` | p95 5,000 ms | "Print package" to PDF written; ten products, one language; reference tier; empty memory and disk tiers; tiles warm |
| `m6.products.package-warm` | p95 2,000 ms | Same with reference rasters on disk |
| `m6.workflow.event` | p95 2 ms | Event dispatch including `evaluateChecks` and the command store |
| `m6.timeplan.compute` | p95 3 ms | Time plan with three days of light data |
| `m6.stale.after-drag` | p95 4 ms | Idle task after a position drag: group hash, product hashes, badges |
| `app.frame.package-generating` | p95 16.7 ms | Frame time on the Generated products screen while the package is built |
| Recorded, no limit | | `m6.products.range-cards-9-cold`, `m6.print.window-create`, `m6.print.pdf-25-pages`, `m6.products.package-90deg` |

Each case also has a `ci-ratio` entry (15 % regression) and the counter entries of section 5.4.

### 5.2 Arithmetic [A unless marked]

**Draft tier, nine cards.** One 45° sector at R = 800 is one eighth of M2's disc: about 564,000 samples and 251,000 written cells. At M2's estimates (7 ns a sample, 20 ns a written cell) that is 3.9 + 5.0 = 8.9 ms per card, 80 ms for nine on one thread, 40 ms on two workers [E]. Windows cover the sector's bounding box, about 566 × 800 = 0.45 million cells at 3 ns: 12 ms for nine, 6 ms on two workers [E]. Classification 4 ms, reference point lines (72 pairs of at most 800 steps at 20 ns) 1 ms, PNG encoding of about 1 MB of raw rows at 50 MB/s 20 ms, nine SVG trees 18 ms, preview rendering 40 ms, scheduling and messages 10 ms [E]. Total about 140 ms against 500 ms, a margin of 3.5 times. Cold tiles add about 25 tiles × 3.5 ms / 2 = 45 ms.

**Reference tier.** R3 over a 45° sector costs 2π × 800³ / 24 = 1.34 × 10^8 steps, so nine cards cost 1.21 × 10^9 steps. At 3.5 ns a step [E: the performance file's probe gives 3.2 ns for a simpler walk] that is 4.2 s of CPU: 2.1 s on two workers, 1.4 s on three. This is why the 500 ms gate is held on the draft tier (change 6 in section 1.6).

**Package, cold, 4 cores.** Reference rasters 2.1 s; classification, lines and composition 0.04 s; sketches 0.05 s; eight template products 0.05 s; composition of the HTML 0.1 s; IPC of about 4 MB 0.02 s; load and layout in a pre-created print window 0.5 s [E]; `printToPDF` of about 25 pages 0.8 s [E]; write 0.02 s. Total about 3.7 s against 5 s. With the disk tier warm the reference step falls to about 45 ms (nine reads and inflations) and the package to about 1.6 s. Sectors of 90° double the reference step to 4.2 s and break the 5 s budget on 4 cores; section 13 gives the fallback.

### 5.3 Memory [A]

Nine reference rasters: 9 × 0.45 million × 4 bytes = 16 MB of work heap; windows 9 × 0.45 million × 5 bytes = 20 MB if all are held, but each is freed when its job ends. Class rasters 4 MB. The target class has a 416 MiB work heap (M2 5.2), so products use under 10 % of it. The print document is about 4 MB of text (nine PNGs of about 40 KB, base64-encoded, plus text). The hidden print window costs about 80 to 120 MB [E] while it exists and is destroyed after 30 s idle. The disk tier is capped at 2 GiB by default. Every consumer registers with the M2 memory ledger.

### 5.4 Patterns applied, and operation-count gates

Applied: PERF-MEM-07 (control by messages, data in shared memory), PERF-MEM-08 (pool size), PERF-MEM-09 (priority and cancel streams), PERF-MEM-10 (yielding while composing), PERF-TER-06 and -09 (R2 for drafts, R3 for print; store required height and classify later), PERF-WASM-02 (one `losBatch` for all lines), PERF-FLY-06 (formatter and ICU caches), PERF-REN-12 (the map redraws only when a fire control layer changes), PERF-UI-01, -02, -05 (no product data in React; selectors; virtualised lists), PERF-IO-08 (JSON only at the edges), IMP-07, -16, -17.

| Case | Counter | Expected |
|---|---|---|
| Generate again with nothing changed | `kernelCalls`; products rebuilt | 0; 0 |
| Move one position, generate | viewshed jobs; products rebuilt | 1; the card, its unit sketch, the overlay |
| Nine draft cards with 1, 2 and 3 workers | `r2Samples`, `r2Cells`, `losSteps` | Equal; value fixed by the first green baseline |
| Package with the disk tier warm | `r3Steps`; `tilesDecoded` for reference work | 0; 0 |
| Print package | IPC messages from renderer to main | At most 4 (`print:begin`, the document, `print:pdf`, the save) |

### 5.5 How it is measured

Node cases (`tools/src/bench/m6/`) run the time plan, light data, hashing, template resolution and the range-card batch through the M0 harness with the TypeScript and Wasm kernel sets. App cases run in the packaged app through Playwright with User Timing marks (`m6.generate.*`, `m6.print.*`) and frame percentiles from the M0 frame ring (PERF-MSR-04, -05). The overlay gains rows for products in flight, tier, and disk tier hits and bytes (IMP-18).

---

## 6. Design patterns used

| Pattern | Where | Why | Deliberately not used |
|---|---|---|---|
| **Flyweight** (STD-PAT-01; PERF-FLY-05, -06) | The doctrine pack is loaded once, frozen and shared by the workflow, every generator and the M7 compile step; a scenario holds only its `PackRef`. One compiled ICU message per (language, pattern). One `<symbol>` per reference point kind and per unit symbol in each sketch, placed by `<use>`. Fonts inlined once per print document. One palette for every class raster | Shared, unchanging parts stored once | Product data: each card's raster and rows are its own. No shared mutable template object (packs are deep-frozen in development) |
| **Strategy and Template Method** (STD-PAT-03) | `ProductGenerator`: ten strategies behind one interface; `generateProduct()` fixes the order collect, hash, reuse check, terrain needs, build, record | The pipeline is the same for every product; only the steps differ | No abstract base class: the template is a function over the interface |
| **State** (STD-PAT-04) | The workflow reducer; the print dialog steps; the fire control drawing tool | Explicit transitions, tested by model | Not for the two-state stale badge |
| **Command** (STD-PAT-02) | Every edit of section 7.4, including workflow events | Undo, journal, replay | Not for generation progress, which is view state |
| **Ports and adapters** (STD-PAT-06, -11) | Section 2.4 | Same generators in the app, Node tools and tests | No port per cell or per product block |
| **Content addressing and memoisation** | Input hashes, group hashes, layer keys, the disk tier | Work in proportion to the change; stale flags are exact | Never keyed on wall-clock time or file paths |
| **Registry** (STD-PAT-07) | `products/registry.ts`, the list of ten generators; exit check evaluators | Fixed order, no import side effects | |
| **Visitor** (STD-PAT-13) | Exhaustive switches from `DocBlock` to `PNode` and from `PNode` to HTML | The compiler finds a missing block type | No class-based double dispatch |
| **Facade** (STD-PAT-10) | `generatePackage()`; `printPackage()` | Small surface for the pages | |
| **Interpreter, restricted** | Template blocks over a closed field list | Templates stay data, safe to import | No expressions, loops beyond `repeat`, or user functions |

---

## 7. Interfaces

### 7.1 `domain`

```ts
// workflow
export function transition(def: WorkflowDefV1, s: WorkflowState, e: WorkflowEvent, checks: ReadonlySet<ExitCheck>):
  { readonly state: WorkflowState; readonly effects: readonly WorkflowEffect[] } | { readonly rejected: WorkflowReject };
export function initialState(def: WorkflowDefV1, defHash: Hex64): WorkflowState;
export function wellFormed(def: WorkflowDefV1, s: WorkflowState): boolean;
export function rebase(s: WorkflowState, next: WorkflowDefV1, nextHash: Hex64): WorkflowState;
export function evaluateChecks(doc: ScenarioDoc, pack: DoctrinePack, stale: ReadonlySet<ProductId>): ReadonlySet<ExitCheck>;
export function transitionTable(def: WorkflowDefV1): readonly { from: StepStatus; event: WorkflowEvent['t']; to: StepStatus }[];
// time and light
export function computeTimePlan(tp: TimePlanV4, rules: TimePlanRulesV1): Result<ComputedTimePlan, UserError>;
export function daysFromCivil(y: number, m: number, d: number): number;
export function civilFromDays(z: number): { y: number; m: number; d: number };
export function formatDtg(utcS: number, offsetMin: number): string;
export function parseDtg(text: string): Result<number, DataError>;
export function lightForDay(dayStartUtcS: number, p: LatLonE8): LightDay;
export function lightBandAt(utcS: number, p: LatLonE8): LightBand;
// doctrine
export function loadDoctrinePack(files: RawBundle, sha256: Sha256): Result<DoctrinePack, DataError[]>;
export interface DoctrineRepository {
  list(): Promise<Result<readonly DoctrinePackSummary[], CatalogueError>>;
  read(ref: { uid: string; contentHash: Hex64 }): Promise<Result<RawBundle, DataError | UserError>>;
  importFromDialog(): Promise<Result<DoctrinePackSummary, DataError | UserError>>;
  saveCopy(base: PackRef, changed: Record<string, Uint8Array>): Promise<Result<DoctrinePackSummary, UserError>>;
}
// products
export interface ProductGenerator<K extends ProductKind = ProductKind> {
  readonly kind: K; readonly version: number;
  subjects(doc: ScenarioDoc, coa: CoaId): readonly ProductSubject[];
  collect(doc: ScenarioDoc, s: ProductSubject, ctx: CollectContext): CanonValue;          // pure, no terrain access
  terrainNeeds(doc: ScenarioDoc, s: ProductSubject): readonly RangeCardNeed[];            // empty for template products; the communications plan asks RadioCheckCompute
  build(input: BuildInput<K>, ctx: BuildContext): Result<ProductDoc, DataError>;          // pure; no clock, no locale
}
export function generateProduct(g: ProductGenerator, doc: ScenarioDoc, s: ProductSubject, deps: ProductDeps):
  Promise<Result<GeneratedProduct, DataError | AbortError>>;                               // { record, doc, sketch? }
export function staleProducts(doc: ScenarioDoc, deps: HashDeps): readonly ProductId[];
export const productGenerators: readonly ProductGenerator[];                                 // the explicit list of ten
export interface RangeCardCompute {                                                          // port; adapters in app and tools
  run(needs: readonly RangeCardNeed[], tier: 'draft' | 'reference', signal: AbortSignal): Promise<Result<readonly RangeCardData[], TerrainError>>;
}
export interface SketchRenderer { render(req: SketchRequest, signal: AbortSignal): Promise<Result<SketchResult, DataError>> }
```

### 7.2 `terrain` and `symbology`

```ts
// terrain/src/products/range-card-batch.ts
export function planRangeCards(frame: PackFrame, needs: readonly RangeCardNeed[], tier: 'draft' | 'reference'): RangeCardPlan;
export function runRangeCards(t: TerrainService, plan: RangeCardPlan, opts: JobOptions): TerrainJob<readonly RangeCardData[]>;
export function composeSectors(t: TerrainService, cards: readonly RangeCardData[], opts: JobOptions): TerrainJob<ComposedRaster>;
export function encodeTkvr(meta: LayerMeta, raw: Uint8Array): Promise<Uint8Array>;   // terrain worker only
export function decodeTkvr(bytes: Uint8Array, expect: LayerKeyHex, into: HeapLease): Promise<Result<LayerMeta, TerrainError>>;
// M2 extension: ViewshedRequest gains `classifyAtTargetMm?: number`; ViewshedLayer gains `classes?: RasterHandle` and `counts`.
```

Symbology worker protocol (`symbology/src/protocol.ts`) gains two request kinds and their replies:

```ts
| { kind: 'sketch'; reqId: number; sketch: SketchRequest }      // one card, unit sketch or overlay; rasters copied, at most 4 MB
| { kind: 'sketch-cancel'; reqIds: readonly number[] }
// reply
| { kind: 'sketch'; reqId: number; svg: string; pngBytes: number; scaleDen: number }
```

The SVG string is built from `SvgNode`s in the worker; only the string crosses.

### 7.3 IPC channels (Zod on both sides, STD-SEC-06)

| Channel | Request | Response |
|---|---|---|
| `doctrine:list` | none | `{ itemPk, uid, contentHash, name, version, fictional, status }[]` |
| `doctrine:read` | `{ uid, contentHash }` | `{ files: Record<path, Uint8Array> }`, total at most 16 MB |
| `doctrine:import` | none (main shows the dialog) | `{ itemPk, uid, contentHash }`; the pack is copied into the library folder after the checks |
| `doctrine:save-copy` | `{ base: PackRef, name, changed: Record<path, Uint8Array> }` | `{ itemPk, uid, contentHash }` (a new uid; the built-in pack is never written) |
| `print:begin` | `{ pageCount, paper }` | `{ jobId }`; creates or reuses the hidden window |
| `print:document` | `{ jobId, html: string (at most 32 MB), header: string, footer: string }` | `{ pdfBytes: number }` |
| `print:save` | `{ jobId, suggestedName }` | `{ written: boolean }` (main shows the dialog; the renderer never holds the PDF or a path) |
| `print:cancel` | `{ jobId }` | none |
| `layer-cache:get`, `:put`, `:drop` | `{ key }`; `{ key, kind, packHash, producer, version, bytes }`; `{ key }` | bytes or null; none; none |
| `layer-cache:stats`, `:clear` | none | `{ entries, bytes, capBytes }`; none |

### 7.4 Scenario commands added (M3 3.7 style; results stored, not intentions)

`workflow/dispatch` (event; the handler stores the reducer's state), `workflow/set-pack` (pack reference and initial or rebased state), `timeplan/update` (times and the resolved offsets), `mission/update`, `analysis/add-item`, `/update-item`, `/delete-item`, `taskorg/set-rows`, `leg/add`, `/update`, `/delete`, `position/add`, `/update`, `/delete`, `fce/add`, `/update`, `/delete`, `radio-link/add`, `/update`, `/delete`, `drill/assign`, `/unassign`, `product/record` (a generated record). A drag of a position, a sector handle or an element vertex coalesces into one command per gesture (M3 coalescing).

### 7.5 Commands (`pnpm tools <command>`)

`doctrine:validate <dir|zip>` (all checks of section 3.2, exit code 1 on any error, line-numbered messages); `doctrine:pack <dir> --out <file.dpackz>`; `products:hash <scenario>` (prints every product's inputs hash and stale state); `products:build <scenario> --coa <id> --lang en|el --kernels ts|wasm --out <dir>` (headless: writes each `ProductDoc` as canonical JSON, each SVG, and the print HTML; no PDF, since Node has no Chromium); `light:table --lat --lon --from <date> --days <n>`; `light:import-reference <csv>` (builds the committed reference fixture).

---

## 8. User interface

### 8.1 Screens (approved mock-ups)

| Screen | Layout | Main components |
|---|---|---|
| **Troop leading procedures** (`pages/plan`, route `plan/tlp`) | Step list left; the active step's panel centre; the map right, sharing the one map instance | `widgets/tlp-steps`: `StepList` (status icon and text per step), `StepPanel`, `TimePlanEditor` (received time, H-hour, milestone table, a 48-hour timeline bar, light rows), `MissionAnalysisPanel` (statement, items by category, "link to map" per item) |
| **Task organisation and movement** (`plan/taskorg`) | Task organisation tree left; movement legs table below; map | `widgets/task-organisation`: tree with relationship badges; `LegTable` (virtualised) with start, end, route estimate range and a conflict mark when the planned time is shorter than the estimate's minimum |
| **Fire control** (`plan/fire-control`) | Element list left; map with tools; position panel right | `widgets/fire-control`: `ElementList`, `PositionPanel` (sector by handles or by typed bearings, heights, range, reference points), map tools for points, lines and areas |
| **Generated products** (`plan/products`) | Product list with status; preview; package dialog | `features/generate-product`: `ProductList` (kind, subject, language, fresh, stale, draft badges), `ProductPreview` (`PNodeView` renders the same `PNode` tree as React elements; figures are `<img>` elements with the SVG as a `data:` URL, so no markup string enters the page and no frame is needed under the app's policy), `features/print-package`: package dialog, progress, banner preview |

The four screens are routes of the one Plan page so that the map and its layers persist (STD-FSD-10).

### 8.2 Stores and state

The scenario command store (M3) holds all planning data. View state lives in small vanilla stores: `workflow-ui-store` (expanded steps), `fire-control-tool-store` (tool mode as a State machine), `generation-store` (jobs in flight, progress, last errors, never a product document), `print-store`. Previews are held as strings outside React and attached by ref. Live drag readouts (bearing, range) go through the M0 frame bus, not React (PERF-UI-03).

### 8.3 Mouse, touch and keyboard

- **Task organisation.** Drag a unit onto another to attach it, by mouse or by long-press then drag; the drop target shows the relationship menu. The alternative without dragging (SC 2.5.7): select a unit, then "Attach to…" opens a searchable list.
- **Sector.** Two handles on the map at the limit bearings, 44-pixel targets; dragging updates the wedge through the live overlay and commits one command on release. Typed bearings in mils or degrees are the alternative.
- **Elements.** Tap or click to place a point; lines and areas by successive taps, finished by double tap, the Enter key or the "Finish" button; vertices editable with the M4 handles.
- **Long-press menu** on a position: open card, edit sector, add reference point, delete.
- **Keyboard.** Step list: arrows move, Enter opens, `Ctrl+Enter` completes when the checks hold; the failing checks are listed and each links to its field.

### 8.4 English and Greek

Every string is a key in the slice namespaces (STD-I18N-02). Step names, milestone names, categories and template text come from the doctrine pack in both languages. The order is generated in either language or both; each is a separate product with its own hash. Date-time groups, MGRS references and mils are never localised; local dates use `Intl` in the interface only. Greek upper case for headings uses CSS `text-transform` with `lang="el"` so accents drop correctly (STD-I18N-04). The print font is the M1 interface font, which covers Greek; a test renders every Greek letter with and without accents into the PDF and checks the font list.

### 8.5 Accessibility of forms

Every input has a visible label and a programmatic name; time inputs accept typed date-time groups and show the parsed local time beside them; errors are listed at the top of the step panel and linked to fields (WCAG 3.3.1, 3.3.3); status icons have text; the timeline bar has a table alternative; class colours in sketches are paired with hatching; focus is never hidden by the map panels (SC 2.4.11); all targets are at least 44 pixels (STD-A11Y-02). An automated audit (axe-core, a development dependency) runs on each screen in both languages in the end-to-end suite, with zero serious findings as the gate.

---

## 9. Standards and comments

### 9.1 Rules that bite at M6

| Rule | Where it bites | Enforced by |
|---|---|---|
| STD-TS-13, SIM-DET-02 | `domain/time` and `domain/light` are tempting places for `Date`, `Intl` and `Math.sin` | The M0 lint ban and allow-list; the cross-runtime golden of a year of light data |
| STD-I18N-03, -05 | Engines return `MsgRef` and `DocValue`; templates are whole sentences with named arguments | Lint against string concatenation in `domain/products`; the structure-parity check of section 3.2 |
| STD-SEC-09 | Doctrine packs, `.tkvr` files and imported templates are untrusted | Schemas with size limits; zip guard; CRC and key checks |
| STD-SEC-01 | The hidden print window is a second `BrowserWindow`: a recorded exception | Its own options test (section 11); ADR |
| STD-PAT-04, -07 | Workflow and generator registry | Model-based tests; one registry file |
| STD-CMT-06 | `ASSUMPTION(LIGHT-V1)`, `ASSUMPTION(TER-…)` cited where light and terrain choices are made | Comment-tag lint; `docs/assumptions/light.md` |
| STD-LOG-02 | Print and generation logs | Only counts, sizes, durations and codes are logged; never text, coordinates or names |
| STD-SCHEMA-01, -02 | Scenario v4 and doctrine pack files | `kind` plus `schemaVersion`; backup before the first save of a migrated file |

Tags the hot and sensitive paths need: `DETERMINISM:` in time, light, hashing and composition; `UNITS:` on every `UtcS`, `Bam32`, centimetre and millimetre field; `INVARIANT:` for W1 to W5 and for raster bounds; `THREAD:` on worker-owned leases and the print window; `PERF:` naming the benchmark on composition, PNG encoding and the hash memo.

### 9.2 Files added

- **README.md**: new slices `widgets/tlp-steps`, `widgets/task-organisation`, `widgets/fire-control`, `features/generate-product`, `features/print-package`, `entities/workflow`, `entities/product`, `entities/position`, `shared/print`; `app/src/main/print/`; updates to `domain` (workflow, time, light, doctrine, products), `terrain` (products), `symbology` (sketch).
- **AGENTS.md** updates: `domain` gains under "Ask the owner first" any doctrine content not flagged fictional, any change to `PRODUCT_FIELD_KEYS`, and any generator version bump; `symbology` gains "SVG only from `SvgNode`, never from a string"; `app` gains the print window rules and "the renderer never holds a path or the PDF".
- **Formats**: `docs/formats/doctrine-pack-v1.md`, `scenario-bundle-v4.md`, `tkvr-v1.md`, `product-doc-v1.md`. **Assumptions**: `docs/assumptions/light.md`. **Demo**: `docs/demos/m6.md`.
- **Decision records** (MADR, numbered in merge order as M0 9.5 says): workflow as data with a hand-written reducer; doctrine pack format v1; product generators as one Strategy family with input hashes; range cards in two tiers and the reading of the 500 ms gate; print pipeline with a hidden window (exception to STD-SEC-01); disk tier of the layer cache; time zone offsets resolved in `app` and stored; light model `LIGHT-V1`; dead space as an indexed PNG inside the SVG.

### 9.3 Example of a well-commented hot path

```ts
/**
 * Unit sketch composition: merges the class rasters of a unit's positions into one raster.
 *
 * Pattern: one pass over shared typed arrays, no allocation (PERF-DOD-05).
 * Must not import: `symbology`, `app`, anything that formats text.
 */

/** Precedence of the M2 class codes (M2 section 3.6), indexed by code 0..15: the higher rank wins. */
const RANK: Uint8Array = Uint8Array.of(0, 5, 4, 3, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1);

/**
 * Writes into `out` the strongest class of every cell over all `cards`.
 *
 * @param cards - Class rasters at `out.level`, each placed by its origin cell. At most 16.
 * @param out - Destination covering the union of the cards' windows, zero-filled by the caller.
 * @returns Number of cells that received a class other than 0 (not computed).
 * @throws InvariantError when a card has another level or lies outside `out`.
 *
 * @remarks
 * O(total card cells); called once per unit sketch on a terrain worker.
 * The order of `cards` cannot change the result: the precedence is a total order.
 *
 * @see PA-9 (marginal classes)
 * @see ADR "Range cards in two tiers" (sketches use M2 rasters unchanged)
 */
export function composeSectors(cards: readonly ClassRasterView[], out: ClassRasterView): number {
  // THREAD: terrain worker only. `out` is a work-heap lease owned by this job until it reports done.
  let written = 0;
  for (const c of cards) {
    if (c.level !== out.level) throw new InvariantError('compose.level-mismatch');
    const dx = c.originCol - out.originCol;
    const dy = c.originRow - out.originRow;
    // INVARIANT: planRangeCards sized `out` as the union of the windows, so every card fits.
    if (dx < 0 || dy < 0 || dx + c.width > out.width || dy + c.height > out.height) {
      throw new InvariantError('compose.card-outside');
    }
    const src = c.cls;
    const dst = out.cls;
    for (let r = 0; r < c.height; r++) {
      let s = r * c.width;
      let d = (r + dy) * out.width + dx;
      const end = s + c.width;
      // PERF: two byte reads and two table reads per cell; benchmark `m6.compose.9x800` holds nine cards to 6 ms.
      for (; s < end; s++, d++) {
        const a = src[s]!;                     // UNITS: class code 0..15 (M2 section 3.6)
        const b = dst[d]!;
        if (RANK[a]! > RANK[b]!) {
          if (b === 0) written++;
          dst[d] = a;
        }
      }
    }
  }
  // DETERMINISM: a maximum over a total order is commutative and associative,
  // so worker count and card order cannot change a byte of `out`.
  return written;
}
```

---

## 10. Test plan

**Test allowance** (`test-strategy.md` section 7): up to 60 new tests across all layers, of which up to 3 end-to-end journeys. `test-strategy.md` is binding and overrides this heading where they differ (shared decision 8): one guard tag per test; kernel tests on the Wasm set only, with one parity test per kernel over the property generators; 100 runs per property on pull requests and 10,000 nightly; the full digest matrix on pull requests that touch engine paths and on `main`, two runtimes on other pull requests; journeys by mouse on every pull request, by touch on a pull request only when they use a gesture, and every journey by touch on `main` and the milestone pull request. The end-to-end flows in this heading are written as at most 3 journeys; more needs reserve released by the owner, or redundant tests removed first.

### 10.1 Unit tests with expected values

| Id | Case | Expected |
|---|---|---|
| TP-1 | R = 2026-03-14 22:00Z (1,773,525,600), H = 06:00Z next day, rule 1/3, minute rounding | own 9,600 s (2 h 40 min); own end 2026-03-15 00:40Z; subordinates 19,200 s |
| TP-2 | Available 25,800 s, minute rounding | own 8,580 s (143 min) |
| TP-3 | Same as TP-2 with five-minute rounding | own 8,400 s (140 min) |
| TP-4 | Europe/Athens across the end of summer time: R = 2026-10-24 20:00Z (23:00, +3), H = 2026-10-25 04:00Z (06:00, +2) | available 28,800 s although the local clock shows 7 h; own end 22:40Z, shown 01:40 local; group `250140C OCT 26` |
| TP-5 | R = 2026-12-31 23:30Z, H = 2027-01-01 05:30Z | own end `010130Z JAN 27` |
| TP-6 | H not after R | Rejected `timeplan.h-not-after-received` |
| CIV-1 | `daysFromCivil(1970,1,1)`, `(2000,3,1)`, `(2026,10,25)` | 0; 11,017; 20,751. Round trip for every day 1900 to 2100 |
| DTG-1 | Offsets +60, +120, +180, −300, +330, 0 | Letters A, B, C, R, UTC group, Z; `parseDtg(formatDtg(x)) = x` at minute resolution |
| LIGHT-1 | Reference fixture: 12 places in Greece and 4 elsewhere, every 10th day of 2026 and 2027 | Sun events within 1 min, twilights 2 min, moon rise and set 4 min, illumination 1 percentage point [E tolerances] |
| LIGHT-2 | One year of `lightForDay` at one place, canonical bytes | SHA-256 equal on Node 24, Node 26 and Electron (renderer and worker) |
| RC-1 | Reference point 500 m grid north of the position | distance 500,000 mm; grid bearing 0; 0 mils |
| RC-2 | Reference point 300 m east, 400 m north | 500,000 mm; 655 mils (655.46 before rounding) |
| RC-3 | Flat plane of T-analytic, 45° sector, 800 m | every in-sector cell visible; dead count 0; out-of-sector cells 0 |

### 10.2 Property, metamorphic and model-based tests

- **WF-1 coverage** (SIM-WFL-04): the shortest event path to every (step, status) pair and through every row of `transitionTable()` for the sample pack, each run against the reducer; eight of them run end to end by mouse and by touch.
- **WF-2 never undefined:** fast-check commands, 10,000 sequences of up to 200 events including invalid ones, over generated acyclic definitions of up to 32 steps: every state is `wellFormed`; a rejected event leaves the canonical bytes unchanged. Seed fixed in pull requests, fresh nightly; counterexamples committed.
- **WF-3 rebase:** random old and new definitions; the result is always well formed and keeps every status whose key and prerequisites are unchanged.
- **WF-4 undo:** any event, then undo, gives the previous scenario bytes exactly.
- **HASH-1 metamorphic:** an edit to a collection a generator does not read leaves its hash equal; moving one position changes exactly the products listed for "positions" in the committed dependency table (its card, its unit's sketch, the fire plan, the overlay).
- **HASH-2:** all input hashes for F-platoon-defence are equal in Node and in the app.
- **SCN-1:** random edit sequences keep `validateScenario` free of hard errors.
- **DOC-1 mutations:** each mutation of the sample pack (a section missing in one language, an unparseable ICU text, a cycle in `after`, an unknown field key, a zip entry escaping the folder, a file over its size limit) gives its own error code and no crash.
- **TKVR-1:** a flipped byte anywhere in a cache file is detected and the raster recomputed.

### 10.3 Golden and parity

- **RC-DEAD (build plan):** for 20 seeded positions on T-analytic and T-synth-20k, in both tiers, the PNG decoded from the sketch equals, cell for cell, `classifyClearance` of a fresh `TerrainService.viewshed()` with the same request. The same check runs on the composed unit sketch where all positions share a level.
- **SCN-MIG:** frozen v3 fixture to the committed v4 golden.
- **ORD-1 (build plan):** the order for F-platoon-defence in English and in Greek: `ProductDoc` canonical JSON and the formatted text are byte-equal to committed goldens (`pnpm golden:update` is the only way to change them, STD-TEST-06).
- **PDF-1 (build plan):** the printed package is parsed with pdf.js (a development dependency); every page's text contains the banner, in an English and a Greek package, and the package has at least 20 pages so the test is meaningful. **PDF-2:** every Greek letter, with and without accent, is present in the text layer and the embedded font list names the bundled font.
- **Parity:** no new kernel. The products batch runs with `--kernels=ts` and `--kernels=wasm` and gives equal class rasters and reference point rows.

### 10.4 End-to-end, by mouse and by touch (two Playwright projects)

- **E2E-1 (build plan):** open F-platoon-mission (fictional, empty plan), choose the sample pack, complete every step (time plan, analysis linked to a map feature, attach a squad by drag or long-press, three legs, nine positions with sectors by handles, reference points, one radio check), generate, print the package in English and in Greek, and check that both PDFs exist with the expected page counts.
- **E2E-2:** drag a position; its card shows "stale"; generate; the badge clears and `n_stale_products` in the library falls to 0 after saving.
- **E2E-3:** import a doctrine pack, select it, and see the step names change; an invalid pack shows the file and field.
- **E2E-4:** accessibility audit of the four screens in both languages.
- The offline zero-request test (M0) covers a print run.

### 10.5 Benchmarks

The cases of section 5.1 and the counter gates of 5.4, with baselines committed at the end of the milestone.

---

## 11. Security and offline

| Addition | Risk | Check |
|---|---|---|
| Doctrine pack import | Hostile zip, oversized files, text meant to become markup | M3 zip guard (no entry outside the folder, at most 64 MB unpacked and 500 entries); per-file limits; strict schemas; ICU texts parsed with length limits; every text escaped at output; DOC-1 and a nightly 10-minute fuzz of `loadDoctrinePack` |
| Hidden print window | A second renderer process (exception to STD-SEC-01, recorded in an ADR) | Options asserted by a unit test: `show: false`, `sandbox: true`, `contextIsolation: true`, `javascript: false`, `nodeIntegration: false`, no preload, `webSecurity: true`, `spellcheck: false`, `devTools: false` in release; an in-memory session partition `print` whose request filter allows only the token root and bundle fonts and styles; navigation and new windows denied; destroyed after 30 s idle |
| Print root | Path or content exposure | 128-bit random token, one load, then removed; serves an in-memory string, never a file; strict policy of section 4.10 |
| PDF and layer cache writes | Renderer choosing a path; tampered cache files | Save dialog and atomic write in main; cache files checked by both CRCs, the key and the header, and never executed |
| New dependencies | Supply chain | None at run time. Development only: pdf.js (Apache-2.0) and axe-core (MPL-2.0), pinned, vendored and in the licence report |
| Offline | A print path that fetches | Fonts and images are inlined; the zero-request test includes a print run |

Products read only the friendly course of action. When M11 adds enemy data, the view-leak test (shared decisions 3.4) is extended to products and print.

---

## 12. Work breakdown

Each task is one pull-request-sized series on `milestone/m6`.

| Task | Content | Needs |
|---|---|---|
| T00 | Check the interfaces of section 1.4 against merged code; record differences in `docs/demos/m6.md` notes | M5 merged |
| T01 | Scenario v4 schemas (`conditions/fog-areas.json` and the table `weather-effects` among them; the time plan's zone offsets start from `conditions.json`), ids, validation, `v3-to-v4` migration with fixture and golden | T00 |
| T02 | The commands of 7.4 with recipes, coalescing and journal entries | T01 |
| T03 | Doctrine pack schemas, loader, cross-file checks, `doctrine:validate`, `doctrine:pack`; sample fictional pack in English and Greek | T01 |
| T04 | Migration `0005_doctrine`, pack indexer, `doctrine:*` IPC, repository adapters | T03 |
| T05 | Workflow reducer, `wellFormed`, `rebase`, `evaluateChecks`; WF-1 to WF-4 | T02, T03 |
| T06 | Civil time, date-time groups, time plan; offset resolver in `app`; TP, CIV, DTG tests | T02 |
| T07 | Light data, coefficient generator, reference importer and fixture; LIGHT-1, LIGHT-2 | T06 |
| T08 | Troop leading screen: steps, time plan editor, mission analysis with map links | T05, T06, T07 |
| T09 | Task organisation and movement screen: drag and long-press, leg table, conflict mark | T02 |
| T10 | Fire control screen: element tools, position panel, sector handles | T02 |
| T22 | Weather, light and legs (`weather-and-conditions.md` sections 4.4, 5): night light estimate with cloud, wind chill, movement legs read the period and light at their start time | T07, T09 |
| T24 | Weather, pasted forecast (`weather-and-conditions.md` section 7): the reader of TAF and METAR text in `domain`, the dialog with the periods beside the text | T02 |
| T25 | Weather, fog areas (`weather-and-conditions.md` section 2.2): drawing and editing them by mouse and touch, commands with undo | T01, T02 |
| T26 | Radio check, the ground (`radio-check.md` sections 2, 5, 6): mockup for the owner first, then the card, the zone in the profile, `planning/radio-links.json` and its commands | T01, T02 |
| T27 | Radio check, the signal model (`radio-check.md` sections 3, 4): the port against its reference examples, the measurement against published data, the report. Owner's word before the start (licence), before the measurement is run (its figures) and after it (whether step 2 ships), each recorded in the evidence | T26 |
| T11 | Scenario indexer v4, settings, strings in both languages, end-to-end tests of the three screens, accessibility audit | T08 to T10, T22, T24, T25, T26 |
| **RS1** | **Review stop 1 (PA-10):** the planning workflow without products. Demo: complete the steps on F-platoon-mission, undo and redo, save, reopen, see the step in the library | |
| T12 | Product model (positions in the chosen coordinate system, which every print names), generator interface and pipeline, registry, input hashes, staleness | RS1 |
| T13 | `classifyAtTargetMm` phase in M2's viewshed job; range-card batch; composition; RC tests | T12 |
| T14 | Sketch nodes, PNG encoder, card, unit and overlay sketches; RC-DEAD | T13 |
| T15 | Template resolution; the order in both languages; the other template and table products; ORD-1 | T12 |
| T23 | Weather, products (`weather-and-conditions.md` sections 6, 8): weather effects chart, weather in the order, visibility limit on range cards, all in the products' input hashes | T13, T15, T22 |
| T28 | Radio check in the products (`radio-check.md` sections 3, 6): the links in the communications plan and in its inputs hash, with the ground answer; the three signal answers, there and on the card, only if T27 passed and the owner said yes | T15, T27 |
| T16 | Generated products screen, preview, badges, idle hash task | T14, T15, T23, T28 |
| T17 | Print: `PNode`, `toHtmlString`, print style sheet and fonts (the italic face of M1 too; label sizes of drawings, given in pixels, become points; a length along roads keeps its words "along the map's roads"), print service and root; spike S-M6-1; PDF-1, PDF-2 | T16 |
| T18 | Disk tier: `.tkvr` codec, IPC, accounting, eviction; idle precompute item; TKVR-1 | T13 |
| T19 | Budgets, counter gates, tuning to the gates | T17, T18 |
| T20 | E2E-1 to E2E-3 in both projects; offline test with print | T19 |
| T21 | Formats, assumptions, READMEs, AGENTS, decision records, demo script, baselines | All |
| **RS2** | **Review stop 2:** the milestone exit of section 14 | |

---

## 13. Risks, open questions and fallbacks

### 13.1 Risks

| # | Risk | Fallback |
|---|---|---|
| 1 | Wide sectors (90° or more) push the reference tier past the 5 s package budget on 4 cores (section 5.2) | Idle precompute fills the disk tier while the planner works. If the person prints before it finishes, the dialog offers "wait" (with progress) or "print now with draft cards", which marks every affected page DRAFT. Never silent |
| 2 | Greek text in `printToPDF` header templates fails [U] | CSS page-margin boxes; second fallback, a `position: fixed` banner, which Chromium repeats on every printed page |
| 3 | PDF layout differs between Windows and Linux | Fonts inlined; PDF bytes never compared; tests check text, fonts and page-count ranges |
| 4 | Breadth: ten products | One pipeline, fixed templates, shared table builders; RS1 splits the milestone |
| 5 | Truncated lunar series misses the tolerance | Add terms (table data only) and bump `LIGHT-V1` to version 2 |
| 6 | mil-sym-ts cannot return an SVG fragment in the worker [U] | Rasterise the icon to a PNG at 300 dots per inch inside the SVG |
| 7 | Hand-written packs are error-prone | Line-numbered validator, structure parity, in-app text editing; a structure editor is an open question |
| 8 | M2 or M5 interfaces differ from section 1.4 | T00; differences absorbed in `range-card-batch.ts` and the idle plan adapter only |

### 13.2 Not verified

The R3 cost per step on the target machine; `printToPDF` time for 25 pages; Chromium's page-margin box support and header-template font loading in Electron 45; mil-sym-ts SVG output; the light tolerances (set from the literature, to be measured by LIGHT-1).

### 13.3 Open questions for the owner

1. Do you accept "nine range cards in 500 ms" on the draft tier, with the reference tier for print (change 6)? The build plan's gate names no tier, so applying it to the draft tier only is a reading for you to decide, not one this plan takes alone. Until you answer, the draft tier is gated at 500 ms and the reference tier is measured and reported (`m6.products.range-cards-9-reference`, estimate about 4 s for nine cards). If you decline, the gate applies to the reference tier, which R3 cannot meet (section 5.2), and the shortfall comes back to you with the measured figure.
2. Are rows 8 to 10 of the product table (time plan, task organisation chart, movement table) the ten products you meant, or should others replace them?
3. Should the printed overlay carry a basemap image? It needs a raster render of the map at print scale and depends on imagery licences. Cross-reference (M1 Addition A1, shared decisions 3.10): imported map sheets (for example the organisation's own 1:50,000 sheets) are another possible base; if they are printed, the sheet's `attribution` and `marking` text must appear on the product, and the sheet's tiles are read at the print scale only, never re-encoded.
4. Defaults: A4 paper and bearings in mils?
5. Who supplies the real doctrine content (workflow steps, milestone rules, order templates, drills, formations)? The sample pack stays fictional.
6. Should a structure editor for doctrine packs be planned, for example with the M14 library?
7. Which coordinate system do printed products use? Answered on 24 December 2026 (card): the chosen one, named on every print (shared decisions 2.16). `DocValue` `position` (section 3) carries its system, the system joins the inputs hash of a product, and golden products in ED50 and in Greek Grid stand beside the WGS 84 one.

---

## 14. Exit checklist

- [ ] `pnpm check` green on Windows and Linux.
- [ ] Every test of section 10 green, end-to-end in the mouse and touch projects.
- [ ] Budgets of section 5.1 met on the reference machine; counter gates equal; no regression over 15 %.
- [ ] RC-DEAD, ORD-1, PDF-1 and PDF-2 green on both systems: the package prints on Windows and Linux (build plan exit).
- [ ] Migration `0005` passes "migrated equals fresh" (DB-42); scenario v3 to v4 golden green.
- [ ] Every product shows its data statement (cell size, heights, tier, placeholder count, doctrine pack); a test checks the fields.
- [ ] Offline zero-request test with a print run; licence report includes the new development dependencies.
- [ ] Formats, assumptions, READMEs, AGENTS files, decision records and the demo script merged.
- [ ] A pasted forecast becomes periods that the planner confirms, with every group that was not understood listed; the weather effects chart names the value behind each cell; the night light estimate agrees with a published table.
- [ ] A radio check names what the ground does to the link and what it does not know; the report of its measurement, or of why none could be made, is in `docs/progress/`, and the application says "likely works" or "likely blocked" only if that test passed.
- [ ] Owner review at RS1 and RS2.
- [ ] A product printed in ED50 and one in Greek Grid show their references in that system and name it; both equal their goldens.

**Demo script** (`docs/demos/m6.md`):

1. Open F-platoon-mission on the sample terrain; choose the sample fictional doctrine pack.
2. Receive the mission: set the received time to 22:00 and H-hour to 06:00 next day; the plan shows 2 h 40 min of own time ending at 00:40, with light data for both nights.
3. Write the mission statement and link two analysis items to a key terrain graphic and a route.
4. Attach a squad by drag (and once by long-press on a touch screen); plan three movement legs, one deliberately too fast, and see the conflict mark.
5. Place nine positions, set sectors by handles, add reference points.
6. Generate: nine draft cards appear in under half a second; then the reference cards replace them.
7. Move one position: its card and the unit sketch turn stale; generate again; only those rebuild.
8. Print the package in English and in Greek; open both PDFs and check the banner on every page and the data statement on every product.
9. Close and reopen the scenario: the cards come from the disk cache with no kernel call.
