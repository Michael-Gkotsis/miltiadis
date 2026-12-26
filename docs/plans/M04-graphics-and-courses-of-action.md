# M4 Tactical graphics and courses of action: technical plan

**Part** (shared decisions 2.20, `map-projects.md`): tactical, except map files read directly (T25 to T27 and T29), which are the map part's. Where this plan says scenario bundle or `.scn`, it means the project file.

**After M2** (26 December 2026): [`after-M2.md`](after-M2.md) says which names, shapes and limits of M2 differ from the text below, and is right where they do. T00 reads it first.

**Moved to M2 on 25 December 2026** (owner's card, 12:45 UTC; [`map-finish.md`](map-finish.md), which wins over the text below). M2 builds the exchange of drawings; M15 takes ready-made map tiles and map sheets in the project.
- T17 is done by M2. Of T18 M4 keeps the tactical share: a namespaced key of its own for graphics, their types and fields on the readers and writers that exist, the rendered mode, and the mapping of what is read to graphics when the switch is on. The map part's key and its meaning do not change.
- T28 and T30 are M15's T11 and T12. T29 keeps no owner stop for an overlay format, since M15 has settled it.
- T25 to T27 and T29 stay, and T25 uses the tokenizer of M2.
- Budgets, tests and exit items of the moved work go with it. The reconcile task T00 folds this into the sections, the work breakdown and the exit checklist.

Written 10 December 2026. This plan follows `00-shared-decisions.md` (binding) and the approved build plan (`build-plan/01-milestones.md`, section M4). It reuses the names, paths and formats of the M0, M1 and M3 plans: the scenario bundle and its canonical writers, the command store, the symbology worker, the map adapter and the `domain/geo` helpers. It describes software only. Every plan, graphic, task and decision point that ships with this milestone is a fictional fixture, flagged as such. No engagement model and no capability value is introduced.

Abbreviations used: COA (course of action), DP (decision point), PIR (priority intelligence requirement, a question the planner needs answered), SIDC (symbol identification code of MIL-STD-2525E), TRP (target reference point), SBF (support-by-fire position), PL (phase line), LD (line of departure), FSD (Feature-Sliced Design), IPC (inter-process communication), CPF-1 (the pretty canonical JSON form of M3), KML and KMZ (Keyhole Markup Language and its zipped form), GPX (GPS Exchange Format), XML (Extensible Markup Language), DTD (document type definition), MGRS (Military Grid Reference System), UTM (Universal Transverse Mercator), E8 (integer units of 10^-8 degree, WGS 84), LRU (least recently used), ADR (architecture decision record), ICU (International Components for Unicode message format). Evidence labels follow the research files: [F] sourced fact, [A] arithmetic shown, [E] estimate to be confirmed by benchmark, [P] probe from a research file, [U] unverified.

## 1. Outcome and scope

### 1.1 Goal

Draw a plan: control measures, phases, timed tasks and alternatives. At the end of M4 a planner can draw and edit MIL-STD-2525E control measures on the map by mouse, keyboard or touch, organise one or more friendly COAs into phases with timed tasks in a synchronisation matrix, attach decision points with structured triggers and branches, compare COAs side by side, save everything in the scenario bundle with byte-identical undo, and exchange graphics with other tools as GeoJSON, KML and GPX.

### 1.2 In scope

1. Zod schemas in `domain` for graphic, phase, matrix row, task, COA, decision point (trigger as a closed expression tree) and branch; scenario v2 with a pure `v1-to-v2` migration and a frozen v1 fixture.
2. The coverage table of 2525E control measures in mil-sym-ts-web, produced by a test as the first task; it fixes the graphic catalogue.
3. Multipoint rendering in the symbology worker, cached under a content key plus a half-zoom band, with prioritised, cancellable re-rendering and a fallback renderer for gaps.
4. Drawing and vertex editing as a pure state machine: 44-pixel handles, long-press menus, snapping, a transient preview that bypasses React and the store, one undoable command per gesture.
5. Storage in WGS 84 E8 integers; validity, snapping on segments and nudging in a UTM grid frame; the 1 cm round trip proven by test.
6. The synchronisation matrix as a virtualised grid edited by keyboard, mouse and touch.
7. Several COAs: create, duplicate, set status, delete; cards side by side with map thumbnails; a comparison view with planner-entered criteria.
8. GeoJSON, KML (KMZ on import) and GPX exchange through hand-written adapters, validated at the boundary, with exact coordinate round trips.
9. Geometry validity under random edits; the scripted planning-session golden test; scenario indexer version 2 (no migration); English and Greek.

### 1.3 Out of scope

Enemy COA templates and cards (M11); batch figures and the wargame pair matrix (M13); routes, obstacle effects, avenues of approach, key terrain (M5); movement legs, task organisation, the time plan, printing and products (M6); evaluating triggers in rehearsal or simulation (M7, M9); tactic recording (M14). No Rust kernel: nothing in M4 is on the kernel language table (R4 section 2).

### 1.4 What M4 receives and hands on

- **From M0:** `defineChannel`, `Result`, error classes, `createWorkerClient`, the `Hasher` port and synchronous SHA-256, settings, the diagnostics union, the benchmark harness, the Playwright touch project.
- **From M1:** `MapAdapter` (`createGeoJsonOverlay`, `live`, `pointer.onGesture`, `setMode('draw')`), the gesture recognizer (right click is long press), `gridMmFromGeodetic`, `geodeticFromGridMm`, `mgrsFromGeodetic`, `parseMgrs`, `mgrsGridLines`, `geodesicInverse`, `polygonArea`, the local Greek-capable font.
- **From M3:** bundle v1, CPF-1, `parseDecimal` and `formatDecimal`, `readBundle` and `writeBundle`, the migration list, the command store with coalescing and journal, `scenario replay`, the symbology worker, the guarded zip reader, `UserText`, `AsciiKey`, `LatLonE8`, `Side`, `Echelon`, migration `0004` with `scenario_coa`, `n_coas`, `n_graphics` already present.
- **To M5:** `Graphic.type` keys and the catalogue, for `mobilityRoleOf(graphic.type)`; `features/draw-graphic` to extend; scenario v2 as the base of `v2-to-v3`. **To M6:** graphics in E8, the renderer and its cache, the matrix widget, tasks linked to units and graphics. **To M7:** phases with H-relative times, task windows, decision points with a latest decision time, branches (its adapter `build-plan-input.ts` maps integer ids and seconds). **To M9 and M11:** `TriggerExpr` v1 and its reference evaluator; `Coa.side` ready to widen. **To M14:** every edit is a command.

### 1.5 Changes against the build plan, and why

| # | Build plan text | Change | Reason |
|---|---|---|---|
| 1 | "KML and GPX libraries are chosen and version-checked here" | No XML or KML library. Small adapters in `domain` over a hand-written XML tokenizer that rejects any `<!DOCTYPE` (ADR-0043) | STD-SEC-09: no DTD support is stronger than "external entities off"; `DOMParser` does not exist in workers; exact coordinates need the decimal text; only a small subset of each format is used |
| 2 | "Cached by code, geometry and zoom band" | A SHA-256 content key over SIDC, control points, parameters and pixel-changing text, plus a half-zoom band; the cache lives on the renderer main thread | A result for a key is correct whenever it arrives, so cancellation only saves work; identical graphics share entries (Flyweight); the worker stays disposable |
| 3 | M3: "only `icon-renderer.ts` imports mil-sym-ts-web" | The single import site becomes the facade `symbology/src/mil-sym.ts` | Two renderers now need the library; the lint rule and chunk check stay exact |
| 4 | No database work | Scenario indexer v2 fills `scenario_coa`, `n_coas`, `n_graphics`; no migration | R5 DB-41, DB-58, DB-03 |
| 5 | "Random edit sequences never produce invalid geometry" | Validity is defined as integer tests on the 1 cm grid of a UTM frame (section 4.4) | Millimetre cross products overflow 2^53 over 100 km [A: (10^8)^2 = 10^16 > 9.007 x 10^15]; centimetres stay exact |
| 6 | "Export the plan and open it in QGIS" | Two export modes: `control-points` (exact round trip) and `rendered` (drawn decorations for other GIS). KMZ accepted on import | QGIS does not draw 2525E [E]; Google Earth files are usually KMZ |
| 7 | Not named | flatbush 4.9.0 admitted for picking, snapping, rubber band | PERF-SPA-06; an import may hold 500,000 segments |
| 8 | "Every listed graphic type" | The list is the catalogue of section 3.4 (16 palette types plus 16), confirmed by the coverage table and owner question 1 | The build plan names no list |
| 9 | Mock-ups show matrix "Print" and a wargame matrix | Absent at M4: printing is M6, results are M13 | Build plan scope |
| 10 | "Several courses of action side by side" | Duplicating copies with new ids; no inheritance. Sharing where safe: common graphics exist once, Immer shares subtrees, the render cache shares results (ADR-0044) | An inherited COA would change silently when its parent is edited |
| 11 | "Triggers are structured data" | Adds a three-valued reference evaluator, used by tests at M4 | One meaning for M7, M9 and M11 (STD-PAT-12) |
| 12 | Golden session "replays to identical files" | An end-to-end session by keyboard and typed grid references (system fixed to WGS 84) must also save the golden bytes | Typed grid references, unlike pointer positions, do not depend on window size |

No build-plan item is dropped.

### 1.6 Addition A1, part 2: maps from CorelDRAW, LibreOffice Draw and other drawings (10 December 2026)

The owner added map import after this plan was written. Part 1 (PDF and raster sheets, georeferencing, map sheets beside a pack) is in `M01-offline-map.md` sections 1.6 to 14 under "Addition A1"; the research is `research/R6-corel-libreoffice-map-import.md` (`IMPT-…`); the binding decisions are shared decisions 3.10. Part 2 lands here because it needs this milestone's XML tokenizer, exchange worker, `graphic/import` command and bundle v2. Each item below gets its full design in this plan's T00 reconciliation task, following the R6 item named.

| Item | Design | R6 |
|---|---|---|
| SVG sheets | Our subset reader on `exchange/xml.ts` to a display list, drawn with `Path2D` on an `OffscreenCanvas` in the exchange worker; the browser's SVG engine never sees the file, so STD-SEC-09 stands; a new `SheetSource` `svg` for M1's pipeline | IMPT-34 |
| Vector overlays to editable graphics | "Convert to editable graphics" when the display list is within this plan's import limits (5,000 features, 500,000 vertices); georeferenced through M1's fit; one `graphic/import` command; the `imported` source enum gains `'svg-sheet'` | IMPT-35, -83 |
| `.cdr` and `.odg` | Converted to PDF by a LibreOffice (or Inkscape) the user installed, run by main under IMPT-72 (no shell, fresh profile, reduced environment, timeout, minimum version); then M1's PDF path. Nothing is bundled | IMPT-21, -72 |
| Tile sets and cut sheets | XYZ and TMS folders, MBTiles (read in a utility process with SQLite's untrusted-file settings), PMTiles; folders of equal image tiles assembled as one image | IMPT-50, -51, -76 |
| `.aux.xml`, GeoPDF in the app, thin plate spline | Read through the tokenizer; GeoPDF measure dictionaries to control points; `tps` added to `ModelId` | IMPT-33, -41, -45 |
| Scenario overlays | Bundle v2 gains one optional content file `map/overlays.json` (sheet references: pack uid, sheet id, sheet content hash, role, opacity in whole percent, order, visibility; integers, CPF-1, sorted by order) and, when the person chooses "Embed sheets", content entries `map/sheets/<sheetId>/sheet.json` and `raster.pmtiles` within M3's limits; a missing sheet never blocks opening; the manifest limit arithmetic of section 3.2 gains 1 file plus 2 per embedded sheet | IMPT-80 to -82 |

Effort about 30 to 40 developer-days [E], listed in this plan's work breakdown as tasks T25 to T30 (section 12; after T17 and T18, which they need), with an owner stop on the scenario-overlay format before T30. The terrain pack manifest and every analysis result are unaffected (IMPT-84).

## 2. Architecture

### 2.1 Packages and what each gains

| Package | Gains at M4 | Must not |
|---|---|---|
| `domain` | Plan and graphic schemas, the graphic catalogue (Flyweight), analysis frame, validity, measures, render key, trigger expressions and evaluator, matrix model, COA duplication, plan recipes, `v1-to-v2`, bundle v2, the exchange model with GeoJSON, KML, GPX readers and writers and the XML tokenizer | Import the DOM, Node, mil-sym, flatbush or a database; read a clock; format for people |
| `symbology` | `mil-sym.ts` facade, multipoint renderer, output normaliser, fallback renderer, point control-measure icons, coverage probe, two worker queues | Be imported at run time by anything but its worker entry |
| `app` main | `exchange:*` channels (dialogs, size limits, KMZ unzip), scenario indexer v2 | Parse KML or GeoJSON (main only reads bytes and unzips) |
| `app` renderer | Slices of section 2.3; flatbush | Hold a path; build GeoJSON for MapLibre outside `shared/graphic-render` |
| `tools` | `exchange` and `plan` commands, fixtures, M4 benchmarks, coverage spec | Load mil-sym (its Node build needs native `canvas`) |
| `terrain`, `sim`, `crates/` | Nothing | |

### 2.2 Processes and threads on a 4-core machine

The renderer main thread runs React, MapLibre drawing, the command store, compile and render scheduling, the drawing machine, the live overlay, snapping and the matrix. MapLibre's worker tiles the `graphics` and `graphics-edit` sources. The symbology worker stays on demand (M3) and serves an interactive queue before a bulk queue. An exchange worker is spawned per import and terminated once the file is parsed. Terrain workers are idle while planning. Main reads files with limits and unzips KMZ; the storage thread runs indexer v2. During a bulk re-render at most three of our threads run, inside R2's budget of cores minus one.

### 2.3 Module map

```
packages/domain/src/
  plan/schema.ts            PlanHeader, Coa, Phase, MatrixRow, Task, DecisionPoint, Branch (Zod)
  plan/time.ts              H-relative seconds: limits, ordering, splitting into h/m/s codes
  plan/trigger.ts           TriggerExpr v1 schema, limits, referenced ids, evaluateTrigger
  plan/matrix.ts            buildMatrixModel(doc, coaId, reuse?) -> MatrixModel (SoA)
  plan/duplicate.ts         duplicateCoaCommand(doc, coaId, name): id plan and remapping
  plan/validate.ts          cross-reference and timing rules -> ValidationIssue[]
  graphic/schema.ts         Graphic, GraphicParams, Amplifiers (Zod)
  graphic/catalogue.ts      GraphicTypeTable (Flyweight) and lookup by key
  graphic/catalogue.generated.ts   GENERATED: library codes and point limits from the coverage run
  graphic/frame.ts          analysisFrameOf(doc); E8 <-> grid mm and grid cm
  graphic/validity.ts       full check and incremental vertex check, integer, per draw rule
  graphic/measure.ts        length, area, perimeter through domain/geo
  graphic/render-key.ts     contentKey(graphic) -> Hex64
  graphic/edit.ts           pure edit proposals: move, insert, delete vertex, translate, nudge
  graphic/snap.ts           rank snap candidates; MGRS grid intersection candidates
  exchange/model.ts         ExchangeDoc: format-neutral features, issues
  exchange/coords.ts        E8 <-> decimal degree text, exact
  exchange/xml.ts           streaming tokenizer, DOCTYPE rejected
  exchange/geojson.ts  exchange/kml.ts  exchange/gpx.ts   read and write
  exchange/import-map.ts    ExchangeDoc -> GraphicProposal[] + ImportIssue[]
  exchange/export-map.ts    graphics -> ExchangeDoc (control points or rendered)
  commands/recipes-plan.ts  commands/recipes-graphic.ts
  scenario/bundle.ts        v2 files; summary with COA list
  scenario/migrations/v1-to-v2.ts
  testing/plan-builders.ts  testing/plan-arbitraries.ts
packages/domain/fixtures/scenario/v1/platoon.scn/     frozen (the M3 golden, copied at T03)

packages/symbology/src/
  mil-sym.ts                the one import of mil-sym-ts-web (facade, lazy)
  icon-renderer.ts          (M3) now imports ./mil-sym
  multipoint-renderer.ts    control points, amplifiers, scale -> library output
  multipoint-normalise.ts   library output -> MpFeature[] (our property schema), NaN guard, palette remap
  fallback-graphics.ts      plain renderer for catalogue rows marked 'fallback'
  coverage.ts               probe for one catalogue row; used by the coverage spec
  protocol.ts               + mp-render, mp-cancel, point-icon
  worker.ts                 interactive and bulk queues, cooperative yield

packages/app/src/
  ipc-contract/exchange.ts
  main/ipc/exchange-handlers.ts      dialogs, limits, KMZ through main/storage/zip.ts
  main/storage/indexers/scenario-indexer.ts  version 2
  workers/exchange.worker.ts         thin shell over @miltiadis/domain/exchange
  renderer/
    pages/plan/                      layout: palette and phases (left), map and matrix (centre), detail (right)
    pages/courses-of-action/         cards and comparison
    widgets/synchronisation-matrix/  ui/ model/matrix-ui-store.ts model/cell-selectors.ts
    widgets/map-canvas/graphic-layer/   layer.ts  sources.ts  styles.ts  selection.ts
    widgets/coa-cards/               ui/ model/thumbnail.ts
    widgets/plan-timeline/           phase bands and DP markers (static)
    features/draw-graphic/           model/tool-machine.ts  model/drag-session.ts  ui/palette.tsx  ui/hint-bar.tsx
    features/edit-graphic/           properties, vertex list with typed positions, scope, delete
    features/edit-phases/            add, rename, reorder, times
    features/edit-task/              cell editor, move task, link graphics
    features/edit-decision-point/    trigger editor, branch link, PIR list
    features/manage-courses-of-action/   new, duplicate, rename, status, delete
    features/compare-courses-of-action/  criteria table, timeline strips
    features/exchange-graphics/      import preview, export dialog
    entities/graphic/                selectors; lib/spatial-index.ts (flatbush); GraphicTypeIcon
    entities/course-of-action/       selectors for COA, phases, rows, tasks, DPs, branches; CoaBadge
    shared/graphic-render/           client.ts  scheduler.ts  cache.ts  band.ts  feature-ids.ts
    shared/api/exchange.ts
    shared/worker-client/symbology-client.ts   (+ multipoint calls)
    shared/worker-client/exchange-client.ts
    shared/i18n/locales/{en,el}/*.json
packages/tools/src/
  cli/exchange.ts  cli/plan.ts
  fixtures/build-fixtures.ts         + F-plan, F-graphics-200, F-matrix-500x200, exchange samples
  bench/m4/*.bench.ts
  e2e/coverage-2525e.spec.ts         writes docs/coverage/2525e-control-measures.csv
```

FSD rules (STD-FSD-03, -05): `entities/graphic` and `entities/course-of-action` do not import each other; `features/edit-task` combines them. `shared/graphic-render` holds no business rule: it turns render items into MapLibre data. Snapping and picking need graphic knowledge, so the flatbush index sits in `entities/graphic/lib`, which both `features/draw-graphic` and `widgets/map-canvas` may import.

### 2.4 Ports

| Port (defined in) | Adapters |
|---|---|
| `MultipointRenderer` (`symbology/protocol`) | Symbology worker; in-page renderer for the coverage and render tests |
| `ExchangeFormat` (`domain/exchange/model.ts`) | GeoJSON, KML, GPX (Strategy, chosen by the user or by sniffing) |
| `ExchangeFiles` (`shared/api/exchange.ts`) | Preload bridge; Node file system in `tools`; in-memory in tests |
| `ExchangeParser` (`shared/worker-client/exchange-client.ts`) | Exchange worker; direct call in tests |
| `GraphicOverlay` (`shared/graphic-render`) | M1 `GeoJsonOverlay` (product); recording fake (slice tests) |
| `TriggerFacts` (`domain/plan/trigger.ts`) | Test tables at M4; rehearsal facts (M7); perceived picture (M9, M11) |
| `ScenarioRepository`, catalogue ports | Unchanged from M3 |

### 2.5 Data flow

**Draw and edit.** A tool sets the drawing machine to `placing(type)` and the pointer to `draw` mode. Taps pass through snapping and become vertices of the session, not of the store. Pointer moves are recorded and handled once per frame: snap, paint handles and the rubber band on the live overlay, and request a decorated preview on the interactive queue (latest wins), which lands in the small `graphics-edit` source. Selecting a graphic moves its features from the static source to the edit source by `updateData`. Finishing a drawing or releasing a drag validates the geometry and dispatches one command; an invalid result is refused and the hint bar says why.

**Render.** At most once per frame after a revision, the render list for the shown COA is rebuilt, reusing items whose record is the same object. The scheduler sends cache misses to the worker in batches of 16, visible graphics first, and applies results with awaited `updateData` diffs (PERF-REN-01).

**Plan.** Matrix cells, phases and decision-point forms dispatch commands like any edit; the matrix model is rebuilt per revision for the shown COA.

**Exchange.** Import: main returns bytes from a dialog; the exchange worker tokenizes, reads, validates and maps; the preview confirms one `graphic/import` command. Export: `export-map.ts` builds an `ExchangeDoc`, the writer produces bytes, main saves them through a dialog.

**Save and open.** As M3, with the plan files of section 3.2. A v1 bundle is migrated in memory; the first save writes v2 and keeps `<name>.backup-v1`.

## 3. Data design

### 3.1 Identifiers, units and canonical form

- **Ids.** Every new record (COA, phase, matrix row, task, decision point, branch, criterion, graphic) takes its id from the scenario counter `nextId`, M3's single id space (SIM-EDT-03), under a brand (`CoaId`, `PhaseId`, `MatrixRowId`, `TaskId`, `DecisionPointId`, `BranchId`, `CriterionId`, `GraphicId`). Commands carry the ids they allocate; undo rolls the counter back (ADR-0032).
- **UNITS.** Positions: M3's `LatLonE8`; nothing in a file is in UTM. Plan time `HS`: integer seconds from H-hour, plus or minus 172,800 (48 hours, the range M7 accepts). Azimuth amplifier AN: `Bam16`, 65,536 per turn, clockwise from true north. Distance amplifier AM: integer millimetres.
- **Canonical files.** CPF-1 (M3 section 3.1), so one changed task or graphic is one changed line. Text fields use M3's `UserText(max)`.

### 3.2 Bundle v2 layout

All M3 entries stay. The scenario document version (the `schemaVersion` of `scenario.json`) becomes 2. Three content-class entries are added.

| Path | Class | Content |
|---|---|---|
| `plan/plan.json` | content | Plan header: H-hour, COA order, comparison criteria |
| `plan/graphics.json` | content | Every graphic, sorted by id, common and COA-specific |
| `plan/coa-<id>.json` | content | One COA: its record, phases, matrix rows, tasks, decision points and branches, each list sorted by id; order lives in the COA record |

`<id>` is the decimal COA id. The manifest limit holds [A: 6 fixed + `drawings.json` + 2 plan + 16 COAs + 2 x 256 capability files = 537 of 600]. Editing one COA rewrites one COA file, the manifest and `meta.json` (M3 save rule).

### 3.3 Plan schemas (Zod sketches)

Strict objects in `domain`'s schema sub-project; every field that reaches a file carries a `.describe()` text (STD-CMT-21), omitted here.

```ts
export const HS = z.number().int().min(-172_800).max(172_800);          // UNITS: s from H-hour
const Text = UserText;                                                   // M3
export const PlanHeader = z.strictObject({
  kind: z.literal('scenario-plan'), schemaVersion: z.literal(1),
  hHour: z.strictObject({ utcS: z.number().int(),                        // UNITS: s since 1970-01-01T00:00Z
                          offsetMin: z.number().int().min(-840).max(840) })   // local offset chosen in app
         .nullable(),                                                    // null: times show as H+hh:mm
  coaOrder: z.array(CoaId).max(16),
  criteria: z.array(z.strictObject({ id: CriterionId, name: Text(60),
                                     weight: z.number().int().min(0).max(10) })).max(12),
});
export const Coa = z.strictObject({
  id: CoaId,
  side: z.literal('friendly'),                    // widened to 'enemy' by scenario v5 (M11)
  name: Text(80),
  status: z.enum(['draft', 'selected', 'rejected']),
  summary: z.strictObject({ concept: Text(2000), mainEffort: Text(200), support: Text(200), risk: Text(200) }),
  phaseOrder: z.array(PhaseId).max(200),          // order has meaning; ids also appear in `phases`
  rowOrder: z.array(MatrixRowId).max(500),
  taskOrder: z.array(TaskId).max(20_000),         // order inside a cell follows this list
  scores: z.array(z.tuple([CriterionId, z.number().int().min(0).max(10)])).max(12),   // sorted by criterion id
  derivedFrom: CoaId.nullable(),                  // provenance of a duplicate; never followed
});
export const Phase = z.strictObject({
  id: PhaseId, coa: CoaId, name: Text(80),
  startHS: HS.nullable(), endHS: HS.nullable(),   // null: event-driven, see endState
  endState: Text(300),
});
export const MatrixRow = z.strictObject({
  id: MatrixRowId, coa: CoaId,
  kind: z.enum(['unit', 'function', 'enemy']),    // 'enemy' holds the planner's expectation as text only
  unit: UnitId.nullable(),                        // INVARIANT: non-null exactly when kind = 'unit'
  label: Text(60),                                // '' for unit rows: the unit's name is shown
});
export const TaskVerb = z.enum(['move', 'follow', 'lead', 'overwatch', 'support-by-fire', 'attack-by-fire',
  'assault', 'seize', 'secure', 'clear', 'occupy', 'retain', 'block', 'fix', 'suppress', 'breach', 'screen',
  'observe', 'consolidate', 'reorganise', 'report', 'custom']);       // planner vocabulary; names are glossary terms
export const Task = z.strictObject({
  id: TaskId, coa: CoaId, row: MatrixRowId, phase: PhaseId,
  branch: BranchId.nullable(),                    // null: main line of the COA
  verb: TaskVerb, text: Text(300),
  startHS: HS.nullable(), endHS: HS.nullable(),   // null: the phase window applies
  graphics: z.array(GraphicId).max(8),            // control measures the task names, e.g. SBF 1
});
export const DecisionPoint = z.strictObject({
  id: DecisionPointId, coa: CoaId, label: Text(20), name: Text(120),
  pos: LatLonE8.nullable(),                       // drawn as the catalogue's decision-point symbol
  phase: PhaseId.nullable(),
  decideByHS: HS.nullable(),                      // "if false at 05:00": the latest decision time
  trigger: TriggerExpr,                           // section 3.5
  ifTrue: Text(500), ifFalse: Text(500),
  infoNeeded: z.array(z.strictObject({ code: Text(20), question: Text(300), source: Text(120) })).max(8),
});
export const Branch = z.strictObject({
  id: BranchId, coa: CoaId, decisionPoint: DecisionPointId,
  label: Text(20), when: z.enum(['if-true', 'if-false']), description: Text(1000),
});
export const CoaFile = z.strictObject({
  kind: z.literal('scenario-coa'), schemaVersion: z.literal(1),
  coa: Coa, phases: z.array(Phase), rows: z.array(MatrixRow), tasks: z.array(Task),
  decisionPoints: z.array(DecisionPoint).max(32), branches: z.array(Branch).max(64),
});
```

In memory, `ScenarioDoc.plan` holds `header` and flat records keyed by id: `coas`, `phases`, `rows`, `tasks`, `decisionPoints`, `branches`, `graphics` (SIM-EDT-01: patch paths never depend on array positions). The writer groups them by `coa` into files.

**Hard rules** (`plan/validate.ts`; a breaking command is refused with a code): references exist and stay inside one COA (a task's graphics may also be common); every record appears exactly once in its COA's order list; `kind = 'unit'` exactly when `unit` is set; `startHS <= endHS`; at most one COA is `selected`; trigger limits (3.5). **Soft issues** (listed; the scenario still saves): a task window outside its phase; phase times overlapping or reversed; a trigger operand whose unit, graphic or phase was deleted (`dangling_reference`); an empty trigger; a branch without tasks; a graphic outside the pack extent.

### 3.4 Graphic schema and the catalogue

```ts
export const Graphic = z.strictObject({
  id: GraphicId,
  coa: CoaId.nullable(),                          // null: common to every COA
  type: GraphicTypeKey,                           // catalogue key (AsciiKey), e.g. 'phase-line'
  side: Side,                                     // sets the standard identity of the derived SIDC
  echelon: Echelon.nullable(),                    // boundaries only (amplifier B)
  points: z.array(LatLonE8).min(1).max(1000),     // control points in drawing order; area rings open, CCW (4.4)
  am: z.array(z.number().int().min(1_000).max(50_000_000)).max(8),   // UNITS: mm (amplifier AM)
  an: z.array(z.number().int().min(0).max(65_535)).max(8),           // UNITS: Bam16 true (amplifier AN)
  t: Text(40), t1: Text(40), h: Text(120), w: Text(40),             // text amplifiers T, T1, H, W
  note: Text(1000),                               // planner note; not drawn
  source: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('drawn') }),
    z.strictObject({ kind: z.literal('imported'), format: z.enum(['geojson', 'kml', 'gpx']),
                     fileSha256: Hex64, featureIndex: z.number().int().min(0) }),
  ]),
  track: z.strictObject({ timesUtcS: z.array(z.number().int()) }).nullable(),   // GPX times; length = points
});
export const GraphicsFile = z.strictObject({ kind: z.literal('scenario-graphics'), schemaVersion: z.literal(1),
  graphics: z.array(Graphic).max(5_000) });
```

No SIDC is stored: `sidcOf(type, side, echelon)` derives it from the catalogue, so a file cannot hold a code that disagrees with its type, and only catalogue-made digit strings reach the library. Exports write the derived SIDC for other tools.

**The catalogue** (`graphic/catalogue.ts`) is a frozen table, the Flyweight of every graphic: a graphic holds a type key and nothing else about its type. A row holds key, localisation key, palette group, draw rule, point limits, amplifiers used, library code (generated), and the decision `library` or `fallback`. Draw rules: `point` (1 point), `line` (2 to 1,000), `area` (3 to 1,000, closed implicitly), `arrow` (3 to 50; the last point sets the width), `direction` (2 to 50), `fan` (1 point, two AN, one or two AM), `circle` (1 point, one AM). Annotation rows carry imported plain geometry and always use the fallback renderer.

| Group | Types (catalogue keys) | Draw rule |
|---|---|---|
| Approved palette (16) | `boundary`, `phase-line`, `route` | line, line, direction |
| | `objective`, `assembly-area`, `battle-position`, `engagement-area`, `danger-area` | area |
| | `axis-of-advance` | arrow |
| | `checkpoint`, `target-reference-point`, `fire-support-target`, `rally-point` | point |
| | `support-by-fire-position` | arrow (library rule for the position graphic) |
| | `sector-of-fire` | fan |
| | `obstacle-general` | line |
| Added for platoon plans (16) | `line-of-departure`, `line-of-departure-contact`, `limit-of-advance`, `probable-line-of-deployment` | line |
| | `assault-position`, `attack-position`, `named-area-of-interest` | area |
| | `attack-by-fire-position` | arrow |
| | `direction-of-attack` | direction |
| | `contact-point`, `linkup-point`, `release-point`, `start-point`, `coordination-point`, `observation-post`, `decision-point` | point |
| Annotation (3) | `annotation-point`, `annotation-line`, `annotation-area` | point, line, area |

These are working names. Codes, the library's point limits and render quality are not assumed: task T01 resolves each row to one library entry by name and generates `catalogue.generated.ts` and the **coverage table** `docs/coverage/2525e-control-measures.csv` (`key, name_en, draw_rule, library_code, min_points, max_points, renders, labels_ok, greek_labels_ok, decision, note`), which also lists the library's control measures the catalogue does not use. A row the library cannot draw is `fallback`, shown with a "simplified" tag. "Danger area" and "route" may have no 2525E entry [U]; they then stay as fallback rows (owner question 1).

### 3.5 Trigger expression, version 1 (Specification pattern)

```ts
const Subject = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('unit'), unit: UnitId }),          // friendly or enemy unit in the ORBAT
  z.strictObject({ kind: z.literal('text'), text: Text(60) }),        // an element the ORBAT does not hold
]);
export const TriggerExpr: z.ZodType<TriggerExpr> = z.lazy(() => z.discriminatedUnion('op', [
  z.strictObject({ op: z.enum(['all', 'any']), args: z.array(TriggerExpr).min(1).max(8) }),
  z.strictObject({ op: z.literal('not'), arg: TriggerExpr }),
  z.strictObject({ op: z.literal('state'), subject: Subject,
    state: z.enum(['moving', 'halted', 'established', 'in-contact', 'suppressed', 'observed', 'withdrawing',
                   'reinforced', 'not-present', 'task-complete']),
    at: GraphicId.nullable(), forAtLeastS: z.number().int().min(1).max(86_400).nullable() }),
  z.strictObject({ op: z.literal('crossed'), subject: Subject, graphic: GraphicId }),     // a line graphic
  z.strictObject({ op: z.literal('time'), cmp: z.enum(['before', 'at-or-after']), hs: HS }),
  z.strictObject({ op: z.literal('phase'), phase: PhaseId, cmp: z.enum(['started', 'ended']) }),
  z.strictObject({ op: z.literal('report'), code: Text(20), answer: z.enum(['yes', 'no']) }),   // a PIR code
]));
```

Limits checked after parsing: depth at most 4, at most 32 nodes, `crossed` only with a graphic of draw rule `line` or `direction`. The state words are a closed planner vocabulary, not a model; the owner may change the list (owner question 2) through a version bump of this schema. The mock-up's DP1 ("1st Sqd established in SBF 1; EN MG team suppressed for 60 s or more; time is before 05:00") is `all[state(unit 1st Sqd, established, at SBF 1), state(text 'EN MG team', suppressed, for 60), time(before, 05:00 as HS)]`.

### 3.6 Commands added

All are variants of M3's `ScenarioCommand` union, strict Zod objects with explicit ids; results, not intentions (M3 section 3.7). Cascades happen inside the recipe, so inverse patches restore every removed record.

| Kind | Payload | Absolute (coalesces) |
|---|---|---|
| `plan/update` | H-hour, criteria list | yes |
| `coa/add` | the COA record, index in `coaOrder` | |
| `coa/update` | id; name, status, summary, scores | yes |
| `coa/duplicate` | source id, new name, `idMap: [oldId, newId][]` with new ids contiguous from `nextId` in a fixed order (COA, phases, rows, tasks by order list; DPs, branches, COA graphics by id) | |
| `coa/delete`, `coa/reorder` | id (cascades phases, rows, tasks, DPs, branches, COA graphics); order | |
| `phase/add`, `phase/update`, `phase/move` | record and index; id and fields; id and index | update: yes |
| `phase/delete` | id, `cascade: boolean` (without it, refused while tasks use the phase) | |
| `row/add`, `row/update`, `row/move`, `row/delete` | as phases; delete cascades the row's tasks | update: yes |
| `task/add`, `task/update`, `task/delete` | record; id and fields; ids | update: yes |
| `task/move` | id, row, phase, index in `taskOrder` | |
| `dp/add`, `dp/update`, `dp/delete` | record; id and fields (trigger replaced whole); id (refused while a branch has tasks, unless `cascade`) | update: yes |
| `branch/add`, `branch/update`, `branch/delete` | as tasks; delete moves the branch's tasks to the main line only if `toMainLine`, else refused while used | update: yes |
| `graphic/add` | the graphic record | |
| `graphic/update` | id; side, echelon, amplifiers, note, `coa` scope | yes |
| `graphic/set-geometry` | id, points, am, an | yes (keyboard nudges within 500 ms) |
| `graphic/delete` | ids (removes task links to them; trigger operands become soft issues) | |
| `graphic/import` | graphic records, `{ format, fileSha256, fileName }` | |

M3's `unit/delete-subtree` recipe gains one step: it removes the deleted units' matrix rows and their tasks (covered by P-11 and P-15).

### 3.7 Manifest v2 and summary

`BundleManifest.schemaVersion` becomes 2. `summary` gains `nGraphics`, `nCoas` and `coas: { id, name, side, status, ordinal, nPhases, nTasks, nDecisionPoints }[]` (at most 16), and `extentE7` now covers graphic vertices as well as placed entities. The manifest stays time-free and byte-stable. `summarise(doc)` derives all of it, and the indexer reads only this file (DB-03).

### 3.8 Migration `v1-to-v2` and versions

`migrateV1ToV2(raw: RawBundle): RawBundle` (STD-SCHEMA-02, SIM-EDT-05) adds `plan/plan.json` (`hHour: null`, empty lists) and `plan/graphics.json` (no graphics), sets `scenario.json` and the manifest to version 2, and recomputes the summary. It allocates no id and reads no clock. The list in `migrations/index.ts` becomes `[v0-to-v1, v1-to-v2]`. The frozen v1 fixture is the M3 F-platoon golden bundle, copied byte for byte into `domain/fixtures/scenario/v1/platoon.scn/` and never regenerated; its v2 output is a committed golden; the chain v0 to v2 is tested too.

| Version axis | After M3 | After M4 |
|---|---|---|
| Scenario document (`scenario.json`) | 1 | 2 |
| Manifest | 1 | 2 |
| `forces/*.json`, capability files | 1 | 1, unchanged |
| `plan/*.json`, including the trigger expression | | 1 |
| Scenario indexer | 1 | 2 |
| Catalogue `user_version` | 4 | 4 (no migration) |
| Render key prefix (section 4.6) | | `RK1`; bumped with the library version or the normaliser |
| Exchange property schema (`tp.v`) | | 1 |

### 3.9 Catalogue database: indexer version 2, no migration

The columns exist since `0004` (R5 DB-41, DB-58). The scenario indexer, in its one `BEGIN IMMEDIATE` transaction per bundle (DB-18), adds:

```sql
DELETE FROM scenario_coa WHERE item_pk = :item_pk;
INSERT INTO scenario_coa (item_pk, coa_uid, side, role, ordinal, name, n_phases, n_tasks)
VALUES (:item_pk, :coa_uid, 'friendly', NULL, :ordinal, :name, :n_phases, :n_tasks);   -- once per summary.coas row
UPDATE scenario SET n_coas = :n_coas, n_graphics = :n_graphics WHERE item_pk = :item_pk;
```

`coa_uid` is the decimal COA id. Folded COA names (M3 `foldText`) join the scenario's text in `search_fts`. `index_state` records version 2, and the reconcile pass (DB-19) re-indexes, in the background, every scenario indexed by version 1. A v1 bundle is indexed through the loader in its v2 shape without being rewritten.

### 3.10 Exchange formats

**Coordinates.** Written as decimal degrees with exactly eight fractional digits from the E8 integer (`formatDecimal(e8, 8)`), longitude first. Text read from KML and GPX is parsed exactly by `parseDegreesE8`; more than eight digits round half away from zero at the ninth. GeoJSON numbers arrive as doubles from `JSON.parse`; `e8FromDegrees(x) = Math.floor(x * 1e8 + 0.5)` is exact for every value written with at most eight decimals (section 4.8). Altitude is dropped with one issue per file.

**Our properties.** Every exported feature carries the graphic's fields under one namespaced key, so the formats round-trip.

| Field | GeoJSON (RFC 7946) | KML 2.2 | GPX 1.1 |
|---|---|---|---|
| Control points | `Point`, `LineString`, `Polygon` (ring closed, CCW) | `Point`, `LineString`, `Polygon/outerBoundaryIs` | `wpt`; `rte/rtept`; areas as closed `trk` with `tp:area="1"` |
| Type, side, echelon, amplifiers, AM, AN, COA scope, note | `properties.tp` object with `v: 1` | `ExtendedData/Data name="tp.<field>"` | `extensions/tp:graphic` attributes |
| SIDC (derived, informative) | `properties.sidc` | `Data name="sidc"` | `tp:sidc` |
| Name shown by other tools | `properties.name` (T, or the type name) | `name` | `name` |
| Track times | `tp.times` | `Data name="tp.times"` (space-separated integers) | `trkpt/time` (ISO 8601 UTC) |
| Export header | top-level foreign member `tp`: mode, banner, scenario uid, COA id and name | `Document/name`, `Document/description` with the banner | `metadata/name`, `metadata/desc` with the banner |
| Rendered decorations | `rendered` mode only, plus `tp.renderedFrom` | `rendered` mode only | not offered |

The namespace for XML is `urn:x-tp:exchange:1`, a URN that names nothing on a network. Every export carries the resolved banner from M3's `resolveBanner`, including the fixed placeholder line where it applies.

**Foreign files.** A feature without `tp` becomes an annotation of its geometry kind (polygon holes dropped with an issue); multi-geometries split into several graphics. `name` fills `t` (cut at 40 code points, full text kept in `note`); `description` fills `note` as text, never markup. KML styles, overlays and `gx:` elements are skipped and counted. GPX waypoints, routes and track segments become point, line and line; a segment keeps its times when every point has one. A line over 1,000 vertices splits into graphics sharing the joining vertex (`track_split`); nothing is simplified. A GeoJSON `crs` other than CRS84 is rejected (`crs_unsupported`).

**Limits** (STD-SEC-09): file 32 MB; KMZ through M3's guarded zip reader (its entry, size and ratio limits), reading `doc.kml` or else the first root `.kml`; 5,000 features, 500,000 vertices; XML depth 64, 2,000,000 elements, attribute values 64 KB, text nodes 1 MB; JSON depth 64; coordinates finite and in range; any `<!DOCTYPE` or `<!ENTITY` is rejected (`xml_doctype`).

### 3.11 Render output (worker to main) and feature ids

```ts
export interface MpResult {                 // one graphic at one band; cached by key (section 4.6)
  readonly key: string;                     // 'RK1:' + contentKey + ':' + band
  readonly status: 'ok' | 'fallback' | 'failed';
  readonly coords: Float64Array;            // lon, lat pairs of every part, packed; transferred
  readonly partStart: Uint32Array;          // first pair of each part; a last entry closes the list
  readonly ringStart: Uint32Array;          // for fills: first pair of each ring
  readonly parts: readonly MpPart[];        // small; structured-cloned
}
export interface MpPart {
  readonly geom: 'line' | 'fill' | 'label' | 'icon';
  readonly col: number;                     // palette index after remap (styles.ts), not a colour string
  readonly dash: 0 | 1 | 2;                 // solid, dashed, dotted
  readonly widthClass: 1 | 2 | 3;
  readonly text?: string; readonly angleDeg?: number; readonly iconKey?: string;
}
```

Packed coordinates cost 16 bytes per vertex in the cache, against about 50 as nested arrays [E], and are transferred, not copied (PERF-MEM-06); GeoJSON objects are built only when a result is applied. Feature id = `graphicId * 256 + partIndex`, a safe integer below 2^40, so `updateData` removes a graphic's features by id. The normaliser merges same-style lines to stay within 256 parts.

### 3.12 Settings, diagnostics and fixtures

| Setting key | Schema | Default |
|---|---|---|
| `graphics.snap` | `{ enabled, vertices, units, grid, segments: boolean }` | all true |
| `graphics.labels` | `'on' \| 'off'` | `'on'` |
| `exchange.lastFormat` | `'geojson' \| 'kml' \| 'gpx'` | `'geojson'` |

Diagnostic events (closed union, counts and codes only, STD-LOG-02): `graphics.render.failed { typeKey, code }`, `graphics.render.fallback { typeKey }`, `exchange.imported { format, features, issues }`, `exchange.rejected { format, code }`, `exchange.exported { format, mode, features }`, `coa.thumbnail.failed { code }`.

| Fixture (all fictional, generated by `tools/fixtures`) | Content [A] | Used for |
|---|---|---|
| F-plan | F-platoon plus the mock-up's plan: COA 1 "Southern envelopment" with 4 phases, 7 rows (three squads, the support team, platoon headquarters, Fires, enemy expectation), 27 tasks, DP1, DP2, branch B1; COA 2 "Northern attack"; 12 common and 12 COA graphics | Goldens, end-to-end, demo |
| F-graphics-200 | F-plan plus generated graphics to 200 in the COA 1 view: 40 % lines of 6 to 40 vertices, 25 % areas of 6 to 60, 20 % arrows of 3 to 8, 15 % points; about 3,700 vertices [A: 80 x 23 + 50 x 33 + 40 x 5.5 + 30 x 1] | Drag and re-render gates |
| F-matrix-500x200 | One COA, 500 rows, 200 phases, 20,000 tasks | Matrix scroll benchmark only |
| F-exchange | Our three exports of F-plan; hand-written foreign-shaped samples (QGIS-style GeoJSON with 15-digit coordinates, Google-Earth-style KMZ with folders, styles and `MultiGeometry`, GPX 1.1 with times, GPX 1.0); the hostile set of tests X-5 to X-10 | Exchange tests |

## 4. Algorithms and kernels

### 4.1 Summary

Everything is TypeScript; no Rust kernel and no parity pair is added. Code in `domain` is deterministic: integers wherever a result is stored or compared, and floating point only through M1's `det-math` or plain IEEE arithmetic. Display code in `app` and `symbology` may use floats freely because nothing it computes is stored. Each algorithm below names its cross-check; complexities are stated where they matter.

### 4.2 Analysis frame and the 1 cm round trip

`analysisFrameOf(doc)` returns an M1 `PackFrame` in the true UTM zone of the scenario's `originE8`, its origin at that point's grid position floored to a kilometre. It depends only on the scenario file, so validity gives the same answer with or without the pack mounted (M5 routes use the pack frame; the two meet only through WGS 84). `toGridMm` and `fromGridMm` wrap M1's `gridMmFromGeodetic` and `geodeticFromGridMm` (round to nearest); `toGridCm` takes `Math.floor((mm + 5) / 10)` on integers.

- **Frame bound** [A]. A vertex more than 300 km from the frame origin on either axis is refused (`out_of_frame`). Grid cm then stay within plus or minus 3 x 10^7, differences within 6 x 10^7, products within 3.6 x 10^15, and `a * d - b * c` below 7.2 x 10^15 < 2^53, so every test is exact. M1's projection is valid to 6 degrees from the central meridian, about 500 km at latitude 39, so the bound binds first.
- **Round trip** [A, M1 section 4.4]. E8 to grid and back moves a point by at most one E8 unit (1.11 mm north, 0.86 mm east at latitude 39); grid to E8 and back by at most 2 mm. Both are far inside 1 cm; RT-1 checks 100,000 seeded points including the 24 degrees east zone edge.

### 4.3 Ring orientation

Area rings are stored open and counter-clockwise, because RFC 7946 requires right-hand exteriors and reversing at export would break exact round trips. Orientation is the sign of one exact cross product at the lowest, then leftmost, vertex (convex for a simple polygon). `normaliseRing` reverses a clockwise ring keeping the first vertex first (`[v0, vn-1, ..., v1]`); recipes store normalised rings and validity refuses any other.

### 4.4 Geometry validity

`checkGraphic(type, points, am, an, frame): ValidityIssue[]` (full) and `checkVertexMove(cached, index, newCm): ValidityIssue | null` (incremental, used per frame during a drag). Codes are data; the interface words them.

| Rule | Applies to | Test, on grid cm, integer | Code |
|---|---|---|---|
| Point count within the catalogue limits | all | length | `point_count` |
| Inside the frame | all | section 4.2 | `out_of_frame` |
| Consecutive vertices at least 50 cm apart (also last to first for areas) | line, area, arrow, direction | squared distance >= 2,500 | `vertices_too_close` |
| No backtrack spike (collinear and reversed consecutive segments) | line, direction, arrow centreline | cross product = 0 and dot product < 0 | `spike` |
| Simple ring: no two non-adjacent edges meet, including touching and collinear overlap | area | exact orientation tests with the collinear cases | `self_intersection` |
| Counter-clockwise ring | area | section 4.3 | `ring_orientation` |
| Area at least 1 m^2 | area | shoelace in float64 metres relative to the first vertex; deterministic IEEE arithmetic, a threshold only | `area_too_small` |
| Width point at least 50 cm from every centreline vertex | arrow | squared distance | `arrow_width` |
| AM and AN counts and order: fan has two AN values that differ and one or two AM values ascending; circle has one AM | fan, circle | integers | `parameters` |

Lines may cross themselves (a route can). The full area check tests non-adjacent edge pairs after a box reject: at most 500,000 pairs at 1,000 vertices, about 5 ms [E], on commit and import only. The incremental check tests the two moved edges against the others: 2n tests, about 20 µs at n = 1,000 [E]. A BigInt brute-force oracle cross-checks both (VAL-3).

### 4.5 Edit proposals and snapping

`graphic/edit.ts` turns intentions into proposals `{ points, issues }` (move, insert and delete vertex, translate, nudge); a feature commits only when `issues` is empty. Translation and nudges work in grid mm, so a 10 m nudge is 10 m on the grid within 2 mm. Deleting below the rule's minimum is refused, never turned into deleting the graphic.

**Snapping** (`graphic/snap.ts`) ranks candidates that the spatial index returns inside a radius of 12 CSS pixels for a mouse and 22 for touch or pen (half the 44-pixel target).

| Candidate | Value produced | Priority |
|---|---|---|
| Vertex of another graphic; first vertex of the ring being drawn (closes it) | that vertex's exact E8 pair | 1 |
| Placed entity or aggregate unit position | its exact E8 pair | 2 |
| MGRS grid intersection at the grid level on screen | true-zone UTM rounded to the spacing, inverted, rounded to E8 | 3 |
| Nearest point on a segment of another graphic | computed on grid cm, rounded, converted to E8 | 4 |

Ties break by screen distance, graphic id, then vertex index. Vertex snapping yields identical integers, so coincident control measures stay coincident through saves and exports. A toolbar button toggles snapping; Alt suspends it for a mouse.

**Spatial index** (`entities/graphic/lib/spatial-index.ts`): one flatbush index over segment and point boxes in Web Mercator units, rebuilt when the graphics revision changes and never during a drag (the dragged graphic is filtered from results). About 1 ms for F-graphics-200, 60 ms at the 500,000-segment limit [E], yielding every 5 ms. Picking measures exact screen distance to candidate segments and runs an even-odd test for area interiors; points win over lines and edges, which win over interiors; among equals the one drawn on top. Rubber-band selection queries the band's box.

### 4.6 Render key, band, cache and scheduler

- **Content key.** `contentKey(g) = hex(SHA-256(canonCompact({ t: type, s: side, e: echelon, p: points, am, an, a: [t, t1, h, w] })))`; id, scope, note, source and track do not change pixels and are excluded. Full key: `'RK1:' + contentKey + ':' + band`. Keys are recomputed only for records that changed identity, a few microseconds each [E].
- **Band.** `band = floor(2 x zoom)`, 0 to 48, re-evaluated on `moveend` with 0.05 zoom hysteresis. A band renders at its centre zoom `(band + 0.5) / 2` and the origin latitude: `mpp = 78,271.517 x cos(lat0) / 2^zoom`, scale denominator `mpp x 96 / 0.0254`. Within a band decorations scale with the map by at most 2^0.5 = 1.41 [A].
- **Cache** (`shared/graphic-render/cache.ts`): key to `MpResult`, LRU by estimated bytes, 32 MB. Identical graphics and duplicated COAs share entries; undo usually lands on cached keys; a result is valid whenever it arrives, so cancellation can never show a wrong shape.
- **Scheduler** (`shared/graphic-render/scheduler.ts`):

```
update(list, band, viewport):                    // at most once per frame, after compile
  if band or list changed: epoch += 1; post { kind: 'mp-cancel', beforeEpoch: epoch }
  wanted = keys of list at band
  diff wanted against applied: cache hits -> pending diff now; misses -> queue
  order queue: interactive (the edited graphic) > intersects viewport > rest; ties by graphic id
  pump()
pump():  while inFlight < 2 and queue not empty: post { kind: 'mp-render', epoch, items: next 16 }
onResult(batch):  cache.put every ok or fallback result, whatever its epoch
                  if batch.epoch == epoch: add its graphics to the pending diff
                  pump(); flushDiff()
flushDiff():      if no updateData in flight: overlay.updateData({ remove, add }) and await it (PERF-REN-01)
                  else keep merging; the latest result per graphic wins
```

Two batches in flight keep the worker busy while the main thread applies the last. On a band change a graphic keeps its old features until its new result arrives, so the screen never empties.

### 4.7 Multipoint rendering in the worker

`multipoint-renderer.ts` calls the library's multipoint entry with the derived SIDC, the control points, AM, AN, the text amplifiers, the band's scale and the padded bounding box, asking for GeoJSON. The exact entry point, arguments and output of mil-sym-ts-web 2.11.1 are not confirmed here [U]; spike M4-S1 fixes them first, and only `mil-sym.ts` encodes them. `multipoint-normalise.ts` maps each output feature to a part, colours to palette indexes through a fixed table (unknown colours to the nearest entry, logged once per type), dash and width to classes, labels to text and angle; any non-finite coordinate makes the result `failed`.

Point control measures are icons rasterised through M3's icon path, keyed by the text-free `iconKey(sidc, size)` (PERF-FLY-02) and registered once with `addImage`; their labels ("TRP 01") are MapLibre text in the bundled font, so Greek works.

The worker serves an interactive queue of one (a newer item replaces it) before the bulk queue, and yields through a `MessageChannel` post every 4 ms so cancel and interactive messages are read between graphics. A library exception or failed normalisation falls back to `fallback-graphics.ts` (polyline, ring or point with its label; a plain head for arrows), marked `fallback`.

### 4.8 Exchange adapters

**XML tokenizer** (`exchange/xml.ts`). Bytes are decoded with `TextDecoder('utf-8', { fatal: true })`; another declared encoding is rejected (`xml_encoding`). One pass with nine states calls `open(name, attrs)`, `text(s)`, `close(name)` on a handler, building no tree, so memory stays flat. Only the five predefined entities and numeric references to valid scalar values are accepted (`xml_entity`); `<!DOCTYPE` and `<!ENTITY` are rejected anywhere (`xml_doctype`), so there is no DTD support to switch off. Namespaces resolve through in-scope declarations; readers match on URI and local name. Limits are counters inside the loop. O(n).

**Readers and writers.** `readKml` and `readGpx` are small state machines over tokenizer events, keeping only the current placemark, waypoint, route or segment; coordinates come from their text through `parseDegreesE8` (exact). `readGeoJson` runs `JSON.parse`, checks depth with an explicit stack, then parses the RFC 7946 subset with Zod (`jitless`). GPX times are parsed by an integer routine to UTC seconds, never by `Date`. Writers join string chunks once, with LF, two-space indentation, fixed attribute order, escaping of `& < > " '`, and numbers only through `formatDecimal`, so exports are byte-stable goldens.

**GeoJSON exactness** [A]. A value with at most eight decimals is n / 10^8 with |n| <= 1.8 x 10^10. Its nearest double is within 2 x 10^-14; times 10^8 that is within 2 x 10^-6 of n, plus half an ulp at 1.8 x 10^10 (about 1.9 x 10^-6). The error stays below 4 x 10^-6, so `floor(x x 1e8 + 0.5) = n` exactly (RT-3).

**Import mapping.** `tp` members are parsed with `Graphic`'s field schemas; unknown types become annotations (`type_unknown`). Imported lines drop vertices within 50 cm of the previous kept one, as a declared, counted rule (`close_vertices_dropped`), because stationary GPS fixes would fail validity. Every proposal passes the full validity check or is listed and skipped. Ids are allocated in file order, so the same file into the same document gives the same bytes.

### 4.9 Matrix model

`buildMatrixModel(doc, coaId, reuse?)`: a stable counting sort over `taskOrder` fills `cellFirst: Int32Array(R x C + 1)` and `cellTasks: Int32Array(T)`, with branch indexes in a parallel `Uint16Array`. O(T + R x C); 0.48 MB for F-matrix-500x200 [A: (100,001 + 20,000) x 4 bytes]; about 1 ms per rebuild there [E]. A cell's selector returns its task records compared by element identity, so an edit re-renders one cell.

### 4.10 COA duplication

`duplicateCoaCommand` allocates ids contiguously from `nextId` in a fixed order (COA; phases, rows, tasks by order list; decision points, branches, COA graphics by id), copies the records and remaps every reference to them, including trigger operands. Common graphics and units are referenced, not copied. The copy is `draft` with `derivedFrom` set. The recipe re-derives the map and refuses any mismatch (`id_mismatch`).

### 4.11 Trigger evaluation (reference semantics)

`compileTrigger` compiles once to closures (STD-PAT-12); `evaluateTrigger` walks the tree and is the oracle. Kleene logic: `all` is false if any argument is false, else unknown if any is unknown, else true; `any` is the dual; `not` swaps true and false. The `TriggerFacts` port answers `'unknown'` for anything it cannot answer, including dangling references.

### 4.12 Drawing state machine (`features/draw-graphic/model/tool-machine.ts`)

A pure `transition(state, event, ctx): { state, out }` (STD-PAT-04) over M1 gesture events, keys and buttons; `ctx` supplies picking, snapping and validation, so no map is needed to test it.

| State | Event | Next | Outputs |
|---|---|---|---|
| `idle` | `tool(type)` | `placing(type, [])` | pointer `draw` mode; hint |
| `placing` | `tap(p)` | `placing` with p snapped and appended | preview |
| `placing` | `frame(p)` (mouse only) | same | rubber band to p; preview |
| `placing` | `doubleTap`, Enter, Finish | `selected(new id)` if valid, else `placing` | `commit(graphic/add)` or `refuse(code)` |
| `placing` | point count reaches the rule's maximum | as Finish | |
| `placing` | Backspace, "Undo point" | `placing` minus last point | preview |
| `placing` | `longPress` | `menu(placing)` | Finish, Undo point, Cancel |
| `placing` | Escape, Cancel, `cancel` | `idle` | clear preview |
| `idle`, `selected` | `tap` on a graphic | `selected(id)` | move it to the edit source |
| `selected` | `dragStart` on a vertex handle | `draggingVertex(id, i)` | |
| `selected` | `dragStart` on a midpoint handle | `draggingVertex(id, inserted i)` | |
| `selected` | `dragStart` on the body | `draggingBody(id)` | |
| `dragging*` | `frame(p)` | same | proposal; preview (interactive render); issue hint if invalid |
| `dragging*` | `dragEnd` | `selected` | `commit(graphic/set-geometry)` if valid; else restore and `refuse(code)` |
| `dragging*` | `cancel` (second finger, Escape) | `selected` | restore |
| `selected` | `longPress` on a vertex | `menu(vertex)` | Delete vertex, Enter grid reference |
| `selected` | arrow keys (Shift for 10 m) | `selected` | `commit(graphic/set-geometry)` with gesture id (coalesces within 500 ms) |
| `selected` | Delete | `idle` | `commit(graphic/delete)` |
| `selected` | Escape, `tap` on empty map | `idle` | return it to the static source |

Unlisted pairs keep the state and emit nothing; DM-1 checks the table (SIM-WFL-04).

### 4.13 COA thumbnails (`widgets/coa-cards/model/thumbnail.ts`)

The app has one map (M1), so cards hold none. On opening the COA page, the adapter's `captureView` moves the canvas into an off-screen container at card size times pixel ratio, hides graphic, unit and measure groups, jumps to the union extent of all COAs plus 10 %, waits for `idle`, and calls `createImageBitmap(canvas)` inside the next `render` event, before the buffer is presented (spike M4-S4). The bitmap is cached by pack hash, extent, size, style revision and label language. Each card's 2D canvas draws the shared bitmap, one shared `OffscreenCanvas` of the common graphics, its own COA graphics from the render cache, and dimmed units from M3's icon cache; it redraws only when its COA's records change. If capture fails, cards use a plain background with the grid.

## 5. Performance design

### 5.1 Budgets (entries in `tools/src/bench/budgets.json`, `since: "M4"`)

Gate kinds as M0 and M3: `ref-machine` (absolute, reference hardware), `ci-ratio` (15 % against the baseline), `counter` (exact).

| Budget id | Fixture and action | Budget | Gate | Basis |
|---|---|---|---|---|
| `m4.vertex-drag.frame-ms` | F-graphics-200 on the sample pack; scripted 3 s drag of a vertex of a 40-vertex area, mouse and touch | p95 16.7 ms | ref-machine | Build plan gate |
| `m4.rerender-200-ms` | F-graphics-200, cold cache, band change: change to last visible feature applied | 300 ms; longest main-thread task 8 ms | ref-machine | Build plan gate; arithmetic in 5.2 |
| `m4.preview-latency-ms` | Pointer move to decorated preview on screen | p95 50 ms; handles and rubber band in the same frame | ref-machine | Input latency budget of `03-performance.md` |
| `m4.matrix.scroll-frame-ms` | F-matrix-500x200, scripted diagonal scroll, mouse wheel and touch fling | p95 16.7 ms; DOM cells constant | ref-machine | PERF-UI-05 |
| `m4.matrix.edit-ms` | Commit a cell edit: dispatch, model rebuild, one cell render | p95 4 ms | ci-ratio | [E] |
| `m4.coa.duplicate-ms` | F-plan COA 1 enlarged to 200 tasks and 100 graphics | p95 5 ms | ci-ratio | [E] O(size of COA) with structural sharing |
| `m4.coa-page.open-ms` | Four COAs, thumbnails cold (capture) and warm | 800 ms cold; 150 ms warm | ref-machine | [E] capture waits for tiles |
| `m4.import.parse-ms` | GeoJSON, KML and GPX of 5,000 features and 200,000 vertices, in the exchange worker | p95 1,500 ms; main thread never blocked over 16 ms | ci-ratio | [E] about 5 ns per byte to tokenize 20 MB, plus Zod |
| `m4.export-ms` | F-graphics-200, each format, control points | p95 100 ms | ci-ratio | [E] |
| `m4.validity.full-ms`, `.vertex-us` | 1,000-vertex area | 8 ms; 50 µs | ci-ratio | Section 4.4 |
| `m4.pick-us` | F-graphics-200, one pointer event | p95 100 µs | ci-ratio | Flatbush query plus a few segment tests |
| `m4.scenario.open-ms` | F-1000-typical plus F-graphics-200's plan | p95 350 ms | ref-machine | M3's 300 ms plus about 4,000 vertices and 60 tasks to parse and compile |

### 5.2 Arithmetic for the two gates [E unless marked]

- **Vertex drag, main thread per frame.** Pointer bookkeeping and a flatbush query 0.05 ms; incremental validity 0.01 ms; live overlay with 40 handles and the rubber band 0.3 ms; posting the interactive request 0.02 ms; MapLibre's frame with the static source unchanged 3 to 6 ms; `setData` on the one-graphic edit source when a preview arrives, under 0.5 ms (tiling runs in MapLibre's worker). Total 4 to 7 ms of 16.7 ms. The static source is never touched during a gesture, which makes the gate independent of the number of graphics (ADR-0046).
- **Re-render of 200.** 300 ms on one worker allows 1.5 ms per graphic [A: 300 / 200], normalisation included (about 0.1 ms). The main thread applies 13 batches [A: 200 / 16, rounded up] at about 1 ms each. If M4-S1 measures the library above 1.5 ms per graphic, a second bulk symbology worker runs on machines with 6 or more logical cores (terrain workers are idle while planning), and on 4 cores the measured figure is restated in the budget file with an ADR.

### 5.3 Memory [A unless marked]

| Item | Size |
|---|---|
| Plan in the document, F-graphics-200 | about 3,700 vertices x 50 bytes plus 60 records: about 0.3 MB [E] |
| Render cache | capped at 32 MB; F-graphics-200 at three bands: 200 x 3 x about 400 vertices x 16 bytes = 3.8 MB |
| Spatial index | 16 bytes per box plus ids: 4,000 items, 80 KB; at the 500,000-segment import limit, 10 MB |
| Matrix model, F-matrix-500x200 | 0.48 MB (section 4.9) |
| Thumbnail bitmaps | 4 cards at 480 x 270 x 2 x 2 (pixel ratio 2) x 4 bytes: 8.3 MB, released when the page closes |
| Exchange worker during an import | up to 2.5 times the file size [E]; released at termination |

All within the overlay and renderer-heap lines of the 8 GB budget (R2 section 0).

### 5.4 Operation-count gates

| Counter | Expected |
|---|---|
| `react.commitsPerDragMove` | 0 |
| `store.undoEntriesPerDrag` (vertex, body, 200 moves) | exactly 1 |
| `graphics.staticUpdatesPerDragMove` | 0 |
| `graphics.interactiveInFlight` | at most 1 |
| `graphics.workerRendersOnDuplicate` (duplicate a COA) | 0: every key is already cached |
| `graphics.workerRendersPerBandChange` | at most the number of distinct keys |
| `graphics.spatialIndexBuildsPerDrag` | 0 |
| `matrix.domCells`, viewport 900 pixels wide and 600 high, 88-pixel rows, 160-pixel columns, overscan 4 rows and 2 columns | at most (7 + 2 x 4) x (6 + 2 x 2) = 150 [A: 600 / 88 rounded up = 7; 900 / 160 rounded up = 6] |
| `matrix.cellsRenderedOnEdit` | 1 |
| `zod.parsesPerDispatch`, UI-built command | 0 (PERF-IO-09) |
| `maplibre.layersAdded` for graphics | 12, fixed, however many graphics exist (section 6) |
| Build check: `mil-sym` text outside the symbology worker chunk | 0 occurrences (PERF-BLD-01) |

### 5.5 Patterns applied and measurement

PERF-UI-05 (fixed-size virtual matrix, sticky headers), PERF-UI-06 (`contain` on the matrix and cells; no layout reads in pointer handlers), PERF-UI-07 (handlers record, frames work; `getCoalescedEvents()` only for the rubber band), PERF-SPA-06, PERF-REN-01, PERF-FLY-02, PERF-MEM-06, PERF-MEM-10, PERF-MSR-03 and -09. Frames come from the M0 frame ring in the packaged app under Playwright; `performance.measure` spans around compile, schedule, apply, validity, import and export appear in the overlay (IMP-18).

## 6. Design patterns used

| Pattern (id) | Where | Why | Deliberately not used |
|---|---|---|---|
| Flyweight (STD-PAT-01, PERF-FLY) | The graphic catalogue: a graphic holds a type key, and SIDC, draw rule, limits and names live once in the table. The render cache: one result per content key, shared by identical graphics, every COA showing a common graphic, and duplicated COAs. Point icons registered once per text-free key. A fixed set of 12 MapLibre layers styled by feature properties for every graphic. One shared common-graphics bitmap for all COA cards | 200 graphics in four COAs cost one render per distinct shape, and the style holds 12 layers, not one per graphic | Geometry and amplifiers: per graphic. Document records: Immer's structural sharing serves undo better. COA duplication: copies with new ids, never shared mutable records (ADR-0044). Matrix cells and tasks |
| Command (STD-PAT-02) | Every plan and graphic edit; import as one command | Undo, journal, the scripted golden and the M14 recorder share one record | Drag previews, selection, tool state, matrix scroll and filters |
| State (STD-PAT-04) | Drawing machine (4.12); the import flow (`idle`, `reading`, `parsed`, `previewing`, `applying`, `failed`); matrix cell editing (`viewing`, `editing`, `committing`) | Mouse, touch and keyboard differ only in events | Panel open flags |
| Specification (STD-PAT-12) | `TriggerExpr`, compiled once | Saved, shown, validated and later evaluated as data | Free text or scripts |
| Strategy (STD-PAT-03) | `ExchangeFormat` (GeoJSON, KML, GPX); library or fallback renderer per catalogue row | One import and export flow | Per-feature choice |
| Visitor (STD-PAT-13) | Exhaustive `switch` over draw rules in validity, writers and the fallback renderer; over trigger operators in the evaluator and the sentence builder | The compiler finds a missed case | Class double dispatch |
| Ports and adapters, Repository, Facade (STD-PAT-06, -11, -10) | Section 2.4; `shared/graphic-render/client.ts` as the facade over the worker | Tests run without a worker, a map or a file system | A port per graphic |
| Dirty flag (STD-PAT-19) | Compile per revision, keys per changed record, spatial index per graphics revision, matrix model per revision, thumbnails per COA identity | No work when nothing changed | |
| Factory and registry (STD-PAT-07) | Catalogue rows, migration list, format list, one explicit list each | Fixed, reviewable order | Registration by import side effect |
| Builder (STD-PAT-14) | `aPlan().withCoa('COA 1').withPhases(3).withGraphic('phase-line')` in tests | Short tests | Production objects |

Each use is named in its module header as `Pattern: <name>` (STD-PAT-00).

## 7. Interfaces

### 7.1 `domain` (named exports; load-bearing signatures)

```ts
// plan
export function migrateV1ToV2(raw: RawBundle): RawBundle;
export function validatePlan(doc: ScenarioDoc): ValidationIssue[];
export function buildMatrixModel(doc: ScenarioDoc, coa: CoaId, reuse?: MatrixModel): MatrixModel;
export function duplicateCoaCommand(doc: ScenarioDoc, coa: CoaId, name: string): ScenarioCommand;   // kind 'coa/duplicate'
export type Tri = 'true' | 'false' | 'unknown';
export interface TriggerFacts {
  state(s: TriggerSubject, state: TriggerState, at: GraphicId | null, forAtLeastS: number | null): Tri;
  crossed(s: TriggerSubject, line: GraphicId): Tri;
  nowHS(): number | null;
  phase(p: PhaseId, cmp: 'started' | 'ended'): Tri;
  report(code: string, answer: 'yes' | 'no'): Tri;
}
export function compileTrigger(e: TriggerExpr): (f: TriggerFacts) => Tri;
export function evaluateTrigger(e: TriggerExpr, f: TriggerFacts): Tri;        // oracle
export function triggerRefs(e: TriggerExpr): { units: UnitId[]; graphics: GraphicId[]; phases: PhaseId[] };

// graphic
export const graphicCatalogue: GraphicTypeTable;                              // frozen; lookups by key
export function sidcOf(type: GraphicTypeKey, side: Side, echelon: Echelon | null): string;
export function analysisFrameOf(doc: ScenarioDoc): PackFrame;
export function toGridCm(f: PackFrame, pts: readonly LatLonE8[], out: Int32Array): Result<number, ValidityIssue>;
export function checkGraphic(g: GraphicGeometry, f: PackFrame): ValidityIssue[];
export function prepareVertexChecks(g: GraphicGeometry, f: PackFrame): VertexCheckCache;
export function checkVertexMove(c: VertexCheckCache, index: number, xCm: number, yCm: number): ValidityIssue | null;
export function normaliseRing(pts: readonly LatLonE8[], f: PackFrame): LatLonE8[];
export function proposeMoveVertex(g: GraphicGeometry, i: number, to: LatLonE8, f: PackFrame): EditProposal;
export function proposeInsertVertex(g: GraphicGeometry, after: number, at: LatLonE8, f: PackFrame): EditProposal;
export function proposeDeleteVertex(g: GraphicGeometry, i: number, f: PackFrame): EditProposal;
export function proposeTranslate(g: GraphicGeometry, dxMm: number, dyMm: number, f: PackFrame): EditProposal;
export function rankSnap(c: readonly SnapCandidate[], tolPx: number): SnapCandidate | null;
export function contentKey(g: GraphicGeometry & GraphicText, sha256: Sha256): Hex64;
export function measureGraphic(g: GraphicGeometry): { lengthM: number | null; areaM2: number | null };

// exchange
export interface ExchangeFormat {
  readonly id: 'geojson' | 'kml' | 'gpx';
  sniff(head: Uint8Array): boolean;
  read(bytes: Uint8Array, limits: ExchangeLimits): Result<ExchangeDoc, ExchangeError>;
  write(doc: ExchangeDoc): Uint8Array;
}
export const exchangeFormats: readonly ExchangeFormat[];
export function mapImport(x: ExchangeDoc, doc: ScenarioDoc, opts: ImportOptions): ImportPlan;   // proposals + issues
export function importCommand(plan: ImportPlan, doc: ScenarioDoc, source: ImportSource): ScenarioCommand;
export function mapExport(doc: ScenarioDoc, scope: ExportScope, mode: 'control-points'): ExchangeDoc;
export function mapRenderedExport(doc: ScenarioDoc, scope: ExportScope, results: ReadonlyMap<GraphicId, MpResult>): ExchangeDoc;
export function formatDegreesE8(e8: number): string;
export function parseDegreesE8(text: string): Result<number, ExchangeError>;
export function e8FromDegrees(x: number): number;                             // exact for <= 8 decimals (4.8)
```

### 7.2 Command store, selection and render client

The store is M3's `ScenarioStore`, unchanged; M4 adds recipes and selectors only. A drag uses `dispatch(cmd)` once on release; keyboard nudges pass `{ gesture }` to coalesce.

```ts
// entities/graphic
export function useGraphic(id: GraphicId): Graphic | undefined;
export function selectGraphicsForCoa(doc: ScenarioDoc, coa: CoaId | null): readonly Graphic[];   // common + COA, memoised
export interface GraphicSpatialIndex {
  rebuild(list: readonly Graphic[], revision: number): void;                  // no-op when revision is unchanged
  pick(xPx: number, yPx: number, pointer: 'mouse' | 'touch' | 'pen', camera: MapCamera): GraphicHit | null;
  snapCandidates(xPx: number, yPx: number, tolPx: number, exclude: GraphicId | null, camera: MapCamera, out: SnapCandidate[]): number;
  inBox(box: ScreenBox, camera: MapCamera): GraphicId[];
}
// shared/graphic-render
export interface GraphicRenderClient {
  setList(list: GraphicRenderList, band: number, viewport: ViewState): void;   // at most once per frame
  preview(item: GraphicRenderItem | null): void;                              // interactive, latest wins; null clears
  results(): ReadonlyMap<string, MpResult>;                                   // the cache, read-only
  onApplied(listener: (epoch: number, complete: boolean) => void): () => void;
  counters(): GraphicRenderCounters;
  dispose(): void;
}
export function createGraphicRenderClient(deps: { symbology: SymbologyClient; overlay: GraphicOverlay; sha256: Sha256 }): GraphicRenderClient;
```

### 7.3 Symbology worker protocol (extends M3 section 7.4)

```ts
export type SymRequest = /* M3 variants */
  | { kind: 'mp-render'; batch: number; epoch: number; lane: 'interactive' | 'bulk'; items: readonly MpItem[] }
  | { kind: 'mp-cancel'; beforeEpoch: number }
  | { kind: 'point-icon'; reqId: number; keyId: number; sidc: string; sizePx: number };
export interface MpItem { key: string; sidc: string; rule: DrawRule; lonLat: Float64Array;   // transferred
  am: readonly number[]; an: readonly number[]; text: readonly [string, string, string, string];
  scaleDenominator: number; bboxDeg: readonly [number, number, number, number] }
export type SymResponse = /* M3 variants */
  | { kind: 'mp-result'; batch: number; epoch: number; results: readonly MpResult[] }   // coordinate arrays transferred
  | { kind: 'mp-cancelled'; batch: number; keys: readonly string[] };
```

Only `init` is parsed with Zod (M3 rule). Requests come from our own code and carry digits-only SIDCs derived from the catalogue.

### 7.4 Map adapter additions (extends M1 section 7.2)

```ts
export type LayerGroupId = /* M1 groups */ | 'graphics' | 'graphics-edit';
export interface GeoJsonOverlay {                       // M1 had setData and remove
  setData(data: GeoJSON.FeatureCollection): void;
  updateData(diff: { remove: readonly number[]; add: readonly GeoJSON.Feature[] }): Promise<void>;   // awaited by callers
  remove(): void;
}
export interface MapAdapter {                           // M0 and M1 members unchanged
  addImage(id: string, bitmap: ImageBitmap, pixelRatio: number): void;      // no-op if present
  captureView(opts: { extentE7: ExtentE7; widthPx: number; heightPx: number; hideGroups: readonly LayerGroupId[] }): Promise<ImageBitmap>;
}
```

The 12 layers (section 5.4) are declared once in `widgets/map-canvas/graphic-layer/styles.ts`: on `graphics`, fill, casing, line solid, line dashed, line dotted, icon, label; on `graphics-edit`, fill, line, icon, label; plus one selection halo. Colours come from a `match` on the palette index, so a theme change edits the style, not the data.

### 7.5 IPC channels (`ipc-contract/exchange.ts`; Zod on both sides; sender checked)

| Channel | Request | Response |
|---|---|---|
| `exchange:import-read` | `{ formats: ('geojson' \| 'kml' \| 'gpx')[] }`; main shows the open dialog | `{ name, format, bytes }` (bytes at most 32 MB; a KMZ arrives already unzipped as KML) or `user.cancelled`; errors `exchange.too-large`, `exchange.zip-rejected`, `exchange.not-recognised` |
| `exchange:export-write` | `{ suggestedName, format, bytes }` (at most 64 MB) | `{ written: boolean }` |

No channel takes a path. The exchange worker protocol is `{ kind: 'parse'; format; bytes (transferred); limits; scenario: ImportContext }` to `{ kind: 'parsed'; plan: ImportPlan } | { kind: 'rejected'; error: ExchangeError }`; the request is parsed with Zod at the worker boundary because the bytes are untrusted.

### 7.6 Command line (files only, never the catalogue)

| Command | Does |
|---|---|
| `pnpm tools scenario replay <bundle> <script.jsonl>` | M3 command; now covers every M4 command kind |
| `pnpm tools plan check <bundle>` | Plan validation, trigger limits, graphic validity; exit 1 on a hard error |
| `pnpm tools exchange export <bundle> --scope common\|coa:<id>\|all --format geojson\|kml\|gpx [--out f]` | Control-points export; `rendered` needs the library and is app-only |
| `pnpm tools exchange import <bundle> <file> [--as-annotations] --out <bundle>` | Applies the import command; deterministic |
| `pnpm tools exchange check <file>` | Prints limits hit and issues, line-numbered for XML |
| `pnpm coverage:2525e` | Playwright spec in the end-to-end build; writes the coverage CSV and `catalogue.generated.ts` |
| `pnpm bench --filter m4` | Section 5 |

## 8. User interface

### 8.1 Screens (approved mock-ups "Plan: graphics, phases, sync matrix" and "Courses of action side by side", `mockups-generator/s_plan.py`, `s_coas.py`)

- **Where functions stand:** the palette and the tools of these screens are the card "Plan" of the bar at the top; lists stay at the left ([top-bar.md](top-bar.md), 26 December 2026, which wins over the places named here).
- **Plan.** Left: the graphics palette (the 16 approved tools as 44-pixel buttons, "More" for the rest of the catalogue) and the phases list ("+ Phase"; numeral, name, window). Centre: the map with the tool rail (Select, Draw graphic, Measure) and the hint bar ("Drawing phase line · click to add points, double-click to finish, Esc to cancel", or the touch wording); the synchronisation matrix docked below (rows units and functions, columns phases, a branch filter) and a static plan timeline strip (phase bands, DP markers). Right: the selection's detail: graphic properties with the vertex list, or the decision point form of the mock-up (COA, trigger "all must be true", if true, if false at a time with its branch, information needed, "Edit branch", "Show on timeline"). The route tool (M5) and matrix printing (M6) are absent.
- **Courses of action.** "New COA", "Duplicate", "Compare"; a grid of friendly cards (title, status badge, thumbnail, main effort, support, risk). Compare shows COA columns with counts, phase timeline strips, and planner criteria with weights and 0 to 10 scores; the integer weighted sum is labelled "planner's scoring". Enemy cards (M11) and wargame results (M13) are absent.
- **Import and export dialogs.** Import preview: counts by type, a mapping choice for foreign features (annotation, or a catalogue type with the same draw rule), numbered issues, target scope. Export: scope, format, mode, banner preview.

### 8.2 Components and stores

`GraphicPalette` and `HintBar` (`features/draw-graphic`); `GraphicLayer` (`widgets/map-canvas/graphic-layer`, owns the two overlays and the render client); `GraphicProperties` and `VertexList` with the position of each vertex in the chosen system (`features/edit-graphic`); `PhaseList` (`features/edit-phases`, times typed as H+hh:mm or clock time); `SyncMatrix` (`widgets/synchronisation-matrix`: TanStack Virtual in two dimensions, 88-pixel rows of two 44-pixel lines, 160-pixel columns, sticky headers through `rangeExtractor`, cells placed by `transform`); `CellEditor` (`features/edit-task`: verb, text, window, linked graphics picked on the map or from a list, branch, "Move to…"); `TriggerEditor` (`features/edit-decision-point`: one row per condition with pickers, `all` or `any` groups to depth 4, each condition shown as a sentence); `CoaCard` and `CompareView`; `ImportPreview` and `ExportDialog`.

Only M3's scenario store is undoable. `matrix-ui-store` (active cell, branch filter) and selection are view state. The draw session (tool state, preview geometry, snap result) is a plain module-level object read by the frame handler, never a React store, so pointer moves cause no commit (PERF-UI-01).

### 8.3 Mouse, touch and keyboard

| Action | Mouse and keyboard | Touch | Without dragging (STD-A11Y-03) |
|---|---|---|---|
| Draw | Click points; double-click or Enter finishes; Backspace removes the last; Esc cancels | Tap points; "Finish" or double tap; long-press for Finish, Undo point, Cancel | "Add point by grid reference" (in the chosen system, Enter) |
| Move a vertex | Drag its handle | Drag its 44-pixel handle (14-pixel visible dot) | Edit its grid reference; arrows nudge 1 m, Shift 10 m |
| Insert or delete a vertex | Drag a midpoint handle; Delete | Drag a midpoint handle; long-press, "Delete vertex" | Vertex list buttons |
| Move a graphic | Drag its body | Long-press, then drag | "Move by…" in metres |
| Select several | Shift + drag band; Ctrl + click | "Select" mode, one-finger band | Graphics list checkboxes |
| Edit a matrix cell | Arrows; Enter or F2; Tab; Esc; Delete; double-click | Tap, tap again or "Edit"; long-press menu | Keyboard path is complete |
| Move a task | Drag between cells | Long-press, then drag | "Move to…" |

Two-finger gestures always belong to the map (the M1 recognizer cancels on a second pointer), so panning while drawing adds no point. Every control is at least 44 by 44 CSS pixels; nothing depends on hover; an invalid edit shows a text reason in the hint bar, never colour alone.

### 8.4 English and Greek

- One namespace per slice (`draw-graphic`, `edit-graphic`, `edit-phases`, `edit-task`, `edit-decision-point`, `synchronisation-matrix`, `plan-timeline`, `manage-courses-of-action`, `compare-courses-of-action`, `coa-cards`, `exchange-graphics`), plus `graphic-types` and `errors` entries for every issue code; `domain` returns codes only (STD-I18N-05).
- Trigger conditions are whole sentences, one ICU message per operator with `select` on the state (STD-I18N-03). Subjects are user text of unknown grammatical gender, so Greek messages use a labelled form ("{subject} · κατάσταση: {state} · θέση: {place}") that needs no agreement.
- Type names, task verbs and trigger states join `docs/glossary/el-terms.csv` as `provisional` until the owner confirms them.
- Map labels are MapLibre text in the bundled font. Grid references, H+hh:mm times and SIDCs are never localised; clock times use the stored offset, not `Intl` time zones.

### 8.5 Accessibility

Everything on the map is also in a panel (STD-A11Y-01): the graphics list selects, edits and deletes; the vertex list edits geometry. The matrix uses `role="grid"` with `aria-rowcount` and `aria-colcount`, indexes on rendered cells, and `aria-activedescendant`, so focus survives virtualisation. A polite live region announces commits and refusals ("Phase line ZINC: vertex 3 moved"). axe-core and role, name and keyboard-path tests cover every component (STD-TEST-16).

## 9. Standards and comments

### 9.1 Rules that bite in this milestone

| Rule | What it means here | Check |
|---|---|---|
| STD-SEC-09 | XML tokenized by our code with no DTD support; limits counted in the loop; imported text shown as text | X-5 to X-10; lint ban on `DOMParser` and `innerHTML` in `app` |
| STD-TS-13, STD-TS-17, PERF-IO-09 | `domain` parses times and degrees without `Date`, `parseFloat` or `Intl`; Zod only at file open, the exchange worker boundary and journal replay | M0 ban list fixtures; counter `zod.parsesPerDispatch` |
| Package boundaries | mil-sym-ts-web only in `symbology/src/mil-sym.ts`; flatbush only in `entities/graphic/lib`; MapLibre only in `shared/map-adapter` | `no-restricted-imports` with failing fixtures; chunk check |
| STD-FSD-05, STD-REACT-02, -06 | Thin entities; drag, preview, snapping and scroll bypass React | Steiger; counters of 5.4 |
| STD-CMT-05, -21; STD-SCHEMA-01 to -03 | Contract headers on new files; `.describe()` on file fields; `kind` and `schemaVersion` everywhere; frozen migration fixture | M0 lint rule; schema walk; M-3 to M-5 |
| STD-DEP-03, STD-A11Y-02, -03 | flatbush admitted with its note; 44-pixel targets including handles; a typed or menu path for every drag | Licence report; size test; E-7 |

Tags the hot paths need: `PERF:` on the frame handler, scheduler, incremental validity and tokenizer; `DETERMINISM:` on validity, coordinate codecs, writers, import ids and duplication order; `UNITS:` on `HS`, AM, AN, grid cm and E8; `INVARIANT:` on ring orientation, the single selected COA and the content-key exclusions; `THREAD:` on the render client, worker queues and draw session; `SECURITY:` on the tokenizer and exchange handlers; `SAFETY:` on typed-array non-null assertions.

### 9.2 Files added

- **README.md:** `domain/src/graphic/` (units, the frame bound, the validity table), `domain/src/exchange/` (format subsets, limits, namespace, security rule), `domain/src/plan/` (ownership by COA, trigger semantics), `shared/graphic-render/`, one per new slice; `symbology/README.md` updated (facade, queues, `RK` prefix).
- **AGENTS.md** (each imported by its `CLAUDE.md`): `domain` asks the owner before changing catalogue membership, task verbs, trigger states or the exchange namespace; `symbology`: mil-sym only through `mil-sym.ts`, bump `RK` and rerun `pnpm coverage:2525e` when the library or normaliser changes; `app`: no XML parsing outside `domain/exchange`, imports only in the exchange worker.
- **Documents:** `docs/formats/scenario-bundle-v2.md`, `plan-files-v1.md`, `trigger-expression-v1.md`, `exchange-v1.md`; `docs/coverage/2525e-control-measures.csv`; `docs/demos/m4.md`.
- **Decision records** (MADR; working numbers, final numbers in merge order per M0 section 9.5): ADR-0040 scenario v2 and one file per COA; 0041 E8 storage, validity on the 1 cm grid of a scenario-derived frame, 300 km bound, CCW rings; 0042 worker rendering with a content-addressed main-thread cache and half-zoom bands; 0043 hand-written exchange adapters, DOCTYPE rejected; 0044 COA duplication copies, no inheritance; 0045 trigger expression v1 and its three-valued semantics; 0046 drag preview in a separate edit source; 0047 flatbush; 0048 thumbnails from one captured view; 0049 coverage table decides the catalogue, fallback renderer for gaps.

### 9.3 Example of a well-commented hot path

```ts
/**
 * Graphic validity on the 1 cm grid of the analysis frame.
 *
 * Pattern: Visitor over draw rules (STD-PAT-13), as an exhaustive switch in `checkGraphic`.
 * Must not import: the DOM, Node, mil-sym, flatbush, anything from `app`.
 * Every test below is integer arithmetic on grid centimetres; the README of this folder shows
 * why no product can leave the exact range of a double.
 */

/** UNITS: grid centimetres from the frame origin. Largest magnitude accepted (300 km). @see ADR-0041 */
export const FRAME_LIMIT_CM = 30_000_000;
/** UNITS: squared grid centimetres. Consecutive vertices closer than 50 cm are refused. */
const MIN_SEP_SQ = 2_500;

/**
 * Checks one vertex move of an area ring against the rules that the move can break.
 *
 * @param c - Built by `prepareVertexChecks` when the drag started: the ring in grid cm,
 *   interleaved as x0, y0, x1, y1, …, and its vertex count `n`. Read only.
 * @param i - Index of the moved vertex, 0 to `c.n - 1`.
 * @param x - New position in grid cm, already rounded by `toGridCm`.
 * @param y - As `x`.
 * @returns `null` while the ring stays valid; otherwise the first issue in rule order
 *   (`out_of_frame`, `vertices_too_close`, `self_intersection`). Orientation and area are
 *   checked once on commit by `checkGraphic`, because a drag cannot be refused halfway.
 *
 * @remarks
 * O(n): only the two edges that touch vertex `i` moved, so only they are tested against the
 * other edges. Called once per animation frame during a drag; allocates nothing.
 */
export function checkVertexMove(c: VertexCheckCache, i: number, x: number, y: number): ValidityIssue | null {
  if (x < -FRAME_LIMIT_CM || x > FRAME_LIMIT_CM || y < -FRAME_LIMIT_CM || y > FRAME_LIMIT_CM) return OUT_OF_FRAME;
  const { xy, n } = c;
  // INVARIANT: an area ring has at least 3 vertices (catalogue limits), so p and q differ from i.
  const p = i === 0 ? n - 1 : i - 1;
  const q = i === n - 1 ? 0 : i + 1;
  // SAFETY: p, q < n and xy.length === 2n, so these reads are defined.
  const px = xy[2 * p]!, py = xy[2 * p + 1]!, qx = xy[2 * q]!, qy = xy[2 * q + 1]!;
  if (sqDist(px, py, x, y) < MIN_SEP_SQ || sqDist(x, y, qx, qy) < MIN_SEP_SQ) return TOO_CLOSE;

  // PERF: 2n segment tests with a box reject first. Benchmark `m4.validity.vertex-us`
  // holds this loop under 50 µs at n = 1,000, so it fits beside a 16.7 ms frame.
  for (let e = 0; e < n; e++) {
    if (e === p || e === i) continue;            // the two moved edges themselves
    const f = e === n - 1 ? 0 : e + 1;
    const ex = xy[2 * e]!, ey = xy[2 * e + 1]!, fx = xy[2 * f]!, fy = xy[2 * f + 1]!;
    // Adjacent edges meet at their shared vertex by construction; that is not a crossing.
    // Edge (p, i) shares p with the edge that ends at p; edge (i, q) shares q with the one that starts at q.
    if (f !== p && segmentsMeet(px, py, x, y, ex, ey, fx, fy)) return SELF_INTERSECTION;
    if (e !== q && segmentsMeet(x, y, qx, qy, ex, ey, fx, fy)) return SELF_INTERSECTION;
  }
  return null;
}

/**
 * True when the closed segments ab and cd share at least one point, touching and collinear
 * overlap included.
 *
 * DETERMINISM: inputs lie within ±FRAME_LIMIT_CM, so differences stay within 6e7 and each
 * product within 3.6e15; `orient` subtracts two of them, staying below 7.2e15 < 2^53. Every
 * value is an exact integer in a double, so the answer is identical on every engine and in
 * the BigInt oracle used by test VAL-3.
 */
function segmentsMeet(ax: number, ay: number, bx: number, by: number,
                      cx: number, cy: number, dx: number, dy: number): boolean {
  // PERF: box reject first; most edge pairs of a real ring are far apart.
  if ((ax < bx ? bx : ax) < (cx < dx ? cx : dx) || (cx < dx ? dx : cx) < (ax < bx ? ax : bx)) return false;
  if ((ay < by ? by : ay) < (cy < dy ? cy : dy) || (cy < dy ? dy : cy) < (ay < by ? ay : by)) return false;
  const d1 = orient(cx, cy, dx, dy, ax, ay), d2 = orient(cx, cy, dx, dy, bx, by);
  const d3 = orient(ax, ay, bx, by, cx, cy), d4 = orient(ax, ay, bx, by, dx, dy);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
  // Collinear cases: after the box test, a zero orientation means the point lies on the other segment.
  return (d1 === 0 && onBox(cx, cy, dx, dy, ax, ay)) || (d2 === 0 && onBox(cx, cy, dx, dy, bx, by))
      || (d3 === 0 && onBox(ax, ay, bx, by, cx, cy)) || (d4 === 0 && onBox(ax, ay, bx, by, dx, dy));
}
```

## 10. Test plan

**Test allowance** (`test-strategy.md` section 7): up to 70 new tests across all layers, of which up to 3 end-to-end journeys. `test-strategy.md` is binding and overrides this heading where they differ (shared decision 8): one guard tag per test; kernel tests on the Wasm set only, with one parity test per kernel over the property generators; 100 runs per property on pull requests and 10,000 nightly; the full digest matrix on pull requests that touch engine paths and on `main`, two runtimes on other pull requests; journeys by mouse on every pull request, by touch on a pull request only when they use a gesture, and every journey by touch on `main` and the milestone pull request. The end-to-end flows in this heading are written as at most 3 journeys; more needs reserve released by the owner, or redundant tests removed first.

### 10.1 Unit tests with expected values

| Id | Test | Expected |
|---|---|---|
| GR-1 | One render test per catalogue row in the end-to-end build, fixed control points at latitude 38 | `ok`, or `fallback` exactly where the coverage table says; finite coordinates; the box contains the control points within 2 %; part and vertex counts equal the structural golden for the pinned library |
| GR-2 | Visual check per row on the reference machine | Within tolerance of a reference image; labels in English and Greek visible |
| VAL-1 | A square of 10 m; the same with vertex 2 moved across the opposite edge; a bow-tie; two vertices 49 cm apart; a 1,000-vertex star | Valid; `self_intersection`; `self_intersection`; `vertices_too_close`; valid, full check under 8 ms |
| VAL-2 | A clockwise ring through `normaliseRing` | `[v0, v3, v2, v1]` for four vertices; orientation positive |
| VAL-3 | 100,000 random small rings (n <= 12) | `checkGraphic` and `checkVertexMove` agree with the BigInt brute-force oracle |
| RT-1 | 100,000 seeded points within 300 km of 38.0 N, 23.7 E, plus 100 across 24 E | E8 round trip within one unit; grid round trip within 2 mm; all within 1 cm |
| RT-2 | A 10 m nudge east of a vertex | Grid displacement 10,000 mm within 2 mm |
| RT-3 | `e8FromDegrees(Number(formatDegreesE8(n)))` for random n and for 0, plus and minus 1, plus and minus 18 x 10^9 | Equals n |
| X-1 | Export F-plan in each format, re-import into the same document state | Graphic bytes equal for the fields of the fidelity table; GPX areas return as areas |
| X-2 | Writers on F-plan | Byte-equal to committed goldens in all three formats |
| X-3 | Foreign samples (QGIS, Google Earth KMZ, Garmin GPX 1.1, GPX 1.0) | Expected feature counts and issue codes, committed per sample |
| X-4 | A 12,000-point GPX track | 12 graphics, joined end to start, times kept; `track_split` once |
| X-5 to X-9 | Internal-entity DOCTYPE; external entity; depth 100; 6 million elements; KMZ entry `../x.kml` | `xml_doctype`; `xml_doctype`; `xml_depth`; `xml_too_many_elements` before memory grows over 50 MB; `exchange.zip-rejected` |
| X-10 | `1e400`, `NaN`, latitude 91, a `crs` member in EPSG:3857 | `coordinate_invalid` three times; `crs_unsupported` |
| TR-1 | The mock-up's DP1 with facts (true, true, true), (true, unknown, true), (true, true, false) | `true`, `unknown`, `false` |
| TR-2 | Depth 5 or 33 nodes | Rejected at parse |
| MX-1 | F-plan COA 1 matrix model | 7 rows x 4 columns; 27 tasks; the cell (2nd Squad, III) holds "Assault, left; clear trench" |
| COA-1 | Duplicate F-plan COA 1 | Ids `nextId ..` in the order of 4.10; common graphics referenced; no worker render |
| COA-2 | Duplicate, then apply the inverse id map | Bytes equal the source COA's |
| M-3 | Migrate the frozen v1 fixture | Byte-equal to the committed v2 golden; `nextId` unchanged; a `backup-v1` copy on first save |
| M-4 | Chain v0 to v2 | Equal to M-3's golden after M3's v0 path |
| M-5 | Open a bundle with `schemaVersion: 3` | `newer_schema`, not opened |
| DB-4 | Indexer v2 over F-plan, starting from v1 rows | 2 `scenario_coa` rows; `n_coas` 2, `n_graphics` 24; a COA-name search finds the scenario |
| IPC-2 | Contract walk over `exchange:*` | Bad payloads and wrong senders rejected (STD-TEST-14) |

### 10.2 Property, metamorphic and model-based tests (fast-check)

| Id | Property |
|---|---|
| P-10 | Random edit sequences (add, move, insert, delete, translate, nudge, undo, redo) with adversarial near-collinear points, through the interface's proposal functions: every graphic passes `checkGraphic` after every accepted step; a refused step leaves the bytes unchanged (build plan) |
| P-11 | M3's P-1, P-2, P-5, P-6 and P-7 rerun over arbitraries that include every M4 command: undo restores bytes; save, load, save is stable; journal replay equals the live document |
| P-12 | Import of any writer output equals the exported graphics (X-1 over random plans) |
| P-13 | The compiled trigger equals the interpreter on random expressions and fact tables |
| P-14 | The matrix model equals a naive per-cell filter of `taskOrder` |
| P-15 | Deleting a unit, phase, row, decision point or COA, then undoing, restores bytes; no hard rule is broken in between |
| MM-4 | Translating a valid graphic by a grid vector inside the frame keeps it valid; reversing a line keeps it valid |
| MM-5 | Rendering a graphic in COA 1 and its copy in COA 2 yields one cache entry |
| DM-1 | The drawing machine's table: shortest paths to every state and transition; 10,000 random event sequences never reach an undefined state, and every `commit` carries a geometry that passes validity (SIM-WFL-04) |

### 10.3 Golden, end-to-end, spikes and benchmarks

- **Golden.** `m4-plan-session.jsonl` on F-platoon (fixed uid): two COAs, 24 graphics placed by grid reference, vertex moves, four phases, 27 tasks, two decision points, a branch, a duplicate, an import of `sample.geojson`, a delete and its undo. `pnpm tools scenario replay` yields the committed bundle byte for byte on Node 24, Node 26 and the Electron renderer; its three exports equal their goldens.
- **End-to-end, each by mouse and by touch** (two Playwright projects). E-1 draw a phase line and an objective, drag a vertex, fill a three-phase matrix (build plan). E-2 the golden session by keyboard and typed references in WGS 84, saved: bytes equal the golden. E-3 create a DP with the mock-up trigger and a branch; filter the matrix by the branch. E-4 duplicate a COA, change it, open the COA page: two cards with different graphics. E-5 import the Google Earth KMZ, map one feature to a checkpoint, undo the import in one step. E-6 export all three formats; the files equal the goldens. E-7 every E-1 action without dragging (typed and menu paths). E-8 switch to Greek: palette, matrix, trigger sentences, labels on the map. E-9 the zero-request test with the symbology and exchange workers running. E-10 F-company and F-plan load together and render.
- **Coverage spec** (`pnpm coverage:2525e`): CI fails if the committed CSV or generated catalogue differs from a fresh run. **Coverage and mutation:** coverage per `test-strategy.md` C3 (replaces the STD-TEST-09 floors: changed lines covered, safety floor of 80 % lines on `domain`); Stryker on `graphic/validity`, `exchange/coords`, `exchange/xml` (STD-TEST-08). **Benchmarks:** sections 5.1 and 5.4.

| Spike (first tasks) | Pass criterion | Fallback |
|---|---|---|
| M4-S1 mil-sym-ts-web multipoint rendering in the worker: entry point, input format, GeoJSON output, scale and box arguments, time per graphic for the 32 rows | Every palette row renders in the worker under the CSP; mean at most 1.5 ms per graphic | Fallback renderer for failing rows; a second bulk worker on 6 cores; the gate restated with numbers (section 5.2) |
| M4-S2 Library label placement in a worker with the bundled font, Greek text | Label points and angles sensible; Greek text survives | Labels placed by our normaliser at segment midpoints |
| M4-S3 MapLibre `updateData` with numeric ids on a source of 5,000 features: remove and add one graphic | Under 2 ms main-thread time; no full re-tile of the source | `setData` on a per-COA source split |
| M4-S4 `captureView` in a `render` event without `preserveDrawingBuffer` | Non-blank bitmap equal to a screenshot within tolerance | `preserveDrawingBuffer` only while capturing, by a style reload; or plain-background cards |

## 11. Security and offline

| Addition to the surface | Control | Check |
|---|---|---|
| GeoJSON, KML, KMZ and GPX from other machines (STD-SEC-09) | Main reads at most 32 MB through the dialog; KMZ through M3's guarded zip reader; parsing only in the short-lived exchange worker; no DTD, no entities beyond the predefined five, streaming tokenizer with limit counters; Zod on every resulting record | X-5 to X-10; IPC-2 |
| Imported text | `UserText` rules (NFC, lengths, formula leads rewritten only with the user's confirmation in the preview); descriptions are text, never HTML; nothing imported reaches the symbol library except through catalogue-derived SIDCs | Schema tests; M0 lint ban on `dangerouslySetInnerHTML` |
| Exports leave the machine | Every export carries the resolved banner, including the fixed placeholder line; exports hold no path, user name or host name | X-2 goldens inspected for these fields |
| New dependency | flatbush 4.9.0, ISC, no dependencies, no install script, no network use; vendored and in the licence report | Licence report; offline install test |
| New worker | `exchange.worker.ts` loads from `app://bundle/` like the others; no `eval`, no network | E-9 zero-request test |

No CSP, scheme or permission changes. The URN namespace in exports is never dereferenced.

## 12. Work breakdown

One branch `milestone/m4`, one pull request, one owner review at the end (build plan rule). Checkpoints A and B are internal.

| Task | Content | Needs | Proves |
|---|---|---|---|
| T00 | Reconcile names with the merged M0 to M3 code (adapter members, `Result`, command store, symbology protocol) and with M1's Addition A1 code that T25 to T30 build on; record differences | | |
| T01 | **Coverage first** (build plan risk): spike M4-S1, the `mil-sym.ts` facade, `coverage.ts`, `pnpm coverage:2525e`, the coverage CSV and `catalogue.generated.ts`; owner question 1 sent with the table | T00 | Coverage table |
| T02 | Spikes M4-S2 to M4-S4 as tests; spike report | T01 | |
| T03 | Plan and graphic schemas, catalogue, `validate.ts`, builders and arbitraries; frozen v1 fixture copied | T01 | TR-2 |
| T04 | Bundle v2, manifest v2, summary, `v1-to-v2`; `plan check` | T03 | M-3 to M-5 |
| T05 | Frame, validity, ring normalisation, edit proposals, snap ranking | T03 | VAL-1 to VAL-3, RT-1, RT-2, MM-4 |
| T06 | Recipes for every command of 3.6, cascades, the M3 recipe change, duplication; `scenario replay` coverage | T04, T05 | COA-1, COA-2, P-10, P-11, P-15 |
| T07 | Trigger compile and interpreter; matrix model. **Checkpoint A:** the plan data layer works from the command line | T06 | TR-1, P-13, MX-1, P-14 |
| T08 | Symbology: multipoint renderer, normaliser, fallback, point icons, two queues, protocol | T01, T02 | GR-1 |
| T09 | `shared/graphic-render`: key, band, cache, scheduler, client; adapter `updateData`, `addImage`; graphic layer with its 12 layers | T08, T05 | MM-5, counters |
| T10 | Spatial index (flatbush admitted with its note), picking, rubber band | T09 | `m4.pick-us` |
| T11 | Drawing machine, draw session, frame handler, live overlay handles, edit source. **Checkpoint B:** both build-plan gates measured | T09, T10, T06 | DM-1, `m4.vertex-drag.frame-ms`, `m4.rerender-200-ms` |
| T12 | Graphic properties, vertex list with positions in the chosen coordinate system, graphics list, "Turn into graphic" for a saved drawing (question 7) | T11 | E-1, E-7 |
| T13 | Phases list, plan timeline strip | T06 | |
| T14 | Synchronisation matrix and cell editor | T07 | E-1 matrix part, `m4.matrix.*` |
| T15 | Decision point and trigger editor, branches, branch filter | T07, T14 | E-3 |
| T16 | COA management, cards, thumbnails, comparison view | T09, T06 | E-4, `m4.coa-page.open-ms` |
| T17 | XML tokenizer, three readers and writers, coordinate codecs | T03 | RT-3, X-2, X-5 to X-10 |
| T18 | Import mapping, exchange worker, `exchange:*` channels with KMZ, preview and export dialogs; `exchange` commands | T17, T06, T09 | X-1, X-3, X-4, P-12, E-5, E-6, IPC-2 |
| T19 | Scenario indexer v2 and search of COA names | T04 | DB-4 |
| T20 | Golden session script and its goldens | T06, T18 | Golden |
| T21 | Greek for every namespace; glossary additions; missing-key check | T12 to T18 | E-8 |
| T22 | End-to-end suites in both input modes; accessibility checks | T12 to T21 | E-1 to E-10 |
| T23 | Baseline on the reference machine; budget entries; counters | T11, T22 | Section 5 |
| T24 | READMEs, AGENTS files, format pages, the ten decision records of section 9 (working numbers 0040 to 0049, final numbers in merge order), demo script; owner review | all | Documentation checks |

**Addition A1, part 2 (section 1.6).** These tasks build on what M1 now owns (shared decisions 3.10): the import window (`app/src/import-host/`) and `features/import-map-sheet` and `features/georeference`; main's `main/import/` pick, sniff and single-use `~import/<token>` mount; the atomic sheet store (`main/sheets/sheet-store.ts`, temporary file, `fsync`, rename, index last); `MapSheetV1` and `SheetIndexV1` in `domain/src/schemas/map-sheet.ts`; `domain/georef`; the PMTiles header and directory code in `domain/pmtiles`; the transverse Mercator with its ellipsoid parameter; `geotiff` 3.0.5 in the app; and `UserText` in `domain/src/schemas/text.ts`. None of these is rebuilt here. T25 to T30 run after T17 and T18 and before T24, which also documents them.

| Task | Content | Needs | Proves |
|---|---|---|---|
| T25 | SVG sheets: subset reader on `exchange/xml.ts` (DOCTYPE rejected) to a display list, drawn with `Path2D` on an `OffscreenCanvas` in the exchange worker; a `SheetSource` of kind `svg` in M1's import pipeline (IMPT-34) | T17, T18, M15 T04 | SVG fixtures render to golden pixels; hostile SVG fuzz; the browser's SVG engine never receives the file (STD-SEC-09) |
| T26 | "Convert to editable graphics" within this plan's import limits (5,000 features, 500,000 vertices), georeferenced through M1's `domain/georef` fit; one `graphic/import` command; source enum `'svg-sheet'` (IMPT-35, -83) | T25, T06 | Import undo is one step; limits refuse with a reason |
| T27 | `.cdr` and `.odg` converted to PDF by a LibreOffice or Inkscape the user installed, run by main under IMPT-72 (no shell, fresh profile, reduced environment, timeout, minimum version), then M1's PDF path through the `~import/<token>` mount; the export guide when no converter is found (IMPT-21, -72) | M15 T04 | Converter-absent and timeout paths; nothing bundled (licence report) |
| T28 | Tile sets and cut sheets: XYZ and TMS folders, MBTiles read in a utility process with SQLite's untrusted-file settings, PMTiles read through `domain/pmtiles`; equal-image folders assembled as one image; output written by M1's sheet store (IMPT-50, -51, -76) | T27 | Hostile MBTiles and PMTiles fixtures refused; output sheet verifies |
| T29 | `.aux.xml` through the tokenizer; GeoPDF measure dictionaries to control points; thin plate spline `tps` added to `ModelId` in `domain/georef`, with sheet grids through M1's ellipsoid-parameter transverse Mercator (IMPT-33, -41, -45). **Owner stop:** the scenario-overlay format of T30 | T25, M1 T28 | `tps` known-answer and leave-one-out tests; GeoPDF fixture gives the expected points |
| T30 | Scenario overlays: bundle v2's optional `map/overlays.json` and "Embed sheets" entries `map/sheets/<sheetId>/sheet.json` and `raster.pmtiles`; manifest limit arithmetic gains 1 file plus 2 per embedded sheet; a missing sheet never blocks opening; titles as `UserText` (IMPT-80 to -82) | T04, T29 and the owner stop | Round trip with and without embedded sheets; content hash unchanged when overlays are absent |

## 13. Risks, open questions and fallbacks

### 13.1 Risks

| # | Risk | Fallback |
|---|---|---|
| 1 | mil-sym-ts-web lacks or misdraws some 2525E control measures (the build plan's named risk) | T01 measures it first; gaps use the fallback renderer with a visible "simplified" tag; the owner decides whether a gap matters (question 1) |
| 2 | The library's multipoint API or output differs from what section 4.7 assumes [U] | Only `mil-sym.ts` and the normaliser change; M4-S1 runs before any dependent work |
| 3 | Rendering averages over 1.5 ms per graphic, missing the 300 ms gate | Visible graphics first; a second bulk worker on 6 cores; on 4 cores the measured figure is restated in the budget file with an ADR (section 5.2) |
| 4 | `updateData` re-tiles more than the changed features (M4-S3) | One source per COA plus the common source, so an edit re-tiles one small source |
| 5 | Library label placement is wrong for Greek or in a worker (M4-S2) | Our normaliser places labels at segment midpoints and centroids |
| 6 | Thumbnail capture is blank or slow (M4-S4) | Plain-background cards with the grid; capture behind a "Show terrain" toggle |
| 7 | A virtualised grid hides cells from assistive technology | `aria-rowcount`, `aria-colcount`, indexes and `aria-activedescendant`; a screen-reader check on Windows in T22; a non-virtual "list view" of the matrix if the check fails |
| 8 | Foreign KML or GPX variants not covered by the readers | Unknown elements are counted and skipped, never fatal; each new real-world variant becomes a fixture |
| 9 | Scenario v2 differs from what the M5 to M7 plans assumed | They read it through adapters (M5 `mobilityRoleOf`, M7 `build-plan-input.ts`); their T00 tasks reconcile names |

### 13.2 Unverified items

The mil-sym-ts-web multipoint entry point, its output format, its point limits and its per-graphic time; whether every name in the catalogue exists in 2525E ("danger area" and "route" may not); MapLibre 6.21's `updateData` cost with numeric ids; capture of the WebGL canvas inside a `render` event; flatbush 4.9.0's build time at 500,000 items (estimated, not measured).

### 13.3 Open questions for the owner

1. **Graphic list.** Is the catalogue of section 3.4 (the 16 palette types plus 16 platoon-level additions) the right set? Which gaps in the coverage table matter? Default: the 32 rows, gaps drawn by the fallback renderer.
2. **Trigger vocabulary.** Are the ten state words and the five condition kinds enough for the owner's decision points? Default: as section 3.5, extended through a schema version.
3. **H-hour.** M4 stores H-hour and the local offset in `plan/plan.json`; M6's time plan will own it. Confirm that M6 extends this record rather than adding a second one. Default: M6 extends it.
4. **Task verbs.** The 22 verbs of section 3.3 come from common usage, not the owner's doctrine. Default: provisional until the glossary arrives.
5. **Exports.** Is the banner text in exported data files acceptable, and is the `rendered` mode needed beyond the QGIS demo? Default: both on.
6. **GPX times.** Keep recorded times of imported tracks (for the later comparison of real movements with route estimates in the accuracy file)? Default: kept.
7. **M1's drawings and coordinate setting.** Answered on 24 December 2026 (cards; shared decisions 2.16). A drawing saved by M3 can be turned into a tactical graphic: "Turn into graphic" in its menu and in the list, for a distance (line graphics) and an area (area graphics); the planner chooses the type and the side, one undo brings the drawing back (the command holds both the graphic and the drawing), and rings and texts stay drawings. It goes with T12. The vertex list and "Add point by grid reference" use the chosen system and name it.

### 13.4 From M1 as it was built (24 December 2026; T00 folds these in)

- Drawing and editing follow shared decisions 6.3. M1 has the same steps in `features/measure` (`model/tool-machine.ts`, `lib/shape.ts`, `lib/under-pointer.ts`); T00 decides what moves to `shared` so that they are not written twice, because a feature may not import another.
- There is no tool rail: the tools stand under the words Draw and Measure of the bar at the top ([top-bar.md](top-bar.md)). The hint bar stands at an edge of the map.
- The code for lines along roads (`features/measure/lib/roads`, ADR-0058), for curves (`lib/course.ts`) and the label style live in M1's feature. Snapping here and the annotations of M12 want them, so T00 moves them to `shared` with their tests.
- "Turn into graphic" takes the course that is shown, thinned to the point limit of the graphic, and says how many points it made; the drawing itself is untouched until then.
- M1's Text tool and its coloured areas do nearly what the three annotation types do. T00 says in the interface which is which.
- The course-of-action thumbnails (section 4) also hide the groups `measure` and `range-rings`.
- Keys: "Draw graphic" is `G` (proposed; this plan named none). `Shift` and drag selects several, so the map library's box zoom on the same press is switched off here. `Ctrl` holds fixed angles while drawing (M1) and adds to the selection with Select; `Alt` suspends snapping. All keys: `docs/design/keys.md`.
- M1's five colours include blue and red, which on a symbol mean friendly and hostile. Whatever turns a drawing into a graphic takes the side from the planner, never from the colour.

## 14. Exit checklist

1. `pnpm check` is green on Windows and Linux: lint with the new boundary fixtures, types, Steiger, unit, property, model-based and golden tests, documentation checks.
2. **Gates:** `m4.vertex-drag.frame-ms` p95 16.7 ms with 200 graphics, and `m4.rerender-200-ms` 300 ms off the main thread, on the reference machine, by mouse and by touch; no budget exceeded and nothing regressed by more than 15 % (PA-1); `baselines/M4.<machine>.json` committed.
3. Every counter of section 5.4 holds exactly.
4. **Every listed graphic type renders and round-trips** (build plan exit): GR-1 green for all catalogue rows, with the coverage table committed and current; X-1 and P-12 green in all three formats.
5. P-10 (random edits never yield invalid geometry), RT-1 (1 cm round trip), M-3 to M-5 (migration), the golden session (Node 24, Node 26, Electron) and E-2 (the interface session saves the golden bytes) pass.
6. E-1 to E-10 pass by mouse and by touch; F-company and F-plan load and render.
7. The zero-request test and the licence report pass with flatbush admitted.
8. No translation key is missing in English or Greek; the glossary report lists the new provisional terms.
9. Deleting `catalogue.db` and restarting rebuilds the same rows, including `scenario_coa`.
10. Spike report for M4-S1 to M4-S4 filed with any fallback taken; the ten decision records of section 9 merged with their merge-order numbers (working numbers 0040 to 0049).

**Demo script (`docs/demos/m4.md`).**

1. Disconnect the network. Open the sample pack and F-platoon. Create "COA 1 · Southern envelopment".
2. Draw PL ZINC by mouse (click, double-click), then OBJ IRON by touch (taps, Finish). Drag a vertex of the objective; undo once and see the whole drag undone.
3. Add three phases and fill the matrix for 2nd Squad and Fires; add DP1 with the mock-up trigger and branch B1; filter the matrix by B1.
4. Duplicate COA 1 as "COA 2 · Northern attack", move its axis, and open Courses of action: two cards, shared terrain, different graphics. Score two criteria in Compare.
5. Switch to Greek: palette, matrix, trigger sentences and map labels change language.
6. Export COA 1 with common graphics as GeoJSON (control points) and as KML (rendered). Open both in QGIS on the same machine: the control points and the drawn decorations appear at the right places.
7. Import the Google Earth KMZ sample; map one placemark to a checkpoint; confirm; undo the import in one step.
8. Save, close, reopen. Run `pnpm tools scenario replay` with the golden session script on F-platoon, open the result in the app, save it again and diff the two folders: only `meta.json` differs.
9. Open the performance overlay with F-graphics-200 and drag a vertex: read the p95 frame time; zoom across a band and read the re-render span.

