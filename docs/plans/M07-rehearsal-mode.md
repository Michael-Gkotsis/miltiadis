# M7 Rehearsal mode: technical plan

**After M2** (26 December 2026): [`after-M2.md`](after-M2.md) says which names, shapes and limits of M2 differ from the text below, and is right where they do. T00 reads it first.

**Part** (shared decisions 2.20, `map-projects.md`): tactical. Where this plan says scenario bundle or `.scn`, it means the project file.

Written 9 December 2026; headings 1 to 3 reconciled on 10 December 2026 with the finished M0 to M6 plans, whose names, paths and formats are used throughout. This plan follows `00-shared-decisions.md` (binding) and the approved build plan (`build-plan/01-milestones.md`, section M7). It covers software only. Rehearsal mode plays the planner's own plan on the terrain so that timings can be checked. Nothing is adjudicated and nothing is predicted.

Evidence labels used below: **[A]** arithmetic shown here, **[E]** an estimate to be confirmed by benchmark, **[U]** unverified. Research ids (`STD-…`, `PERF-…`, `SIM-…`, `WASM-…`, `IMP-…`, `DB-…`) point into `research/R1` to `R5`.

Abbreviations: SoA is structure of arrays (one typed array per field). A binary angle is a 16-bit heading with 65,536 units per turn, 0 at grid north, increasing clockwise. COA is course of action. FSD is Feature-Sliced Design. ADR is architecture decision record. H-hour is the plan's reference time. UTM is Universal Transverse Mercator. GC is garbage collection.

---

## 1. Outcome and scope

### 1.1 Goal

Animate the plan on the terrain, with no adjudication. Units move along their planned movement legs, in their formations and movement techniques, at the times the synchronisation matrix gives them. The planner watches, pauses, steps and scrubs, and reads a timing check of plan against rehearsal.

M7 is also the first user of three parts the simulation core (M8) reuses unchanged: the tick clock with its phased schedule, the entity store in shared memory, and the shared position buffers that feed the map.

### 1.2 In scope

| Build-plan item | Where it lands in this plan |
|---|---|
| Work package 1: tick clock, entity arrays, plan playback (`sim`) | Sections 2, 3.4, 4.1 to 4.6 |
| Work package 2: formation offsets as doctrine data (`domain`) | Sections 3.1, 4.3 |
| Work package 3: shared position buffer and interpolated drawing (`app:shared/worker-client`, `app:widgets/map-canvas`) | Sections 3.4, 4.8, 4.9 |
| Work package 4: Rehearse page and first time slider (`app:pages/rehearse`, `app:widgets/time-slider`) | Section 8 |
| Scope: animation by the synchronisation matrix, formations, movement techniques, time slider | Sections 4.2 to 4.5, 8 |
| Data: formation templates; no run is saved | Sections 3.1, 3.5 (keyframes stay in memory) |
| Tests: arrival within one tick; no entity enters an impassable cell; first position-stream digest across runtimes; run, pause and scrub by drag in both input modes | Section 10 |
| Gate: 1,000 entities animating at p95 16.7 ms; scrub in 100 ms | Section 5 |
| Verification: a leg planned faster than its route estimate raises a conflict and is never silently sped up | Sections 4.2, 10.1 |
| Rule: the aggregate-company fixture loads and renders | Section 10.5 |

### 1.3 Out of scope

Detection, fire, perception, random draws, commands with delays, the event log, the track file, saved runs, per-side views (the buffer design for them is in; the views arrive at M9), enemy reactions, replay of a saved run (M12). Outcome models are the owner's and appear nowhere in this plan.

### 1.4 What M7 receives (from the finished M0 to M6 plans)

One adapter, `pages/rehearse/model/build-plan-input.ts`, is the only code that reads scenario records; if a merged name differs from the plan text, that file changes and nothing else. Task T00 (section 12) checks each row against the merged code.

| From | What M7 relies on (source) |
|---|---|
| M0 | Cross-origin isolated `app://` origin and `SharedArrayBuffer`; `createWorkerClient` in `shared/worker-client` as the only `new Worker` (M0 7.6); the `Hasher` port, `HasherFactory` and `createWasmHasherFactory` (M0 7.1, 7.2); `assertLittleEndian()`; `budgets.json`, `pnpm bench:gate` and operation counters (M0 3.2, 5.5, 5.6); the performance overlay (IMP-18); the SHA-256 golden harness on Node 24, Node 26 and Electron |
| M1 | `PackFrame`, `gridMmFromGeodetic` and `geodeticFromGridMm` (M1 4.4, 7.1); the long-press recognizer (M1 4.11) |
| M2 | The one shared `WebAssembly.Memory` created by `shared/worker-client/terrain-host.ts`, with 4 MiB at `0x01C0_0000` reserved for the sim (M2 3.5); worker blocks with private stacks; the layout descriptor files `domain/src/layout/*.layout.ts` and their generator (IMP-03); `domain/src/det-math`: `divFloor`, `isqrt53`, `sinQ15`, `cosQ15`, `atan2Bam32` (M2 4.2); the grid frame (south-west origin, `cellMm`, 512-cell tiles; M2 3.1) |
| M3 | Ids from the one scenario counter; `Unit`, `Entity` (positions as `LatLonE8`, heading as a 16-bit binary angle), `EntityType`, `Side`; `EntityTypeTable`, `ForceTable`, `UnitTable` in the layout descriptor format, with `maxSpeedMmPerS` as a compiled column (M3 3.9); the unit layer behind the `UnitFrameSource` port, whose instance record already has `prev`/`curr` fields and whose shader already has `u_alpha` (M3 4.7, 7.5); aggregation by display level (M3 4.6); fixtures F-platoon, F-company, F-1000 |
| M4 | Phases, tasks, decision points and branches with structured triggers, courses of action, the synchronisation matrix model |
| M5 | `RouteV3` with `movementType` (whose `moveClass` indexes the compiled tables) and `inputsHash`; `LegResultV3` per route leg with `status`, `timeS {min, nominal, max}` and `path` as level-0 cell pairs; cost tiles through `MobilityService.ensureTiles('cost', moveClass, tiles)`, palette index 255 meaning impassable (M5 3.3, 3.5, 7.2) |
| M6 | `MovementLegV4` (`coaId`, `unitId`, `routeId`, `phaseId`, `startUtcS`, `endUtcS`, `formationId`, `techniqueId`, `childFormations`); `TimePlanV4.hHourUtcS`; `FireControlElementV4` active times; the doctrine pack slot `formations.json` (kind `doctrine-formations`, schema owned here, loaded by `domain/src/doctrine/load.ts`, indexed by `0005_doctrine`); the legs-table mark "planned time shorter than the estimate's minimum", whose rule M7 reuses (M6 1.5, 3.1 to 3.3, 8.1) |

### 1.5 What M7 hands on

| To | Part | Contract |
|---|---|---|
| M8 | `TickClock`, schedule table and validator, `step()` kernel shell | M8 adds rows and columns; it does not change the four phases or the clock |
| M8 | Entity store layout, handles, id-ordered iteration | Columns are appended; the layout hash changes; no column moves |
| M8 | Cell walk along a move (sampling inside a tick) | M8 adds crossing times to the same walker (SIM-KRN-07) |
| M8, M12 | Keyframe ring, position-stream canonical bytes, per-tick state hash | M8's track and snapshots replace them for saved runs; the golden stays as a regression guard |
| M9 | Three display slots, `DisplayProjector`, pacing shell, worker protocol, time slider, transport controls | M9 adds a side projector, the command ring and the full speed controller |

### 1.6 Changes against the build plan, and why

Nothing in the build plan's M7 section is dropped. These are the differences.

| # | Change | Why | Source |
|---|---|---|---|
| 1 | Positions are published through three buffers with a sequence check, not two with an index flip | With two buffers the writer reuses a buffer the reader still needs; at 60 times speed that tears frames | Shared decisions 3.4, 3.9 item 5; PERF-MEM-02; R3 C5 |
| 2 | The renderer never maps the store. It maps a display buffer that a projector inside the worker fills | The position buffer would otherwise be a ground-truth channel into the window; M9 side views need the filter at this point | Shared decisions 3.4; SIM-PER-03 (C6) |
| 3 | The entity store lives inside the shared `WebAssembly.Memory` (the region M2 reserved), with offsets generated for TypeScript and Rust from one descriptor. A 20-line Rust probe proves both languages read the same offsets. The control words and the three display slots live in a separate `SharedArrayBuffer` that the sim worker creates | M8's Rust visibility service reads the store columns, so proving the layout now retires that risk one milestone early. The renderer already holds the Wasm memory (M2 2.5, step 4), so anything the window may map must sit outside it | WASM-12, IMP-03, R4 section 14; SIM-PER-03 |
| 4 | Playback itself stays TypeScript; no Rust kernel is added | The kernel language table puts tick orchestration and movement in TypeScript; 1,000 entities cost microseconds | Shared decisions 3.1; R4 section 2 |
| 5 | The digest is SHA-256 over canonical bytes in digest-chained segments | Settled for every run digest | Shared decisions 3.2 |
| 6 | Entity row is 56 bytes, not the 48 in `03-performance.md` | Intent columns for the phased tick and the formation slot columns; 56 KB at 1,000 entities still fits a CPU cache [A] | Section 3.4 |
| 7 | Added: a full silent pass over the plan at load ("pre-roll") that records keyframes | Without it a first scrub to the far end of a three-hour plan would need 10,800 ticks and miss 100 ms | Section 4.7 |
| 8 | Added: a passability mask per movement class, built once per plan by the terrain service | The tick then needs no terrain tiles, no pins and no waiting, and the "no impassable cell" rule is checked on every move | Section 4.4 |
| 9 | Added: a zero-collection gate on the tick and exact operation-count gates | Adopted improvements | IMP-10; PERF-DOD-05; PERF-MSR-03 |
| 10 | Added: budgets the build plan does not state (tick time, plan load, pre-roll) | PA-1 asks for a budget per metric | Section 5 |
| 11 | Added: conflict kinds beyond "planned faster than estimate" (overlap, gap, impassable route, late start) | Playback needs a defined, visible rule for each; none may be silent | Section 4.2 |
| 12 | Brought forward in minimal form: a speed selector (fixed list) and "step to next script item" | The approved mock-up shows "10× speed" and a step button on this screen; a plan of hours cannot be checked at real time. The full controller that reports the achieved factor stays at M9 | Mock-up "Rehearsal: digital sand table"; PERF-UI-03 |
| 13 | Added, owner may decline: rehearsal notes saved as a small sidecar file in the scenario bundle | The approved mock-up has a "Notes from this rehearsal" box; "no run is saved" is unaffected | Section 3.8; open question 1 |
| 14 | No database migration | Formation templates are already indexed by M6's doctrine pack indexer as `template` rows of kind `formation` (`0005_doctrine`) | DB-58; M6 3.3 |

Effect on size: the build plan calls M7 "M". Items 2, 3, 7 and 8 add about 15 to 20 % [E]. It remains a medium milestone, at the upper end.

---

## 2. Architecture

### 2.1 Packages, crates and slices

| Unit | Role in M7 | New or changed |
|---|---|---|
| `domain` | Formation and technique schemas and their compiled tables; plan-input schema; conflict types; script compiler; the layout descriptor of the sim store and display buffer; display reader; position-stream encoder; rehearsal-notes schema. M3's `EntityTypeTable` is reused unchanged | Changed |
| `terrain` | `buildPassabilityMaskTile` and the service call that returns mask tiles | Changed (one small function) |
| `sim` | Clock, schedule, kernel shell, entity store, plan compiler, playback systems, display publisher and projector, keyframe ring, pacing shell, worker host, digest tap, reference playback for tests | New content (the package exists empty since M0) |
| `symbology` | None | Unchanged |
| `app` | Sim worker entry; sim client and display source in `shared/worker-client`; interpolation in the unit layer; time-slider widget; Rehearse page | Changed |
| `tools` | Benchmarks; `rehearsal-digest` and `rehearsal-check` commands; fixture generator; layout generator input | Changed |
| `crates/sk-core`, `crates/kernels-wasm` | Generated layout constants for the sim store (`sk-core` holds the sim kernels since M0); `sk_store_checksum` probe export | Changed (probe only) |

FSD applies to `app/src/renderer` only (STD-FSD-08, -09). Following "pages first" (STD-FSD-03), the session store and the panels start inside `pages/rehearse`. Only the time slider is a widget from day one, because the Simulate and Review pages reuse it (R1 section 11 keeps widgets for exactly this case). No new feature slice is created at M7; M9 creates `features/control-time` when the second consumer exists.

### 2.2 Processes and threads

| Thread | Work in M7 | Never does |
|---|---|---|
| Renderer main | React, MapLibre, one frame callback that reads the display slots, projects, aggregates and uploads once per published tick | Wait on anything; step the sim; touch the store |
| Sim worker (one) | Compile plan, pre-roll, step ticks, publish display slots, hold keyframes | Read the DOM, use timers, allocate inside a tick |
| Terrain workers (existing pool) | Build mask tiles during plan load; idle afterwards | Run during playback |
| Main process | Nothing new except reading and writing the notes sidecar through the existing storage bridge | |

