# M3 Scenario and forces: technical plan

Written 9 December 2026. This plan follows `00-shared-decisions.md` (binding) and the approved build plan (`build-plan/01-milestones.md`, section M3). It describes software only. Every capability value, entity type, template and unit structure that ships with this milestone is a fictional placeholder, flagged as such in the files and on screen. Real values and model content belong to the owner and are outside this plan.

**After M2** (26 December 2026): [`after-M2.md`](after-M2.md) says which names, shapes and limits of M2 differ from the text below, and is right where they do. T00 reads it first.

Abbreviations used: ORBAT (order of battle), SIDC (symbol identification code, the digit string that names a MIL-STD-2525E symbol), FSD (Feature-Sliced Design), IPC (inter-process communication), CSV (comma-separated values), ICU (International Components for Unicode, here its message format), DDL (data definition language, the SQL that creates tables), FTS5 (SQLite's full-text search module), SoA (structure of arrays), LRU (least recently used), DPR (device pixel ratio), MGRS (Military Grid Reference System), UTM (Universal Transverse Mercator), ADR (architecture decision record), CSP (content security policy), NFC and NFD (Unicode composed and decomposed normal forms), CRC (cyclic redundancy check). Evidence labels follow the research files: [F] sourced fact, [A] arithmetic shown, [E] estimate to be confirmed by benchmark, [P] probe from a research file.


**Foundation review additions (10 December 2026).** Owner decisions in `00-shared-decisions.md` sections 2.10, 2.11 and 6 add these items to this milestone. The plan's first reconcile task folds them into its headings, work breakdown and exit checklist:
- `marking` field in the scenario manifest; it outranks the app-wide banner on every output (shared decisions 2.10, sensitive data b).
- `symbolStandard` in the scenario (MIL-STD-2525E or 2525E Change 1), fixed at T03 from the library coverage table (shared decisions 2.11).
- A CI check that every capability CSV committed to the repository carries the `fictional` flag (shared decisions 2.10, public repository).
- The day theme (shared decisions 2.10, themes) and the clipped-text walker in both languages at the minimum window (shared decisions 6.3; review U4).

**Changed on 25 December 2026** (owner's card; shared decisions 2.20; `map-projects.md`, which wins over the text below). Saving is built in M2, so M3 adds to it:
- The bundle of section 3.2 is the project file. M3 adds the entries of the tactical part. `drawings.json` is M2's, and class `notes` is class `map`. The endings `.scn` and `.scnz` are replaced.
- T25 is done by M2. Of T18 M3 keeps what a scenario adds to the windows. Of T02, T04, T05, T07, T09, T10 and T11 it keeps the tactical share: CSV, forces, capability, conditions, hashes, the commands with their recipes, and the journal if whole entries prove too large.
- M3 builds the Tactical switch and the one module by which the tactical part joins, and "Save a copy without the tactical part".
- The reconcile task T00 folds this into the sections, the work breakdown and the exit checklist.

**Moved to M2 on 25 December 2026** (owner's card, 12:45 UTC; [`map-finish.md`](map-finish.md), which wins over the text below). M2 builds the day theme and the walker for clipped text, and the Greek of the map part with the glossary file and the check for missing keys.
- T20 keeps Greek for the namespaces that M3 adds, and the doctrinal terms.
- The function for the marking of an output is M2's (`map-finish.md` section 7). T19 adds the application setting and the line for placeholder values to it.
- Tactical symbols and screens take their colours from the three themes that exist.

**It starts after the end of M2 as shared decisions 2.23 say** (25 December 2026): M18, M16 and M15 are in M2, and M17 if the owner chose it; the performance pass is finished, the later plans are up to date, and the owner approved M2 after one review of everything.

## 1. Outcome and scope

### 1.1 Goal

Build, save and reopen a force, with every model number in a visible table. At the end of M3 a planner can create a scenario, build a fictional platoon from a template, re-organise it by drag, place it on the map, edit capability tables, save, reopen and get byte-identical files, and do all of it in English or Greek, by mouse or by touch.

### 1.2 In scope

1. Scenario bundle v1 as a folder or a zip of canonical files; forward-only migrations with a frozen v0 fixture; counter-based ids.
2. Zod schemas for scenario, unit, entity, entity type, template and capability table, in `domain`.
3. Capability tables: one values CSV and one history CSV per table as the truth; import that accepts semicolons and decimal commas; the rule "validated needs a source"; the assumption hash, defined here.
4. Storage through the preload bridge: atomic save, a crash-safe autosave journal with recovery (IMP-19).
5. A Command-pattern document store with undo and redo, drag coalescing and byte-identical undo.
6. Flyweight entity types and compiled capability tables; SoA force tables that the unit layer reads now and the simulation reuses from M7.
7. Icon rendering with mil-sym-ts-web in a worker through OffscreenCanvas; a texture-array atlas keyed without text; lazy loading of the library.
8. The unit layer: one instanced MapLibre custom layer with labels, CPU hit testing, aggregation by echelon and zoom, drag by mouse and by long-press. The decision test against the GeoJSON path (PA-7).
9. ORBAT panel and editor with a virtualised tree and re-parenting by drag; templates.
10. Capability table editor with a virtualised grid, CSV import and export, and change history.
11. English and Greek with ICU messages, Greek accent folding and sort names, the export banner setting.
12. Database migration `0004_scenario`, the scenario, capability and template indexers, and search.
13. Fixtures F-platoon, F-company (aggregate), F-1000-typical and F-1000-dense, and the M3 benchmarks.
14. The drawings of M1, saved with the scenario (owner's card, 24 December 2026; shared decisions 2.16): `drawings.json` in bundle v1, with undo.
15. Positions typed and shown in the chosen coordinate system, which is named beside them (same date; shared decisions 2.16).

### 1.3 Out of scope

Tactical graphics, tasks, phases and courses of action (M4). Movement tables and routes (M5). Formations (M7): M3 places entities on a plain placeholder grid. Any simulation. Module parameter binding (M8). Real capability values. Per-entity overrides of type values. Networking of any kind.

### 1.4 What M3 receives and hands on

| From | Received |
|---|---|
| M0 | Monorepo, lint and boundary rules, `app://` shell, preload and `defineChannel`, the storage worker with `catalogue.db` and migration `0001`, settings, i18next with ICU, the performance overlay, diagnostics, the benchmark harness and budget file, the SHA-256 golden test, the touch test harness |
| M1 | The map shell and `shared/map-adapter`, MGRS helpers, the long-press gesture, the R-1000 render benchmark on both symbol paths, migration `0002` and library folders |
| M2 | `domain/det-math`, the layout descriptor generator (IMP-03), terrain workers, migration `0003` |

| To | Handed on |
|---|---|
| M4 | Bundle v1 and the migration chain (v2 adds graphics); the command store; the canonical writers; the symbology worker (multipoint graphics reuse it) |
| M5 | Capability tables as the home of movement tables; the compile step |
| M7 | `ForceTable`, `UnitTable` and `EntityTypeTable` in the layout descriptor format; the unit layer behind a frame-source port, ready for the three shared buffers |
| M8 | The assumption document and hash; decimal-to-integer conversion; stable ids |

### 1.5 Changes against the build plan, and why

| # | Build plan text | Change | Reason |
|---|---|---|---|
| 1 | "If the GeoJSON path fails, adopt the instanced layer (PA-7)" | The instanced custom layer is the production path. The GeoJSON path is still measured on the same fixture and the result is recorded in a decision record | Shared decision 3.4. The GeoJSON path cannot interpolate between ticks (PERF-REN-01), which M7 and M9 need. The test becomes a confirmation, not a choice |
| 2 | Capability rows have a "history" field | History is a second canonical CSV per table, written at save time | R5 D5, shared decision 3.6. A history field inside the row would break byte-identical undo, because history carries a wall-clock time |
| 3 | "CSV import and export" | Import also accepts a byte-order mark, CRLF, semicolons and decimal commas | R5 D11: Greek-locale spreadsheets write these |
| 4 | No database in the build plan | Migration `0004_scenario`, three indexers, Greek-aware search | Shared decision 3.6 and 3.9 item 3 |
| 5 | Storage "through the preload bridge" | Adds atomic save, an autosave snapshot and a command journal with recovery | IMP-19, shared decision 3.8 |
| 6 | "The assumption hash is defined here" | Defined as version 1 of an assumption document that covers every capability row and an empty module list. M8 extends the document and bumps its version | No modules exist before M8; versioning the document stops hashes of different definitions from ever comparing equal |
| 7 | Symbology worker listed as a permanent worker | Spawned on first symbol request, terminated after 60 s idle | Thread budget on 4 cores (shared decision 3.5, R2 section 0) |
| 8 | Positions not specified | Stored as WGS 84 in integer units of 10^-8 degree | SIM-EDT-04; leaves room under the 1 cm round trip M4 must meet |
| 9 | Not mentioned | Two small additions: a `common/` folder in `app` for pure code shared by main and renderer (the Greek fold), and text cells that begin with `=`, `+`, `-` or `@` are rejected at entry | The fold must be one function on both sides (R5 D6). Rejecting formula leads makes every canonical CSV spreadsheet-safe without altering bytes on export (STD-SEC-09) |

No build-plan item is dropped. No Rust kernel is added at M3: the kernel language table (R4 section 2) has no M3 entry, and the heaviest M3 loop handles 1,000 items in tens of microseconds, less than a WebAssembly boundary crossing would save.

## 2. Architecture

### 2.1 Packages and what each gains

| Package | Gains at M3 | Must not |
|---|---|---|
| `domain` | Canonical JSON and CSV writers; decimal and unit handling; scenario, force, template and capability schemas; bundle reader and writer; migrations; commands and their recipes; id allocation; compile step (Flyweight); aggregation rules; assumption hash; icon key | Import Immer, the DOM, Node, a database, `Intl` or locale functions. Zod is its only dependency |
| `symbology` | Icon and label rasterisers and the worker entry. The only package that imports mil-sym-ts-web | Be imported at run time by anything but its worker entry |
| `app` | Storage and journal in main; IPC channels; indexers and migration `0004`; the command store; ORBAT, capability and settings screens; the unit layer; Greek | Let the renderer name a path or see SQL |
| `tools` | Fixture generator; `scenario` and `captable` commands; M3 benchmarks | Open the catalogue |
| `terrain`, `sim` | Nothing | |
| `crates/` | Nothing | |

### 2.2 Processes and threads on a 4-core machine

| Thread | Role at M3 |
|---|---|
| Renderer main | React, MapLibre draw, the command store, compile, the unit layer's per-tick projection and instance fill |
| MapLibre worker | Unchanged |
| Symbology worker | On demand. Loads mil-sym-ts-web (about 10 MB unpacked), rasterises icons and labels, transfers `ImageBitmap`s |
| Terrain workers | Idle at M3 |
| Main process | Dialogs, file reads and writes, the handle table, the journal |
| Storage worker thread (in main) | The single database connection, the indexers, search |

With the symbology worker alive, four threads can be runnable for a short time (main, MapLibre worker, symbology, GPU process). The worker is busy only while the atlas fills, about half a second for a cold scenario [E].

### 2.3 Module map

```
packages/domain/src/
  canon/json.ts                 canonical JSON, compact and pretty (CPF-1)
  canon/csv.ts                  RFC 4180 writer and tolerant reader
  capability/units.ts           fixed unit list, dimensions, scales
  capability/decimal.ts         decimal text <-> scaled integer
  capability/schema.ts          CapSet, CapTable, CapRow (Zod)
  capability/csv-codec.ts       canonical values CSV and history CSV
  capability/csv-import.ts      delimiter sniff, decimal comma, line-numbered errors
  capability/history.ts         diff of two table states -> history lines; UTC text
  capability/assumption.ts      assumption document v1 and its hash
  scenario/schema.ts            ScenarioDoc and file schemas (Zod); imports UserText
  schemas/text.ts               (from M1, Addition A1) UserText: NFC, length cap, no spreadsheet formula lead
  scenario/ids.ts               counter allocation
  scenario/bundle.ts            doc <-> BundleFiles; manifest; content hash; summary
  scenario/migrations/index.ts  registry;  v0-to-v1.ts
  scenario/validate.ts          cross-reference checks -> ValidationIssue[]
  commands/schema.ts            ScenarioCommand union (Zod)
  commands/recipes.ts           one mutating recipe per command kind
  commands/apply.ts             applyCommand (clone + recipe), for tools and tests
  orbat/tree.ts                 ancestry, cycle check, subtree walk
  orbat/aggregate.ts            display level per unit, group building
  orbat/default-layout.ts       placeholder grid placement
  template/schema.ts  template/expand.ts
  symbol/sidc.ts  symbol/icon-key.ts
  compile/layout.ts             column descriptors in the IMP-03 format
  compile/force-table.ts  compile/unit-table.ts  compile/entity-type-table.ts
  hash/sha256.ts                (from M0) synchronous SHA-256
  testing/                      builders and fast-check arbitraries
packages/domain/fixtures/scenario/v0/platoon.scenario.json   frozen

packages/symbology/src/
  icon-renderer.ts              the only import of mil-sym-ts-web
  label-renderer.ts             OffscreenCanvas 2D text
  protocol.ts                   SymRequest, SymResponse
  worker.ts                     exported as @miltiadis/symbology/worker

packages/app/src/
  common/text-fold.ts           Greek-aware fold; imported by main and renderer
  ipc-contract/scenario.ts  capability.ts  template.ts  catalogue.ts
  main/storage/bundle-store.ts  folder and zip read, atomic save, handle table
  main/storage/zip.ts           guarded unzip and deterministic zip
  main/storage/journal.ts       autosave sessions
  main/storage/migrations/0004_scenario.sql
  main/storage/queries/scenario.ts  capability.ts  template.ts  search.ts
  main/storage/indexers/scenario-indexer.ts  cap-set-indexer.ts  template-indexer.ts
  main/storage/repos/scenario-catalogue.ts  capability-catalogue.ts
  main/ipc/scenario-handlers.ts  catalogue-handlers.ts
  workers/symbology.worker.ts   thin shell over @miltiadis/symbology/worker
  renderer/                     (FSD root)
    pages/plan/                 hosts the ORBAT editor and the map
    pages/capability-tables/
    widgets/order-of-battle-panel/   ui/  model/tree-rows.ts  model/tree-ui-store.ts
    widgets/map-canvas/unit-layer/   layer.ts  shaders.ts  instances.ts  project.ts
                                     frame-source.ts  hit-test.ts  drag.ts  lod.ts  atlas.ts
    features/manage-scenario/        new, open, save, save as, recover
    features/edit-order-of-battle/   add from template, rename, re-parent, delete
    features/place-unit/             drag from panel to map; "Move to grid" dialog
    features/edit-capability-table/  grid, import, export, history drawer
    features/declutter-symbols/
    features/edit-settings/          language, banner, symbol size, display name
    entities/scenario/               model/scenario-store.ts  model/selection-store.ts
    entities/unit/                   selectors, UnitRow parts, EchelonBadge
    entities/entity/                 selectors, EntityRow parts
    entities/capability-table/       selectors, StatusBadge
    shared/api/                      scenario-repository.ts  catalogue-client.ts
    shared/worker-client/symbology-client.ts
    shared/symbol-icons/             icon-cache.ts  SymbolThumb.tsx
    shared/i18n/locales/{en,el}/*.json
    shared/config/banner.ts  declutter.ts
packages/tools/src/
  fixtures/build-fixtures.ts
  cli/scenario.ts  cli/captable.ts
  bench/m3/*.bench.ts
```

Slice names follow the build plan and are destinations (STD-FSD-03): code may start in `pages/plan` and move down when a second consumer appears. Entities do not import each other (STD-FSD-05). `entities/unit` and `entities/entity` export pure selectors over the `ScenarioDoc` type from `domain` and small display parts; widgets and features combine those selectors with `useScenarioSelector` from `entities/scenario`. No `@x` import is needed.

### 2.4 Ports

| Port (defined in) | Adapters |
|---|---|
| `ScenarioRepository` (`domain`) | Preload bridge (`shared/api`); in-memory (tests); Node file system (`tools`) |
| `CapabilityCatalogue`, `ScenarioCatalogue`, `TemplateCatalogue` (`domain`, DB-46) | Preload bridge; SQL (`main/storage/repos`); in-memory |
| `Sha256` (`domain`) | Pure TypeScript (`domain/hash`); Node `crypto` (main, tools); Web Crypto for file hashing in the renderer |
| `UnitFrameSource` (`widgets/map-canvas/unit-layer`) | Document source (M3); synthetic bench source (M3); shared three-slot buffer (M7) |
| `IconRasteriser` (`symbology/protocol`) | Symbology worker; main-thread idle rasteriser (fallback) |
| `UnitSymbolPath` (`widgets/map-canvas`) | Instanced custom layer; GeoJSON source (benchmark and fallback only) |

### 2.5 Data flow

**Edit.** A user action builds a `ScenarioCommand` with every id it allocates written into it. `scenarioStore.dispatch` runs the command's recipe inside Immer's `produceWithPatches`, pushes `{command, inversePatches}` on the undo stack, bumps the revision, and queues a journal entry. Once per frame, if the revision changed, the compile step rebuilds the SoA tables. React rows re-render only where their selected slice changed; the unit layer reads the new tables on its next frame.

**Draw.** The unit layer asks its frame source for a `UnitFrame`, builds the display list for the current level of detail, projects positions on the CPU, fills a 32-byte instance record per display item, uploads the buffer once per tick, and draws two instanced calls per frame (icons, labels). Icons come from a texture array filled lazily from the symbology worker.

**Save.** `domain.writeBundle(doc)` produces canonical files. The renderer hashes them and sends them with a manifest through `scenario:save`. Main checks the hashes, writes each changed file to a temporary name, syncs and renames, writes the manifest last, clears the autosave session, and asks the storage worker to index the bundle in one transaction. The worker emits `catalogue:changed`.

**Open.** Main reads the folder or zip under size limits, checks file hashes against the manifest and returns the bytes. The renderer runs `domain.readBundle`: detect version, migrate, parse with Zod, cross-check, compile (PERF-IO-10).

**Crash.** At the next start main lists autosave sessions. The renderer loads the session snapshot, replays the journal through the same store code, and offers the result.

## 3. Data design

### 3.1 Canonical text

Two canonical forms, both UTF-8 without a byte-order mark, LF line ends, a final newline, integers only (SIM-LOG-03, SIM-LOG-10, STD-SCHEMA-03).

- **Compact form.** RFC 8785 rules restricted to safe integers: keys sorted by UTF-16 code units, no white space. Used for hashing inputs and journal lines.
- **Pretty form CPF-1.** Same key order. Nested values are indented by two spaces, with one exception that makes diffs clean: an array whose elements are all objects is written one element per line, each element in compact form. A changed unit or entity is then exactly one changed line.

```
{
  "entities": [
    {"hdg":0,"id":41,"name":"","pos":[3797001234,2372004567],"type":7,"unit":5},
    {"hdg":0,"id":42,"name":"","pos":null,"type":7,"unit":5}
  ],
  "kind": "scenario-entities",
  "schemaVersion": 1
}
```

Strings are normalised to NFC on entry and lone surrogates are rejected at the schema boundary. A non-integer number reaching the writer throws `InvariantError`. No digested file holds a time, a path, a host name or a locale-formatted number.

### 3.2 Bundle v1 layout

A bundle is a folder `<name>.scn/` or a zip `<name>.scnz` with the same entries.

| Path | Class | Content |
|---|---|---|
| `manifest.json` | manifest | Kind, version, uid, name, file list with sizes and SHA-256, content hash, assumption hash, capability set hash, summary |
| `scenario.json` | content | Name, description, `nextId`, pack reference, position origin, `fictional` flag |
| `forces/units.json` | content | Units, sorted by id; root order |
| `forces/entities.json` | content | Entities, sorted by id |
| `forces/entity-types.json` | content | Entity types, sorted by id |
| `drawings.json` | notes | The planner's map drawings, in list order, with an id counter of their own. Left out when there are none |
| `capability/set.json` | content | Table list: key, titles, columns with dimensions |
| `capability/<table_key>.csv` | content | Values, one line per value |
| `capability/<table_key>.history.csv` | history | Append-only change lines |
| `meta.json` | advisory | App version that saved, wall-clock save time. Not listed in the manifest and under no hash |

`contentHash` is SHA-256 over the compact canonical form of the list `[[path, sha256hex], ...]` for the content-class files, sorted by path. History files are listed in the manifest with their own SHA-256 (so a torn save is detected) but are outside the content hash, because they carry wall-clock times. The notes file is treated the same way for another reason: no computation reads it, so a measurement drawn on the map must not stop a run, or part a scenario from the runs, batches and tactics that name its content hash. A save that changes nothing rewrites only `meta.json`.

The zip is written with entries sorted by path, a fixed entry time (1 January 1980) and deflate. The zip's own bytes are not promised stable across app versions, because deflate output can differ between zlib builds (`03-performance.md` section 5). The entries inside are byte-stable, and all hashes are taken over them.

### 3.3 Schemas (Zod sketches)

Schemas live in `domain`'s schema sub-project, where `isolatedDeclarations` is off (R1 finding 4). Objects are strict. Every field that reaches a file has a `.describe()` text (STD-CMT-21), omitted here for space.

```ts
const Id        = z.number().int().min(1).max(0xffff_ffff);          // fits a Uint32Array
export const UnitId     = Id.brand<'UnitId'>();
export const EntityId   = Id.brand<'EntityId'>();
export const TypeId     = Id.brand<'TypeId'>();
const AsciiKey  = z.string().regex(/^[a-z0-9][a-z0-9_.-]{0,63}$/);   // DB-24: keys that order rows are ASCII
// UserText already exists: M1 (Addition A1) creates it in domain/src/schemas/text.ts with this definition
// for map sheet records; M3 imports it from there and does not redefine it.
import { UserText } from '../schemas/text';   // z.string().max(max).refine(isNfc).refine(noFormulaLead)
const Localised = z.strictObject({ en: UserText(120), el: UserText(120) });
const LatLonE8  = z.tuple([z.number().int().min(-9e9).max(9e9),       // UNITS: 10^-8 degree, WGS 84
                           z.number().int().min(-18e9).max(18e9)]);
const Sidc      = z.string().regex(/^\d{20}(\d{10})?$/);              // lengths confirmed in spike S1
const Side      = z.enum(['friendly', 'enemy', 'neutral']);
const Echelon   = z.enum(['team', 'squad', 'section', 'platoon', 'company', 'battalion']);

export const EntityType = z.strictObject({
  id: TypeId, key: AsciiKey, name: Localised, sidc: Sidc,
  category: z.enum(['person', 'vehicle', 'weapon']),
});
export const Entity = z.strictObject({
  id: EntityId, type: TypeId, unit: UnitId,
  name: UserText(60),                         // call sign; '' when unset
  pos: LatLonE8.nullable(),                   // null = in the ORBAT but not on the map
  hdg: z.number().int().min(0).max(65535),    // UNITS: binary angle, 65,536 per turn, 0 = grid north
});
export const Unit = z.strictObject({
  id: UnitId, parent: UnitId.nullable(),
  children: z.array(UnitId), entities: z.array(EntityId),   // order has meaning (display order)
  name: UserText(120), designation: UserText(30),
  echelon: Echelon, side: Side, sidc: Sidc,
  resolution: z.enum(['entities', 'aggregate']),
  aggregate: z.strictObject({                 // present only when resolution = 'aggregate' (DR-13)
    type: TypeId, pos: LatLonE8.nullable(), hdg: z.number().int().min(0).max(65535),
    personnel: z.number().int().min(0).max(5000), vehicles: z.number().int().min(0).max(500),
  }).nullable(),
  fromTemplate: z.strictObject({ uid: z.string(), contentHash: Hex64 }).nullable(),
});
export const ScenarioHeader = z.strictObject({
  kind: z.literal('scenario'), schemaVersion: z.literal(1),
  uid: Hex32, name: UserText(120), description: UserText(2000),
  nextId: Id,                                  // INVARIANT: greater than every id in the bundle but the drawings'
  pack: z.strictObject({ uid: z.string(), contentHash: Hex64 }).nullable(),
  originE8: LatLonE8,                          // compile origin; positions lie within 21 degrees of it
  fictional: z.boolean(),
});

// drawings.json: what M1's tools draw (features/measure, model/measurement.ts), in integers
const Paint = z.enum(['blue', 'red', 'green', 'orange', 'violet']);
const DrawingText = z.string().max(500).refine(isNfc);                    // JSON only, never a CSV cell: "+500 m" is allowed
const Line = z.array(LatLonE8).min(2).max(2000);
const LabelStyle = z.strictObject({ sizePx: z.number().int().min(10).max(48), bold: z.boolean(), italic: z.boolean(),
  outline: z.enum(['light', 'dark', 'none']), paint: Paint.nullable(), turnDeg: z.number().int().min(-360).max(360) });
const base = { id: Id, label: DrawingText, labelStyle: LabelStyle, paint: Paint.nullable() };   // paint null: the colour of its kind
const Bend = z.strictObject({ a: LatLonE8, b: LatLonE8, via: LatLonE8 });
// What was found along the roads of a pack (ADR-0058): kept, so that a line reopens with the same course and length.
const Ways = z.strictObject({ pack: z.strictObject({ uid: z.string(), contentHash: Hex64 }), reachMm: z.number().int().min(1).max(1_000_000),
  legs: z.array(z.strictObject({ a: LatLonE8, b: LatLonE8, isRoad: z.boolean(), points: z.array(LatLonE8).max(20_000) })).max(400_000) });
export const Drawing = z.discriminatedUnion('kind', [
  z.strictObject({ ...base, kind: z.literal('distance'), points: Line, branches: z.array(Line).max(200),
    shape: z.enum(['straight', 'curved', 'roads']), bends: z.array(Bend).max(400_000), ways: Ways.nullable() }),
  z.strictObject({ ...base, kind: z.literal('bearing'), points: z.array(LatLonE8).length(2) }),
  z.strictObject({ ...base, kind: z.literal('area'), points: z.array(LatLonE8).min(3).max(200) }),
  z.strictObject({ ...base, kind: z.literal('rings'), points: z.array(LatLonE8).length(1),
    rings: z.array(z.strictObject({ radiusMm: z.number().int().min(1).max(1_000_000_000), paint: Paint.nullable(),   // null: no fill
                                    label: DrawingText })).min(1).max(8) }),
  z.strictObject({ ...base, kind: z.literal('text'), points: z.array(LatLonE8).length(1) }),
]);
export const DrawingsFile = z.strictObject({
  kind: z.literal('scenario-drawings'), schemaVersion: z.literal(1),
  nextId: Id, drawings: z.array(Drawing).max(500),   // INVARIANT: nextId is greater than every id in this file
});
```

The kinds and limits of `Drawing` are taken from the code again at T00. M2 added to them (ADR-0074, M02-T80 to T84; the owner's card, 25 December 2026): thirteen more kinds, the look, the size on the ground, the marker, four more colours, the place of the label, groups and the planner's own types; the types in `features/measure/model/measurement.ts` are the ones to write as a schema. Drawings count their ids in their own file: the scenario's `nextId` is content, and would change its hash. `validate.ts` checks that counter as it does the other. Whatever M1's tools accept must be saved whole. M1 sets no limit on the length of a label, on the number of legs or on the points that legs add, so the limits above are far beyond real use; T25 has the tools stop at them, in words, so that nothing drawn is ever cut on saving. **A line along roads is saved with the ways that were found, the pack they came from and the reach they were looked up with.** Looked up again they could differ, because another pack has other roads and the reach follows the zoom of the first look; the planner would then read another length off a line that nobody touched. The drawn points stay the source. When the open pack is not the one of the ways, the readout says so and offers to look again; that is a command, so it can be undone. A shape, a bend and a label style are changed by `drawing/update`.

The drawings are the planner's notes: no computation reads them, and lengths, bearings and areas are worked out from the points and the saved course and never stored. A colour says nothing about a side.

`ScenarioDoc` in memory holds collections as records keyed by id plus explicit order arrays (`units.byId`, `units.roots`, each unit's `children` and `entities`), as SIM-EDT-01 advises, so that patch paths never depend on array positions of records.

Rules checked beyond shape, by `scenario/validate.ts`: parent and child lists agree; no cycles; every entity's unit and type exist; an aggregate unit has no entities; a unit with `resolution: 'entities'` has no `aggregate` block; `nextId` exceeds every id; every entity type has the rows a table with `rowKeySource: 'entity-type'` requires. The first six are hard errors (a command that would break one is refused). The last is a `ValidationIssue` shown in the Issues list, because a half-built scenario must still save.

**Ids.** Units, entities and entity types share one counter, `nextId`, so an id names one thing in the whole scenario. A command carries the ids it allocates; its recipe checks they are exactly `nextId .. nextId + k - 1` and advances the counter. Replaying a command script therefore reproduces ids (SIM-EDT-03). The scenario `uid` is the one identifier that does not come from the counter: it is 128 random bits generated in `app` at creation and passed into `domain`. It identifies the document across copies and takes no part in any simulation result. Tests inject a fixed value.

**Undo and the counter.** Undo restores bytes exactly, so it rolls `nextId` back and the next creation reuses the id of the undone item. This is safe because nothing outside the undo stack captures ids at M3, and from M8 runs pin the scenario content hash (SIM-EDT-03). ADR-0032 records it.

### 3.4 Capability tables

**`capability/set.json`**

```ts
export const CapColumn = z.strictObject({
  key: AsciiKey, title: Localised,
  dimension: z.enum(['length', 'time', 'speed', 'angle', 'ratio', 'count', 'mass', 'area', 'rate']),
  required: z.boolean(),
});
export const CapTableDef = z.strictObject({
  key: AsciiKey,                               // also the CSV file name
  title: Localised, columns: z.array(CapColumn).min(1).max(64),
  rowKeySource: z.enum(['entity-type', 'free']),
  labelsEl: z.record(z.string(), UserText(200)),   // optional Greek labels keyed "row_key|col_key"
});
export const CapSet = z.strictObject({
  kind: z.literal('capability-set'), schemaVersion: z.literal(1), csvVersion: z.literal(1),
  tables: z.array(CapTableDef).max(256),       // sorted by key
});
```

CSV files cannot carry `kind` and `schemaVersion`; `csvVersion` in `set.json` governs them. This is the one exception to STD-SCHEMA-01.

**Values file `<table_key>.csv`** (DB-28). Header and columns, in this order:

`row_key,col_key,parameter,value,unit,source,status,range_lo,range_hi,note`

Lines are sorted by `row_key` then `col_key` (ASCII, so byte order and UTF-16 order agree, DB-29). Comma-delimited, decimal point, RFC 4180 quoting only where a field needs it.

```ts
export const CapRow = z.strictObject({
  rowKey: AsciiKey, colKey: AsciiKey,
  parameter: UserText(200),                    // display label
  value: DecimalText,                          // canonical decimal text, e.g. "12.5"
  unit: UnitSymbol,                            // from the fixed list below
  source: UserText(300),
  status: z.enum(['placeholder', 'sourced', 'validated']),
  rangeLo: DecimalText.nullable(), rangeHi: DecimalText.nullable(),
  note: UserText(1000),
}).superRefine((r, ctx) => {
  if (r.status !== 'placeholder' && r.source.trim() === '')          // "validated needs a source"
    ctx.addIssue({ code: 'custom', path: ['source'], params: { code: 'source_required' } });
});
```

Table-level checks: the unit's dimension equals the column's dimension (`unit_dimension_mismatch`); `rangeLo <= rangeHi` when both are present; `(rowKey, colKey)` is unique. A value outside its range is a warning, not an error.

**Units.** A fixed list in `capability/units.ts`. Each unit has a dimension and a scale: the number of decimal places the scaled integer keeps. `valueScaled = value x 10^scale`, in that unit. Conversion to engine base units (millimetres, milliseconds, binary angles) happens at parameter binding in M8 (SIM-MOD-05); M3 fixes only the text-to-integer step (SIM-DET-09).

| Unit | Dimension | Scale | Unit | Dimension | Scale |
|---|---|---|---|---|---|
| `mm` | length | 0 | `m/s` | speed | 3 |
| `m` | length | 3 | `km/h` | speed | 3 |
| `km` | length | 6 | `deg` | angle | 3 |
| `s` | time | 3 | `mil` | angle | 1 |
| `min` | time | 3 | `1` | ratio | 6 |
| `h` | time | 3 | `%` | ratio | 4 |
| `count` | count | 0 | `kg` | mass | 3 |
| `m2` | area | 3 | `1/s`, `1/min` | rate | 6 |

The list is a software artefact; adding a unit is a schema change with an ADR. A value with more significant decimals than its unit's scale is rejected (`decimal_too_precise`), never rounded.

**History file `<table_key>.history.csv`**. Append-only. Columns:

`seq,row_key,col_key,field,old,new,source,author,reason,changed_at,prev_hash`

`field` is one of `create, value, unit, source, status, range, note, delete`. `changed_at` is UTC text `YYYY-MM-DDTHH:MM:SSZ`, produced from an integer millisecond time by integer arithmetic in `domain` (no `Date`); the time itself is supplied by main. `prev_hash` is the 64-hex-digit entry hash of the previous line of the same file, empty on the first line. `entry_hash = SHA-256(utf8(table_key) || 0x0A || line bytes without the line end)`. The chain makes truncation or editing visible (DB-28, optional there, adopted here because it costs one hash per change).

History lines are produced at save time by `diffCapTables(baseline, current)`, where the baseline is the table state at the last load or save. They are not part of the undoable document, which is why undo stays byte-exact. A status change takes its `source` from the row; the schema has already ensured it is present. `author` comes from the setting `user.displayName` and `reason` from the optional change note in the editor.

**Import** (`csv-import.ts`). Accepts an optional byte-order mark, CRLF or LF, and either delimiter. The delimiter is the one that splits the header line into the ten expected names. Numeric fields may use a decimal comma or a decimal point, with at most one separator; a value with both (`1.234,5`) is rejected as `decimal_ambiguous`, because thousands separators cannot be told from decimals. Every rejected line is reported with its line number and a code. Import is all or nothing: the user sees added, changed and removed counts and the error list, and one `captable/replace-table` command is dispatched only if the list is empty.

**Formula leads.** `noFormulaLead` rejects any text field whose first character is `=`, `+`, `-`, `@`, tab or carriage return. Numeric fields match the decimal grammar and cannot hold a formula. Every canonical CSV is therefore safe to open in a spreadsheet without the prefixing STD-SEC-09 describes, and "export" can stay a byte copy of the truth (DB-28).

### 3.5 The assumption hash, version 1

```ts
/** Canonical document whose SHA-256 is the assumption hash. */
interface AssumptionDocV1 {
  assumptionSchema: 1;
  bindings: [tableKey: string, rowKey: string, colKey: string,
             unit: string, scale: number, valueScaled: number, status: string][];  // sorted by the three keys
  engine: Record<string, never>;   // filled from M8: tick length, visibility schedule
  modules: [];                     // filled from M8: id, version, content hash per slot
}
```

`assumptionHash = SHA-256(utf8(canonCompact(doc)))`, computed in `domain` from the loaded document, never from a query (DB-29, shared decision 3.6). `source`, `note`, `parameter` and ranges are outside the hash: they do not change what an engine would bind. `status` is inside, following SIM-MOD-05, so a run on placeholders can never share a hash with a run on validated values. `capSetHash` is SHA-256 over the compact form of `[[tableKey, tableHashHex], ...]`, where `tableHash` is SHA-256 of the values CSV bytes.

### 3.6 Templates

A template is a library file `<name>.template.json`, kind `template`, version 1: a uid, localised name, template kind (`unit` or `entity` at M3), echelon, side, SIDC, a `fictional` flag, the entity types it needs (matched to the scenario by `key`), a nested tree of unit nodes with entity-type counts, and default capability rows, all with status `placeholder`. `expandTemplate(template, doc, parentId)` is a pure function that returns one `force/add-subtree` command with every id allocated. Built-in templates ship inside the archive under the `builtin` library root; the user saves others into a library folder. A scenario keeps no link to a template beyond the `fromTemplate` provenance field, so a bundle is always self-contained.

### 3.7 Commands

`ScenarioCommand` is a discriminated union on `kind`, each variant a strict Zod object (STD-PAT-02, STD-TS-06).

| Kind | Payload (ids are explicit) |
|---|---|
| `scenario/update` | name, description, pack reference |
| `force/add-subtree` | units, entities, entity types, capability rows, parent, index |
| `unit/update` | id, changed fields |
| `unit/reparent` | id, new parent or null, index |
| `unit/delete-subtree` | id |
| `unit/place-aggregate` | id, position, heading |
| `entity/add`, `entity/update`, `entity/delete` | as named |
| `entity/reassign` | entity ids, unit id, index |
| `entity/place` | list of `[id, latE8, lonE8]`, or null to unplace |
| `entity-type/add`, `/update`, `/delete` | delete only when unused |
| `captable/add-table`, `/delete-table` | table definition |
| `captable/upsert-rows`, `/delete-rows` | table key, rows |
| `captable/replace-table` | table key, all rows (import) |
| `drawing/add`, `/update`, `/delete` | the drawing; id and changed fields; id |

A command stores results, not intentions that need arithmetic: a drag that moves 34 entities stores 34 integer positions. Float work (screen to map, the placement grid) happens in the feature that builds the command, so replaying a script needs no floating point and gives the same bytes on every runtime.

### 3.8 Autosave session and journal

One folder per open document under `<userData>/autosave/<sessionId>/`:

- `session.json`: scenario uid, original locator, original content hash, app version.
- `snapshot/`: a complete canonical bundle, written at open, then after every 100 journal entries or 60 s with unsaved changes, whichever comes first.
- `journal.jsonl`: entries since the snapshot. One line each: `{"c":<CRC-32 of e in compact form>,"e":{"seq":n,"op":"do"|"undo"|"redo","cmd":{...},"gesture":"..."}}`.

The journal is flushed (`fdatasync`) at most one second after an entry is queued. Replay stops at the first line that fails to parse or fails its CRC, and reports how many entries were dropped; a torn last line is expected after a crash. After a successful save the session takes a fresh snapshot and an empty journal. A clean close removes the folder. Recovery never depends on the original file being unchanged: the snapshot is its own base.

### 3.9 Compiled tables (Flyweight, SoA)

Column sets are declared once in `compile/layout.ts` in the layout descriptor format of IMP-03 and PERF-MEM-01. At M3 the columns are backed by ordinary `ArrayBuffer`s; at M7 the same descriptor places them in the shared WebAssembly memory, with no change to readers.

```
ForceTable       (one row per entity, ascending stable id)        19 bytes per entity
  entityId   u32    stable id
  typeIndex  u16    row in EntityTypeTable            <- the flyweight reference
  unitIndex  u16    row in UnitTable (parent unit)
  placed     u8     0 or 1
  dLatE8     i32    UNITS: 10^-8 degree offset from originE8 (range +-21.47 degrees)
  dLonE8     i32
  hdg        u16    binary angle

UnitTable        (one row per unit, ascending stable id)
  unitId u32, parentIndex i32 (-1 = root), depth u8, echelonRank u8, side u8,
  aggregate u8, iconKeyId u16, labelId u32, dLatE8 i32, dLonE8 i32, hdg u16,
  firstEntity u32, entityCount u32      (entities are grouped by unit in a side index)

EntityTypeTable  (one row per entity type, ascending stable id)   intrinsic, shared state
  typeId u32, iconKeyId u16[3] (one per side), category u8,
  one column per compiled capability value, e.g. eyeHeightMm i32, maxSpeedMmPerS i32
```

An entity row holds `typeIndex` and nothing else about its type (PERF-FLY-01). The compiled capability columns at M3 are a small placeholder set that proves the join from `entity.base` rows to typed columns; M5 and M8 add columns through the same `CompiledColumnSpec` list. Positions are offsets from the scenario origin so they fit `Int32Array`; absolute 10^-8 degree values do not (90 x 10^8 exceeds 2^31) [A]. A position more than 21 degrees from the origin is a `DataError`.

### 3.10 Database: migration `0004_scenario`

The DDL is R5's `0004_scenario.sql` as executed in its probe, unchanged in structure. Adaptations are limited to definitions this plan supplies: `set_hash`, `table_hash` and `entry_hash` as defined in 3.4 and 3.5; `cap_change.changed_at_ms` parsed from the history file's UTC text; `cap_table.title_en` and `title_el` from `set.json`. Columns for scenario v2 to v5 exist from the start and are filled by later indexer versions (DB-41).

```sql
-- 0004_scenario (M3). Later scenario versions fill more columns.
CREATE TABLE scenario (                   -- [I] source of truth: the scenario bundle
  item_pk          INTEGER PRIMARY KEY REFERENCES item(item_pk) ON DELETE CASCADE,
  pack_uid         TEXT,
  pack_hash        BLOB CHECK (pack_hash IS NULL OR length(pack_hash) = 32),
  cap_set_hash     BLOB CHECK (cap_set_hash IS NULL OR length(cap_set_hash) = 32),
  n_units          INTEGER NOT NULL DEFAULT 0,
  n_entities       INTEGER NOT NULL DEFAULT 0,
  n_placeholder    INTEGER NOT NULL DEFAULT 0,   -- must equal the count in the files
  n_coas           INTEGER NOT NULL DEFAULT 0,   -- v2 (M4)
  n_graphics       INTEGER NOT NULL DEFAULT 0,   -- v2
  n_routes         INTEGER NOT NULL DEFAULT 0,   -- v3 (M5)
  workflow_step    TEXT,                         -- v4 (M6)
  n_stale_products INTEGER NOT NULL DEFAULT 0,   -- v4
  opfor_mode       TEXT CHECK (opfor_mode IS NULL OR opfor_mode IN ('none','scripted','red_cell'))  -- v5 (M11)
) STRICT;
CREATE INDEX scenario_pack ON scenario(pack_uid);

CREATE TABLE scenario_coa (               -- [I] scenario v2 (M4); empty at M3
  item_pk  INTEGER NOT NULL REFERENCES scenario(item_pk) ON DELETE CASCADE,
  coa_uid  TEXT    NOT NULL,
  side     TEXT    NOT NULL CHECK (side IN ('friendly','enemy')),
  role     TEXT CHECK (role IS NULL OR role IN ('most_likely','most_dangerous')),
  ordinal  INTEGER NOT NULL,
  name     TEXT    NOT NULL,
  n_phases INTEGER NOT NULL DEFAULT 0,
  n_tasks  INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (item_pk, coa_uid)
) STRICT, WITHOUT ROWID;

CREATE TABLE cap_set (                    -- [I] one row per distinct set content
  cap_set_pk    INTEGER PRIMARY KEY,
  set_hash      BLOB NOT NULL UNIQUE CHECK (length(set_hash) = 32),
  n_tables      INTEGER NOT NULL,
  n_rows        INTEGER NOT NULL,
  n_placeholder INTEGER NOT NULL,
  n_sourced     INTEGER NOT NULL,
  n_validated   INTEGER NOT NULL,
  first_seen_ms INTEGER NOT NULL
) STRICT;

CREATE TABLE cap_set_item (               -- [I] a set kept as its own library item (kind 'cap_set')
  item_pk    INTEGER PRIMARY KEY REFERENCES item(item_pk) ON DELETE CASCADE,
  cap_set_pk INTEGER NOT NULL REFERENCES cap_set(cap_set_pk)
) STRICT;
CREATE INDEX cap_set_item_set ON cap_set_item(cap_set_pk);

CREATE TABLE cap_table (                  -- [I] one row per distinct table content
  cap_table_pk  INTEGER PRIMARY KEY,
  table_hash    BLOB NOT NULL UNIQUE CHECK (length(table_hash) = 32),   -- SHA-256 of the canonical CSV bytes
  table_key     TEXT NOT NULL,
  title_en      TEXT NOT NULL,
  title_el      TEXT NOT NULL DEFAULT '',
  n_rows        INTEGER NOT NULL,
  n_placeholder INTEGER NOT NULL,
  history_head  BLOB CHECK (history_head IS NULL OR length(history_head) = 32)
) STRICT;
CREATE INDEX cap_table_key ON cap_table(table_key);

CREATE TABLE cap_set_member (             -- [I] which table versions make up a set
  cap_set_pk   INTEGER NOT NULL REFERENCES cap_set(cap_set_pk) ON DELETE CASCADE,
  table_key    TEXT    NOT NULL,
  cap_table_pk INTEGER NOT NULL REFERENCES cap_table(cap_table_pk),
  PRIMARY KEY (cap_set_pk, table_key)
) STRICT, WITHOUT ROWID;
CREATE INDEX cap_set_member_table ON cap_set_member(cap_table_pk);

CREATE TABLE cap_row (                    -- [I] one value: the CSV line (table, row, column)
  cap_table_pk INTEGER NOT NULL REFERENCES cap_table(cap_table_pk) ON DELETE CASCADE,
  row_key      TEXT    NOT NULL,
  col_key      TEXT    NOT NULL,
  parameter    TEXT    NOT NULL,
  value_text   TEXT    NOT NULL,          -- decimal text exactly as in the file
  value_scaled INTEGER NOT NULL,          -- value x 10^scale in `unit`
  scale        INTEGER NOT NULL CHECK (scale BETWEEN 0 AND 9),
  unit         TEXT    NOT NULL,
  source       TEXT    NOT NULL DEFAULT '',
  status       TEXT    NOT NULL CHECK (status IN ('placeholder','sourced','validated')),
  range_lo_scaled INTEGER,
  range_hi_scaled INTEGER,
  note         TEXT    NOT NULL DEFAULT '',
  PRIMARY KEY (cap_table_pk, row_key, col_key),
  CHECK (status = 'placeholder' OR length(trim(source)) > 0),            -- "validated needs a source"
  CHECK (range_lo_scaled IS NULL OR range_hi_scaled IS NULL OR range_lo_scaled <= range_hi_scaled)
) STRICT, WITHOUT ROWID;
CREATE INDEX cap_row_placeholder ON cap_row(row_key, col_key, cap_table_pk) WHERE status = 'placeholder';

CREATE TABLE cap_change (                 -- [I] audit trail; source of truth: the table's history CSV
  entry_hash    BLOB PRIMARY KEY CHECK (length(entry_hash) = 32),
  prev_hash     BLOB CHECK (prev_hash IS NULL OR length(prev_hash) = 32),
  table_key     TEXT    NOT NULL,
  row_key       TEXT    NOT NULL,
  col_key       TEXT    NOT NULL,
  seq           INTEGER NOT NULL,
  field         TEXT    NOT NULL CHECK (field IN ('create','value','unit','source','status','range','note','delete')),
  old_text      TEXT,
  new_text      TEXT,
  source        TEXT    NOT NULL DEFAULT '',
  author        TEXT    NOT NULL DEFAULT '',
  reason        TEXT    NOT NULL DEFAULT '',
  changed_at_ms INTEGER NOT NULL,
  CHECK (field <> 'status' OR new_text = 'placeholder' OR length(trim(source)) > 0)
) STRICT, WITHOUT ROWID;
CREATE INDEX cap_change_param ON cap_change(table_key, row_key, col_key, changed_at_ms);

CREATE TABLE template (                   -- [I] one row per item of kind 'template'
  item_pk    INTEGER PRIMARY KEY REFERENCES item(item_pk) ON DELETE CASCADE,
  kind       TEXT NOT NULL CHECK (kind IN ('unit','entity','formation','battle_drill','enemy_coa','order','product')),
  echelon    TEXT,
  side       TEXT CHECK (side IS NULL OR side IN ('friendly','enemy','neutral')),
  sidc       TEXT,
  name_en    TEXT NOT NULL DEFAULT '',
  name_el    TEXT NOT NULL DEFAULT '',
  n_children INTEGER NOT NULL DEFAULT 0,
  fictional  INTEGER NOT NULL DEFAULT 1 CHECK (fictional IN (0,1))
) STRICT;
CREATE INDEX template_kind ON template(kind, echelon);
```

**Indexers** (DB-19). All three read documents through the `domain` loader, so a v0 bundle on disk is indexed in its current shape without being rewritten.

- *Scenario indexer v1.* Reads `manifest.json` only (DB-03: every row comes from a small file). Writes `item` (name, `sort_name`, uid, content hash, on-disk schema version, container, extent from `summary.extentE7`) and `scenario` (counts, pack, capability set hash) in one `BEGIN IMMEDIATE` transaction, replacing dependent rows (DB-18). Inserts the folded name and description into `search_fts`.
- *Capability indexer.* For each table in the manifest: if `table_hash` is already in `cap_table`, nothing is parsed; otherwise the CSV is parsed and its rows inserted. History lines are inserted with `INSERT OR IGNORE` on `entry_hash`, so three hundred copies of one table cost one copy of its rows (DB-28). If the placeholder count it computes differs from `manifest.summary.nPlaceholder`, it writes an `index_problem` row with code `summary_mismatch` and keeps its own count.
- *Template indexer.* One `item` and one `template` row per template file; names in both languages folded into the search index.

**Versioning.** Catalogue schema: `PRAGMA user_version = 4`. Scenario indexer version 1 in `index_state`. Document version 1 inside each file, copied to `item.schema_version`. A bundle from a newer app is listed with status `newer_schema` and is not opened (DB-41).

### 3.11 File versioning and migration

`migrations/index.ts` holds one explicit list (STD-PAT-07): `[{ from: 0, to: 1, migrate: migrateV0ToV1 }]`. A migration is a pure function from `RawBundle` (a map from path to bytes) to `RawBundle`. It reads no clock and allocates ids only from the document's counter (SIM-EDT-05). Loading detects the version, runs the chain, then parses with the current schema. Saving always writes the current version; before the first save of a migrated document, the original is copied beside it as `<name>.backup-v<old>` (STD-SCHEMA-02).

**The v0 fixture.** No v0 was ever released, so v0 is defined as the build plan's original wording made concrete: a single `scenario.json` with units nested as arrays, capability rows inline, and a `history` array inside each row. It is frozen at `domain/fixtures/scenario/v0/platoon.scenario.json` and never regenerated. `migrateV0ToV1` flattens the unit tree in depth-first order (allocating ids in that order), moves row history into history CSV lines, and splits the file into the v1 layout. The expected v1 bundle is a committed golden.

### 3.12 Manifest and summary

```ts
export const BundleManifest = z.strictObject({
  kind: z.literal('scenario-manifest'), schemaVersion: z.literal(1),
  uid: Hex32, name: UserText(120),
  files: z.array(z.strictObject({
    path: BundlePath,                           // ASCII, forward slashes, no '..', at most 120 characters
    class: z.enum(['content', 'history', 'notes']),
    bytes: z.number().int().min(0).max(64 * 1024 * 1024),
    sha256: Hex64,
  })).max(600),                                 // sorted by path; 6 fixed files + drawings.json + 2 x 256 tables = 519 at most
  contentHash: Hex64, assumptionHash: Hex64, capSetHash: Hex64,
  summary: z.strictObject({
    description: UserText(2000),
    nUnits: Count, nEntities: Count, nEntityTypes: Count, nTables: Count,
    nRows: Count, nPlaceholder: Count, nSourced: Count, nValidated: Count,
    extentE7: z.tuple([Int, Int, Int, Int]).nullable(),   // south, west, north, east; null when nothing is placed
    pack: z.strictObject({ uid: z.string(), contentHash: Hex64 }).nullable(),
    fictional: z.boolean(),
  }),
});
```

The manifest is written in CPF-1 and holds no time, so it is byte-stable like the content files. `summarise(doc)` in `domain` derives the summary; the extent converts 10^-8 degree positions to 10^-7 with floor division for south and west and ceiling division for north and east (rounded outward, as the `item` extent columns require). `readBundle` recomputes the summary and reports a difference as the issue `summary_stale`; the file contents win.

### 3.13 Settings added to the M0 registry

| Key | Schema | Default |
|---|---|---|
| `user.displayName` | text, at most 60 characters | empty (history lines then carry an empty author) |
| `export.banner` | `{ text: UserText(80), placement: 'top' \| 'top-and-bottom' }` | empty text, `top-and-bottom` |
| `map.symbolSizePx` | 32, 40 or 48 (CSS pixels) | 40 |
| `map.declutter` | `{ mode: 'auto' \| 'fixed', level: DisplayLevel, labels: 'auto' \| 'on' \| 'off' }` | `auto`, `entity`, `auto` |

`shared/config/banner.ts` exports the pure function `resolveBanner(setting, facts, locale)`, which later products call (print at M6, report and clip at M12, charts at M13). Empty text resolves to the built-in message `banner.default`. When the scenario is flagged fictional or holds any placeholder value, the fixed line `banner.placeholder` is added and cannot be switched off. M3 shows the resolved banner in the settings preview and the status bar only; no M3 export is a rendered product.

### 3.14 Fixtures

All fixtures are fictional and are generated by `tools/fixtures/build-fixtures.ts` from the builders in `domain/testing` with the seeded integer generator from M0 (STD-TEST-12). The generated bundles are committed under `packages/tools/fixtures/scenarios/`, and a test asserts that regeneration gives the same bytes.

| Fixture | Content [A] | Used for |
|---|---|---|
| F-platoon | 50 entities. A friendly platoon of 34 in 12 units (headquarters 4, three squads of 9 in two teams, one support team of 3) and an opposing element of 16 in 3 units | Editor tests, the demo, goldens |
| F-company | F-platoon plus one aggregate-resolution company on each side (DR-13) | The rule "the aggregate-company fixture must load and render in every milestone" |
| F-1000-typical | 1,000 entities, 500 per side: 14 platoons of 34 plus three 8-strong headquarters groups per side (14 x 34 + 3 x 8 = 500); 348 units; 20 entity types; spread over 20 x 20 km in company clusters | Render gate, compile, open and save budgets |
| F-1000-dense | The same force inside a 2 x 2 km square | Worst case for overdraw and hit testing now, for visibility at M8 |

## 4. Algorithms and kernels

Everything in this section is TypeScript. Nothing at M3 is a Rust kernel (section 1.5), so there are no parity pairs; where a second implementation exists it is named as the cross-check. Code in `domain` is integer-only and uses no locale function. Display code in `app` may use floating point because its results never reach a file or a recorded result.

### 4.1 Canonical writers (`domain/canon/json.ts`)

| | |
|---|---|
| Input | `CanonValue`: null, boolean, safe integer, string, array, plain object |
| Output | A string; `TextEncoder` turns it into bytes at the edge |
| Key order | `Object.keys(o).sort()` with no comparator, which the language defines as UTF-16 code unit order. `localeCompare` is banned by lint in `domain` |
| Escapes | RFC 8785: `\"`, `\\`, `\b \f \n \r \t`, other controls as `\u00xx` in lower case; all else literal |
| Complexity | O(n + sum of k log k over objects with k keys). Chunks are pushed to one array and joined once |
| Cross-check | For the compact form: equals `JSON.stringify` of a key-sorted clone, over fast-check values |

DETERMINISM: key order, escapes and integer text are fixed by this module alone; no caller formats a number.

### 4.2 Decimal text to scaled integer (`domain/capability/decimal.ts`)

Grammar: `-?(0|[1-9][0-9]*)(\.[0-9]+)?`. `parseDecimal(text, scale)` splits at the point, rejects a fraction longer than `scale` (`decimal_too_precise`), pads the fraction with zeros to `scale` digits, rejects more than 15 significant digits (`decimal_out_of_range`; 10^15 is below 2^53 [A]), and accumulates `acc = acc * 10 + digit`, which is exact in that range. It never calls `parseFloat` or `Number()`. `formatDecimal(scaled, scale)` is the inverse and writes no trailing zeros, no bare point and no negative zero. `DecimalText` in the schema requires `text === formatDecimal(parseDecimal(text))`.

| Input, scale | Result |
|---|---|
| `"12.5"`, 3 | 12500 |
| `"0.001"`, 3 | 1 |
| `"0.0001"`, 3 | `decimal_too_precise` |
| `"999999999999999"`, 0 | 999999999999999 |
| `"1000000000000000"`, 0 | `decimal_out_of_range` |
| `"1e3"`, `"+5"`, `".5"`, `"5."`, `"05"` | `decimal_syntax` |
| `"12.50"`, `"-0"` | parse to 12500 and 0, but fail `DecimalText` (not canonical); import rewrites them to `"12.5"` and `"0"` |
| import only: `"12,5"` | `"12.5"` |
| import only: `"1.234,5"`, `"1,234.5"` | `decimal_ambiguous` |

Import treats a single comma as a decimal separator, so `"1,234"` becomes `1.234`, never 1234. The import preview shows every changed value so that the user sees it.

### 4.3 CSV reader and writer (`domain/canon/csv.ts`)

The reader is a four-state machine (field start, unquoted, quoted, quote seen inside quoted) over code units, O(n), exposed as `createCsvParser(delimiter)` with `push(chunk)` and `end()`, so `app` can feed 64 KB chunks and yield to the event loop between them (PERF-MEM-10, the `yieldToMain` helper, 5 ms slices). The writer quotes a field only if it holds a comma, a quote, CR or LF, and doubles quotes. Round trip: `read(write(rows))` equals `rows` for all fast-check rows that pass the schema.

### 4.4 Command apply, undo, redo and coalescing

```
dispatch(cmd, gesture?):
  draft-run recipes[cmd.kind] inside produceWithPatches(doc)        // Immer lives in app, recipes in domain
  a recipe throws CommandRefused(code) on a hard-rule breach        -> Result.err, nothing changes
  if gesture is set, equals top.gesture, recipe is 'absolute' and touches the same ids as top:
       top.command = cmd                                            // top keeps its first inverse patches (SIM-EDT-02)
  else push { command: cmd, inverse: inversePatches, gesture }
  clear the redo stack; revision += 1; queue journal entry 'do'
undo():  doc = applyPatches(doc, top.inverse); move entry to redo; revision += 1; journal 'undo'
redo():  re-run the entry's command recipe; move entry back; revision += 1; journal 'redo'
```

- Recipes are plain mutating functions over `Mutable<ScenarioDoc>`; `domain` does not import Immer. `domain/commands/apply.ts` runs the same recipe on a hand-written deep clone for tools and tests, and a property test proves both routes give equal bytes.
- A recipe is flagged `absolute` when it sets values and never derives them from the current ones (`entity/place`, `unit/place-aggregate`, `unit/update`, `entity/update`, `captable/upsert-rows`). Only those coalesce. Coalescing serves typing bursts in one field (gesture = one focus session) and keyboard nudges within 500 ms. A pointer drag does not need it: the drag shows a transient preview inside the unit layer and dispatches one command on release.
- UI-built commands are typed and are not parsed again; commands from a journal or a script are parsed with Zod first (PERF-IO-09).
- The undo stack holds at most 500 entries or 32 MB of estimated patch size, oldest dropped first.
- INVARIANT: undo is byte-identical because every changed path, including `nextId` and the order arrays, is restored by the inverse patches, and the writer is a pure function of the document's value. Key insertion order in records cannot leak: files are written from id-sorted lists and sorted keys.
- Complexity: one command costs O(touched nodes) through structural sharing, not O(document).

### 4.5 Compile (`domain/compile/*`)

Input: `ScenarioDoc`. Output: `CompiledForce { force, units, types, iconKeys: string[], labels: string[], dfsOrder: Uint32Array, issues }`, written into buffers reused between runs when capacities allow. Steps: sort ids ascending (explicit sort, DETERMINISM: row order is by stable id and never by insertion order, which the M8 renumbering test relies on); assign type and unit indexes; intern icon keys and label texts; join each `CompiledColumnSpec { table, col, unit, column }` to its row by `(typeKey, col)` and write `valueScaled`. At M3 a spec accepts only its own unit (`m` for a millimetre column, `m/s` for a millimetre-per-second column), so no conversion arithmetic exists before M8; another unit of the same dimension is reported as `unit_not_bound_yet`, a missing row as `row_missing` with the sentinel 0x7fffffff in the column. Complexity O(E + U + T x C + sort). The whole compile is redone on any revision change, at most once per frame (Dirty flag); section 5 shows why no incremental path is needed.

### 4.6 Display list and level of detail (`domain/orbat/aggregate.ts`)

Ranks: entity -1, team 0, squad 1, section 2, platoon 3, company 4, battalion 5. The display level L comes from the map scale at the view centre in `auto` mode, or from the setting in `fixed` mode.

| Scale (denominator) | Metres per CSS pixel [A: denominator x 0.0254 / 96] | Level L shown |
|---|---|---|
| up to 5,000 | up to 1.32 | entity (-1) |
| up to 15,000 | up to 3.97 | team (0) |
| up to 30,000 | up to 7.94 | squad (1) |
| up to 120,000 | up to 31.75 | platoon (3) |
| beyond | | company (4) |

The 15,000 and 30,000 steps are the ones in the approved Order of battle mock-up; 5,000 and 120,000 are this plan's defaults in `shared/config/declutter.ts`. At latitude 38 degrees these fall at MapLibre zoom 15.5, 13.9, 12.9 and 10.9 [A: 78,271.5 x cos 38 / 2^z metres per pixel].

```
for u in dfsOrder:                                   // parents before children
  collapsedBy[u] = collapsedBy[parent(u)] >= 0 ? collapsedBy[parent(u)]
                 : (aggregate[u] or rank[u] <= L)   ? u : -1
for e in entities (placed only):
  c = collapsedBy[unitIndex[e]]
  if c < 0: emit entity item
  else:     sumLat[c] += dLatE8[e]; sumLon[c] += dLonE8[e]; n[c] += 1
for each u with collapsedBy[u] == u:
  aggregate[u] ? emit at the unit's own position : n[u] > 0 ? emit at floorDiv(sum, n) : skip
```

O(U + E), integer only (sums stay far below 2^53). Output is a preallocated SoA `DisplayList` of capacity E + U: `kind u8`, `refIndex u32`, `iconKeyId u16`, `labelId u32`, `dLatE8 i32`, `dLonE8 i32`, `hdg u16`, `side u8`, `flags u8`. Hysteresis: a boundary is crossed upward at threshold x 1.1 and downward at threshold / 1.1, and the old and new lists cross-fade for 150 ms (none under `prefers-reduced-motion`) (PERF-REN-03).

### 4.7 Projection and instance fill (`unit-layer/project.ts`, `instances.ts`)

Run once per published frame (a document revision at M3, a tick from M7), not once per drawn frame. For each display item, in float64: `x = lon / 360 + 0.5`, `y = 0.5 - ln(tan(pi/4 + lat/2)) / (2 pi)`, then subtract the Mercator origin of `originE8` and store float32 offsets. Within 20 km of the origin a float32 offset resolves to about 2 mm [A: 5.0e-4 world units x 2^-23 x 40,075 km]. M3 stores WGS 84, so the direct formula is enough; the 64 x 64 control grid of PERF-REN-02 arrives at M7 with millimetre UTM positions. Per drawn frame the layer composes `u_matrix = mainMatrix x translate(origin)` in float64 and sets `u_alpha` (always 1 at M3).

Instance record, 32 bytes, little-endian (UNITS):

| Offset | Field | Type | Meaning |
|---|---|---|---|
| 0 | `prevX`, `prevY` | 2 x f32 | Mercator offset at the previous tick (equals current at M3) |
| 8 | `currX`, `currY` | 2 x f32 | Mercator offset at the current tick |
| 16 | `hdgPrev`, `hdgCurr` | 2 x u16 | Binary angles; carried for the M7 direction indicator, not drawn at M3 (symbols stay upright) |
| 20 | `iconLayer` | u16 | Layer of the icon texture array; 0 is the placeholder icon |
| 22 | `labelSlot` | u16 | Slot in the label atlas; 0xffff = no label |
| 24 | `flags` | u8 | bit 0 teleport, 1 selected, 2 hovered, 3 collapsed unit, 4 drag ghost, 5 label visible |
| 25 | `alpha` | u8 | Cross-fade weight |
| 26 | `sizePx` | u8 | Drawn size in physical pixels |
| 27 | `side` | u8 | 0 friendly, 1 enemy, 2 neutral (selection ring colour) |
| 28 | `anchorX`, `anchorY` | 2 x i8 | Symbol anchor inside its 128-pixel layer, relative to the centre |
| 30 | reserved | u16 | Zero |

### 4.8 Hit testing (`unit-layer/hit-test.ts`)

Screen positions of display items are computed lazily on the first pointer event after a camera or frame change, with the same matrix as the draw. A linear scan runs from the topmost item (last drawn) down; an item is hit when the pointer lies inside its icon box grown to at least 24 pixels for a mouse and 44 pixels for touch (PERF-REN-07, PERF-SPA-06). O(n); no index, no colour picking. Draw order is entities, then collapsed units, then the selection, so a selected item is always on top.

### 4.9 Icon keys and the atlas (`domain/symbol/icon-key.ts`, `unit-layer/atlas.ts`)

`iconKey(sidc, sizeClass)` is `sidc + ':' + sizeClass`, where the SIDC is the entity type's code with the standard-identity digit set for the side. No text modifier, designation, strength or heading can enter the key because the function has no such parameter (PERF-FLY-02). Keys are interned to a `u16` at compile time; no string is built per frame. The atlas is one `TEXTURE_2D_ARRAY` of 256 layers of 128 x 128 RGBA8 created with `texStorage3D`, premultiplied alpha, linear filter, no mipmaps: icons are rasterised at their exact physical size (`symbolSizePx x min(DPR, 2)`, at most 96 pixels), so they draw 1:1. Each layer has a pin count, a last-used frame and a generation; least-recently-used unpinned layers are evicted only between frames and only when all 255 are taken (PERF-FLY-03). Missing icons are requested from the worker, visible ones first, and at most 4 are uploaded per frame with `texSubImage3D`. A change of symbol size or DPR bumps the atlas generation and refills it.

### 4.10 Labels (`symbology/label-renderer.ts`, `unit-layer/atlas.ts`)

Each distinct `(text, style)` is rasterised once in the worker with the bundled font into a strip of at most 256 x 24 pixels, fill coverage in the red channel and halo coverage in the green channel, and stored in a 2,048 x 2,048 RG8 texture: 8 columns x 85 rows = 680 slots (PERF-FLY-08, PERF-REN-05). In `auto` mode collapsed units always carry their designation; entities carry a label only when selected or hovered, or when the level is `entity` and at most 200 are on screen. Strength and other changing figures appear in the DOM callout of the selected item, never in a label key.

### 4.11 Storage algorithms (`app/main/storage`)

| Algorithm | Steps | Notes |
|---|---|---|
| Atomic save, folder | Verify each received file against the manifest's SHA-256; write every changed file as `<name>.tmp-<saveId>`; `fdatasync` each; rename each over its target; rename `manifest.json` last; sync the directory (Linux); write `meta.json`; clear the autosave session | The manifest is the commit record. A crash before its rename leaves an old manifest whose hashes do not match: open reports `torn_save` and offers the autosave session, which is cleared only after success |
| Atomic save, zip | Write the whole zip to a temporary name, sync, rename | One rename, fully atomic |
| Rename retry | On `EPERM`, `EBUSY` or `EACCES` (Windows scanners), retry 5 times, 50 ms apart, then fail with a `UserError` and keep the temporary files | Spike M3-S3 |
| Journal replay | Load the session snapshot through `readBundle`; for each line check CRC-32, parse, then `do`, `undo` or `redo` through the same store code; stop at the first bad line | The result must hash to the same content as the lost session at its last flushed entry (test J-2) |
| History diff | `diffCapTables(baseline, current)`: merge-walk two key-sorted row lists, emit `create`, `delete` or one line per changed field, in key order; assign `seq` and chain `prev_hash` | O(rows); deterministic given the supplied time |

### 4.12 Greek fold and search (`app/common/text-fold.ts`, `main/storage/queries/search.ts`)

`foldText(s)`: NFD, drop code points U+0300 to U+036F, lower-case, map final sigma (U+03C2) to sigma (U+03C3), NFC (DB-30). It gives `item.sort_name` and every string sent to `search_fts`. A query is folded, split on white space, and each word is quoted and given a trailing `*`. Vectors: "Λόχος πεζικού" and "ΛΟΧΟΣ ΠΕΖΙΚΟΥ" both fold to "λοχοσ πεζικου"; the query "λοχ" becomes `"λοχ"*` and finds both. The renderer uses the same function to filter open trees and grids, and `Intl.Collator('el')` only for final display order (STD-I18N-04).

## 5. Performance design

### 5.1 Budgets

Each row becomes an entry of `tools/src/bench/budgets.json` with `since: "M3"` (PERF-MSR-09). Gate kinds are those of M0: `ref-machine` (absolute, reference hardware), `ci-ratio` (interleaved comparison with the baseline, 15 %), `counter` (exact).

| Budget id | Fixture and action | Budget | Gate | Basis |
|---|---|---|---|---|
| `m3.unit-layer.frame-ms` | F-1000-typical, synthetic source publishing 10 times per second, scripted 60 s pan and zoom | p95 16.7 ms, p99 33 ms | ref-machine | The milestone gate [A: 1,000 / 60] |
| `m3.unit-layer.frame-ms.dense` | F-1000-dense, same script | same | ref-machine | Overdraw worst case |
| `m3.geojson-path.frame-ms` | Same fixture and script on the GeoJSON path | recorded, no limit | ref-machine | PA-7 record (5.4) |
| `m3.unit-layer.publish-ms` | Display list, projection, fill and upload for 1,000 items | p95 0.5 ms | ci-ratio | [E] 1,000 x (20 + 60 + 40) ns = 0.12 ms, plus one 32 KB `bufferSubData` |
| `m3.unit-layer.render-cpu-ms` | `render()` with no publish | p95 0.2 ms | ci-ratio | [A] one 4 x 4 product, two programs, two draws |
| `m3.hit-test-us` | F-1000-dense, one pointer event | p95 50 µs | ci-ratio | [A from P] linear scan (PERF-SPA-06) |
| `m3.compile-ms` | F-1000 full compile | p95 1 ms | ci-ratio | [E] 1,000 x 7 column writes, 348 units, one sort of 1,368 ids |
| `m3.command.dispatch-ms` | F-1000, `entity/place` of 34 entities | p95 2 ms | ci-ratio | [E] structural sharing touches 36 nodes |
| `m3.scenario.open-ms` | F-1000 folder, dialog closed to first interactive frame | p95 300 ms | ref-machine | [E] about 170 KB of files: read, SHA-256 about 2 ms, `JSON.parse` under 1 ms, Zod in `jitless` mode for about 1,400 objects about 1 ms [A from P: 681 ns each], compile 1 ms; the rest is IPC and React. Icon fill does not block interaction. Well inside the 2 s "scenario load to interactive" budget |
| `m3.scenario.save-ms` | F-1000, one entity moved | p95 150 ms | ref-machine | [E] two changed files, each a write and an `fdatasync` of 5 to 30 ms, plus `meta.json` |
| `m3.atlas.cold-fill-ms` | F-1000, worker start to last icon uploaded | p95 800 ms | ref-machine | [E] worker start and library load 300 to 400 ms, then up to 64 icons |
| `m3.captable.import-ms` | 5,000-line CSV, total; longest main-thread task | p95 150 ms; 8 ms | ci-ratio | [E]; yields every 5 ms (PERF-MEM-10) |
| `m3.catalogue.search-ms` | Modelled year of DB-38, Greek prefix query | p95 20 ms | ci-ratio | DB-33 query 7: 9 to 14 ms worst case [P] |
| `m3.catalogue.index-scenario-ms` | F-1000, one bundle, one transaction | p95 30 ms | ci-ratio | [E] |

All [E] figures are estimates until the M3 baseline is recorded on the reference machine; a budget that proves wrong is restated in the budget file with a note, not silently widened.

### 5.2 Operation-count gates

| Counter | Expected |
|---|---|
| `unitLayer.bufferUploadsPerPublish` | exactly 1 |
| `unitLayer.drawCallsPerFrame` | exactly 2 (icons, labels); 4 during a cross-fade |
| `unitLayer.allocBytesPerFrame`, steady pan with no publish | 0 |
| `atlas.distinctIconKeys`, F-1000 and F-company | at most 64; hard limit 255 (PERF-FLY-02) |
| `atlas.uploadsPerFrame` | at most 4 |
| `compile.runsPerFrame` | at most 1 |
| `store.undoEntriesPerDrag`, 200 pointer moves | exactly 1 (SIM-EDT-02) |
| `react.commitsPerDragMove` | 0 |
| `react.rowsRenderedOnRename`, 1,000-row tree | 1 (PERF-UI-02) |
| `orbatTree.domRows`, 900-pixel panel | at most 37 [A: 900 / 44 = 21 visible + 2 x 8 overscan] |
| `save.filesWritten`, save with no change | 1 (`meta.json`) |
| `zod.parsesPerDispatch`, UI-built command | 0 (PERF-IO-09) |
| Build check: the text `mil-sym` in any chunk other than the symbology worker's | 0 occurrences (PERF-BLD-01) |

### 5.3 Memory [A unless marked]

| Item | Size |
|---|---|
| Icon atlas, 256 x 128 x 128 x 4 | 16.8 MB of GPU memory |
| Label atlas, 2,048 x 2,048 x 2 | 8.4 MB |
| Instance buffers, two lists of 1,348 x 32 bytes | 86 KB |
| Compiled tables, 1,000 x 19 + 348 x 36 + 20 types | about 32 KB |
| Document for F-1000 | about 1 MB of heap [E] |
| Undo stack | capped at 32 MB |
| Symbology worker with the library loaded | 60 to 100 MB [E] while alive; nothing 60 s after the last request |

The steady addition is about 60 MB with a full undo stack, inside the "renderer heap" and "overlays, icon atlas" lines of the 8 GB budget (R2 section 0).

### 5.4 Patterns and how each is measured

- **Used:** PERF-FLY-01 (type index into compiled tables), -02 and -03 (icon keys and atlas slots), -04 (interned keys and labels), -08 (label strips); PERF-REN-02 to -07; PERF-UI-02 and -05; PERF-IO-08 to -10; PERF-MEM-01 (one layout descriptor), -06 (bitmaps are transferred), -10 (yielding); PERF-BLD-01; PERF-MSR-01, -03, -04, -05, -09.
- **Frames.** The frame ring from M0 (`shared/perf`) records every frame; the end-to-end benchmark runs in the packaged app on the reference machine and reports p50, p95 and p99 (PERF-MSR-04). The document source is static at M3, so "1,000 moving symbols" is produced by the synthetic `UnitFrameSource`, which moves every entity each publish along fixed integer tracks.
- **Spans.** `performance.mark` and `measure` around publish, compile, dispatch, open and save, visible in the M0 overlay (PERF-MSR-05).
- **The PA-7 decision test.** Both `UnitSymbolPath` adapters run the same fixture, script and source. Recorded for each: frame-time percentiles, and the delay from publish to the frame that shows it. The instanced path must meet `m3.unit-layer.frame-ms`. The GeoJSON numbers are stored in the baseline and in ADR-0035 with the reason the instanced path is the product path either way (section 1.5, change 1). If the owner declines PA-7, the same test is the gate for the GeoJSON path (section 13).

## 6. Design patterns used

| Pattern (id) | Where | Why | Deliberately not used |
|---|---|---|---|
| Flyweight (STD-PAT-01, PERF-FLY) | `EntityTypeTable` and compiled capability columns: an entity row holds a 2-byte `typeIndex`. Icon atlas layers keyed by SIDC and size. Label strips keyed by text and style. Interned icon keys and label texts | 1,000 entities share about 20 type rows and at most 64 icons; text never multiplies icons | Position, heading, call sign and unit membership: per-entity state stays in `ForceTable`. Per-entity overrides of type values: out of scope, because they would make shared rows mutable. Templates: expanding one copies its content into the scenario, so a bundle stays self-contained. Capability rows in the document: each already exists once. React rows and command objects: not shared or pooled |
| Command (STD-PAT-02) | `ScenarioCommand`, recipes, journal, scripts | Undo, redo, crash recovery, the M4 scripted session and the M14 recorder all replay the same records | View state: selection, expanded tree nodes, panel sizes, declutter and filters are not commands and not undoable |
| Memento (STD-PAT-08) | The autosave snapshot only | A base for journal replay | Undo, which uses inverse patches (SIM-EDT-01); full snapshots per step would cost memory and lose intent |
| Repository, Ports and adapters (STD-PAT-11, -06) | `ScenarioRepository`, the three catalogue ports, `IconRasteriser`, `UnitFrameSource`, `UnitSymbolPath` | Same store code in the app, in tools and in tests; M7 swaps the frame source without touching the layer | A port per entity or per row: ports stay coarse (a bundle, a frame, a query) |
| Factory and registry (STD-PAT-07) | Migration list, recipe table, unit list, `CompiledColumnSpec` list | One explicit list each, so order is fixed and reviewable | Registration by import side effect |
| State (STD-PAT-04) | The drag gesture (`idle`, `pressed`, `armed`, `dragging`, `cancelled`), shared by tree and map; the save flow (`clean`, `dirty`, `saving`, `failed`) | Mouse and touch differ only in the events that move between states; testable as a table | Two-state flags such as "panel open" |
| Observer (STD-PAT-05) | Store subscriptions, `catalogue:changed`, atlas-ready events | Rows and the layer update without polling | Inside recipes: a recipe never notifies anyone; the store does, once, after the patch is applied |
| Strategy (STD-PAT-03) | `UnitSymbolPath`: instanced or GeoJSON, chosen once at start | The benchmark and the fallback use the product's own interfaces | Per item or per frame choice |
| Structure of arrays, Dirty flag (STD-PAT-16, -19) | Compiled tables, display list, instance buffer; revision counters gate compile, publish and upload | Cache-friendly loops; no work when nothing changed | The document itself: it is an edited tree of records, where structural sharing serves undo better |
| Object pool (STD-PAT-09) | Reused compile buffers, display list and instance buffer | No allocation per frame | Everything short-lived elsewhere |
| Facade, Builder, injection without a container (STD-PAT-10, -14, -15) | `symbology-client`; test builders (`aScenario().withPlatoon().build()`); composition roots in main, the worker entry and the command-line tools | Small public surfaces, short tests | Builders in production code |

Each use is named in its module header as `Pattern: <name>` (STD-PAT-00).

## 7. Interfaces

The M0 plan file available to this writer stops at its heading 3, so the exact shape of `defineChannel`, `Result` and the benchmark registration call is assumed from the shared decisions and R1 (STD-SEC-06, STD-TS-08). Section 13 lists these assumptions.

### 7.1 `domain` (named exports; signatures abridged to the load-bearing ones)

```ts
export function canonCompact(value: CanonValue): string;
export function canonPretty(value: CanonValue): string;                       // CPF-1
export function parseDecimal(text: string, scale: number): Result<number, DecimalError>;
export function formatDecimal(scaled: number, scale: number): string;
export function importCapTableCsv(bytes: Uint8Array, def: CapTableDef): Result<CapRow[], CsvImportIssue[]>;
export function encodeCapTableCsv(rows: readonly CapRow[]): Uint8Array;       // canonical values file
export function diffCapTables(base: CapTableState, current: CapTableState, ctx: HistoryContext): HistoryLine[];
export function readBundle(files: RawBundle): Result<LoadedScenario, DataError>;   // { doc, onDiskVersion, migrated, issues }
export function writeBundle(doc: ScenarioDoc, sha256: Sha256): BundleFiles;   // content files and manifest
export function summarise(doc: ScenarioDoc): BundleSummary;
export function assumptionHashV1(doc: ScenarioDoc, sha256: Sha256): Hex64;
export function validateScenario(doc: ScenarioDoc): ValidationIssue[];
export const recipes: { readonly [K in ScenarioCommand['kind']]: Recipe<K> };
export function applyCommand(doc: ScenarioDoc, cmd: ScenarioCommand): Result<ScenarioDoc, CommandRefused>;
export function expandTemplate(t: Template, doc: ScenarioDoc, at: { parent: UnitId | null; index: number }): ScenarioCommand;
export function compileForce(doc: ScenarioDoc, reuse?: CompiledForce): CompiledForce;
export function buildDisplayList(c: CompiledForce, level: DisplayLevel, out: DisplayList): number;  // returns item count
export function iconKey(sidc: string, sizeClass: 32 | 40 | 48): string;

export interface ScenarioRepository {
  open(ref: BundleRef): Promise<Result<OpenedBundle, DataError | UserError>>;       // { handle, container, files }
  beginSave(handle: BundleHandle | null): Promise<Result<SaveTicket, UserError>>;   // { saveId, handle, nowMs }
  save(ticket: SaveTicket, files: BundleFiles, history: HistoryAppend[]): Promise<Result<SaveReceipt, UserError>>;
  close(handle: BundleHandle): Promise<void>;
}
```

`HistoryContext` carries `nowMs` from the save ticket, the author and the reason; `domain` reads no clock.

### 7.2 The command store (`app:entities/scenario`)

```ts
export interface ScenarioStore {
  getState(): ScenarioState;                    // { doc, revision, savedRevision, canUndo, canRedo, issues }
  subscribe(listener: () => void): () => void;
  dispatch(cmd: ScenarioCommand, opts?: { gesture?: GestureId }): Result<void, CommandRefused>;
  undo(): boolean;
  redo(): boolean;
  load(loaded: LoadedScenario, handle: BundleHandle | null): void;   // clears both stacks
  markSaved(receipt: SaveReceipt): void;
}
export function useScenarioSelector<T>(select: (doc: ScenarioDoc) => T, equal?: (a: T, b: T) => boolean): T;
```

It is a Zustand vanilla store read through `useSyncExternalStore` (shared decision 3.8). `selection-store` and the widget stores are separate, so a selection change never touches the document.

### 7.3 IPC channels (`app/src/ipc-contract`)

Every request and response is a Zod schema; the renderer holds opaque handles and never a path (STD-SEC-06, -07).

| Channel | Request | Response |
|---|---|---|
| `scenario:open` | `{ via: 'dialog' }`, `{ via: 'recent', uid }` or `{ via: 'item', itemPk }` | `{ handle, container, files: Record<path, Uint8Array>, torn: boolean }` |
| `scenario:save-begin` | `{ handle }`, or `{ saveAs: 'folder' \| 'zip' }` (main shows the dialog) | `{ saveId, handle, nowMs }` |
| `scenario:save` | `{ saveId, manifest, changed: Record<path, Uint8Array>, historyAppend: Record<path, Uint8Array> }` | `{ contentHash, filesWritten }` |
| `scenario:close` | `{ handle }` | none |
| `autosave:list` | none | `{ sessionId, name, entries, lastWriteMs }[]` |
| `autosave:load` | `{ sessionId }` | `{ session, snapshot files, journal bytes }` |
| `autosave:append` | `{ sessionId, lines: string[] }`, at most one call per second | none |
| `autosave:snapshot`, `autosave:discard` | `{ sessionId, files }`, `{ sessionId }` | none |
| `captable:import-read` | none (main shows the dialog) | `{ name, bytes }`, at most 8 MB |
| `captable:export-write` | `{ suggestedName, bytes }` | `{ written: boolean }` |
| `template:list`, `template:read`, `template:save` | filter; `{ itemPk }`; `{ bytes }` | rows; `{ bytes }`; `{ itemPk }` |
| `catalogue:search` | `{ text (at most 200), kinds, limit (at most 50) }` | `{ itemPk, kind, name }[]`, ranked (DB-33 query 7) |
| `catalogue:list` | `{ kind, order: 'recent' \| 'name', cursor, limit }` | one page (queries 2 to 4) |
| `catalogue:cap-history` | `{ tableKey, rowKey, colKey, limit }` | history lines (query 10) |
| `catalogue:placeholder-summary` | `{ capSetHash }` | counts per table (query 9) |
| `catalogue:changed` (event) | | `{ kinds: string[] }` |

### 7.4 Symbology worker protocol (`symbology/src/protocol.ts`)

```ts
export type SymRequest =
  | { kind: 'init'; fontUrl: string; dpr: number }
  | { kind: 'icon'; reqId: number; keyId: number; sidc: string; sizePx: number }
  | { kind: 'label'; reqId: number; slot: number; text: string; style: LabelStyleId }
  | { kind: 'cancel'; reqIds: readonly number[] };
export type SymResponse =
  | { kind: 'ready'; libraryVersion: string }
  | { kind: 'icon'; reqId: number; keyId: number; bitmap: ImageBitmap;       // transferred, never copied
      anchorX: number; anchorY: number; widthPx: number; heightPx: number }
  | { kind: 'label'; reqId: number; slot: number; bitmap: ImageBitmap; widthPx: number }
  | { kind: 'error'; reqId: number; code: 'unknown_sidc' | 'render_failed' | 'too_large' };
```

`init` is the only message parsed with Zod (STD-TS-17). The `IconRasteriser` port has the same two calls (`icon`, `label`) returning promises, so the main-thread fallback is a drop-in adapter.

### 7.5 Unit layer ports (`widgets/map-canvas/unit-layer`)

```ts
export interface UnitFrame {
  readonly seq: number;                         // increases with every publish
  readonly compiled: CompiledForce;             // current columns
  readonly prev: { dLatE8: Int32Array; dLonE8: Int32Array; hdg: Uint16Array } | null;   // null: no interpolation
  readonly publishedAtMs: number;               // display clock only
  readonly tickLengthMs: number;                // 0 at M3
}
export interface UnitFrameSource {
  /** Newest complete frame; the same object while nothing new was published. THREAD: render thread only. */
  latest(): UnitFrame;
}
export interface UnitSymbolPath {
  attach(map: MapAdapter, source: UnitFrameSource): void;
  setDisplay(options: { level: DisplayLevel | 'auto'; labels: 'auto' | 'on' | 'off'; sizePx: number }): void;
  hitTest(xPx: number, yPx: number, pointer: 'mouse' | 'touch' | 'pen'): DisplayHit | null;
  setDragPreview(preview: DragPreview | null): void;       // transient; bypasses the store and React
  detach(): void;
}
```

The M7 plan names its port `PositionSource`; it is the same seam, and M7's adapter file absorbs the name.

### 7.6 Wasm exports and command line

No Wasm export is added. Commands (all read and write files only, never the catalogue):

| Command | Does |
|---|---|
| `pnpm tools scenario validate <bundle>` | Reads, migrates in memory, prints issues; exit code 1 on a hard error |
| `pnpm tools scenario canon <bundle> [--out <path>]` | Rewrites in canonical form; a canonical bundle is unchanged byte for byte |
| `pnpm tools scenario migrate <bundle>` | Writes the current version with a backup of the original |
| `pnpm tools scenario hash <bundle>` | Prints content, capability set and assumption hashes |
| `pnpm tools scenario replay <bundle> <script.jsonl>` | Applies a command script through `applyCommand`; used by goldens here and at M4 |
| `pnpm tools captable check <file.csv> --def <set.json> --table <key>` | Runs the importer and prints line-numbered issues |
| `pnpm tools fixtures build [--check]` | Regenerates fixtures; `--check` fails if bytes differ |
| `pnpm bench --filter m3` | Runs the M3 benchmarks |

## 8. User interface

### 8.1 Screens

The layouts follow the approved mock-ups "Order of battle editor" and "Capability data tables" (`mockups-generator/s_orbat.py`, `s_caps.py`). Both open from the card "Forces" of the bar at the top ([top-bar.md](top-bar.md)).

| Screen | Regions | M3 delivers | Shown in the mock-up, delivered later |
|---|---|---|---|
| Order of battle editor | Left: side tabs and the unit tree. Centre: breadcrumb, symbol, name, echelon, template provenance, designation, SIDC; the entity list; the aggregation note; "Save as template", "Place on map". Right: template library with search | All of these | "Attached" units (task organisation, M6); "Behaviour defaults" (M6, M8, M11); load, water and battery figures (owner content) |
| Capability data tables | Header with import, export and add; the placeholder banner with its count; one tab per table with a count; filter box and chips (all, placeholder, sourced, validated, used in this scenario); the grid; right panel with value, unit, source, status, "used by" and history | All of these | "Used by" products (M6); the sensitivity rank (M13) |
| Map workspace | The unit layer; the declutter control (auto or a fixed level, labels, symbol size); the order of battle panel docked for drag to the map | All of these | |
| Settings | Language, display name, export banner with preview | All of these | |

The placeholder banner reads its count from the open document through `summarise`, the same function that writes the manifest, so the number on screen equals the number in the files by construction; test V-2 checks it against the catalogue as well. A scenario flagged fictional shows a fixed "Fictional placeholder data" tag in the header.

### 8.2 Components and stores

| Component (slice) | Notes |
|---|---|
| `OrbatTree` (`widgets/order-of-battle-panel`) | Virtualised with TanStack Virtual, fixed 44-pixel rows, overscan 8. `model/tree-rows.ts` flattens the visible tree into a row list, memoised on document revision and the expanded set. A row subscribes to its own unit only |
| `UnitDetail`, `EntityList` (`features/edit-order-of-battle`) | Entity list virtualised above 50 rows |
| `TemplateLibrary` (`features/edit-order-of-battle`) | Reads `template:list`; search through `catalogue:search` |
| `CapTableGrid`, `CapRowPanel`, `ImportDialog`, `HistoryDrawer` (`features/edit-capability-table`) | Grid is a virtual list of 44-pixel rows with fixed columns (PERF-UI-05); the import dialog shows added, changed and removed counts and line-numbered errors |
| `DeclutterControl` (`features/declutter-symbols`) | Writes the `map.declutter` setting; calls `UnitSymbolPath.setDisplay` |
| `SymbolThumb` (`shared/symbol-icons`) | Draws an `ImageBitmap` from the same icon cache as the atlas into a small canvas; DOM rows never load the symbol library |
| `SaveStatus`, `RecoverDialog` (`features/manage-scenario`) | Save state machine; recovery offers "restore", "open the saved file" or "discard" with entry counts |

Stores: `scenario-store` (document, commands), `selection-store`, `tree-ui-store` (expanded nodes, side tab), a grid UI store (filter, sort, active table), settings through the M0 `Settings` port. Only the first is undoable.

### 8.3 Mouse, touch and keyboard

| Action | Mouse and keyboard | Touch | Path without dragging (STD-A11Y-03) |
|---|---|---|---|
| Re-parent or reorder a unit | Press, move 4 pixels, drop on a row (into) or between rows (order) | Long-press 500 ms (the M1 gesture), then drag; the list scrolls near its edges | Row menu "Move to…" with a tree picker; Alt + arrow keys |
| Add from a template | Drag to a row or to the map; double-click adds under the selection | Long-press drag; or tap, then "Add to selected" | The button |
| Place or move on the map | Drag a tree row to the map; drag a symbol | Long-press a symbol, then drag | "Place at grid reference" dialog: a field in the chosen coordinate system, named beside it (M1 helpers) |
| Select | Click; Ctrl + click adds | Tap; long-press without movement opens the menu | Arrow keys in the tree |
| Rename, duplicate, delete | F2, Ctrl + D, Delete | Row menu | Row menu |
| Undo, redo | Ctrl + Z; Ctrl + Y or Ctrl + Shift + Z | Toolbar buttons | Toolbar buttons |
| Edit a capability value | Enter or F2, Tab to move, Escape to cancel | Tap a row, edit in the right panel | Right panel |

During a drag the target is validated on every move by `orbat/tree.ts` (no drop into its own subtree, no drop that would mix sides); an invalid target shows a "not allowed" icon and a text reason, never colour alone. Dragging a collapsed symbol moves every placed entity of its subtree by the same offset and commits one `entity/place` command. Pointer moves update the layer's drag preview directly; React renders nothing until release. Every control is at least 44 by 44 CSS pixels; nothing depends on hover.

### 8.4 English and Greek

- Namespaces, one per slice: `order-of-battle-panel`, `edit-order-of-battle`, `place-unit`, `edit-capability-table`, `declutter-symbols`, `manage-scenario`, `edit-settings`, `capability-tables`, plus additions to `errors`. Every issue and refusal code of sections 3 and 4 has a message in both languages; `domain` returns codes only (STD-I18N-05).
- Echelon, side and status names are ICU `select` messages over the enum values; counts use `plural` (Greek categories `one` and `other`). Whole sentences only (STD-I18N-03).
- Doctrinal terms come from `docs/glossary/el-terms.csv` (key, English, Greek, status `owner` or `provisional`). Until the owner's glossary arrives every term is `provisional`; `pnpm tools i18n:glossary-report` lists them and the release checklist requires the list to be empty or accepted.
- Numbers in the grid are shown with `Intl.NumberFormat` for the language, so Greek shows a decimal comma; a typed value may use either separator under the import rule of section 4.2; the stored text always uses a point. Grid references, SIDCs, ids and hashes are never localised.
- Entity type and table titles are `Localised` data; the interface shows the Greek text and falls back to English when it is empty. Upper case is done by CSS under `lang="el"`, never by `toUpperCase()` (STD-I18N-04).

### 8.5 Accessibility

The tree uses `role="tree"` and `treeitem` with `aria-level`, `aria-setsize`, `aria-posinset` and `aria-expanded`, which a virtualised list must set itself; focus moves by roving `tabindex` and survives scrolling. The grid uses `role="grid"` with row and column counts. A polite live region announces the result of every move, placement, undo and import ("1st Squad moved under 2nd Platoon"). Status badges carry an icon and a word. Everything on the map is also reachable in the tree and the detail panel (STD-A11Y-01). Component tests assert role, name and keyboard path; axe-core runs in component and end-to-end tests.

## 9. Standards and comments

### 9.1 Rules that bite in this milestone

| Rule | What it means here | Check |
|---|---|---|
| STD-TS-13, shared decision 3.2 | `domain` formats and sorts without `Date`, `Intl`, `localeCompare`, `parseFloat` or `Number(text)`; time enters only as an integer argument | Lint ban list, extended with `localeCompare` and `parseFloat`, each with a fixture that must fail (STD-TEST-15) |
| STD-TS-17, PERF-IO-09 | Zod parses at file open, CSV import, IPC in main, journal replay and the worker `init` message; never per dispatch or per frame | Counter `zod.parsesPerDispatch` |
| Package boundary | Only `symbology/src/icon-renderer.ts` imports mil-sym-ts-web; only `app` imports Immer; `domain` imports Zod alone | `no-restricted-imports` entries with failing fixtures; the build check of section 5.2 |
| STD-CMT-05, -21 | A contract header on every new `domain` and `symbology` file, slice `index.ts` and worker entry; a `.describe()` text on every schema field that reaches a file | Local lint rule from M0; a test walks the schemas |
| STD-FSD-05, -07 | Entities stay thin; `shared/symbol-icons` is a cache with no business rule | Steiger |
| STD-REACT-02, -06 | No manual memoisation without a `PERF:` note; drag preview and symbols bypass React | Counters of section 5.2 |
| STD-LOG-02 | New diagnostic events carry counts, sizes and codes only: `scenario.opened`, `scenario.saved`, `scenario.save.failed`, `autosave.recovered`, `symbology.started`, `symbology.fallback`, `atlas.evicted`, `index.problem` | The closed `DiagnosticEvent` union from M0 |
| STD-SCHEMA-01 to -03 | `kind` and `schemaVersion` in every JSON file; the one exception (CSV) is governed by `csvVersion` | Schema tests |

Tags the hot paths need: `PERF:` on instance fill, display list and compile; `UNITS:` on the instance record, `LatLonE8` and binary angles; `DETERMINISM:` on the writers, the decimal codec and compile order; `INVARIANT:` on `nextId`, sorted rows and the text-free icon key; `THREAD:` on the frame source, the atlas and the worker; `SAFETY:` on typed-array non-null assertions; `SECURITY:` on the zip reader and the handle table.

### 9.2 Files added

- **README.md:** `packages/symbology/` (first real content); updates to `packages/domain/` and `packages/app/src/main/storage/`; new `packages/app/src/common/`; one per new slice: `pages/capability-tables`, `widgets/order-of-battle-panel`, `widgets/map-canvas/unit-layer`, `features/manage-scenario`, `features/edit-order-of-battle`, `features/place-unit`, `features/edit-capability-table`, `features/declutter-symbols`, `features/edit-settings`, `entities/scenario`, `entities/unit`, `entities/entity`, `entities/capability-table`, `shared/symbol-icons`.
- **AGENTS.md** (each with a `CLAUDE.md` that imports it): `packages/symbology/AGENTS.md` gains its commands and the rule that the library never leaves the worker; `packages/domain/AGENTS.md` gains under "Ask the owner first": any change to canonical bytes, the unit list or a schema version, and any capability value, entity type or template not flagged fictional.
- **Formats:** `docs/formats/scenario-bundle-v1.md`, `capability-csv-v1.md`, `autosave-journal-v1.md`. **Demo:** `docs/demos/m3.md`. **Glossary:** `docs/glossary/el-terms.csv`.
- **Decision records** (MADR; working numbers, provisional: final numbers in merge order per shared decisions section 4 and M0 section 9.5. 0030 and 0031 below collide with M0's fixed records and will change at merge, like every other number here):

| ADR | Decision |
|---|---|
| 0030 | Scenario bundle v1 and the pretty canonical form CPF-1 |
| 0031 | Commands with generated inverse patches; Immer confined to `app` |
| 0032 | Byte-exact undo rolls the id counter back |
| 0033 | Capability truth is two CSV files per table; history outside the undoable document; formula leads rejected at entry |
| 0034 | Assumption document version 1 |
| 0035 | Unit symbols: the instanced custom layer is the product path; the GeoJSON measurement (PA-7) |
| 0036 | Symbology worker on demand; texture-array atlas without mipmaps |
| 0037 | Positions in 10^-8 degree; origin-relative compiled offsets |
| 0038 | Crash-safe autosave: snapshot plus a CRC-checked journal (IMP-19) |
| 0039 | One Greek fold shared by main and renderer in `app/common` |

### 9.3 Example of a well-commented hot path

```ts
/**
 * Unit layer: packs display items into the per-instance vertex buffer.
 *
 * Pattern: structure of arrays in, one packed record out (STD-PAT-16, PERF-REN-02).
 * Must not import: React, the scenario store, anything from `symbology`.
 */

/** UNITS: bytes per instance. The record layout is the table in this slice's README; a test checks it against the vertex attribute set-up. */
export const INSTANCE_STRIDE = 32;

/**
 * Fills the instance buffer for one published frame.
 *
 * @param list - Display items from `buildDisplayList`. Only the first `count` are read.
 * @param count - Number of items, 0 to `out.capacity`.
 * @param atlas - Maps an icon key id to a texture layer. Returns layer 0 (the placeholder icon)
 *   and queues a request when the icon is not loaded yet.
 * @param out - Destination, owned by the layer and reused between calls.
 * @returns Bytes written, to pass to `bufferSubData`.
 * @throws InvariantError when `count` exceeds `out.capacity`.
 *
 * @remarks
 * O(count), no allocation. Called once per published frame, never per drawn frame.
 * Floating point is allowed: this is display code and nothing it computes is stored or recorded.
 *
 * @see ADR-0035
 * @see ADR-0037
 */
export function fillInstances(list: DisplayList, count: number, atlas: AtlasLookup, out: InstanceBuffer): number {
  if (count > out.capacity) throw new InvariantError('instance buffer too small');
  // THREAD: render thread only. The symbology worker never sees `out` or the atlas table.
  const { f32, u16, u8, i8 } = out;
  const { latE8: lat0, lonE8: lon0, x: x0, y: y0 } = out.origin;

  // PERF: one pass over typed arrays; an object per item would allocate 1,000 objects per publish.
  // Benchmark `m3.unit-layer.publish-ms` holds this loop, the display list and the upload to 0.5 ms.
  for (let i = 0; i < count; i++) {
    const b = i * INSTANCE_STRIDE;
    const w = b >> 2;                          // index into the float32 view
    const h = b >> 1;                          // index into the uint16 view
    // SAFETY: i < count <= capacity of every column, checked above, so no read is undefined.
    const lat = (lat0 + list.dLatE8[i]!) * E8_TO_RAD;
    const lon = (lon0 + list.dLonE8[i]!) * E8_TO_TURN;
    // Web Mercator in float64, then made origin-relative before narrowing to float32:
    // an offset keeps about 2 mm within 20 km, an absolute coordinate only 2.4 m.
    const x = lon + 0.5 - x0;
    const y = 0.5 - Math.log(Math.tan(QUARTER_PI + 0.5 * lat)) * INV_TWO_PI - y0;
    const flags = list.flags[i]!;
    // INVARIANT: at M3 no source publishes a previous frame, so previous equals current and
    // FLAG_TELEPORT is set on every item; the shader then ignores `u_alpha`.
    f32[w] = x; f32[w + 1] = y;                // prevX, prevY
    f32[w + 2] = x; f32[w + 3] = y;            // currX, currY
    const hdg = list.hdg[i]!;                  // UNITS: binary angle, 65,536 per turn
    u16[h + 8] = hdg; u16[h + 9] = hdg;
    const icon = atlas.layerOf(list.iconKeyId[i]!);
    u16[h + 10] = icon.layer;
    u16[h + 11] = (flags & FLAG_LABEL) !== 0 ? atlas.labelSlotOf(list.labelId[i]!) : NO_LABEL;
    u8[b + 24] = flags | FLAG_TELEPORT;
    u8[b + 25] = 255;                          // alpha; the cross-fade overwrites it
    u8[b + 26] = out.sizePx;
    u8[b + 27] = list.side[i]!;
    i8[b + 28] = icon.anchorX; i8[b + 29] = icon.anchorY;
    u16[h + 15] = 0;                           // reserved; written so the upload is deterministic
  }
  return count * INSTANCE_STRIDE;
}
```

## 10. Test plan

**Test allowance** (`test-strategy.md` section 7): up to 55 new tests across all layers, of which up to 2 end-to-end journeys (25 tests and one journey moved to M2 with saving). `test-strategy.md` is binding and overrides this heading where they differ (shared decision 8): one guard tag per test; kernel tests on the Wasm set only, with one parity test per kernel over the property generators; 100 runs per property on pull requests and 10,000 nightly; the full digest matrix on pull requests that touch engine paths and on `main`, two runtimes on other pull requests; journeys by mouse on every pull request, by touch on a pull request only when they use a gesture, and every journey by touch on `main` and the milestone pull request. The end-to-end flows in this heading are written as at most 2 journeys; more needs reserve released by the owner, or redundant tests removed first.

### 10.1 Unit tests with expected values

| Id | Test | Expected |
|---|---|---|
| C-1 | `canonCompact({ b: 1, a: [true, null, 'é'] })` | `{"a":[true,null,"é"],"b":1}` |
| C-2 | A non-integer number, a lone surrogate or a non-NFC string reaches the writer or the schema | `InvariantError`; schema issue |
| D-1 | The decimal vectors of section 4.2 | As tabled |
| U-1 | A row whose unit has another dimension than its column, over all 17 units x 9 dimensions | Rejected with `unit_dimension_mismatch` unless the dimensions are equal |
| V-1 | Status `sourced` or `validated` with an empty or blank source | `source_required` from Zod; the `cap_row` CHECK also fails on a direct insert |
| V-2 | F-platoon: banner count, `manifest.summary.nPlaceholder`, a count over the CSV files, `cap_set.n_placeholder` | All four equal |
| M-1 | Migrate the frozen v0 fixture | Byte-equal to the committed v1 golden; ids in depth-first order; history lines kept; a `backup-v0` copy on first save |
| M-2 | Open a bundle with `schemaVersion: 2` | Listed as `newer_schema`, not opened |
| I-1 | A command whose ids are not `nextId ..` | Refused with `id_mismatch`; replaying a script reproduces every id |
| H-1 | Assumption hash of F-platoon | Committed golden, equal on Node 24, Node 26 and the Electron renderer. Unchanged by edits to source, note, parameter, ranges or CSV line order; changed by value, unit or status |
| H-2 | Remove or edit one history line | Chain verification names the first bad `seq` |
| G-1 | The fold vectors of section 4.12 | As stated |
| L-1 | F-platoon display list per level | entity 50; team 27 (8 collapsed friendly teams, 3 squad leaders, 16 opposing entities); squad 7; platoon 2; company 2 [A]. The fixture gives the headquarters and support elements echelon `team` and makes the opposing element a section of two squads |
| L-2 | F-1000-typical display list | platoon 34, company 6 [A: (14 + 3) x 2; 3 x 2] |
| L-3 | Scale oscillating 5 % around a threshold | No level change |
| A-1 | 300 distinct keys through a 255-layer atlas | No wrong icon in any captured frame; evictions only between frames (PERF-FLY-03) |
| A-2 | Distinct icon keys for F-1000 and F-company | At most 64 |
| J-1 | Journal with a torn last line; with a bad CRC in the middle | Replay stops there and reports the dropped count |
| AS-1 | Fault injected after each step of the folder save | Open yields the old content, or reports `torn_save` and recovery yields the new content; never a silent mixture |
| Z-1 | Zip with `../x`, an absolute path, a link entry, 601 entries, or an unpacked size over the limit | Each rejected with a `DataError` naming the rule |
| X-1 | A file with byte-order mark, CRLF, semicolons and decimal commas | Rows equal those of the canonical file |
| X-2 | A text cell that starts with `=`, `+`, `-` or `@` | Rejected with its line number; exported bytes equal the stored file |
| DB-1 | Migration `0004` on a fresh and on an M2 database | `user_version` 4; schema fingerprint matches; every DB-33 query 7 to 11 prepares and its plan uses the named index |
| DB-2 | 300 scenarios sharing one table | One `cap_table` row and one copy of its `cap_row` rows |
| DB-3 | A manifest whose placeholder count is wrong | An `index_problem` row `summary_mismatch`; the indexer's count is stored |
| IPC-1 | Contract walk over every new channel | A bad payload and a wrong sender are rejected (STD-TEST-14) |

### 10.2 Property and metamorphic tests (fast-check)

| Id | Property |
|---|---|
| P-1 | Any accepted command sequence followed by its undos restores the same bytes (build plan) |
| P-2 | n commands, k undos, k redos give the bytes of n commands |
| P-3 | A drag of 200 pointer moves makes one undo entry; undoing it restores the bytes before the drag |
| P-4 | The Immer route and the clone route (`applyCommand`) give equal bytes |
| P-5 | Save, load, save gives identical bytes; bundles saved by the Windows and Linux jobs are compared as CI artefacts |
| P-6 | After any accepted command `validateScenario` reports no hard error; a refused command leaves the bytes unchanged |
| P-7 | Replaying the journal of any do, undo and redo sequence equals the live document |
| P-8 | `formatDecimal(parseDecimal(t)) === t` for canonical text; `parseDecimal(formatDecimal(n)) === n` below 10^15; CSV write then read is the identity |
| P-9 | Random index, re-index and delete sequences leave the catalogue equal to a fresh rebuild (DB-47) |
| MM-1 | Building the same scenario in a permuted insertion order, ids fixed, gives identical bundle bytes and identical compiled tables |
| MM-2 | Shifting every position by a constant shifts the display list by that constant and changes nothing else |
| MM-3 | Editing one subtree leaves the display items of every other subtree unchanged |

### 10.3 Golden, end-to-end, spikes and benchmarks

- **Golden.** F-platoon bundle bytes; the v0 to v1 migration; the assumption hash; the command script `m3-build-platoon.jsonl` replayed by `pnpm tools scenario replay` to identical files.
- **End-to-end, each by mouse and by touch.** E-1 build a platoon from a template, re-parent by drag and by long-press drag, save, reopen, switch to Greek (build plan). E-2 place by drag, move a collapsed symbol, undo; draw a labelled distance, save, reopen: it is there. E-3 "mark validated" is blocked without a source; with one, the banner count drops by one and the history shows the line. E-4 import the X-1 file. E-5 kill the app after ten commands, restart, recover, compare the content hash. E-6 F-company loads and renders one symbol per aggregate company. E-7 the E-1 flow by keyboard only. E-8 the zero-request test with the symbology worker running. E-9 the demo diff of section 14.
- **Visual.** On the reference machine: 20 symbols against a reference image with a tolerance; at maximum zoom a symbol stays within half a pixel of its map point while panning.
- **Coverage and mutation.** Coverage per `test-strategy.md` C3 (replaces the STD-TEST-09 floors): changed lines covered, and a safety floor of 80 % lines on `domain`; Stryker on `canon`, `capability/decimal` and `orbat` (STD-TEST-08).
- **Benchmarks.** Every row of sections 5.1 and 5.2.

| Spike (first tasks) | Pass criterion | Fallback |
|---|---|---|
| M3-S1 mil-sym-ts-web in a worker with `OffscreenCanvas` under the app's CSP; also reports which SIDC lengths the library accepts | Three known codes give non-empty bitmaps with bounds; no CSP violation | The main-thread `IconRasteriser`: dynamic import after the first map frame, at most 4 icons per idle slice |
| M3-S2 The bundled font through `FontFace` in the worker, Greek text to a strip | Strip equals a main-thread render within tolerance | Labels rasterised on the main thread in idle time |
| M3-S3 Rename over an existing file and `fdatasync` on NTFS and ext4, with a second process holding the target briefly | Replacement is atomic; the retry succeeds | Folder bundles are written to a new sibling folder and swapped |
| M3-S4 `texSubImage3D` from an `ImageBitmap` | At most 0.3 ms per icon on the reference machine | 2 uploads per frame |

## 11. Security and offline

| Addition to the surface | Control | Check |
|---|---|---|
| Scenario folders and zips are opened from disk (untrusted input, STD-SEC-09) | Limits enforced in main before any byte reaches the renderer: at most 600 entries, 64 MB per entry, 256 MB unpacked in total, compression ratio 200 to 1; entry names must match the bundle path grammar (no `..`, no absolute path, no backslash or drive letter); link entries and Zip64 are rejected; folders are read with `lstat` and links are not followed. Unknown files are ignored and reported. Schema limits: 20,000 units, 50,000 entities, 256 tables, 20,000 rows per table | Z-1; schema tests |
| The renderer can cause file writes | It holds an opaque handle that main created from a dialog the user confirmed or from a library item. Main checks the sender, the handle, every file name against the grammar and every file against the manifest's hash before writing. No channel accepts a path | IPC-1; AS-1 |
| CSV leaves the app and is opened in spreadsheets | Formula leads are rejected at entry (section 3.4), so the stored file is already safe | X-2 |
| User text and symbol output | Text is rendered as text; labels are drawn with `fillText`; a SIDC is digits only by schema, so nothing user-written enters the library's SVG | Schema tests; the M0 lint ban on `dangerouslySetInnerHTML` |
| Autosave holds scenario content outside the user's folder | `<userData>/autosave` is owner-only on Linux (mode 0700); the diagnostics export never includes it; sessions are removed on clean close and offered for deletion, never deleted silently, when older than 30 days | Unit test on the export file list |
| Diagnostics | New events carry counts, sizes and codes only (STD-LOG-02) | The closed event union |
| Catalogue IPC | Queries return catalogue rows only. No side view exists before M9, so the view-leak test (R5 D8) has nothing to filter yet; the channel schemas leave room for the filter | IPC-1 |

**Supply chain.** Three npm packages are admitted, each with a STD-DEP-03 note: mil-sym-ts-web 2.11.1 (Apache-2.0, about 10 MB unpacked, symbology worker chunk only), Immer 11.1.21 (MIT, `app` only), @tanstack/react-virtual 3.14.33 (MIT). No zip dependency is added: `main/storage/zip.ts` is a hand-written container reader and writer over Node's built-in raw deflate, which keeps the limits and the fixed header fields under our control; CRC-32 is a small table-driven function in `domain/bytes/crc32.ts`, shared with the journal. The cargo side is unchanged.

**Offline.** The worker script, the symbol library and the font load from `app://bundle/`. The CSP, the scheme list and the permissions do not change. E-8 runs the zero-request test with the symbology worker active, and spike M3-S1 confirms that the library needs neither `eval` nor a network request.

## 12. Work breakdown

One branch `milestone/m3`, one pull request, one owner review at the end (build plan rule). Tasks are commit series in dependency order. Checkpoints A and B are internal, not owner stops.

| Task | Content | Needs | Proves |
|---|---|---|---|
| T00 | Reconcile the assumptions of section 13.2 with the merged M0 to M2 code; record differences | | |
| T01 | Spikes M3-S1 to M3-S4 as tests; spike report | T00 | |
| T02 | `domain/canon` (JSON, CSV), `bytes/crc32` | | C-1, C-2, P-8 |
| T03 | Units and decimal codec | T02 | D-1, U-1 |
| T04 | Schemas (drawings included), `validate.ts`, builders and arbitraries | T03 | V-1 |
| T05 | Bundle reader and writer (with the notes file, outside the content hash), summary, hashes, assumption document; `scenario validate`, `canon`, `hash` | T04 | H-1, H-2, P-5 |
| T06 | Frozen v0 fixture and `migrateV0ToV1`; `scenario migrate` | T05 | M-1, M-2 |
| T07 | Commands, recipes, ids, `applyCommand`; `scenario replay` | T04 | I-1, P-6 |
| T08 | Compile, layout descriptors, display list; fixture generator and fixtures. **Checkpoint A:** the data layer is demonstrable from the command line | T07 | L-1 to L-3, MM-1 to MM-3 |
| T09 | Main: zip, bundle store, handle table, atomic save, scenario channels | T05, T01 | Z-1, AS-1, IPC-1 |
| T10 | Scenario store with Immer, undo, redo, coalescing | T07 | P-1 to P-4 |
| T11 | Journal, autosave sessions, recovery | T09, T10 | J-1, P-7 |
| T12 | Migration `0004`, queries, three indexers, repositories, `text-fold`, search | T05 | DB-1 to DB-3, P-9, G-1 |
| T13 | `symbology`: icon and label rasterisers, worker, client, icon cache, `SymbolThumb` | T01 | |
| T14 | Unit layer: shaders, instances, projection, atlas, both frame sources, the GeoJSON adapter; benchmarks and the PA-7 measurement. **Checkpoint B:** the render gate is measured | T08, T13 | A-1, A-2, section 5 |
| T15 | Hit testing, selection, drag on the map, `place-unit` | T14, T10 | P-3, E-2 |
| T16 | Order of battle panel and editor, templates, drag by mouse, touch and keyboard | T10, T12, T13 | E-1, E-7 |
| T17 | Capability editor: grid, row panel, import, export, history | T10, T12 | V-2, X-1, X-2, E-3, E-4 |
| T18 | `manage-scenario`: new, open, save, save as, recover | T09, T11 | E-5, E-9 |
| T19 | Declutter control, settings (the switch for single letters and the planner's own keys exist since M02-T170), banner resolver | T14 | |
| T20 | Greek for every namespace, glossary file and report, missing-key check | T16 to T19 | |
| T21 | End-to-end suites in both input modes; accessibility checks | T15 to T20, T25 | E-1 to E-9 |
| T22 | Baseline on the reference machine; budget file entries; counters | T14, T21 | Section 5 |
| T23 | READMEs, AGENTS files, format documents, the ten decision records of section 9 (working numbers 0030 to 0039, final numbers in merge order), the demo script | all | Documentation checks |
| T25 | Drawings in the scenario (before T21): `features/measure` keeps its drawings in the scenario store through a port when a scenario is open, and in the session when none is; opening or creating a scenario with drawings on the map asks whether to take them along. What M1's tools accept is saved whole (section 3.3), with shape, bends, ways and label style: the tools stop at the limits of the schema, in words. Dragging a point still meets `measure.drag.input-latency` of M1 | T05, T10 | P-1, P-5, E-2 |
| T24 | Owner review with the demo script | all | |

## 13. Risks, open questions and fallbacks

### 13.1 Risks

| # | Risk | Fallback |
|---|---|---|
| 1 | mil-sym-ts-web does not run unmodified in a worker, or needs `eval` (unverified, R2 section 14) | Spike M3-S1 first. The main-thread idle rasteriser behind the same port; the atlas fill is a one-off cost, so the frame gate is unaffected |
| 2 | The SIDC lengths the library accepts differ from the schema's 20 or 30 digits | M3-S1 reports them; the regex is corrected before the v1 golden is frozen |
| 3 | The instanced layer misses the gate on the reference machine (unlikely [E]) | Entity labels off by default, no cross-fade, 2 uploads per frame. The GeoJSON adapter can serve static display but not M7 interpolation |
| 4 | The owner declines PA-7 | The GeoJSON adapter becomes the product path behind the same `UnitSymbolPath` port and must pass the same gate alone; smooth motion from M7 is then at risk (PERF-REN-01) |
| 5 | Rename is blocked on Windows by another program | Retry, then the sibling-folder swap of M3-S3; the journal keeps the work in every case |
| 6 | Immer's patch output changes between versions | Version pinned; P-1 and P-4 catch a change; hand-written inverses for the 19 command kinds are the last resort |
| 7 | A very large scenario needs more than 255 icons | Eviction (PERF-FLY-03) and a warning from the key counter; a second texture array if it ever happens in practice |
| 8 | The WebGL context is lost | The layer rebuilds its programs, buffers and textures and asks the worker for the icons again; bitmaps are not kept after upload |
| 9 | Byte-exact undo reuses ids (ADR-0032) | Safe at M3; from M8 runs pin the content hash. Revisit if a feature ever stores an id outside the document |

### 13.2 Assumptions about work this writer could not read

No M1 or M2 plan file existed and the M0 file stops at heading 3. Assumed, and checked by T00: the `defineChannel` and `Result` shapes; the long-press gesture in `shared/ui`; a custom-layer hook on `shared/map-adapter`; `domain/det-math`; the layout descriptor format (IMP-03); the benchmark registration call; the `item`, `index_state`, `index_problem` and `search_fts` tables of migration `0001`. Later plans written in parallel differ in two names: M5 assumes a `history` field in capability rows (it is a history file, change 2 of section 1.5), and M7 calls the frame port `PositionSource` (section 7.5). Neither changes a design.

**From M1 as it was built** (24 December 2026; T00 folds these in).
- *Zip.* M2 writes the guarded reader `main/storage/zip.ts` first, for zipped packs (M02-T28). M3 adds the writer and the limits of section 11 to it. M3 still refuses Zip64, which a pack may need.
- *Dragging a symbol.* Callers claim a drag through an ordered list (`MapPointer.addClaim`): the drawings of M1 first, then the lines and views of M2. Symbols need a place in it: which comes first where a symbol and a drawing lie on one another.
- *Keys.* `Delete` and `Ctrl+Z` act on M1's drawings while nothing else takes them. The unit tree, the grids and undo follow shared decisions 6.3, so that one press never does two things.
- *Symbol path.* M1's timing of 1,000 points has no figure from the reference machine yet (ADR-0052); T14 needs it.

### 13.3 Open questions for the owner

1. **Greek glossary.** When will the doctrinal terms arrive, and who confirms them? Until then every term is marked provisional.
2. **Sides.** The mock-up shows a fourth tab, "Unknown". The schema and the DDL have three sides. Is "unknown" a side (a one-line change to both before v1 is frozen) or only a symbol affiliation? Default: three sides, no fourth tab.
3. **Statuses.** The plan uses placeholder, sourced and validated; the mock-up shows two. Confirm the three, and whether marking a value validated should also require a display name. Default: three; a name is recorded but not required.
4. **Banner.** The default banner text, and confirmation that the placeholder line can never be switched off.
5. **Aggregation scales.** 1:15,000 and 1:30,000 come from the mock-up; 1:5,000 and 1:120,000 are this plan's defaults.
6. **Table definitions.** The mock-up shows six groups of tables with illustrative rows. This plan ships the software and one fictional table that proves the join. Will the owner supply the table definitions (keys, columns, dimensions) together with the values?
7. **M1's drawings.** Answered on 24 December 2026 (card): saved with the scenario from M3 (scope item 14, sections 3.2, 3.3 and 3.7, T25).
8. **Coordinate system.** Answered on 24 December 2026 (card): the chosen system everywhere, also in print, named beside each position (scope item 15). M1's go-to field reads typed degrees as WGS 84 whatever is chosen; T00 says so beside the field or changes it, so that this dialog and that field agree.

## 14. Exit checklist

1. `pnpm check` is green on Windows and Linux: lint with the new fixtures, types, Steiger, unit, property, metamorphic and golden tests, documentation checks.
2. **Gate:** `m3.unit-layer.frame-ms` and its dense variant meet p95 16.7 ms on the reference machine; no budget in the file is exceeded and nothing regresses by more than 15 % (PA-1); the baseline `baselines/M3.<machine>.json` is committed.
3. Every counter of section 5.2 holds exactly.
4. **Migration:** M-1 and M-2 pass (build plan exit).
5. P-1 (undo restores bytes), P-5 (stable saves on both systems), U-1 (wrong unit rejected), V-1 (validated needs a source) and V-2 (placeholder count on screen equals the files) pass.
6. E-1 to E-9 pass by mouse and by touch; F-company loads and renders.
7. The zero-request test and the licence report pass with the three new packages.
8. No translation key is missing in English or Greek; the glossary report is attached to the pull request.
9. Deleting `catalogue.db` and restarting rebuilds the same rows (the rebuild test of DB-21).
10. The spike report for M3-S1 to M3-S4 is filed, with the fallback taken where one was needed; the ten decision records of section 9 are merged with their merge-order numbers, and the symbol path record (working number ADR-0035) holds the numbers of both symbol paths.
11. Drawings made with M1's tools are saved with the scenario, reopen the same and can be undone, and leave the content hash as it was; a unit is placed by a reference in ED50 and in Greek Grid, and the screen names the system.

**Demo script (`docs/demos/m3.md`).**

1. Disconnect the network. Start the app and create a scenario.
2. Under Forces, drag the fictional platoon template onto the tree: 34 entities appear, the header shows the fictional tag and the placeholder count.
3. Re-parent a team by drag, undo, redo; repeat by long-press drag on a touch screen.
4. Drag the platoon onto the map. Zoom out past 1:15,000 and 1:30,000 and watch teams, then squads, then one platoon symbol.
5. Open Capability data tables. Try to mark a value validated with no source (blocked); enter a source (the count drops by one, the history gains a line). Import the semicolon sample file.
6. Save as a folder and copy it. Close, reopen, save again, and diff the two folders: only `meta.json` differs. `pnpm tools scenario hash` prints the same three hashes for both.
7. Switch to Greek and search for "λοχ".
8. End the process during an edit, restart, and recover the session.
9. Load F-1000-typical with the synthetic source, open the performance overlay and read the p95 frame time; then load F-company.