On four cores this is the worker plan of shared decisions 3.5: one sim worker, one or two terrain workers that are idle while a rehearsal plays, MapLibre's own worker.

### 2.3 Ports (STD-PAT-06, STD-PAT-15)

All ports are interfaces in `sim/src/ports/` (or `domain` where shared), passed in at one composition root per runtime: `app/src/workers/sim.worker.ts`, the command-line tool, and each test.

| Port | Purpose | App adapter | Node and test adapter |
|---|---|---|---|
| `PassabilityPort` | Return mask tiles for a movement class and a list of tiles | Message round trip to the renderer, which asks the terrain pool | Direct call into `terrain` with an in-memory tile source |
| `WallClockPort` | Wall time in milliseconds for pacing only | `performance.timeOrigin + performance.now()` | Fake clock |
| `SleepPort` | Interruptible sleep until the next tick is due | `Atomics.wait` on the wake word (PERF-MEM-11) | Fake; the command line never sleeps |
| `DisplaySink` | Receive committed state for projection | `SlotPublisher` over the shared display region | Same over a plain `SharedArrayBuffer`; or the null sink |
| `KeyframeSink` | Receive committed state every tick, keep every K-th | `KeyframeRing` | Same; or null |
| `StreamSink` | Receive committed state for the position-stream digest | Null unless a digest is requested | `PositionStreamTap` |
| `HasherFactory` (M0) | Streaming SHA-256 for the position-stream digest | `createWasmHasherFactory` over `sk_sha256_compress` (M0) | `sha256-node` in `tools`; `sha256-ts` reference in tests |

The kernel knows no wall clock (SIM-KRN-11). `crypto` and `performance` stay banned globals in `sim`; the worker entry in `app` supplies them. All three hashers are M0's and pass its known-answer suite, so the digest is one function in every runtime (SIM-LOG-04).

### 2.4 Module map

```
packages/domain/src/
  doctrine/formations.ts                  Zod: SlotRole, FormationTemplate, MovementTechniqueTemplate, DoctrineFormationsV1
  doctrine/compile-formations.ts          templates -> FormationTable, TechniqueTable (flyweight tables)
  doctrine/load.ts                        (M6, extended) parses formations.json and checks it
  compile/entity-type-table.ts            (M3, unchanged) EntityTypeTable with maxSpeedMmPerS (PERF-FLY-01)
  rehearsal/plan-input.ts                 Zod schema: RehearsalPlanInput; canonical bytes and hash
  rehearsal/conflict.ts                   RehearsalConflict, RehearsalNote unions
  rehearsal/compile-script.ts             phases, decision points, events -> ScriptStep[]
  rehearsal/rehearsal-notes.ts            Zod schema of the sidecar file
  layout/sim-regions.layout.ts            layout descriptor: sim.store (Wasm memory), sim.ctrl and sim.display (own buffer)
  layout/sim-regions.gen.ts               GENERATED offsets, sizes, layout hash
  display/display-reader.ts               readDisplayPair(): the sequence-checked copy
  digest/position-stream.ts               canonical header and tick-record encoder; chain rule
  display/display-buffer.ts               DisplayBufferView, attachDisplayBuffer (section 7.5)
  det-math/bam16.ts                       bam16FromVector(dx, dy): top 16 bits of atan2Bam32, clockwise from grid north
doctrine/sample-fictional/formations.json (M6 built-in pack) the fictional templates, as data

packages/terrain/src/
  passability/mask-tile.ts                buildPassabilityMaskTile(costTile, impassable, outBits)
  service/passability-service.ts          maskTiles(classId, tiles[]) on the terrain worker API

packages/sim/src/
  kernel/tick-clock.ts                    TickClock
  kernel/schedule.ts                      SystemSpec, validateSchedule, canonical form
  kernel/schedule.rehearsal.ts            the M7 table
  kernel/schedule-hash.gen.ts             GENERATED hash of the table
  kernel/kernel.ts                        createKernel(): step(), restore(), counters
  store/entity-store.ts                   createStore/attachStore, StoreColumns, id order
  store/handle.ts                         makeHandle, isAlive
  playback/compiled-plan.ts               table types
  playback/compile-plan.ts                RehearsalPlanInput -> CompiledPlan + conflicts
  playback/path.ts                        pointOnPath, distance and heading tables
  playback/bounds.ts                      technique -> bound table
  playback/passability-mask.ts            PassabilityMask, cellIsBlocked, chordIsClear
  playback/systems/plan-bind.ts           read phase
  playback/systems/legs-advance.ts        read phase
  playback/systems/move-intent.ts         intent phase
  playback/systems/move-commit.ts         commit phase
  playback/systems/emit.ts                commit phase, sinks
  display/slot-publisher.ts               three-slot writer
  display/projector.ts                    DisplayProjector, PlanProjector
  snapshot/keyframe-ring.ts               in-memory keyframes (Memento)
  digest/position-stream-tap.ts           StreamSink that hashes segments
  digest/state-hash32.ts                  per-tick 32-bit state hash (TypeScript reference of the Rust probe)
  worker/protocol.ts                      message unions, Zod for init and load-plan
  worker/pacing-shell.ts                  accumulator loop
  worker/sim-worker-host.ts               message dispatch, lifecycle
  ports/*.ts
  counters.ts                             OpCounters block
  testing/reference-playback.ts           slow, obvious reference (SIM-VV-05)
  testing/fixtures.ts, testing/arbitraries.ts
  index.ts, worker.ts, testing.ts         the three entry points (STD-TS-11)

packages/app/src/
  workers/sim.worker.ts                   thin entry: builds ports, calls @miltiadis/sim/worker
  renderer/shared/worker-client/sim-client.ts        creates the worker, typed requests, wake word
  renderer/shared/worker-client/live-display-source.ts  reads slots, owns FramePair buffers
  (M1's frame bus in shared/map-adapter gains one callback; no new file; PERF-UI-03)
  renderer/widgets/map-canvas/unit-layer/frame-source.ts      (M3) + LiveUnitFrameSource over the display slots
  renderer/widgets/map-canvas/unit-layer/shaders.ts           (M3) + heading interpolation and the HOLD rule
  renderer/widgets/map-canvas/unit-layer/project.ts           (M3) + grid-millimetre path through a control grid
  renderer/widgets/map-canvas/unit-layer/instances.ts         (M3) fills prev and curr from a FramePair
  renderer/widgets/time-slider/{ui,model,index.ts}
  renderer/pages/rehearse/{ui,model,index.ts}

packages/tools/src/
  cli/rehearsal-digest.ts, cli/rehearsal-check.ts
  fixtures/gen-rehearsal-fixtures.ts
  bench/cases/sim.rehearsal.*.bench.ts, bench/app/rehearsal.*.ts

crates/sk-core/src/sim_layout_gen.rs      GENERATED (M2's terrain layout stays in crates/tk-core)
crates/sk-core/src/store_probe.rs         checksum over three columns
crates/kernels-wasm/src/lib.rs            + sk_store_checksum export
```

### 2.5 Data flow

**Load.** The page builds a `RehearsalPlanInput` from the scenario store: units, entities, resolved entity types, legs, phases, decision points and timed events. Unit and entity positions go from `LatLonE8` to grid millimetres once with M1's `gridMmFromGeodetic` (deterministic, in `domain`); route paths are already level-0 cells (M5) and become cell-centre millimetres; leg times go from UTC seconds to plan milliseconds relative to the plan start (section 3.2). The sim client posts it; route vertices travel as transferred `Int32Array`s (PERF-MEM-06). The worker validates it with Zod, compiles it (section 4.2), asks for mask tiles through `PassabilityPort`, finishes the conflict list, fills the store, and pre-rolls the whole plan silently to record keyframes and rehearsed arrival times. It answers `plan-loaded` with a summary, the conflicts, the script and the timing table, then restores tick 0 and publishes it. The display buffer itself was handed over once, in the `ready` reply to `init` (section 7.7).

**Play.** The pacing shell steps the kernel when wall time says a tick is due. Each `step()` runs the schedule: bind, advance legs, intent, resolve, commit, emit. Emit hands committed state to the projector, which fills the next display slot in the display buffer and publishes its sequence number with one atomic store. No message is sent per tick (PERF-MEM-07). The renderer's frame callback (through M3's `UnitFrameSource.latest()`) sees a new sequence number, copies the last two slots under a sequence check, projects and uploads the instance buffer once, and from then until the next tick changes only one uniform per frame.

**Scrub.** A slider drag writes the target tick into a control word. The worker restores the nearest keyframe at or before it, re-steps silently, publishes with a discontinuity flag and acknowledges.

**Leave.** `unload` zeroes all three display slots and frees the plan. The worker stays alive for the next page that needs it.

---

## 3. Data design

### 3.1 Formation and movement-technique templates (doctrine data)

Templates are documents inside a doctrine pack (M6 3.2): one file `formations.json`, CPF-1 canonical JSON, `kind: "doctrine-formations"`, `schemaVersion: 1`. The built-in pack `doctrine/sample-fictional/` ships fictional templates, each flagged `fictional: true` with `source: "placeholder"`. Real spacing values are doctrine content for the owner to supply through an editable pack.

```ts
export const SlotRole = z.enum(['lead', 'hq', 'element', 'weapons', 'trail', 'any']);

export const FormationTemplate = z.strictObject({
  id: z.string().regex(/^fmn\.[a-z0-9.-]+$/),            // 'fmn.wedge.team'
  version: z.number().int().min(1),
  name: Localised,                                        // M3 { en, el }: pack content, like M6's drill names
  echelon: z.enum(['team', 'squad', 'section', 'platoon', 'company']),
  fictional: z.boolean(),
  source: z.string().max(200),
  slots: z.array(z.strictObject({
    role: SlotRole,
    lateralDm: z.number().int().min(-32768).max(32767),   // decimetres; positive is right of travel
    alongDm: z.number().int().min(-32768).max(0),         // decimetres; 0 is the lead, negative is behind
    group: z.union([z.literal(0), z.literal(1)]),         // bounding group
    childFormationId: z.string().optional(),              // formation of the sub-unit placed in this slot
  })).min(1).max(256),
  overflowAlongStepDm: z.number().int().min(1).max(1000), // spacing for children beyond the last slot
});

export const MovementTechniqueTemplate = z.strictObject({
  id: z.string().regex(/^tech\.[a-z0-9.-]+$/),
  version: z.number().int().min(1),
  name: Localised,
  kind: z.enum(['travelling', 'travelling-overwatch', 'bounding-alternate', 'bounding-successive']),
  groupIntervalDm: z.number().int().min(0).max(32767),    // extra interval behind group 0, overwatch only
  boundSpacingDm: z.number().int().min(10).max(32767),    // distance between successive halt positions
  fictional: z.boolean(),
  source: z.string().max(200),
});

export const DoctrineFormationsV1 = z.strictObject({
  kind: z.literal('doctrine-formations'), schemaVersion: z.literal(1),
  formations: z.array(FormationTemplate).max(256),        // sorted by id (CPF-1); ids unique
  techniques: z.array(MovementTechniqueTemplate).max(32),
});
```

`doctrine/load.ts` (M6) adds the cross-file checks for this file: ids unique; every `childFormationId` exists; the child graph is acyclic; a bounding technique is used only with a formation whose slots use both groups (else a `ValidationIssue`). Every field has a `.describe()` text in the real schema (STD-CMT-21); it is omitted here for space. Decimetres in `int16` give a reach of 3.27 km at 0.1 m, enough for a company and exactly the `Int16Array` pairs of PERF-FLY-05.

**Compiled form (the flyweight tables).** `compileDoctrineTables()` turns the templates in use into dense, immutable columns indexed by a small integer:

```ts
export interface FormationTable {
  readonly count: number;
  readonly slotStart: Uint16Array;     // [formationIdx .. count]; slots of f are slotStart[f] .. slotStart[f+1]-1
  readonly lateralDm: Int16Array;      // [slot]
  readonly alongDm: Int16Array;        // [slot]
  readonly group: Uint8Array;          // [slot] 0 or 1
  readonly role: Uint8Array;           // [slot] index into SlotRole
  readonly childFormation: Uint16Array;// [slot] formationIdx or 0xFFFF
  readonly overflowAlongStepDm: Uint16Array; // [formationIdx]
}
export interface TechniqueTable {
  readonly count: number;
  readonly kind: Uint8Array;           // [techniqueIdx] 0..3 in schema order
  readonly groupIntervalDm: Uint16Array;
  readonly boundSpacingDm: Uint16Array;
}
```

Indices are assigned in ascending template id (code-unit order), never in load order (PERF-FLY-04 pitfall). M6's doctrine pack indexer already writes one `template` row of kind `formation` per formation (`0005_doctrine`, DB-58); techniques are not catalogued because the `template.kind` check has no such value and nothing searches them.

### 3.2 Plan input (worker start-up message; validated once, STD-TS-17)

```ts
const Ms = z.number().int().min(0).max(172_800_000);          // plan time, at most 48 h
const Mm = z.number().int().min(0).max(2_000_000_000);

export const RehearsalPlanInput = z.strictObject({
  kind: z.literal('rehearsal-plan-input'), schemaVersion: z.literal(1),
  scenarioId: z.string(), coaId: z.string(), planRevision: z.number().int(),
  tickMs: z.union([z.literal(250), z.literal(500), z.literal(1000)]),
  planStartUtcS: z.number().int(),                             // plan time 0; the earliest leg start, rounded down to a minute
  hOffsetMs: z.number().int(),                                 // plan time 0 minus H-hour (TimePlanV4.hHourUtcS)
  endMs: Ms,
  frame: z.strictObject({ packHash: z.string(), cellMm: z.number().int().min(250),   // M2 grid frame; mm from its south-west origin
                          tilesX: z.number().int(), tilesY: z.number().int() }),
  entityTypes: z.array(z.strictObject({ typeId: z.number().int(),                    // M3 TypeId; row order = EntityTypeTable order
                          maxSpeedMmPerS: z.number().int().min(1), symbol: z.number().int() })),
  units: z.array(z.strictObject({ id: z.number().int(), parentId: z.number().int().nullable(),
                          order: z.number().int(), role: SlotRole, defaultFormationId: z.string(),
                          posMm: z.tuple([Mm, Mm]), facing: z.number().int().min(0).max(65535) })),
  entities: z.array(z.strictObject({ id: z.number().int(), unitId: z.number().int(), typeId: z.number().int(),
                          side: z.number().int().min(0).max(3), rehearsed: z.boolean(),           // M3 Side: friendly 0, enemy 1, neutral 2
                          posMm: z.tuple([Mm, Mm]).optional() })).max(4096),
  paths: z.array(z.strictObject({ id: z.number().int(),                               // M5 RouteId
                          moveClass: z.number().int().min(0).max(15),                 // the route's movement type (M5 MovementTypeV3)
                          status: z.enum(['ok', 'no-route', 'stale', 'none']),        // 'stale': inputsHash differs; 'none': not computed
                          vertices: z.instanceof(Int32Array),                         // x0,y0,x1,y1,… mm, cell centres of M5's path
                          estimate: z.array(z.strictObject({ toVertex: z.number().int(),   // one per M5 route leg
                                    minMs: z.number().int().min(1), nominalMs: z.number().int().min(1),
                                    maxMs: z.number().int().min(1) })) })),
  legs: z.array(z.strictObject({ id: z.number().int(), unitId: z.number().int(), pathId: z.number().int(),   // M6 LegId
                          startMs: Ms, endMs: Ms, formationId: z.string(), techniqueId: z.string(),
                          childFormations: z.record(z.string(), z.string()).optional() })),
  phases: z.array(z.strictObject({ id: z.string(), name: z.string(), startMs: Ms })),
  script: z.array(z.strictObject({ id: z.string(), kind: z.enum(['phase', 'decision-point', 'event', 'branch']),
                          atMs: Ms, title: z.string(), text: z.string(), active: z.boolean() })),
  doctrine: z.strictObject({ formations: z.array(FormationTemplate), techniques: z.array(MovementTechniqueTemplate) }),
});
```

A "route leg" is M5's stretch between two waypoints (`LegResultV3`), carrying a time range. A "movement leg" is M6's planned move of one unit along a route between two times (`MovementLegV4`). `paths[].estimate` lists the route legs by the vertex each ends at, with `timeS` converted to milliseconds. Leg times convert as `startMs = (startUtcS − planStartUtcS) × 1000`. The adapter keeps only the selected course of action's legs. `rehearsed: false` marks entities that are shown but do not follow a plan (for example a templated opposing unit); they stay where the scenario placed them and are drawn dimmed.

The input has a canonical byte form (the M3 canonical JSON writer, with typed arrays written as integer arrays) and `planInputHash` is its SHA-256. The worker caches the compiled plan under that hash, so returning to the page with an unchanged plan costs nothing.

### 3.3 Compiled plan (worker heap, immutable after load)

All columns are typed arrays allocated once at load. None is in shared memory, because no other thread reads them.

| Table | Columns | Note |
|---|---|---|
| Path (flyweight: shared by every leg on the same route) | `vx`, `vy: Int32Array` (mm); `cumMm: Int32Array`; `segHeading: Uint16Array`; `pathStart: Int32Array` (first vertex per path) | `cumMm` uses floor integer square roots; `segHeading` from `atan2` to a binary angle, computed once |
| Profile (per path) | `profDistMm`, `profRawMs: Int32Array` | Cumulative fastest-estimate time against distance, piecewise linear |
| Leg | `legPath`, `legTechnique`, `legUnit: Uint16Array`; `legPlanStartMs`, `legPlanEndMs`, `legStartMs`, `legEndMs`, `legFromMm`, `legToMm`, `legRawMs: Int32Array`; `boundStart: Int32Array` | `legStartMs`, `legEndMs` are effective times after the rules of section 4.2; `legRawMs` is the fastest-estimate time over the leg |
| Bound (per leg) | `bGroup: Uint8Array` (0, 1 or 255 for both); `bFromMm`, `bToMm`, `bOtherMm`, `bStartMs`, `bEndMs`, `bRawFromMs`, `bRawDurMs: Int32Array` | Section 4.3 |
| Binding (per entity, sorted by start) | `bindStartMs: Int32Array`; `bindLeg: Uint16Array`; `bindLatMm`, `bindAlongMm: Int32Array`; `bindGroup: Uint8Array`; `bindFirst: Int32Array` (first binding per slot) | Flattened formation offsets for that entity on that leg |
| Types (flyweight) | `maxSpeedMmPerS`, `stepCapMm: Int32Array`; `symbol: Uint16Array` | Read from M3's `EntityTypeTable`; `stepCapMm = floor(maxSpeedMmPerS × tickMs / 1000)` |

Declared ranges (asserted at compile, STD-TS-14): a leg lasts at most 2^26 ms (18.6 h) and a profile segment is at most 2^26 mm long, so every product in section 4 stays below 2^52 [A: 2^26 × 2^26].

### 3.4 Shared memory layout (byte by byte)

Three regions are added to the layout descriptor (`domain/src/layout/sim-regions.layout.ts`), which makes it **layout version 4** (M2 is 2, M5 is 3); the version history and the final table are in M8 section 3.8, where `sim.store` keeps reservation offset 0 and grows in place, and the reservation grows to 32 MiB in v5. The generator (IMP-03, M2's `gen-layout.ts`) emits `sim-regions.gen.ts`, `crates/sk-core/src/sim_layout_gen.rs` and the layout hash that both languages check at attach (PERF-MEM-01, WASM-11). All multi-byte values are little-endian; the app calls M0's `assertLittleEndian()` at start (SIM-DET-08). Capacity is fixed at 4,096 entities and never grows (WASM-14); a plan with more is refused at load with a `UserError`.

| Region | Lives in | Absolute offset | Size | Who maps it |
|---|---|---|---|---|
| `sim.store` | The shared `WebAssembly.Memory`, region M2 reserved | `0x01C0_0000` | 229,440 bytes; the rest of the 4 MiB (3,964,864 bytes) stays free for M8's appended columns and structures | Sim worker; Rust kernels from M8. Never the renderer |
| `sim.ctrl` | The display buffer, a separate `SharedArrayBuffer` created by the sim worker and posted to the renderer once | 0 | 256 bytes | Sim worker, renderer |
| `sim.display` | Same buffer | 256 | 246,016 bytes | Sim worker writes, renderer reads |

The store is last in the reserved region so that M8 can append columns without moving anything [A: 0x0040_0000 − 229,440 = 3,964,864]. The renderer must never construct a view over `sim.store`; a lint rule bans importing the store offsets from `app/src/renderer` (section 9), and from M9 the side-view leak test covers the display buffer (SIM-PER-03).

**Region `sim.ctrl`: 256 bytes, 64 `Int32` words.** Every word is read and written through `Atomics`.

| Word | Name | Writer | Meaning |
|---|---|---|---|
| 0 | `MAGIC` | worker, once | `0x4C544353` ("SCTL") |
| 1 | `LAYOUT_HASH` | worker, once | Must equal the generated hash, or the client refuses to attach |
| 2 | `WAKE` | client | Incremented and notified after every posted message and every seek write; the worker sleeps on it |
| 3 | `MSG_POSTED` | client | Count of messages posted; the pacing loop yields while it differs from the count handled |
| 4 | `SEEK_TICK` | client | Latest requested tick |
| 5 | `SEEK_GEN` | client | Incremented per seek request (latest wins) |
| 6 | `SEEK_ACK` | worker | `SEEK_GEN` value of the last seek completed and published |
| 7 | `STATE` | worker | 0 idle, 1 loading, 2 ready, 3 playing, 4 paused, 5 seeking, 6 ended, 7 failed |
| 8 | `CUR_TICK` | worker | Tick of the committed state |
| 9 | `END_TICK` | worker | Last tick of the plan |
| 10 | `TICK_MS` | worker | Tick length |
| 11 | `SPEED_REQ_Q8` | worker | Requested speed factor × 256 |
| 12 | `SPEED_ACH_Q8` | worker | Factor achieved over the last wall second × 256 |
| 13 | `PREROLL_TICK` | worker | Pre-roll progress |
| 14 | `DROPPED_MS` | worker | Wall time dropped because ticks could not keep up (ticks are never dropped) |
| 15 | reserved | | 0 |
| 16 to 31 | `TICK_HIST[16]` | worker | Tick-duration histogram; bucket i counts ticks of 2^i to 2^(i+1) microseconds, the last bucket is open (PERF-MSR-05) |
| 32 to 47 | `OPS[16]` | worker | Operation counters, low 32 bits (section 5.5) |
| 48 to 63 | reserved | | 0 |

**Region `sim.store`: 229,440 bytes.** A 64-byte header, then one column per field. Columns are ordered by element size so each starts on a 64-byte boundary [A: 64 + 8 × 16,384 + 8 × 8,192 + 8 × 4,096 = 229,440; 56 bytes per entity].

Header, as `Uint32` words: 0 `MAGIC` `0x52545345` ("ESTR"); 1 layout version (1); 2 layout hash; 3 capacity (4,096); 4 `count` (rows in use); 5 `tick`; 6 `tickMs`; 7 to 15 reserved.

| Offset | Column | Type | Units and meaning | Written by |
|---|---|---|---|---|
| 64 | `stableId` | `u32` | Scenario entity id; never reused | load |
| 16,448 | `posX` | `i32` | mm east of the grid frame's south-west origin (M2 3.1), committed | `move.commit` |
| 32,832 | `posY` | `i32` | mm north of that origin, committed | `move.commit` |
| 49,216 | `nextX` | `i32` | Intent for the end of this tick | `move.intent` |
| 65,600 | `nextY` | `i32` | Intent | `move.intent` |
| 81,984 | `slotLatMm` | `i32` | Current formation slot, lateral, positive right | `plan.bind` |
| 98,368 | `slotAlongMm` | `i32` | Current formation slot, along the path, 0 or negative | `plan.bind` |
| 114,752 | `segCursor` | `i32` | Cache: last path segment used; pure, not part of any keyframe | `move.intent` |
| 131,136 | `heading` | `u16` | Binary angle, committed | `move.commit` |
| 139,328 | `nextHeading` | `u16` | Intent | `move.intent` |
| 147,520 | `typeId` | `u16` | Flyweight reference: row of M3's `EntityTypeTable` | load |
| 155,712 | `generation` | `u16` | Slot generation (12 bits used); 0 throughout M7 because no slot is reused | load |
| 163,904 | `unitIdx` | `u16` | Dense index of the entity's lowest unit | load |
| 172,096 | `legIdx` | `u16` | Current leg, `0xFFFF` for none | `plan.bind` |
| 180,288 | `bindCursor` | `u16` | Cache: index of the current binding; pure | `plan.bind` |
| 188,480 | `blockedMs` | `u16` | Time continuously blocked, saturating | `move.commit` |
| 196,672 | `flags` | `u8` | Committed flags (below) | `move.commit` |
| 200,768 | `nextFlags` | `u8` | Intent | `move.intent` |
| 204,864 | `side` | `u8` | 0 friendly, 1 opposing, 2 neutral, 3 unknown | load |
| 208,960 | `group` | `u8` | Bounding group, 0 or 1 | `plan.bind` |
| 213,056 | reserved | `u8` × 16,384 | Zero; M8 appends here first | |

`flags` bits: 0 `PRESENT`, 1 `MOVED` this tick, 2 `BLOCKED`, 3 `TELEPORTED` this tick, 4 `SQUEEZED`, 5 `IN_SLOT`, 6 `BOUND` to a leg, 7 `REHEARSED`.

Identity follows SIM-KRN-09 and PERF-DOD-07: the stable id is used in the digest and the display; the slot is an implementation detail; a handle is `(generation << 20) | slot`. An `order: Uint16Array` (worker heap) lists slots in ascending stable id; every output that leaves the tick (stream, display rows) is written in that order.

**Region `sim.display`: 246,016 bytes.** A 64-byte region header and three slots of 81,984 bytes each [A: 64 + 20 × 4,096; 64 + 3 × 81,984 = 246,016]. Offsets below are relative to the region start.

Region header, `Int32` words: 0 `MAGIC` `0x50534453` ("SDSP"); 1 layout hash; 2 `LATEST` (sequence number of the newest complete slot, `Atomics` only; 0 means nothing published); 3 slot size in bytes; 4 capacity; 5 to 15 reserved. Slot k starts at byte `64 + k × 81,984`. The slot of sequence number s is `s % 3`.

Slot header (64 bytes):

| Byte | Field | Type | Meaning |
|---|---|---|---|
| 0 | `tick` | `u32` | Tick this slot shows |
| 4 | `count` | `u32` | Rows in use |
| 8 | `rowSetVersion` | `u32` | Changes whenever the set or order of row ids changes |
| 12 | `viewId` | `u32` | 0 is the plan view; M9 assigns one per side view |
| 16 | `flags` | `u32` | Bit 0 `DISCONTINUITY` (do not interpolate from the previous slot); bit 1 `HOLD` (paused or ended: alpha is 1) |
| 20 | `speedQ8` | `u32` | Speed factor × 256 when published |
| 24 | `tickWallUs` | `u32` | Wall duration of one tick at that speed, microseconds |
| 28 | `checksum` | `u32` | Sum of the columns in checked builds, else 0 |
| 32 | `publishEpochMs` | `f64` | Wall time of publication. A float is allowed here: the display region is never hashed |
| 40 | reserved | 24 bytes | 0 |

Slot columns (offsets from the slot start):

| Offset | Column | Type | Meaning |
|---|---|---|---|
| 64 | `x` | `i32` | mm east of the grid frame origin |
| 16,448 | `y` | `i32` | mm north |
| 32,832 | `id` | `u32` | View-local display id, ascending. In the plan view it is the stable id; a side view must use side-local ids (R3 C12) |
| 49,216 | `heading` | `u16` | Binary angle |
| 57,408 | `symbol` | `u16` | Flyweight reference: index into the display symbol table the layer maps to an atlas layer |
| 65,600 | `unit` | `u16` | Display unit index, for aggregation by zoom |
| 73,792 | `flags` | `u8` | Bit 0 `TELEPORT`, bit 1 `DIM`, bit 2 `MOVED`, bit 3 `BLOCKED` |
| 77,888 | `side` | `u8` | As the store |

### 3.5 Keyframe ring (worker heap; nothing is saved)

One `ArrayBuffer` allocated at load: `keyframes × 16 × count` bytes. Keyframe j holds the committed state at tick `j × K`: `posX` (4N), `posY` (4N), `heading` (2N), `blockedMs` (2N), `flags` (N), padding (3N). Everything else in the store is constant after load or a pure function of the tick (`legIdx`, slots, group, cursors) and is rebuilt on restore; a test proves that (section 10.2, "caches off equals caches on").

K is 64 by default. It doubles (128, 256) only if the ring would exceed 48 MB [A: 1,000 entities × 16 bytes = 16 KB per keyframe; a 3 h plan at 1 s has 169 keyframes, 2.7 MB; a 24 h plan 1,351 keyframes, 21.6 MB]. K is a knob that changes no result.

### 3.6 Passability mask (worker heap)

One bit per analysis-grid cell, 1 meaning impassable, in tiles of 512 × 512 cells (32,768 bytes each), per movement class, only for tiles a leg's corridor touches.

```ts
export interface PassabilityMask {
  readonly cellMm: number; readonly tilesX: number; readonly tilesY: number; readonly classCount: number;
  /** [class × tilesX × tilesY + ty × tilesX + tx] -> tile slot, or NOT_IN_CORRIDOR (-1), ALL_PASSABLE (-2), ALL_BLOCKED (-3). */
  readonly tileSlot: Int32Array;
  /** [slot × 8192 + iy × 16 + (ix >> 5)], bit (ix & 31). */
  readonly bits: Uint32Array;
}
```

A tile that is all passable or all impassable is a constant and takes no storage (the constant-tile flyweight of PERF-FLY-07). A cell outside every corridor reads as impassable. The cap is 1,024 stored tiles (32 MB); a plan that needs more is refused with a clear message (risk R6). A mask tile is built from M5's cost tile (palette index 255 is impassable, which already includes stamped obstacles) and keyed by pack hash, movement class, `tableRev`, the tile's `obstacleRev` and tile id, so the terrain service can cache it (IMP-07).

### 3.7 Position stream (canonical bytes for the digest; never written to disk by the app)

Header, 96 + 4N bytes:

| Byte | Field | Type |
|---|---|---|
| 0 | magic `50 53 54 52` ("PSTR") | 4 bytes |
| 4 | version = 1 | `u16` |
| 6 | `tickMs` | `u16` |
| 8 | entity count N | `u32` |
| 12 | record count (ticks 0 to `endTick`, so `endTick + 1`) | `u32` |
| 16 | segment length in ticks = 64 | `u32` |
| 20 | reserved = 0 | `u32` |
| 24 | `planInputHash` | 32 bytes |
| 56 | schedule hash | 32 bytes |
| 88 | reserved = 0 | 8 bytes |
| 96 | stable ids, ascending | `u32` × N |

Tick record, 4 + 12N bytes: `tick: u32`, then for each entity in ascending stable id: `x: i32`, `y: i32`, `heading: u16`, `flags: u8`, one zero byte. Twelve bytes per entity per tick is the figure PA-4 uses for the track.

Digest: `h0 = SHA-256(header)`; for segment i (records of ticks 64i to 64i + 63) `h(i+1) = SHA-256(h(i) ‖ SHA-256(segment i))`; the digest is the last `h`. A flat list of segment digests and a per-tick 32-bit state hash are kept beside it in verification runs, so a mismatch names the first differing tick (SIM-LOG-04, SIM-VV-06). The format is described in `docs/formats/position-stream.md` and `tools rehearsal-digest --dump` writes the raw bytes for inspection (STD-SCHEMA-03).

### 3.8 Rehearsal notes (sidecar file; change 13)

`rehearsal-notes.json` in the scenario bundle, canonical JSON like every scenario file (SIM-LOG-10):

```ts
export const RehearsalNotes = z.strictObject({
  kind: z.literal('rehearsal-notes'), schemaVersion: z.literal(1),
  notes: z.array(z.strictObject({ id: z.number().int(), coaId: z.string(), atMs: z.number().int().min(0),
                                  scriptStepId: z.string().optional(), text: z.string().max(2000) })),
});
```

Edits go through the M3 command store, so undo, redo and the autosave journal (IMP-19) cover them. The scenario schema version does not change. If the owner declines the item, the box holds text for the session only and no file is written.

### 3.9 Database

No migration and no new table (DB-58). M6's doctrine pack indexer (version 1, `0005_doctrine`) already lists formation templates as `template` rows of kind `formation`. The notes sidecar is not indexed.

### 3.10 Versions and migration

| Thing | Version | Rule |
|---|---|---|
| `doctrine-formations` file | 1 | Zod strict; a newer version is refused (STD-SCHEMA-02) |
| `rehearsal-plan-input` message | 1 | Never persisted; client and worker ship together |
| Shared layout | layout hash | Any change to section 3.4 changes the hash; a mismatch refuses to attach |
| Position stream | 1 | A change needs a new golden and a written reason |
| Schedule | schedule hash | Part of the engine version string `sim/<version>+sched.<12 hex>` |
| `rehearsal-notes` file | 1 | As other scenario files |

---

## 4. Algorithms and kernels

### 4.1 Summary

Everything in this section is TypeScript, integer-only on every path that reaches the store or the digest (shared decisions 3.1, 3.2); file paths are in section 2.4. No Rust kernel is added: 1,000 entities cost microseconds per tick (R4 section 2). The TypeScript reference for the playback systems is `sim/src/testing/reference-playback.ts`: one obvious loop per tick over plain arrays, with no caches, cursors or keyframes (SIM-VV-05). Every ordering is by (time, stable id); no result depends on `Map` iteration order or on slots.

### 4.2 Plan compile and conflict rules

`compilePlan` (section 7.6) runs once per load, O(V + L log L + E × depth). Steps, in order:

1. **Index.** Units and entities sorted by id; `order` of slots by ascending id. A leg naming a missing unit, path, formation or technique raises `bad-reference` and is not played.
2. **Paths.** Vertices are M5 cell centres (`col × cellMm + cellMm / 2`), consecutive duplicates dropped. Segment length `isqrt53(dx² + dy²)`, `cumMm` its prefix sum, `segHeading = bam16FromVector(dx, dy)` (`atan2Bam32` with east first, clockwise from grid north, top 16 bits; SIM-DET-06). The **profile** is piecewise linear in (distance, fastest time), one knot per M5 route leg at `cumMm[toVertex]` with cumulative `minMs`; `nominalMs` and `maxMs` serve the timing table only.
3. **Leg rules.** For each leg, let D be the planned duration and R the fastest time the technique allows over the path (section 4.5; for travelling, R is the profile's total). Units' legs are processed in (planned start, leg id) order.

| Rule | Condition | Conflict kind (severity) | Playback |
|---|---|---|---|
| Route unavailable | Path `status` is `no-route` or `none` | `route-unavailable` (error) | Leg not played; unit holds |
| Route out of date | `status` is `stale` | `route-stale` (warning) | Played on the stored path |
| Faster than the route estimate | D < profile total (the M6 rule: planned time shorter than the estimate's minimum) | `leg-faster-than-estimate` (warning): planned, minimum, lateness | Played at the fastest estimate; arrives late by the difference. Never sped up |
| Faster than the technique allows | Profile total ≤ D < R (bounding only) | `leg-faster-than-technique` (warning) | Played over R |
| Overlapping legs | Planned start < the previous leg's planned end, same unit | `legs-overlap` (warning) | Starts when the previous leg ends |
| Knock-on delay | Planned start < the previous leg's effective end, no planned overlap | `late-start` (warning): delay | Starts late; keeps its played duration |
| Off-route start | The unit's position at the effective start is more than 50 m from the path start | `start-off-route` (warning): distance | Elements close on their slots at their maximum speed; no jump |
| Route crosses impassable ground | A path segment's cell walk meets a blocked cell (section 4.4) | `route-crosses-impassable` (warning): cell, distance along | The formation stops before the cell; members show `BLOCKED` |
| Plan exceeds capacity | More than 4,096 entities, 1,024 mask tiles, 4,096 bounds per leg or 200,000 vertices | `capacity` (error) | Load refused with the figure and the limit |

Effective times: `legStartMs = max(plannedStart, previousEffectiveEnd)`, `legEndMs = legStartMs + max(D, R)`. A gap between legs is not a conflict; the unit holds and the timeline draws the hold. The comparison `isLegFasterThanEstimate(plannedMs, minimumMs)` lives in `domain/src/rehearsal/conflict.ts`, and M6's legs table is pointed at it, so the two screens cannot disagree. The plan end is the latest effective leg end plus 60 s, rounded up to a tick.

4. **Bindings.** Each entity of the unit's subtree gets one row per leg (group, lateral and along offsets in millimetres, section 4.3), sorted by start time.
5. **Script.** Phases, decision points, branches and fire control activation times merge into `ScriptStep[]`, sorted by (time, kind rank, id); it changes no state.
6. **Mask request.** Path cells dilated by the widest lateral offset plus one step cap plus one cell, as sorted (move class, tile) pairs.

### 4.3 Formation slots and offsets

Members of a unit are its child units, or its entities if it has none. Each slot, in slot order, takes the first unassigned member (ordered by `order`, then id) whose role matches, else one with role `any` or `element`, else the first left. Extra members go to overflow slot k at `along = lastAlong − k × overflowAlongStepDm`, lateral 0. A child unit uses, in order of precedence, the leg's `childFormations[childId]`, the slot's `childFormationId`, or its `defaultFormationId`; offsets add down the tree (depth at most 6).

All members share the path frame of the unit's lead. For an entity with offsets (lat, along) and group anchor distance s:

```
d   = s + along                         // may be negative (behind the start) or beyond the end
P   = pointOnPath(d)                    // extends the first and last segments straight
h   = headingAt(d)                      // Bam16, of the segment holding d
x   = P.x + divFloor(lat × cosQ15(h), 32768)      // right of travel is (cos h, −sin h)
y   = P.y − divFloor(lat × sinQ15(h), 32768)
```

Products stay below 2^38 [A]. Formations bend with the route rather than rotating as rigid bodies: a named simplification, `REH-FMN-V1` in `docs/assumptions/rehearsal.md`.

### 4.4 Passability mask and the cell walk

`buildPassabilityMaskTile(costTile, outBits)` sets bit 1 where M5's cost byte is 255, in a terrain worker after `ensureTiles('cost', …)`, and returns `ALL_PASSABLE` or `ALL_BLOCKED` for a constant tile. It stays TypeScript: 262,144 compares per tile, under a millisecond [E].

`chordIsClear(mask, class, x0, y0, x1, y1)` walks the cells crossed by the segment with an integer form of Amanatides and Woo: the next crossing is chosen by comparing `(nextBoundaryX − x0) × |dy|` with `(nextBoundaryY − y0) × |dx|`; a tie (an exact corner) steps x first, then y, and both cells are tested, so a diagonal can never slip between two blocked cells (SIM-KRN-07 pitfall). The start cell is not tested. Chords are limited to 2^24 mm, so every product is below 2^48 [A].

### 4.5 Movement techniques, bounds and time to distance

A technique turns a leg into bounds (`bounds.ts`): a moving group, from and to distances of its anchor, and a raw start and duration from the profile.

| Technique | Bounds | Group anchors | R (fastest time) |
|---|---|---|---|
| Travelling | One bound, group 255 (both) | One anchor | Profile total |
| Travelling overwatch | One bound, both groups | Group 1 trails group 0 by `groupIntervalDm` | Profile total plus the interval's time at the end of the path |
| Bounding, successive | Group 0 moves `boundSpacingDm`, halts; group 1 moves up to group 0's previous halt; repeat | Two anchors, one moving at a time | Sum of all moving bounds ≈ twice the profile total |
| Bounding, alternate | Group 0 moves one spacing; then each group in turn moves two spacings, passing the other | As above | ≈ twice the profile total |

Bounds are clipped at the path end. Played times are `bStart = legStart + divFloor(rawFrom × P, R)` and `bEnd = legStart + divFloor((rawFrom + rawDur) × P, R)` with P = `legEnd − legStart` ≥ R (section 4.2), so no bound is played faster than its estimate. The timing table shows R beside the technique, because M6's mark compares against the route alone.

**Time to distance.** For group g at time t, find the bound with `bStart ≤ t < bEnd` (a cursor; binary search after a seek). If g is moving:

```
r = bRawFrom + divFloor((t − bStart) × bRawDur, bEnd − bStart)       // raw fastest-time clock
s = profileInverse(r)                                                // piecewise linear, divFloor
```

At `t ≥ bEnd` the result is exactly `bTo`; the snap makes arrival exact, since floor division can leave `profileInverse(profile(x))` a millimetre short. A halted group keeps its last `bTo`. Products are below 2^52 (section 3.3). **Arrival:** the lead anchor reaches the path end at the first tick with `t × tickMs ≥ legEnd`; a leg's rehearsed arrival is the first tick at which every member is `IN_SLOT` at the end, or the tick it was blocked.

### 4.6 The tick and its schedule

The kernel's state at tick t is the committed state at plan time `t × tickMs`. `step()` computes t + 1. The schedule (section 7.2) is a data table validated at start and hashed into the engine version (SIM-KRN-02). The M7 table, `schedule.rehearsal.ts`:

| Phase | Order | System | Reads | Writes |
|---|---|---|---|---|
| read | 100 | `plan.bind` | clock, `bindFirst`, bindings | `legIdx`, `slotLatMm`, `slotAlongMm`, `group`, `bindCursor` |
| read | 200 | `legs.advance` | clock, legs, bounds, profile | scratch `anchorMm[leg × 2 + g]`, `anchorSeg[…]` |
| intent | 100 | `move.intent` | `pos*`, `slot*`, `group`, `legIdx`, `typeId`, scratch anchors | `nextX`, `nextY`, `nextHeading`, `nextFlags`, `segCursor` |
| resolve | 100 | `move.resolve` | `pos*`, `next*`, passability mask | `nextX`, `nextY`, `nextFlags` |
| commit | 100 | `move.commit` | `next*` | `posX`, `posY`, `heading`, `flags`, `blockedMs` |
| commit | 900 | `emit` | committed columns | nothing in the store; calls the sinks |

Orders leave gaps so M8 inserts rows without renumbering; M8 adds contention rules to `resolve`. **`move.intent`** (code in section 9.3) targets the slot point at the group's anchor for t + 1 and moves at most `stepCapMm` toward it.

**`move.resolve`** checks each move against the mask (section 4.4). The modelled motion is the straight chord; if it is blocked and the entity is bound, the move is sampled along the offset path through each path vertex passed in the tick (at most 16 sub-chords): the sampling inside a tick of SIM-KRN-07, to which M8 adds crossing times. If that fails, lateral offsets of ¾, ½, ¼ and 0 are tried (`SQUEEZED`); if all fail, the entity holds (`BLOCKED`, `blockedMs` grows). No blocked cell is ever entered, by construction; the test checks the walker's cells, not end points (section 10.2). An entity placed in a blocked cell raises `start-in-impassable` and may leave it. **`move.commit`** copies intents and sets `MOVED`; **`emit`** calls the attached sinks.

### 4.7 Pre-roll, keyframes and seek

After load the worker steps ticks 0 to `endTick` silently with only the keyframe sink attached, recording keyframes and rehearsed arrivals; `PREROLL_TICK` shows progress and a new request stops it. It then restores tick 0 and publishes. A seek to T restores keyframe `floor(T / K)`, rebuilds the cache columns by running `plan.bind` and `legs.advance` for that tick, steps silently to T (at most 63 ticks) and publishes once with `DISCONTINUITY`. Seeks are latest-wins: the worker checks `SEEK_GEN` before each re-step. A step back is a seek to t − 1.

### 4.8 Publishing and reading the display slots

**Writer** (`SlotPublisher` in `emit`): rows in ascending id into slot `(seq + 1) % 3`, then the slot header (tick, publish time, speed, so the reader gets all three from one copy), then `Atomics.store(LATEST, ++seq)` (PERF-MEM-02). Pause and end publish once more with `HOLD`. **Reader** (`readDisplayPair`, once per frame): load `LATEST` = a; if new, copy slots `(a − 1) % 3` and `a % 3` into the `FramePair`; accept if `LATEST` is still a. Once a + 1 is published the writer's next target is the slot copied as previous, so any change means a retry; after four failures the reader takes the current slot alone and counts `display.retries`. A pair is about 40 KB at 1,000 entities [A].

### 4.9 Projection and interpolated drawing (renderer)

`LiveUnitFrameSource` implements M3's `UnitFrameSource`; for each new pair it returns one `UnitFrame` with an added `grid` member (the pair's millimetre columns; M3's `LatLonE8` path stays for the static view). `project.ts` maps grid millimetres to float32 Mercator offsets through a 64 × 64 control grid built once per pack with M1's `geodeticFromGridMm`, by bilinear interpolation in float64 (PERF-REN-02 point 3); points 312 m apart give about 2 mm of error [E]. Floats never return to the sim. M3's aggregation (M3 4.6) runs on the projected rows. `instances.ts` fills `prev` and `curr`, matching rows by index when `rowSetVersion` is unchanged, else by a merge on ascending ids; `TELEPORT` or `DISCONTINUITY` sets `prev` to `curr`. One upload per published tick; per frame one uniform, `u_alpha = clamp((now − publishEpochMs) / (tickWallUs / 1000), 0, 1)`, 1 under `HOLD`, never extrapolated (PERF-MEM-11). The shader turns the heading by the signed 16-bit difference times alpha (PERF-REN-06). Both threads use `performance.timeOrigin + performance.now()`.

### 4.10 Pacing

`pacing-shell.ts` implements SIM-KRN-11: step while a tick is due (`tickWallUs = tickMs × 256,000 / speedQ8`; at most four per wake), then `Atomics.wait(ctrl, WAKE, seen, dueMs − nowMs)`. Wall time more than 250 ms behind is added to `DROPPED_MS` and discarded; ticks are never skipped. Speeds: 1, 2, 5, 10, 30, 60. A worker blocked in `Atomics.wait` receives no messages (PERF-MEM-05), so the loop yields when `MSG_POSTED` differs from the count handled, and at least every 50 ms, resuming through a self-posted `MessageChannel` message, not a timer. `SPEED_ACH_Q8` updates each wall second; M9 reports it.

### 4.11 Digest and state hash

`PositionStreamTap` fills a preallocated 64-record segment (768 KB at 1,000 entities [A: 64 × 12,004]) and hashes it with an M0 `Hasher` when full, extending the chain of section 3.7. `stateHash32` is a 32-bit mix over `posX`, `posY`, `heading`, `flags` in id order: a diagnostic that finds the first differing tick, never a record digest (shared decisions 3.2). `sk_store_checksum` computes it in Rust from the generated offsets, proving the layout.

---

## 5. Performance design

### 5.1 Budgets (entries in `budgets.json`, M0 format, `since: "M7"`)

| Id | Fixture | Stat | Budget | Gate | Basis |
|---|---|---|---|---|---|
| `app.rehearse.frame` | F-1000-rehearsal at 1x and 10x, 60 s | p95 | 16.7 ms | ref-machine | Build plan gate |
| `app.rehearse.scrub` | F-1000-rehearsal, 3 h plan, 50 random targets | p95 | 100 ms | ref-machine | Build plan gate |
| `sim.rehearsal.tick` | F-1000-rehearsal, steady state | p95 | 0.5 ms | ref-machine | Estimate 0.15 ms; leaves M8 its 5 ms |
| `sim.rehearsal.tick.platoon` | F-platoon-rehearsal | p95 | 0.05 ms | ref-machine | Estimate |
| `sim.rehearsal.load` | F-1000-rehearsal, compile without mask tiles | max | 300 ms | ref-machine | Estimate |
| `sim.rehearsal.preroll` | F-1000-rehearsal, 10,800 ticks | max | 2.5 s | ref-machine | Arithmetic below |
| `app.rehearse.publish-to-upload` | F-1000-rehearsal, renderer work per new tick | p95 | 1.5 ms | ref-machine | Estimate 0.2 ms |
| `sim.rehearsal.gc` | 1,000 steady ticks in Node | value | 0 collections | ci-ratio | IMP-10 |
| `sim.rehearsal.ops.*` | Fixtures of section 10.6 | value | exact | counter | PERF-MSR-03 |

### 5.2 Arithmetic [A unless marked]

- **Tick.** About 150 ns per entity for bind lookup, anchor read, two `sinQ15`/`cosQ15` lookups, one `isqrt53`, a cell walk of 2 to 3 cells at walking pace and the commit [E] gives 0.15 ms at 1,000 entities. `legs.advance` is per leg and group, not per entity.
- **Pre-roll.** 10,800 ticks × 0.15 ms = 1.6 s [E], within 2.5 s. A platoon of 40 entities: 10,800 × 0.006 ms = 65 ms.
- **Scrub.** Restore 16 KB, bind for one tick, at most 63 ticks × 0.15 ms = 9.5 ms, publish 20 KB, then the renderer's next frame (up to 16.7 ms) and one projection (0.2 ms [E]): about 27 ms worst case against 100 ms. The slider writes the seek at most once per frame, so the worker never queues more than one.
- **Frame.** MapLibre draw 5 to 8 ms (M1 5.2), unit layer draw about 0.3 ms [E], at 60x one projection and upload per frame 0.2 ms [E], frame bus readouts under 0.1 ms. About 9 ms of 16.7 ms, without React.

### 5.3 Memory [A]

| Item | Thread | Size at 1,000 entities | Cap |
|---|---|---|---|
| `sim.store` | Wasm memory, reserved region | 229,440 bytes (fixed capacity 4,096) | 4 MiB region |
| Display buffer | Separate shared buffer | 246,272 bytes | Fixed |
| Keyframes | Sim worker heap | 2.7 MB for 3 h, 21.6 MB for 24 h | 48 MB, then K doubles |
| Passability mask | Sim worker heap | 2.6 MB for a 20 km route corridor of 80 tiles [E] | 32 MB (1,024 tiles) |
| Compiled plan | Sim worker heap | Under 1 MB typical; 2.8 MB at 200,000 vertices | Vertex cap |
| Position-stream segment | Sim worker, only when a digest is asked | 768 KB | Fixed |
| `FramePair` and instance buffer | Renderer | 2 × 82 KB + 32 KB | Fixed |

Worst case about 90 MB, typical under 10 MB: inside the 3.3 GB resident budget with no change to the terrain cache (shared decisions 3.5).

### 5.4 Patterns applied

Section 6 lists them with reasons. The performance ones: PERF-DOD-01, -04, -05, -07; PERF-FLY-01, -05, -07; PERF-MEM-01, -02, -05, -06, -07, -11; PERF-REN-02, -06; PERF-UI-03; IMP-10.

### 5.5 Operation counters and gates

The sim worker keeps `OPS[16]` in `sim.ctrl` (low 32 bits; a 64-bit copy lives in the worker heap). Slots: 0 ticks stepped, 1 entity moves evaluated, 2 cells walked, 3 sub-chord samples, 4 squeeze attempts, 5 blocked holds, 6 bound lookups by binary search, 7 profile segment searches, 8 publishes, 9 keyframes written, 10 keyframe restores, 11 silent re-steps, 12 mask tiles stored, 13 constant mask tiles, 14 seek restarts, 15 reserved. The renderer counts `display.retries` and `display.retryExhausted` in its own overlay. Counter gates are exact on each fixture and run in every pull request on both systems (M0 5.6); a change needs a reason in the pull request.

### 5.6 How it is measured

tinybench cases in Node for tick, pre-roll and seek. The frame gate runs in the packaged app through Playwright from `requestAnimationFrame` deltas, p95 over 60 s (PERF-MSR-04). Scrub latency runs from a mark at the control-word write to a mark when the renderer first sees the target slot (PERF-MSR-05). The collection gate observes `gc` entries over 1,000 steady ticks (PERF-MSR-08).

---

## 6. Design patterns used

| Pattern | Where | Why | Deliberately not used |
|---|---|---|---|
| **Flyweight** (STD-PAT-01; PERF-FLY-01, -05, -07) | `typeId` into M3's `EntityTypeTable`; `FormationTable` and `TechniqueTable`; one path table shared by every leg on a route; constant mask tiles stored as a state, not bits; `symbol` index in display rows | Shared, unchanging data stored once; an entity costs two bytes of type | Binding offsets are extrinsic (each entity's own) and are flattened per entity, not shared. Keyframes, conflicts and timing rows are each their own |
| **Structure of arrays** (STD-PAT-16; PERF-DOD-01) | Store, compiled plan, display slots, mask | Cache-friendly loops, zero allocation, shared with Rust | Conflicts, script steps and the timing table are small object arrays: built once, never touched by a tick |
| **Data-driven schedule** (SIM-KRN-02) | `ScheduleTable`, validated and hashed | Order is visible and versioned; M8 adds rows | No system registers itself at import time |
| **Two-phase update, double buffer** (STD-PAT-17; SIM-KRN-03) | `next*` intent columns, resolve, commit | Order independence; slot permutation test | No partial reads of t + 1 state |
| **Memento** (STD-PAT-08) | `KeyframeRing` | Scrub and step back | Not for undo of notes (M3's command store does that) |
| **Strategy** (STD-PAT-03) | `DisplayProjector` (plan view now, side views at M9); sinks; `HasherFactory` | One seam per runtime difference | Techniques are a closed `kind` with an exhaustive `switch` (STD-PAT-13), not classes |
| **Ports and adapters, injection without a container** (STD-PAT-06, -15) | Section 2.3; one composition root per runtime | Same kernel in worker, Node and tests | No port for the keyframe ring or the clock: one implementation |
| **Triple buffer with sequence check** | Display slots | No tearing at 60x (shared decisions 3.4) | No double buffer |
| **State** (STD-PAT-04) | Worker lifecycle in `STATE` with a transition table | Illegal requests are refused, not ignored | No library; eight states |
| **Observer** (STD-PAT-05) | Session store subscriptions in the page | Loose coupling of panels | Per-tick data is polled by the frame bus, never pushed through events (PERF-MEM-05) |
| **Object pool, arena** (STD-PAT-09) | Preallocated scratch for anchors, segment buffer, `FramePair` | Zero allocation per tick and per frame | |
| **Entity-component library** | Not used | Hand-rolled store: determinism, layout shared with Rust, about 300 lines (PERF-DOD-10). The optional one-day bitECS spike is not run, for the same reasons | |

---

## 7. Interfaces

Entry points follow STD-TS-11: `@miltiadis/sim` (kernel, store, schedule, playback, display writer), `@miltiadis/sim/worker` (the worker host), `@miltiadis/sim/testing` (reference playback, fixtures, arbitraries). M8 extends these files; the contracts marked **stable** do not change shape at M8, they only gain rows, columns or union members.

### 7.1 Clock (stable)

```ts
// sim/src/kernel/tick-clock.ts
export type TickMs = 250 | 500 | 1000;
/** UNITS: tick index; state in the store at tick t is the committed state at plan time t × tickMs.
 *  INVARIANT: 0 ≤ tick ≤ 2^31 − 1, so timeMs stays an exact integer. */
export class TickClock {
  constructor(tickMs: TickMs, tick?: number);
  readonly tickMs: TickMs;
  get tick(): number;
  get timeMs(): number;                        // tick × tickMs
  /** Called by the kernel after commit; never by a system. */
  advance(): void;
  /** Restore only (keyframes from M7, snapshots from M8). */
  set(tick: number): void;
  /** First tick whose time is at or after `ms`: ceil(ms / tickMs). */
  tickAtOrAfter(ms: number): number;
}
```

### 7.2 Schedule (stable)

```ts
// sim/src/kernel/schedule.ts
export type Phase = 'read' | 'intent' | 'resolve' | 'commit';      // closed; shared decisions 3.2
export type ColumnId = StoreColumnName | `scratch.${string}`;        // StoreColumnName is generated from the layout
export interface SystemCtx {
  readonly store: StoreColumns; readonly clock: TickClock;
  readonly order: Uint16Array; readonly count: number;               // slots in ascending stable id
  readonly ops: OpCounters;
}
export type SystemFn<W> = (ctx: SystemCtx, world: W) => void;        // INVARIANT: allocates nothing
export interface SystemSpec<W> {
  readonly id: string;                         // 'move.intent'; unique; ASCII
  readonly phase: Phase;
  readonly order: number;                      // unique within the phase; multiples of 10
  readonly everyTicks: number;                 // 1 unless a named assumption (PA-6)
  readonly offset: number;                     // 0 ≤ offset < everyTicks
  readonly reads: readonly ColumnId[];
  readonly writes: readonly ColumnId[];
  readonly run: SystemFn<W>;                   // not part of the hash
}
export interface ScheduleTable<W> { readonly id: string; readonly version: number; readonly systems: readonly SystemSpec<W>[] }
export type ScheduleError =
  | { code: 'duplicate-id' | 'duplicate-order'; id: string }
  | { code: 'write-conflict'; phase: Phase; column: ColumnId; a: string; b: string }
  | { code: 'intent-writes-committed'; id: string; column: ColumnId }
  | { code: 'commit-column-outside-commit'; id: string; column: ColumnId }
  | { code: 'bad-cadence'; id: string };
export interface ValidatedSchedule<W> { readonly table: ScheduleTable<W>; readonly hashHex: string; readonly ordered: readonly SystemSpec<W>[] }
export function validateSchedule<W>(t: ScheduleTable<W>, h: HasherFactory): Result<ValidatedSchedule<W>, readonly ScheduleError[]>;
/** CPF-1 canonical JSON of the table without `run`, rows sorted by (phase rank, order). */
export function scheduleCanonicalBytes(t: ScheduleTable<unknown>): Uint8Array;
```

Rules enforced by `validateSchedule`: committed columns (`pos*`, `heading`, `flags`, `blockedMs` and every column M8 marks `committed` in the layout) are written only in `commit`; `intent` systems write only `next*` columns, caches and scratch; two systems in one phase never write the same column. The engine version string is `sim/<package version>+sched.<first 12 hex of hashHex>`.

### 7.3 Entity store and handles (stable)

```ts
// sim/src/store/entity-store.ts  (offsets and StoreColumnName come from sim-regions.gen.ts)
export const STORE_CAPACITY = 4096;
export interface StoreColumns {
  readonly stableId: Uint32Array; readonly posX: Int32Array; readonly posY: Int32Array;
  readonly nextX: Int32Array; readonly nextY: Int32Array; readonly slotLatMm: Int32Array; readonly slotAlongMm: Int32Array;
  readonly segCursor: Int32Array; readonly heading: Uint16Array; readonly nextHeading: Uint16Array;
  readonly typeId: Uint16Array; readonly generation: Uint16Array; readonly unitIdx: Uint16Array;
  readonly legIdx: Uint16Array; readonly bindCursor: Uint16Array; readonly blockedMs: Uint16Array;
  readonly flags: Uint8Array; readonly nextFlags: Uint8Array; readonly side: Uint8Array; readonly group: Uint8Array;
}
export interface EntityStore {
  readonly columns: StoreColumns;              // views over the region; references never change
  readonly layoutHash: number;
  readonly count: number;                      // rows in use; header word 4
  readonly order: Uint16Array;                 // slots in ascending stable id, length count
  slotOf(stableId: number): number;            // −1 if absent; Int32Array index map, no Map
}
export type AttachError = { code: 'store.magic' | 'store.layout-hash' | 'store.capacity' | 'store.bounds' };
/** Writes the header and zeroes the region. THREAD: sim worker or Node only. */
export function createStore(buffer: ArrayBufferLike, byteOffset: number): EntityStore;
export function attachStore(buffer: ArrayBufferLike, byteOffset: number): Result<EntityStore, AttachError>;
/** Rows inserted in any order; `order` is rebuilt sorted by id. Load time only. */
export function loadRows(store: EntityStore, rows: readonly EntityRowInit[]): void;

export type Handle = Brand<number, 'EntityHandle'>;   // (generation << 20) | slot
export function makeHandle(store: EntityStore, slot: number): Handle;
export function isAlive(store: EntityStore, h: Handle): boolean;
```

In the app the buffer is the shared `WebAssembly.Memory` and the offset `0x01C0_0000`; in Node and tests any `ArrayBuffer` or `SharedArrayBuffer` of at least the region size.

### 7.4 Kernel (stable)

```ts
// sim/src/kernel/kernel.ts
export interface KernelSinks { display: DisplaySink | null; keyframes: KeyframeSink | null; stream: StreamSink | null }
export interface Kernel<W> {
  readonly clock: TickClock; readonly store: EntityStore; readonly counters: OpCounters;
  readonly engineVersion: string;
  /** One tick: every system in schedule order, then clock.advance(), then the sinks. No allocation, no I/O. */
  step(): void;
  /** Silent steps (sinks detached except keyframes); returns early when shouldStop() is true. */
  stepSilently(ticks: number, shouldStop: () => boolean): number;
  setSinks(s: Partial<KernelSinks>): void;
}
export function createKernel<W>(o: { schedule: ValidatedSchedule<W>; store: EntityStore; clock: TickClock;
  world: W; sinks: KernelSinks }): Kernel<W>;

export interface DisplaySink { emit(tick: number, store: EntityStore): void }
export interface KeyframeSink { emit(tick: number, store: EntityStore): void }
export interface StreamSink { emit(tick: number, store: EntityStore): void; finish(): Promise<StreamDigest> }
export interface StreamDigest { readonly hex: string; readonly segments: readonly string[]; readonly stateHashes?: Uint32Array }
```

### 7.5 Display buffer (stable; M9 adds projectors)

```ts
// domain/src/display/display-buffer.ts  (shared by the sim writer and the renderer reader; no DOM, no Node)
export interface DisplayBufferView {
  readonly sab: SharedArrayBuffer;             // 256 + 246,016 bytes; created by the sim worker
  readonly ctrl: Int32Array;                   // sim.ctrl words (section 3.4)
  readonly header: Int32Array;                 // sim.display region header
  readonly slots: readonly [DisplaySlot, DisplaySlot, DisplaySlot];
}
export interface DisplaySlot {
  readonly tick: Uint32Array; readonly meta: Uint32Array; readonly publishEpochMs: Float64Array;   // header views
  readonly x: Int32Array; readonly y: Int32Array; readonly id: Uint32Array;
  readonly heading: Uint16Array; readonly symbol: Uint16Array; readonly unit: Uint16Array;
  readonly flags: Uint8Array; readonly side: Uint8Array;
}
export function attachDisplayBuffer(sab: SharedArrayBuffer): Result<DisplayBufferView, AttachError>;

export interface FramePair {                   // renderer-owned copies, allocated once
  seq: number; prevTick: number; currTick: number; count: number; rowSetChanged: boolean;
  flags: number; publishEpochMs: number; tickWallUs: number; speedQ8: number;
  readonly prev: DisplayColumns; readonly curr: DisplayColumns;
}
export type ReadStatus = 'unchanged' | 'pair' | 'single' | 'empty';
/** PERF-MEM-02 sequence-checked copy; at most four attempts. THREAD: renderer main. */
export function readDisplayPair(v: DisplayBufferView, out: FramePair): ReadStatus;

// sim/src/display/
export interface DisplayProjector {
  readonly viewId: number;                     // 0 = plan view; M9 assigns side views
  /** Writes rows for one view into `slot`; returns the row count. Must not write ids the view may not see. */
  project(store: EntityStore, slot: DisplaySlot): number;
}
export class SlotPublisher implements DisplaySink {
  constructor(view: DisplayBufferView, projector: DisplayProjector, pace: () => PaceInfo);
  emit(tick: number, store: EntityStore): void;
  publishHold(store: EntityStore): void;       // HOLD flag, alpha 1
  markDiscontinuity(): void;                   // next publish carries DISCONTINUITY
  clear(): void;                               // zero rows in all three slots; LATEST = 0
}
```

### 7.6 Plan playback, keyframes and conflicts

```ts
// sim/src/playback/compile-plan.ts
export interface CompiledPlanResult { readonly plan: CompiledPlan; readonly conflicts: readonly RehearsalConflict[];
  readonly script: readonly ScriptStep[]; readonly maskRequest: readonly MaskTileRequest[] }
export function compilePlan(input: RehearsalPlanInput, tables: { formations: FormationTable; techniques: TechniqueTable;
  types: EntityTypeTable }): Result<CompiledPlanResult, CompileError>;
export function finishWithMask(r: CompiledPlanResult, mask: PassabilityMask): readonly RehearsalConflict[];  // route-crosses-impassable, start-in-impassable
export function rehearsalSchedule(): ScheduleTable<RehearsalWorld>;

// domain/src/rehearsal/conflict.ts
export type ConflictSeverity = 'error' | 'warning' | 'info';
export type RehearsalConflict =
  | { kind: 'bad-reference'; severity: 'error'; legId: number; field: string }
  | { kind: 'route-unavailable'; severity: 'error'; legId: number; pathId: number }
  | { kind: 'route-stale'; severity: 'warning'; legId: number; pathId: number }
  | { kind: 'leg-faster-than-estimate'; severity: 'warning'; legId: number; plannedMs: number; minimumMs: number; lateByMs: number }
  | { kind: 'leg-faster-than-technique'; severity: 'warning'; legId: number; plannedMs: number; techniqueMs: number }
  | { kind: 'legs-overlap'; severity: 'warning'; legId: number; previousLegId: number; overlapMs: number }
  | { kind: 'late-start'; severity: 'warning'; legId: number; delayMs: number }
  | { kind: 'start-off-route'; severity: 'warning'; legId: number; distanceMm: number }
  | { kind: 'route-crosses-impassable'; severity: 'warning'; legId: number; cellX: number; cellY: number; alongMm: number }
  | { kind: 'start-in-impassable'; severity: 'warning'; entityId: number }
  | { kind: 'capacity'; severity: 'error'; what: 'entities' | 'mask-tiles' | 'bounds' | 'vertices'; value: number; limit: number };
export function isLegFasterThanEstimate(plannedMs: number, minimumMs: number): boolean;   // plannedMs < minimumMs
export interface LegTiming { legId: number; plannedStartMs: number; plannedEndMs: number; effectiveEndMs: number;
  arrivalTick: number | null; blockedTick: number | null }

// sim/src/snapshot/keyframe-ring.ts
export class KeyframeRing implements KeyframeSink {
  constructor(count: number, endTick: number, maxBytes?: number);   // chooses K = 64, 128 or 256
  readonly k: number;
  emit(tick: number, store: EntityStore): void;                     // copies on multiples of k
  restoreAtOrBefore(tick: number, store: EntityStore, clock: TickClock): number;   // returns the restored tick
}
```

Engines return codes and integers; the interface formats them (STD-I18N-05).

### 7.7 Worker protocol (`sim/src/worker/protocol.ts`; Zod for `init` and `load-plan` only, STD-TS-17)

| Direction | Message | Reply or effect |
|---|---|---|
| Renderer → worker | `init { memory: WebAssembly.Memory; module: WebAssembly.Module; kernelSet: 'wasm' \| 'ts' }` | `ready { display: SharedArrayBuffer; layoutHash; engineVersion }` |
| Renderer → worker | `load-plan { requestId; input: RehearsalPlanInput }` (vertex arrays transferred) | Worker → renderer `mask-request { requestId; moveClass; tiles: Int32Array }` (zero or more), then `plan-loaded { requestId; endTick; conflicts; script; timing; summary }` or `failed { requestId; code }` |
| Renderer → worker | `mask-tiles { requestId; moveClass; tiles: Int32Array; states: Int8Array; bits: Uint32Array }` (transferred) | Continues the load |
| Renderer → worker | `play { speedQ8 }`, `pause`, `set-speed { speedQ8 }`, `step { delta: 1 \| -1 }`, `step-script { direction: 1 \| -1 }` | State word and slots change; no reply |
| Renderer → worker | `digest { requestId }` (tests and diagnostics) | `digest-result { requestId; hex; segments }` |
| Renderer → worker | `unload`, `dispose` | Slots cleared; `disposed` |
| Control words | `SEEK_TICK`, `SEEK_GEN`, `WAKE` | `SEEK_ACK`, `CUR_TICK`, a published slot |

Every request adds 1 to `MSG_POSTED` and `WAKE` and calls `Atomics.notify`. `sim-client.ts` wraps the protocol with `createWorkerClient` (M0 7.6) and exposes `loadPlan(input, { signal })`, `play`, `pause`, `setSpeed`, `step`, `seek(tick)` and the display buffer. Lifecycle (`STATE` word): idle accepts `init`, `load-plan`; loading accepts `mask-tiles`, a new `load-plan`, `unload`; ready, paused and ended accept transport, seek, `load-plan`, `unload`, `digest`; playing accepts `pause`, seek (pause, seek, resume), `set-speed`, `unload`; failed accepts `load-plan`, `unload`. Any other pair answers `failed { code: 'sim.bad-state' }` and changes nothing.

### 7.8 Wasm export and commands

`sk_store_checksum(storeOffset: u32, count: u32) -> u32` in `crates/kernels-wasm`, listed in `abi.json`; it reads `posX`, `posY`, `heading`, `flags` through `sim_layout_gen.rs` and returns `stateHash32`. Commands (`pnpm tools <command>`, files only, never the catalogue):

- `rehearsal-digest <bundle> --coa <id> [--tick-ms 1000] [--dump <file.pstr>] [--state-hashes]`: prints the digest and segment digests. Exit 0, or 2 on a load error.
- `rehearsal-check <bundle> --coa <id> [--json]`: prints conflicts and the timing table. Exit 0 with no error conflicts, 1 with at least one, 2 on a load error.
- `fixtures:rehearsal`: regenerates F-platoon-rehearsal and F-1000-rehearsal from seeds.

---

## 8. User interface

### 8.1 Screen (approved mock-up "Rehearsal: digital sand table", `mockups-generator/s_rehearsal.py`)

| Region | Content | Component (slice) |
|---|---|---|
| Map | Terrain, graphics, routes, and the unit layer fed by `LiveUnitFrameSource`; a small chip over the map with the current phase and clock ("Phase III · Assault 04:58") | `widgets/map-canvas` (M1, M3) |
| Right panel, top | "Rehearsal script" with a count ("4 / 9"): phases, actions, triggers and branches in time order; done items ticked, the current item marked, branches labelled with their decision point | `pages/rehearse/ui/ScriptPanel` |
| Right panel, middle | Timing check: leg, unit, planned end, effective end, rehearsed arrival, difference in minutes, conflict badge; conflicts listed above it by severity | `pages/rehearse/ui/TimingPanel` |
| Right panel, bottom | "Notes from this rehearsal" box (change 13) | `pages/rehearse/ui/NotesBox` |
| Bottom bar | Play or pause, step back and forward one tick, previous and next script item, speed selector (1x to 60x), clock as H±hh:mm and the date-time group, the time slider with phase bands, script marks and conflict marks | `widgets/time-slider`, `pages/rehearse/ui/Transport` |

The course of action is picked on entry; a plan with error conflicts opens with the conflict list in focus and the transport disabled until the planner chooses "Rehearse what can be played". A fictional doctrine pack shows M6's fixed fictional banner.

### 8.2 State

`pages/rehearse/model/session-store.ts`: a Zustand vanilla store (shared decisions 3.8) holding the course of action, lifecycle state, end tick, conflicts, script, timing rows, speed and selection. It changes a few times per session, never per tick. The current tick, the clock text, the slider thumb and the script cursor are tier-2 state: one frame-bus callback reads `CUR_TICK` from the control words and writes `textContent` and a CSS `transform` through refs, text at most ten times a second (PERF-UI-03). React never renders per tick (STD-REACT-03, -06).

### 8.3 Mouse, touch and keyboard

| Action | Mouse and keyboard | Touch |
|---|---|---|
| Play, pause | Button; Space | Tap (44 px targets) |
| Step one tick | Buttons; ← and → when the slider has focus | Tap |
| Scrub | Drag the thumb or click the track; Page Up and Page Down move one minute, Home and End the plan ends | Drag the thumb (44 px hit area); the drag writes the seek at most once per frame (latest wins) |
| Jump to a script item | Click it in the panel or its mark on the slider | Tap; long-press on a mark shows its text |
| Inspect an element | Click a symbol: its leg, slot, group and any conflict | Tap, or long-press for the same card |
| Pan and zoom | As M1 | As M1, pinch |

A drag pauses playback and resumes it on release if it was playing.

### 8.4 English and Greek; accessibility

All strings are ICU messages in `shared/i18n/locales/{en,el}/rehearse.json`; conflict texts take their figures as arguments, durations are formatted by M6's `dtg.ts` helpers, and Greek strings are checked for fit in the 300-pixel panel. The slider is `role="slider"` with `aria-valuetext` such as "H plus 1 hour 15, phase 2". Conflicts use an icon and a word as well as a colour. With `prefers-reduced-motion` the cross-fade of aggregation is off; movement itself still animates because it is the content. Focus order is transport, slider, script, timing, notes.

---

## 9. Standards and comments

### 9.1 Rules that bite at M7

| Rule | How it is enforced here |
|---|---|
| Determinism lint (`Math` allow-list, `**` banned) in `sim` and `domain` (R3 C1) | ESLint; no exception added at M7 |
| No allocation in a tick (IMP-10, PERF-DOD-05) | GC gate; a lint rule bans object and array literals, closures and `for…of` in `sim/src/playback/systems/` |
| Renderer never maps the store | `no-restricted-imports` for `sim-regions.gen` store offsets and `@miltiadis/sim` store modules under `app/src/renderer` |
| Validate at boundaries only (STD-TS-17) | Zod on `init`, `load-plan` and the notes file; none per tick |
| Exhaustive unions (STD-PAT-13) | Conflict kinds, techniques and lifecycle states switch with `assertNever` |
| Generated files are not edited | `*.gen.*` carry a header; CI regenerates and diffs |
| Tags on hot paths (STD-CMT) | `DETERMINISM:` on every division and ordering; `PERF:` naming a budget id; `THREAD:` on every shared view; `INVARIANT:` on declared ranges; `UNITS:` on every column |

### 9.2 Files added

- **README.md**: `packages/sim/README.md` (first real content: entry points, the kernel, store and schedule contracts, what M8 may change), `sim/src/kernel/README.md` (how to add a system row), `sim/src/store/README.md` (layout, identity, attach), `domain/src/rehearsal/README.md`, `widgets/time-slider/README.md`, `pages/rehearse/README.md`.
- **AGENTS.md** updates: `sim`: run `pnpm tools rehearsal-digest` on both fixtures before and after any change to a system; a changed digest needs a written reason and the owner's agreement; never reorder schedule rows silently; ask the owner before changing `REH-*` assumptions. `app`: the renderer reads only the display buffer.
- **Docs**: `docs/formats/position-stream-v1.md`, `docs/formats/sim-shared-layout-v1.md` (generated from the descriptor), `docs/formats/doctrine-formations-v1.md`, `docs/assumptions/rehearsal.md` (`REH-FMN-V1` path-following formations, `REH-SQZ-V1` the squeeze sequence, `REH-TECH-V1` bound schedules), `docs/demos/m7.md`.
- **Decision records** (MADR, numbered at merge, M0 9.5): hand-rolled store in the shared Wasm memory with a separate display buffer; the tick schedule as a hashed table with four phases; three display slots with a sequence check; pre-roll with in-memory keyframes; conflict rules and "never sped up"; position-stream digest v1.

### 9.3 Example of a well-commented hot path

```ts
// packages/sim/src/playback/systems/move-intent.ts

/**
 * Intent phase: proposes each rehearsed entity's position for tick t + 1.
 *
 * Contract: reads committed columns and the group anchors that `legs.advance` wrote for t + 1;
 * writes only `nextX`, `nextY`, `nextHeading`, `nextFlags` and the `segCursor` cache.
 * Never mutates committed state (SIM-KRN-03). Allocates nothing (IMP-10).
 *
 * UNITS: positions in millimetres of the grid frame; headings in 16-bit binary angles.
 * PERF: budget `sim.rehearsal.tick` (p95 0.5 ms at 1,000 entities); about 150 ns per entity [E].
 */
export function moveIntent(ctx: SystemCtx, w: RehearsalWorld): void {
  const c = ctx.store.columns;
  const order = ctx.order;
  // THREAD: sim worker only. `c` views the shared Wasm memory; no other thread writes these columns.
  for (let i = 0; i < ctx.count; i++) {
    // DETERMINISM: ascending stable id. No result depends on it today, but M8's resolve rules will.
    const e = order[i];
    const f = c.flags[e];
    if ((f & (FLAG_PRESENT | FLAG_REHEARSED)) !== (FLAG_PRESENT | FLAG_REHEARSED) || c.legIdx[e] === NO_LEG) {
      c.nextX[e] = c.posX[e]; c.nextY[e] = c.posY[e]; c.nextHeading[e] = c.heading[e];
      c.nextFlags[e] = f & ~FLAG_MOVED;
      continue;
    }
    // Slot point at the group's anchor; writes w.tx, w.ty, w.th (preallocated scratch, no return object).
    slotPoint(w, c.legIdx[e], c.group[e], c.slotAlongMm[e], c.slotLatMm[e], c, e);
    const dx = w.tx - c.posX[e];
    const dy = w.ty - c.posY[e];
    const cap = w.types.stepCapMm[c.typeId[e]];
    // INVARIANT: |dx|, |dy| < 2^24 mm by the chord limit, so dx*dx + dy*dy < 2^49 and isqrt53 is exact.
    const dist = isqrt53(dx * dx + dy * dy);
    if (dist <= cap) {
      c.nextX[e] = w.tx; c.nextY[e] = w.ty; c.nextHeading[e] = w.th;
      c.nextFlags[e] = (f | FLAG_IN_SLOT | FLAG_MOVED) & ~FLAG_BLOCKED;
    } else {
      // The entity lags its slot and closes at its maximum speed; the lag is visible, never hidden.
      // DETERMINISM: floor division toward minus infinity (divFloor), the same in every runtime.
      c.nextX[e] = c.posX[e] + divFloor(dx * cap, dist);
      c.nextY[e] = c.posY[e] + divFloor(dy * cap, dist);
      c.nextHeading[e] = bam16FromVector(dx, dy);
      c.nextFlags[e] = (f | FLAG_MOVED) & ~(FLAG_IN_SLOT | FLAG_BLOCKED);
    }
  }
  ctx.ops.add(OP_ENTITY_MOVES, ctx.count);
}
```

---

## 10. Test plan

**Test allowance** (`test-strategy.md` section 7): up to 50 new tests across all layers, of which up to 2 end-to-end journeys. `test-strategy.md` is binding and overrides this heading where they differ (shared decision 8): one guard tag per test; kernel tests on the Wasm set only, with one parity test per kernel over the property generators; 100 runs per property on pull requests and 10,000 nightly; the full digest matrix on pull requests that touch engine paths and on `main`, two runtimes on other pull requests; journeys by mouse on every pull request, by touch on a pull request only when they use a gesture, and every journey by touch on `main` and the milestone pull request. The end-to-end flows in this heading are written as at most 2 journeys; more needs reserve released by the owner, or redundant tests removed first.

### 10.1 Unit tests with expected values [A]

Fixture F-flat: every cell passable, 1 m cells, a straight route due north of 1,000 m with one route leg whose estimate is 1,000 s minimum (1 m/s), tick 1 s, one team of four in `fmn.wedge.team` (fictional slots).

| Test | Input | Expected |
|---|---|---|
| `arrival.exact` | Travelling leg planned 0 to 1,200 s | Lead anchor at 1,000,000 mm first at tick 1,200; rehearsed arrival tick 1,200 (within one tick of the matrix) |
| `arrival.too-fast` | Planned 0 to 900 s | One `leg-faster-than-estimate` with `plannedMs` 900,000, `minimumMs` 1,000,000, `lateByMs` 100,000; arrival tick 1,000; no step longer than the step cap |
| `arrival.odd-tick` | Planned 0 to 1,200.5 s with a 500 ms tick | Arrival tick 2,401 |
| `bounds.successive` | Spacing 100 m on 1,000 m | 20 bounds; R = 2,000,000 ms; `leg-faster-than-technique` if planned below 2,000 s |
| `bounds.alternate` | Same | Group 0 halts at 100, 300, 500, 700, 900, 1,000 m; group 1 at 200, 400, 600, 800, 1,000 m; R = 2,000,000 ms |
| `cascade.late-start` | Leg 1 planned 0 to 900 s (plays to 1,000 s); leg 2 planned from 950 s | Leg 1: `leg-faster-than-estimate`; leg 2: `late-start`, `delayMs` 50,000, starts at 1,000 s. If leg 2 were planned from 850 s: `legs-overlap` |
| `formation.offset` | Slot lateral 50 dm, along −50 dm, anchor at 500 m | Entity at x0 + 5,000 mm, y0 + 495,000 mm, within 1 mm (Q15 rounding) |
| `squeeze.order` | Passable corridor 4 m wide, slot lateral 5 m | `SQUEEZED`, lateral 1,250 mm (the ¼ option) |
| `walk.corner` | Chord through an exact cell corner between two blocked diagonal cells | Not clear |
| `conflict.rule-shared` | `isLegFasterThanEstimate` against M6's legs-table cases | Same answers |
| `schedule.validate` | Two systems writing `posX` in `commit`; an intent system writing `posX` | `write-conflict`; `intent-writes-committed` |
| `schedule.hash` | The M7 table | Equals the committed golden hash |
| `layout.attach` | Wrong layout hash; wrong magic | `store.layout-hash`; `store.magic` |
| `keyframe.k` | 1,000 entities, 24 h at 1 s | K = 64 and 21.6 MB; with `maxBytes` 8 MB, K = 256 |
| `protocol.state` | Each illegal (state, request) pair | `sim.bad-state`, no change |

### 10.2 Property and metamorphic tests (fast-check; STD-TEST-04, -05)

- **No entity enters an impassable cell**: random masks, paths, formations, techniques and tick lengths; every cell the walker visits is passable (an entity's own start cell excepted).
- **Never sped up**: every per-tick displacement is at most the step cap; no anchor's raw clock runs ahead of the played clock.
- **Seek equals straight run**: for random T, `seek(T)` gives the same committed columns as stepping from tick 0.
- **Caches off equals caches on**: clearing every cursor before each tick changes nothing.
- **Slot permutation** (SIM-KRN-10): rows inserted in a shuffled order give the same digest.
- **Speed and pause invariance**: the digest is the same through the pacing shell at 1x, 10x and 60x with random pauses (fake clock) as from the command line.
- **Translation**: moving the terrain, routes and entities by whole tiles translates every position and leaves the timing table unchanged.
- **Time scaling**: doubling every planned duration (all at least R) doubles every arrival time within one tick.
- **Display stress**: a writer at full rate and a reader that checks a per-row tick sentinel (test builds) never accept a torn pair (PERF-MEM-02).

### 10.3 Golden and parity

- Position-stream digests of F-flat, F-platoon-rehearsal and F-1000-rehearsal committed in `sim/src/testing/golden/rehearsal-digests.json`, equal on Node 24, Node 26 and the Electron worker, on Windows and Linux (the first digest across runtimes; M8 adds the utility process). A mismatch prints the first differing tick from the state hashes.
- `sk_store_checksum` equals `stateHash32` on every fixture at ticks 0, 1, 64 and the last (layout parity).
- The reference playback equals the production systems byte for byte on F-flat and F-platoon-rehearsal.

### 10.4 End-to-end, by mouse and by touch (two Playwright projects)

1. Open the fictional scenario, choose the course of action, open Rehearse; the script shows nine items and the too-fast leg's conflict.
2. Play at 10x, pause; the clock and `CUR_TICK` agree.
3. Scrub by dragging the thumb to the "Phase III" mark; within 100 ms the map shows the units at the positions the command-line digest run records for that tick (read through a test-only display hook).
4. Step forward and back one tick; type a note and save; reopen and find it (if change 13 is accepted).
5. Touch project: the same with tap, long-press on a script mark and drag; pinch zoom during playback.
6. Aggregate-company fixture opens on Rehearse and renders at company and platoon levels (build-plan rule).

### 10.5 Benchmarks

The cases of section 5.1 on F-platoon-rehearsal and F-1000-rehearsal (generated by `fixtures:rehearsal`: 1,000 entities in 28 units, 3 h plan, all four techniques, fictional). The frame and scrub gates run on the reference machine at exit; tick, load, pre-roll, GC and counter gates run in CI.

Operation-count goldens for F-flat and F-platoon-rehearsal are recorded at the first green run of T18 and compared exactly afterwards; F-flat's pre-roll is known now: ticks 0 to 1,260 [A: end 1,200 s + 60 s].

---

## 11. Security and offline

| Addition | Risk | Check |
|---|---|---|
| Sim worker and a `SharedArrayBuffer` posted to the renderer | Needs cross-origin isolation; a second ground-truth channel later | M0's isolation test; the renderer never maps the store (lint, section 9.1); M9's view-leak test covers the display buffer |
| `load-plan` input built from a scenario file | Hostile sizes (vertices, entities, bounds) | Zod at the boundary; capacity limits refuse with a `UserError`; `Int32Array` checked by type |
| Rehearsal notes file in the bundle | Oversize or formula text | M3's `UserText` refinements, 2,000 characters per note, at most 500 notes; canonical writer; atomic save |
| New Wasm export | Out-of-bounds read | Offsets come from the generated layout; Miri and the bounds test cover `sk_store_checksum` |

No new dependency, IPC channel, network access or file type outside the bundle. The offline zero-request test and the licence report run unchanged.

---

## 12. Work breakdown

| Task | Content | Depends on |
|---|---|---|
| T00 | Check section 1.4 against the merged M0 to M6 code; record differences in the adapter's README | — |
| T01 | Layout descriptor for the sim regions (layout v4, M8 3.8), generated TypeScript and Rust, `sk_store_checksum`, attach tests | T00 |
| T02 | Entity store, handles, `loadRows`, id order | T01 |
| T03 | Clock, schedule types, validator, canonical bytes and hash | T00 |
| T04 | Kernel shell, sinks, counters, GC gate harness | T02, T03 |
| T05 | Formation and technique schemas, `compile-formations`, `doctrine/load.ts` checks, sample pack data | T00 |
| T06 | `RehearsalPlanInput`, page adapter, canonical bytes | T05 |
| T07 | `compilePlan`: paths, profile, leg rules, bindings, bounds, script, mask request | T04, T06 |
| T08 | Mask tile build in `terrain`, `PassabilityPort`, cell walk | T07 |
| T09 | The five systems, reference playback, properties of 10.2 | T07, T08 |
| T10 | Keyframe ring, pre-roll, seek | T09 |
| T11 | Position stream, tap, `rehearsal-digest`, `rehearsal-check`, golden matrix | T09 |
| T12 | Display buffer, publisher, reader, stress test | T04 |
| T13 | Worker host, lifecycle, pacing shell, protocol, `sim-client` | T10, T12 |
| T14 | `LiveUnitFrameSource`, control-grid projection, shader alpha and heading | T12 |
| T15 | `widgets/time-slider` | T13 |
| T16 | Rehearse page, panels, notes (if accepted), i18n | T13 to T15 |
| T17 | End-to-end in both input projects | T16 |
| T18 | Benchmarks, budgets, counter goldens | T13, T14 |
| T19 | Documents, decision records, demo script | All |

Internal checkpoint after T11: the digest matrix is green before any interface work starts, so M8 inherits a proven kernel. One owner review stop at the end (the build plan sizes M7 as M; PA-10 does not apply).

---

## 13. Risks, open questions and fallbacks

### 13.1 Risks

| Id | Risk | Likelihood, impact | Fallback |
|---|---|---|---|
| R1 | Frame gate missed at 1,000 entities because MapLibre's own draw grows | Low, medium | Default display level to platoon above 15,000; labels only for the selection; measure and report the shortfall |
| R2 | `Atomics.wait` wake-ups or message starvation make pacing uneven in the Electron worker | Low, low | Bounded waits of 4 ms; the `MessageChannel` continuation; uneven pacing changes no result |
| R3 | The renderer holds the Wasm memory (M2), so from M9 the store is reachable by the window | Certain for M9, high there; none at M7 | M7 keeps everything the window needs outside that memory. M9 must remove the renderer's reference: terrain display reads move to copies in a separate buffer, or the sim gets its own memory and tile pool. Raised with the M8 and M9 plans and the owner |
| R4 | Digest differs between runtimes | Low, high | Integer-only paths; the state-hash locator names the tick; fix the cause, never relax the test |
| R5 | Squeezing looks wrong in narrow ground (members gather on the centre line) | Medium, low | Visible and named (`REH-SQZ-V1`); the owner may supply a different rule |
| R6 | A corridor needs more than 1,024 mask tiles | Low, medium | Refused with the figure; the cap can rise to 2,048 (64 MB) after the memory probe |
| R7 | M3's `UnitFrame` gains a `grid` member late | Medium, low | The change is additive and local to `frame-source.ts` and `project.ts` |

### 13.2 Not verified

The per-entity tick cost, pre-roll and projection times [E]; the control-grid error estimate; `Atomics.wait` timing in an Electron 45 worker on Windows.

### 13.3 Open questions for the owner

1. Accept the rehearsal notes sidecar (change 13)? If declined, the box keeps text for the session only.
2. Who supplies real formation and technique values? The sample pack stays fictional (as M6 question 5).
3. Bounding techniques make a leg take about twice the route estimate. Should the timing table compare against that (this plan) or against the route alone, as M6's mark does?
4. Default tick for rehearsal: 1 s (this plan), or 0.5 s for smoother close-in checks at twice the cost?

---

## 14. Exit checklist

- [ ] `pnpm check` green on Windows and Linux; Steiger and the new lint rules clean.
- [ ] Digest golden equal on Node 24, Node 26 and the Electron worker on both systems; Rust layout probe equal.
- [ ] Unit, property and metamorphic tests of 10.1 and 10.2 green, including "no impassable cell", "never sped up" and "seek equals straight run".
- [ ] End-to-end run, pause, step and scrub by drag green in the mouse and touch projects; aggregate-company fixture renders.
- [ ] Gates: frame p95 ≤ 16.7 ms at 1,000 entities; scrub p95 ≤ 100 ms; tick, load and pre-roll budgets; zero collections; counter goldens exact; nothing regressed by more than 15 %.
- [ ] Offline test and licence report green; documents, decision records and `docs/demos/m7.md` merged.

**Demo script.** Open the fictional platoon scenario and its course of action. Open Rehearse: the conflict list shows the leg planned faster than its route estimate. Play at 10x; watch the squads move in wedge and file, and the support element bound. Pause at the Phase III mark, drag the slider back to H−00:02 and forward again. Compare the timing table with the synchronisation matrix: every leg arrives within one tick of its effective end, and the too-fast leg arrives late by the stated amount. Run `pnpm tools rehearsal-digest` on the same plan and show the same digest as the app's diagnostics.
