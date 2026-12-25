# M8 Headless simulation core: technical plan

Written 10 December 2026. This plan follows `00-shared-decisions.md` (binding) and the approved build plan (`build-plan/01-milestones.md`, section M8). It describes software only. The detection module slot ships one placeholder lookup table flagged as fictional; detection and outcome models are the owner's and are not designed here. Engagements are out of scope.

Evidence labels: **[F]** sourced fact, **[P]** probe result quoted from R2, R3 or R4 (4-core cloud VM, Node 22, not the target machine), **[A]** arithmetic shown here, **[E]** estimate to be confirmed by benchmark, **[U]** unverified. Rule and pattern ids (`STD-…`, `PERF-…`, `SIM-…`, `WASM-…`, `IMP-…`, `DB-…`) point into `research/R1` to `R5`.

**What this plan assumes.** The M0 to M6 plans are complete; their names, paths, formats and signatures are reused. The M7 plan was readable through heading 3 (entity store, tick clock and schedule files, shared regions, keyframes, position stream). Everything M8 assumes about M7 headings 4 to 14 is marked "(assumed, M7)" at first use and collected in section 13.2. Abbreviations: LOS (line of sight), SoA (structure of arrays), ABI (binary interface of the Wasm module), KAT (known-answer test), tu (M5 time unit, 100 µs), bam16 (16-bit binary angle, 65,536 per turn), CLI (command-line interface), JSONL (JSON Lines), ADR (architecture decision record), FSD (Feature-Sliced Design), GC (garbage collection).

---

## 1. Outcome and scope

### 1.1 Goal

A deterministic engine, run from the command line, whose log is the single record. At the end of M8, `pnpm tools sim:run` takes a scenario bundle, a terrain pack, a course of action and a seed, simulates movement, visibility, placeholder detection, per-side perception and delayed commands, and writes a run folder: a manifest, a canonical integer-only JSONL log in digest-chained segments, a binary track, snapshots and a summary. The same seed gives the same SHA-256 run digest on Node 24, Node 26, an Electron renderer worker and an Electron utility process, on Windows and Linux, with the Rust and the TypeScript kernels.

### 1.2 In scope

| # | Item | Build-plan source | Section |
|---|---|---|---|
| 1 | Run manifest, log, track, snapshot and summary formats; `0006_runs` | WP 1 (PA-4); shared 3.3, 3.6 | 3 |
| 2 | Kernel: phased tick (read, intent, resolve, commit), command queue, scheduled-effects wheel, sub-tick sampling, time-step policy | WP 2 (PA-5) | 4.1 to 4.4 |
| 3 | Threefry-4x32-20 in TypeScript and Rust with KATs; draw addressing; duplicate-address assertion | WP 3 | 4.5 |
| 4 | Model interface, explicit registry, parameter binding with units and ranges, versions pinned in the manifest | WP 4 | 4.6 |
| 5 | Movement over the M5 cost surface, advancing along the leg | WP 5 | 4.7 |
| 6 | Visibility service in Rust/Wasm, one call per tick: two grids, team cull, pair reuse, staggered recheck schedule (PA-6), bit-packed matrix, sorted batches; TypeScript twin and every-pair reference | WP 6 (PA-6) | 4.8 |
| 7 | Detection geometry and conditions, module slot with a fictional placeholder table | WP 7 | 4.9 |
| 8 | Per-side perception, side-local track ids, ageing, no-leak by construction | WP 8 | 4.10 |
| 9 | Command delay queue | WP 9 | 4.3 |
| 10 | Run digest (SHA-256 chain), CLI runner, verify, dump and diff tools | WP 10 | 4.11, 7.6 |
| 11 | Digest matrix: Node 24, Node 26, Electron worker, utility process; Windows, Linux; `--kernels=ts|wasm` | Tests | 10.4 |
| 12 | Step-size study at 1, 0.5 and 0.25 s | Verification | 4.12 |
| 13 | Gates: tick 5 ms typical and 100 ms dense at 1,000 entities; platoon 9,000 ticks in 3.6 s; batch-mode 0.20 to 0.33 ms per tick measured; zero collections | Gate; shared 3.5; IMP-10 | 5 |
| 14 | Aggregate-company fixture simulates (milestone rule) | Rules for every milestone | 4.7, 10.5 |
| 15 | Two review stops inside M8 | PA-10 | 12 |

### 1.3 Out of scope

Engagements, fire, damage and every outcome model (M10); the umpire and manual rulings (M10); the interface, real-time pacing, the order menu and side views on screen (M9); enemy rules (M11); replay reader, seek index, branching and key-event queries (M12; M8 writes the formats they need); batch statistics (M13); route search inside a tick (orders carry paths planned with the M5 tool); non-visual sensors (same slot shape, later); dead reckoning of stale tracks.

### 1.4 Changes against the build plan, and why

Nothing in the build plan's M8 section is dropped.

| # | Change | Why | Source |
|---|---|---|---|
| 1 | "Second WebAssembly evaluation" becomes two Rust kernels with TypeScript twins: the visibility service and Threefry. A parity gate replaces the 1.5 times adoption rule | Owner decision; kernel language table | Shared 3.1, 3.9 item 2; R4 D1, WASM-33, WASM-34 |
| 2 | Threefry-4x32-20, not 2x32; the draw index is split into subject and attempt; no call counters | A 64-bit key cannot hold seed, purpose and entity; counters make results order-dependent | Shared 3.2; R3 C2, C4 |
| 3 | Run digest is SHA-256 over uncompressed canonical bytes in a chain of 256-tick segments; manifest and run digests are 32 bytes in `0006_runs` | Settles R5 D9; R2's XXH3 proposal is not used | Shared 3.2; SIM-LOG-04 |
| 4 | Track deltas have an escape code; per-side track streams use side-local ids | `int16` overflows above 32.767 m per tick; real ids reveal unseen counts | R3 C11, C12 |
| 5 | Log, track and snapshot segments are content-addressed objects, so branches (M12) share prefixes for free | Branching golden test by construction | SIM-LOG-07; IMP-13 |
| 6 | Kernel set and kernel hash are written in `run.json` under `provenance`, outside the digested `inputs` | IMP-21 wants the hash in the manifest; the digest must be equal for both kernel sets | IMP-21; WASM-24 item 4 |
| 7 | Visibility recheck schedule, pair reuse and team cull apply at every size, platoon included | 0.20 to 0.33 ms per batch tick cannot afford every pair | Shared 3.5; R2 PERF-BAT, C2 |
| 8 | The visibility pair table is made a pure cache by defining the schedule's semantics over a 4-tick position history kept in the snapshot | Snapshots stay small (about 150 KB, not 5 MB, at 1,000 entities) and "caches off equals caches on" becomes provable | Section 4.8.5; SIM-LOG-06 |
| 9 | "Entity renumbering" test is slot and insertion-order permutation with ids fixed; relabelling ids is a nightly statistical test | Ids key random streams | Shared 3.2; R3 C7, SIM-KRN-10 |
| 10 | Log text is generated from fixed binary per-tick records after the tick, never inside it | Zero-allocation tick; 50 times cheaper than `JSON.stringify` [P] | PERF-IO-01; IMP-10 |
| 11 | Shared memory layout v5 (section 3.8 holds the final table and the version history): the sim reservation grows from 4 MiB to 32 MiB; the tile pool moves from 32 MiB to 60 MiB | Pair tables, bit matrix and grids live where the Rust service can read them | WASM-12; M2 section 3.5 |
| 12 | Assumption hash v2 fills M3's empty `engine` and `modules` members | M3 section 3.5 reserved them for M8 | DB-29 |
| 13 | Added: a minimal "Engine check" in M0's About and diagnostics dialog that runs the platoon fixture in the sim worker and the utility process and shows both digests | The demo says "run it in the app shell and compare again"; M8 has no screen | Build plan demo line |
| 14 | Named limitations, each a versioned assumption: mobility conditions taken from the weather period in force, load fixed for the run (`MOVE-COND-V1`); one terrain level per run (`VIS-LEVEL-V1`); one light band for the run area per sim minute (`COND-LIGHT-V1`); a held track stays fresh while in sight (`PERC-REFRESH-V1`); a mid-run path joins from the guide's current point (`MOVE-JOIN-V1`, from M9) | Each keeps the tick synchronous and integer-only; each is visible in the assumptions list | Sections 4.7 to 4.10 |
| 15 | Budgets the build plan does not state are added: run start, snapshot, restore, segment flush | PA-1 | Section 5 |
| 16 | Format changes that M9, M10, M12 and M13 asked of M8 are built here once (reconcile pass, 10 December 2026): command script with `atTick` and the run id rule with its random form (M9); `MOVE-JOIN-V1` (M9); `GZM-V1` gzip members and the scenario bundle stored with the run (M12); key-event, lineage and index fields in the summary and `lineage` in the manifest (M12); binding overrides and `batchRef` (M13); `resetForReplication`, tick observers and a relocatable sim base (M13); a snapshot section registry with ids reserved for M10 and M11. Format versions are assigned in build order (section 3.11) | Each run format is revised at most once more (by M10, which adds adjudication content M8 cannot know), not four times; the later plans keep only their own behaviour | README points 2 and 3 |

Effect on size: the build plan calls M8 XL. Items 5, 8, 11 and 13 add about 10 % [E], close to R4's 10 to 15 % for Rust twins.

### 1.5 What M8 receives and hands on

| From | Used for |
|---|---|
| M0 | `Hasher`, `createSha256`, `sk_sha256_compress`, `createWasmHasherFactory`; benchmark harness and `budgets.json`; `pnpm golden:update`; utility-process spike; `codeCache`; diagnostics |
| M1 | Pack frame, integer millimetre UTM coordinates, `GridBearing` |
| M2 | Shared `WebAssembly.Memory`, layout generator, `KernelSet`, LOS walker (`tk_los_batch` semantics, `LosOut`), `TER-*` assumptions, `detmath` (`divRound`, `isqrt53`, `atan2Bam32`, `fd/exp`), terrain service, pinning, kernel attach and self-test |
| M3 | Scenario bundle, canonical writers, capability tables and units, `parseDecimal`, `compileForce`, `EntityTypeTable`, assumption hash v1, F-platoon, F-company, F-1000-typical, F-1000-dense |
| M4, M6 | Phases, courses of action; movement legs, formations, techniques, `lightBandAt(utcS, p)` |
| M5 | `CompiledMobility`, cost tiles `cost.<m>` and `cc.<m>`, `paletteTu`, `dirFactorQ10`, scenario v3 routes |
| M7 | `TickClock`, `SystemSpec` and `validateSchedule`, `createKernel`, entity store and handles, id order, plan compiler and bindings, display slots, `PassabilityMask` and `chordIsClear`, M7 digest harness |

| To | Part |
|---|---|
| M9 | `createSimulation` facade, command submission, run sink with back-pressure, filtered display through M7's projector, `vis` masks on every record; command script v1 with `atTick`, run id rule `RUNID-V1`, `MOVE-JOIN-V1` |
| M10 | Model contract, registry, binding, draw function, effects wheel, schedule rows to extend, `0006_runs` tables; the formats it raises to v2 (spec, manifest, summary, `SNP1`) and layout v6 (section 3.11) |
| M11 | Side pictures and `SideView`; the schedule row "rules" is inserted in the intent phase; snapshot section id 14 reserved |
| M12 | Track, snapshot and chain formats, content-addressed objects in `GZM-V1` members, the stored scenario bundle, `BranchLineageV1` and the summary's key-event, lineage and index fields, `sk_vis_rebuild` for restores |
| M13 | Batch mode, `resetForReplication`, `TickObserver`, relocatable `simBase`, binding overrides and `batchRef`, `sk_threefry4x32_fill`, run seed rule |

---

## 2. Architecture

### 2.1 Packages, crates and slices

| Unit | Role in M8 | New or changed |
|---|---|---|
| `domain` | Run formats: manifest, log envelope and record types, canonical record encoder, segment chain, track codec, snapshot codec, summary; random purposes registry; assumption hash v2; layout schema v5 with column tags (section 3.8) | Changed |
| `terrain` | `prepareRunTerrain` (choose level, load and pin the operating window, derive cost and concealment tiles once) | Changed (one module) |
| `sim` | Simulation schedule and systems, command queue, effects wheel, Threefry, draw function, model API and registry, placeholder detection module, movement, visibility facade and TypeScript twin, perception, log, track and snapshot writers, runner core, every-pair reference | Changed (most of M8) |
| `crates/sk-core` | Visibility service (grids, teams, cull, merge, walk, finish, rebuild), Threefry | Changed |
| `crates/tk-core` | Unchanged; `sk-core` calls its LOS walker | Unchanged |
| `crates/kernels-wasm` | Exports `sk_vis_*`, `sk_threefry4x32_fill`; ABI version 4 | Changed |
| `tools` | `sim:*` commands, digest matrix driver, step-size study, PractRand stream, fixtures | Changed |
| `app` | `run-headless` message in the sim worker; `main/utility/sim-runner.ts`; "Engine check" in the diagnostics dialog | Changed (small) |

No new FSD slice: the engine check is a button inside M0's existing diagnostics dialog (`app:widgets/about-diagnostics`, assumed name from M0's developer surface).

### 2.2 Processes and threads

| Host | Thread | Work |
|---|---|---|
| CLI (`pnpm tools sim:run`) | Main | Runner core: tick loop, log encoding, hashing (`sha256-node`), gzip, file writes on the libuv pool |
| CLI | Terrain workers (1 to 2, `worker_threads`) | Load and pin the operating window before tick 0; then idle, or walk helpers (`--threads`) |
| Electron renderer | Sim worker (M7's) | `run-headless` for the engine check: same runner core, digest only (`sha256-wasm`), no files |
| Electron utility process | Main | Same runner core as the CLI (`sim-runner.ts`); its own memory and terrain service (WASM-13: a compiled module cannot cross processes) |

On a 4-core machine the CLI uses one sim thread plus up to two walk helpers, never more than cores minus one (shared 3.5). Cores are physical cores: the reference machine (AMD Ryzen 7 3700U, shared 3.5) reports 8 SMT threads but counts as 4 cores, so sim plus two helpers is its ceiling. Walk helpers write fixed slots, so their number changes no result (section 4.8.4).

### 2.3 Ports (STD-PAT-06, STD-PAT-15)

| Port | Purpose | CLI and utility adapter | Renderer worker adapter | Test adapter |
|---|---|---|---|---|
| `RunSink` | Receive objects (segments, snapshots), chain lines, summary; back-pressure | Node `fs` writer with bounded queue (PERF-IO-05) | Digest-only sink | In-memory map |
| `HasherFactory` (M0) | SHA-256 | `sha256-node` | `sha256-wasm` | `sha256-ts` |
| `PinnedTerrain` | Page-table and context offsets of the pinned window; level; cell size | From `prepareRunTerrain` over the Node terrain service | Same over the renderer terrain pool | Analytic terrain builders |
| `VisKernels` | `prepare`, `walk`, `finish`, `rebuild` over fixed offsets | Wasm or TypeScript twin | Same | Same, plus the every-pair reference |
| `ModuleRegistry` | Modules by slot | Built-in list | Same | Broken-module fixtures |
| `CommandSource` | Commands that fall due at a tick | Script file reader | Message queue | Arrays |

The kernel reads no clock (SIM-KRN-11). `crypto`, `performance`, `Date` and `fs` stay banned globals in `sim` and `domain`; adapters live in `tools`, `app/src/workers` and `app/src/main/utility`.

### 2.4 Module map

```
packages/domain/src/
  run/run-spec.ts                 RunSpecV1 (CLI and app input), Zod
  run/run-manifest.ts             RunManifestV1: inputs (digested) + provenance (not)
  run/run-summary.ts              RunSummaryV1 (with KeyEventTupleV1), RunMetaV1
  run/lineage.ts                  BranchLineageV1 (filled by M12)
  run/command-script.ts           CommandScriptLineV1 { v, atTick, cmd }
  run/run-id.ts                   RUNID-V1
  run/gzip-members.ts             GZM-V1 header codec (part table; no deflate here)
  run/log-types.ts                record type descriptors (type, v, kind, fields, vis rule)
  run/log-encoder.ts              fixed binary record -> canonical JSONL bytes (generated per type)
  run/chain.ts                    segment digests, chain step, ChainLineV1
  run/track-codec.ts              TRK1 encode and decode (block, keyframe, deltas, escapes)
  run/snapshot-codec.ts           SNP1 encode and decode (sections, column tags)
  run/object-store.ts             content-address names: objects/<2 hex>/<64 hex>.<ext>
  rng/purposes.ts                 PURPOSES table: id, name, owner slot, subject meaning
  assumption/assumption-v2.ts     AssumptionDocV2, assumptionHashV2
  layout/sim-regions.layout.ts    layout v5: + columns, tags, sim.types, sim.vis regions; base relative (simBase)
packages/terrain/src/
  run/prepare-run-terrain.ts      VIS-LEVEL-V1, pin window, derive cost/cc tiles
packages/sim/src/
  kernel/schedule.sim.ts          the M8 table (section 4.1); schedule-hash.gen.ts regenerated
  kernel/systems/*.ts             one file per row of the table
  command/command-queue.ts        accept, order, delay; CommandRecord
  effects/effects-wheel.ts        timing wheel (SIM-KRN-06)
  rng/threefry4x32.ts             unrolled generator
  rng/draw.ts                     DrawAddress, drawWord, AddressGuard (checked builds)
  rng/run-seed.ts                 runSeed(batchSeed, replication)
  models/model-api.ts             ModelModule, ParamDecl, DrawDecl, PropertyDecl
  models/registry.ts              explicit list; registry.gen.ts holds content hashes
  models/bind-params.ts           SIM-MOD-05
  models/detection/placeholder-table.fictional.ts
  movement/pace.ts                cell pace from cost tile, slope and type cap
  movement/cell-walk.ts           integer grid traversal with crossing times
  movement/guide.ts, movement/compile-path.ts
  movement/join.ts                MOVE-JOIN-V1 (section 4.7)
  visibility/vis-service.ts       facade; VisKernels selection
  visibility/vis-ts/*.ts          TypeScript twin of sk_vis_* (same offsets)
  detection/opportunity.ts        stage 1 and 2 record; rate to threshold (ENG-RATE-V1)
  perception-bridge/associate.ts  truth side: entity -> side-local track; emits PerceptionEvent
  perception/side-picture.ts      per-side SoA; reducer; ageing at read time
  perception/side-view.ts         SideView (not exported from the package index)
  record/record-arena.ts          per-tick fixed binary records
  record/log-writer.ts, record/track-writer.ts, record/snapshot-writer.ts, record/digest.ts
  runner/run-core.ts              createSimulation facade; batch, full, digest-only modes; TickObserver calls; resetForReplication
  runner/restore.ts               restore, buildResetImage
  testing/vis-every-pair.ts       naive reference (SIM-VV-05)
  testing/reference-sim.ts        objects, all pairs, no caches (SIM-VV-05)
  testing/contract-kit.ts         M8 subset of SIM-MOD-04
crates/sk-core/src/vis/{mod,grid,team,cull,merge,walk,finish,rebuild}.rs
crates/sk-core/src/rng/threefry.rs
crates/kernels-wasm/src/lib.rs    + sk_vis_prepare, _walk, _finish, _tick, _rebuild, sk_threefry4x32_fill
packages/tools/src/cli/sim-run.ts, sim-verify.ts, sim-dump.ts, sim-diff.ts,
                    sim-digest-matrix.ts, sim-step-study.ts, rng-kat.ts, rng-practrand.ts, models-hash.ts
packages/app/src/main/utility/sim-runner.ts
packages/app/src/workers/sim.worker.ts            + run-headless
packages/app/src/main/storage/indexers/run-indexer.ts   reads summary.json (DB-03)
packages/app/src/main/storage/migrations/0006_runs.sql
```

### 2.5 Data flow

**Start.** The runner parses `RunSpecV1`, reads the scenario bundle and pack, compiles the force (M3), the plan (M7 compiler), the mobility tables (M5) and the parameter bindings (section 4.6). It builds the assumption document v2 and the manifest, hashes the canonical `inputs`, and gets the manifest digest `h0`. `prepareRunTerrain` loads and pins the operating window and derives the cost and concealment tiles it needs. The store is filled in ascending stable id; `sim.types` is written; the effects wheel receives plan orders.

**Tick.** `step()` runs the schedule (section 4.1). Systems append fixed binary records to the per-tick record arena in schedule order and ascending stable id. Commit writes state for t + 1.

**After the tick.** The log encoder turns the arena into canonical JSONL bytes in the current segment buffer; the track writer appends rows; at every 64th tick the snapshot writer serialises state. At every 256th tick the segment closes: each object is hashed uncompressed, gzipped as `GZM-V1` members (section 3.1), handed to `RunSink`, and the chain advances (section 4.11). If the sink's queue is full, the CLI waits; nothing is dropped.

**End.** The last partial segment closes, `summary.json` is written, and the run digest is printed. `sim:verify` re-simulates from `run.json` and the input records and compares chains.

---

## 3. Data design

All files are little-endian where binary, canonical where text (M3 section 3.1: UTF-8, LF, final newline, integers only, keys in UTF-16 code-unit order). No digested byte holds a wall time, a path, a host name or a locale-formatted number (SIM-LOG-10).

### 3.1 Run folder and object store

```
<out>/
  objects/<aa>/<sha256 hex>.log.gz   one log segment: canonical JSONL, GZM-V1 gzip members, one per 64-tick block (shared 3.3; below)
  objects/<aa>/<sha256 hex>.trk.gz   one track segment of one stream (section 3.5); GZM-V1, part 0 header and block table, one part per block
  objects/<aa>/<sha256 hex>.snp.gz   one snapshot (section 3.6); GZM-V1, one part
  objects/<aa>/<contentHash>.scn.zip the scenario bundle as run (M3 canonical zip, content-class files), written once before tick 0
  runs/<runId>/run.json              manifest, CPF-1 (section 3.2)
  runs/<runId>/chain.jsonl           one line per closed segment (section 3.4)
  runs/<runId>/summary.json          written at the end (section 3.7); the catalogue reads only this, run.json and meta.json
  runs/<runId>/meta.json             wall times, origin, host; under no digest
  runs/<runId>/ticks.h32             verification runs only: u32 state hash per tick (SIM-LOG-04)
```

The object name is the SHA-256 of the **uncompressed** bytes, so an object written twice is one file and a branch (M12) lists its parent's objects. A writer that finds an existing object decompresses and compares it in checked builds and skips it otherwise. Deleting a run never deletes objects; `tools sim:gc <out>` removes objects no `chain.jsonl` lists (SIM-LOG-07 pitfall).

**Run id, `RUNID-V1`** (`domain/src/run/run-id.ts`; folded from M9's "run id v2"). A CLI run without a command script: `runId` is the first 32 hex digits of the manifest digest, so the same inputs give the same id, which is what a deterministic engine promises. A run with `origin` `app` or `branch`, and a CLI run given a command script: `runId = hex(manifestDigest)[0..16] ‖ hex(r)`, r 64 random bits from `crypto.getRandomValues` or `node:crypto`, because the manifest does not include commands and two such runs with equal inputs must not share a folder. The run id is in no digest. (M12's `BRANCHID-V1` for branches: see M12 3.6 and the README open questions.)

**Scenario object.** Before tick 0 the runner stores the bundle it compiled as `<contentHash>.scn.zip`, named by M3's scenario content hash (not by the zip bytes, which M3 does not promise to keep stable); a reader recomputes the content hash from the unpacked files and refuses a mismatch. `sim:verify` and branching (M12) read it, never the editable bundle. `sim:gc` keeps it while any `run.json` names its hash.

**`GZM-V1` objects** (`domain/src/run/gzip-members.ts`; folded from M12, which owns its reader side). Each object is split into parts, each part one gzip member (RFC 1952); concatenated, the members inflate to exactly the object's bytes, so the name (SHA-256 of the uncompressed bytes) and every digest are unchanged and any multi-member gzip reader still works. Parts: log segment, 4 at the first byte of ticks `256 i + 64 j`; `TRK1`, part 0 the header and block table, parts 1 to 4 one block each; `SNP1`, one part. Member 0 carries a fixed 10-byte header with FLG `0x04` and an extra field `TK` holding GZM version 1, the part count n (1 to 8,191) and per part `memberBytes u32`, `rawBytes u32`; the byte table is M12 3.2, which `docs/formats/gzm-v1.md` documents from M8. Compression is deflate level 1, as before. A reader that finds no `TK` field treats the object as one part.

### 3.2 Run spec and manifest

```ts
// domain/src/run/run-spec.ts: the CLI and app input; paths never enter the manifest
export const RunSpecV1 = z.strictObject({
  kind: z.literal('run-spec'), schemaVersion: z.literal(1),
  scenario: z.strictObject({ path: z.string().max(1024), expectContentHash: Hex64.optional() }),
  pack: z.strictObject({ path: z.string().max(1024) }),
  coaIds: z.array(CoaId).min(1).max(4),                    // one plan per side at most
  seed: z.strictObject({ batchSeedHex: Hex16, replication: z.int().min(0).max(2_147_483_647) }),
  tickMs: z.union([z.literal(250), z.literal(500), z.literal(1000)]),
  endTick: z.int().min(1).max(345_600),                    // 24 h at 250 ms
  visibilitySchedule: z.enum(['VIS-SCHED-V1', 'VIS-SCHED-EVERY']),
  conditions: z.strictObject({ weatherVersionId: Id.nullable() }),   // null = the scenario's planning version (weather-and-conditions.md 9)
  record: z.enum(['full', 'log-only']),                    // log-only is the batch mode of M13
  commandsPath: z.string().max(1024).nullable(),           // command script v1, JSONL of CommandScriptLineV1 (below)
  terrainBudgetMiB: z.int().min(32).max(1024),
  bindingOverrides: z.array(z.tuple([AsciiKey, AsciiKey, AsciiKey, z.int()])).max(512),   // [table, row, col, valueScaled]; sorted, unique; [] by default (M13)
  batchRef: z.strictObject({ batchId: Hex32, runIndex: z.int().min(0) }).nullable(),     // goes to meta.json only (M13)
});

// domain/src/run/command-script.ts: command script v1 (M9's "v2" folded in; there is no earlier form)
export const CommandScriptLineV1 = z.strictObject({
  v: z.literal(1),
  atTick: z.int().min(0).max(345_600),          // submitted when this is the next tick to start
  cmd: CommandInput,                            // section 3.3
});

// domain/src/run/run-manifest.ts
export const RunInputsV1 = z.strictObject({
  scenario: z.strictObject({ uid: Hex32, contentHash: Hex64, coaIds: z.array(CoaId) }),
  pack: z.strictObject({ uid: z.string(), contentHash: Hex64 }),
  terrain: z.strictObject({ level: z.int().min(0).max(6), cellMm: z.int(), blockMode: z.enum(['bare', 'surface', 'structures']),
    curvature: z.tuple([z.literal(6), z.literal(7)]), terrainModelVersion: z.int(), areaMm: z.tuple([Int, Int, Int, Int]) }),
  clock: z.strictObject({ tickMs: z.int(), startUtcS: UtcS, endTick: z.int() }),
  seed: z.strictObject({ batchSeedHex: Hex16, replication: z.int(), runSeedHex: Hex16, rule: z.literal('RUNSEED-V1') }),
  engine: z.strictObject({ simVersion: z.string(), scheduleHash: Hex64, layoutHash: z.int(),
    formats: z.strictObject({ log: z.literal(1), track: z.literal(1), snapshot: z.int().min(1),   // SNP1 version written: 1 at M8, 2 from M10, 3 from M11
      segmentTicks: z.literal(256), keyframeTicks: z.literal(64), snapshotTicks: z.literal(64) }),
    eventSchema: z.array(z.tuple([z.string(), z.int()])) }),       // [type, v], sorted
  assumptions: z.strictObject({ hash: Hex64, named: z.array(z.tuple([z.string(), z.int()])),   // [id, version], sorted
    visibility: z.strictObject({ id: z.string(), version: z.int(), bands: z.array(z.tuple([z.int(), z.int()])) }) }),
  modules: z.array(z.strictObject({ slot: z.string(), id: z.string(), version: z.string(), contentHash: Hex64,
    status: z.enum(['placeholder', 'supplied']) })),
  bindings: z.strictObject({ hash: Hex64, count: z.int(), placeholder: z.int() }),
  conditions: z.strictObject({ weather: WeatherVersion, fogAreas: z.array(FogArea).max(16), lightPointE8: LatLonE8 }),   // resolved, whole
  record: z.enum(['full', 'log-only']),
});
export const RunManifestV1 = z.strictObject({
  kind: z.literal('run-manifest'), schemaVersion: z.literal(1), runId: Hex32,
  inputs: RunInputsV1,                                     // manifestDigest = SHA-256(canonCompact(inputs))
  provenance: z.strictObject({                             // NOT digested: differs by host, equal results
    kernelSet: z.enum(['wasm', 'ts']), kernelHash: Hex64, abiVersion: z.int(),
    toolsVersion: z.string(), runtime: z.string(), os: z.string() }),
  lineage: BranchLineageV1.nullable(),                     // NOT digested; null except for branches (M12 3.6)
});

// domain/src/run/lineage.ts: schema built at M8; meaning and the branch procedure are M12's (M12 3.6, 4.9)
export const BranchLineageV1 = z.strictObject({
  parentRunId: Hex32, parentManifestDigest: Hex64, parentRunDigest: Hex64.nullable(),   // null if the parent was incomplete
  branchTick: Count, snapshotTick: Count,                // snapshotTick = 64 * floor(branchTick / 64)
  sharedSegments: Count,                                 // k = floor(branchTick / 256): segments 0..k-1 are the parent's objects
  sharedChainHex: Hex64,                                 // h(k - 1); the manifest digest when k = 0
  inherit: z.strictObject({ mode: z.enum(['all', 'none', 'all-except']), units: z.array(Count).max(4_096) }),
  uiSourceSeqBase: Count,                                // first sourceSeq for new UI commands (parent max + 1)
});
```

**Command script v1.** Lines are sorted by (`atTick`, `cmd.side`, `cmd.sourceSeq`); the runner submits a line when `atTick` is the next tick to start, so a UI order issued at tick T replays with issue tick T. `notBeforeMs` inside `cmd` keeps its meaning (a delay on top). M9 adds `tools sim:commands-from-run`, which writes these lines from a run's `cmd/issued` input records.

**Binding overrides** enter the binding step after table resolution and before range checks; an override outside the row's declared range is refused (`bind.override-out-of-range`). They change `inputs.bindings.hash` and the assumption hash, so they are digested. M8 builds and tests the step; M13 is the first user (sensitivity points).

`provenance` and `lineage` are the only parts of `run.json` outside the digest, and the reason is stated in its schema description: the digest matrix requires equal digests across kernel sets and hosts (WASM-24), while IMP-21 requires the kernel hash in the manifest. The full binding list is written as the object `objects/<aa>/<hash>.bind.json` (canonical) so that `inputs.bindings.hash` can be checked; M10's assumptions panel reads it.

### 3.3 Log records

Envelope (SIM-LOG-02), written in compact canonical form, one record per line. `cause` is omitted when absent; it is required for every derived record that is not tick-driven.

```
{"cause":17,"data":{"obs":1042,"tgt":2007,...},"kind":"derived","seq":18,"tMs":61000,"tick":61,"type":"det/draw","v":1,"vis":0}
```

`vis` is a bit mask of sides allowed to see the record (bit k for side k); 0 means umpire only. `tMs = tick × tickMs + subMs`, with `subMs` in [0, tickMs) for sub-tick events. Within a tick, records are ordered by (schedule row, ascending stable id, local index); `seq` is dense from 0 over the run and is assigned when the arena is encoded, so parallel work cannot affect it.

| Type | Kind | Vis | Data (integers or ASCII strings) | Cause |
|---|---|---|---|---|
| `run/start` | input | all | `manifest` (hex), `runSeed` (hex), `entities` | none |
| `cmd/issued` | input | issuer's side | `cmd` (CommandInput below), `issuedTick` | none |
| `cmd/effective` | derived | issuer's side | `cmd` (seq of issued), `unit` | issued |
| `cmd/completed`, `cmd/refused` | derived | issuer's side | `cmd`, `unit`, `code` | effective or issued |
| `move/leg-start`, `move/arrived` | derived | own side | `unit`, `leg`, `plannedMs`, `actualMs` | effective |
| `move/blocked`, `move/unblocked`, `move/left-area` | derived | own side | `entity`, `cellX`, `cellY`, `reason` (`terrain`, `ground`, `snow`) | none (tick-driven) |
| `det/draw` | derived | 0 | `obs`, `tgt`, `purpose`, `subject`, `attempt`, `rateUps`, `visMs`, `thresh`, `word`, `hit`, `mod` (module index) | none |
| `per/track-new` | derived | that side | `side`, `track`, `x`, `y` | the `det/draw` |
| `per/track-drop` | derived | that side | `side`, `track`, `code` | none |
| `per/assoc` | derived | 0 | `side`, `track`, `entity` | `per/track-new` |
| `cond/changed` | derived | all | `version`, `period`, `cause` (`period`, `fog`, `light`) | none (tick-driven) |
| `run/end` | derived | all | `code`, `lastTick` | none |

`CommandInput` (Zod, checked at the boundary): `{ kind: 'order/follow-path' | 'order/halt' | 'order/resume' | 'order/set-posture' | 'run/stop', side, source: 'plan' | 'script' | 'ui', sourceSeq, unit, notBeforeMs, path?: Int32 pairs (mm, at most 4,096 vertices), formationId?, posture? }`. A command stores results, not intentions (M3 3.7): a path arrives as millimetre vertices, already planned.

**Binary form inside the tick.** Systems append to the record arena (`Int32Array`, 1 MiB per tick, reset after encoding): `[typeIdx, nWords, cause, subMs, vis, f0, f1, …]`. Fields are 32-bit; unsigned values are read through a `Uint32Array` view of the same buffer. The descriptor table in `log-types.ts` gives each type its sorted field names; `log-encoder.ts` writes digits and pre-encoded key bytes straight into the segment buffer (PERF-IO-01, PERF-FLY-04). No string is built per record.

### 3.4 Segments and chain

A segment covers ticks `[256 i, 256 i + 255]` (the last may be shorter). Its objects are one log segment, one track segment per stream (section 3.5) and the snapshots at ticks `64 j` inside it.

```
segDigest(i) = SHA-256( logDigest ‖ trkDigest(truth) ‖ trkDigest(side 0..3 present) ‖ snapDigest(each, by tick) )
h(-1)        = manifestDigest
h(i)         = SHA-256( h(i-1) ‖ segDigest(i) )
runDigest    = SHA-256( "TKRUN\x01" ‖ h(last) ‖ u32le(nTicks) )
```

With `record: 'log-only'`, the track and snapshot lists are empty. `chain.jsonl` line (canonical): `{"h":hex,"i":n,"log":hex,"snap":[hex…],"t0":n,"t1":n,"trk":[hex…]}`. It is derived data: `sim:verify` rebuilds it from the objects, and on disagreement the objects win (SIM-LOG-08).

### 3.5 Track segment `TRK1` (one object per stream per segment)

Streams: `truth` (every entity, stable ids) and one per side with a plan (own entities by stable id, then tracks with id `0x8000_0000 | localTrackId`, R3 C12). A side stream never names an entity that side has not detected.

**Header, 64 bytes.**

| Byte | Type | Field |
|---|---|---|
| 0 | 4 bytes | magic `54 52 4B 31` ("TRK1") |
| 4 | `u16` | version = 1 |
| 6 | `u8` | stream: 0 truth, 1 side |
| 7 | `u8` | side (0 to 3; 255 for truth) |
| 8 | `u32` | first tick |
| 12 | `u32` | tick length, ms |
| 16 | `u16` | block ticks = 64 |
| 18 | `u16` | block count (1 to 4) |
| 20 | `u32` | flags: bit 0 little-endian (always 1) |
| 24 | 40 bytes | reserved, 0 |

Then the block table: `blockCount` × (`offset: u32`, `length: u32`), offsets from the start of the object.

**Block.**

| Part | Layout |
|---|---|
| Block header, 16 bytes | `firstTick u32`, `nTicks u16` (1 to 64), `reserved u16`, `nRows u32`, `nEscapes u32` |
| Row ids | `u32 × nRows`, ascending; rows present at any tick of the block |
| Keyframe (tick `firstTick`) | `x i32 × nRows`, `y i32 × nRows`, `heading u16 × nRows`, `state u8 × nRows`, then padding to 4 bytes |
| Presence | `u8 × ceil(nRows / 8) × nTicks`; bit r of tick k means row r exists at that tick |
| Deltas, row by row (PERF-IO-02) | for each row: `dx i16 × (nTicks − 1)`, `dy i16 × (nTicks − 1)`, `dHeading i16 × (nTicks − 1)` (difference modulo 65,536), `state u8 × (nTicks − 1)`; padding to 4 bytes after each row |
| Escapes | `nEscapes` × 16 bytes: `row u32`, `tickOffset u16`, `reserved u16`, `x i32`, `y i32`; sorted by (row, tickOffset) |

`dx = −32,768` means "absolute x and y are in the escape table for this row and tick" (C11). A row absent at a tick stores zeros. Truth `state` bits: 0 moved, 1 blocked, 2 teleported, 3 in slot, 4 aggregate, 5 to 7 posture. Side `state` bits: 0 own unit, 1 refreshed this tick, 2 and 3 age class (0 fresh, 1 stale, 2 lost). Size [A]: 7 bytes per row-tick plus one bit, 11 bytes per keyframe row; 1,000 entities over 9,000 ticks give about 64 MB of truth before compression, against PA-4's 12 bytes. `tools sim:dump --track` prints any stream as text (STD-SCHEMA-03).

### 3.6 Snapshot `SNP1`

Header, 128 bytes: magic "SNP1"; `u16` version 1; `u16` reserved; `u32` tick; `u32` entity count; `u32` layout hash; 32 bytes manifest digest; `u32` section count; reserved to 128. Then a section table of 16-byte entries (`id u32`, `offset u32`, `length u32`, `count u32`), then the sections. Every list is in ascending stable id (or local track id), never slot order, so a slot permutation gives identical bytes.

| Id | Section | Content |
|---|---|---|
| 1 | `entities` | Every store column tagged `state` (section 3.8), in layout order, each as an array in stable-id order |
| 2 | `units` | Guide state per unit: `alongMm`, `pathRef`, `legIdx`, `state`, `orderSeq`, `orderGround` (ground state when the order took effect) |
| 3 | `paths` | Active path vertices referenced by section 2, by path ref |
| 4 | `wheel` | Pending effects as a sorted list: `dueMs`, `owner`, `seq`, `kind`, `gen`, four payload words (SIM-KRN-06) |
| 5 | `perception` | Per side: next local track id; tracks by local id: `lastTick`, `x`, `y`, `flags`, `gen` |
| 6 | `assoc` | (side, entity id, track id), sorted |
| 7 | `visHistory` | Ticks t − 4 to t − 1: `posX`, `posY`, `eyeCm`, `tgtCm`, presence; makes the pair table rebuildable (section 4.8.5) |
| 8 | `guides` | Guide crossings of the last tick, by unit (entity crossings are recomputed from `prevX`, `prevY`) |
| 9 | `counters` | Next log seq, next effect seq, next command seq, record counts by type |

Caches are absent by design: grids, teams, pair table, bit matrix, cursors and derived stream keys are rebuilt on restore. Size at 1,000 entities [E]: about 150 KB; 141 per 9,000-tick run, about 21 MB before compression, in line with R3's 28 MB.

**Section registry and versions.** Section ids are a registry in `snapshot-codec.ts`, reserved now so later milestones add sections without renumbering: 10 to 13 adjudication (M10: version 2), 14 rule and drill state (M11: version 3), 15 and up unassigned. The header version is the highest section set written; a reader of version n reads every version up to n, treats a section of a later milestone that is absent as "that subsystem absent", and refuses a version above n. A frozen fixture per version is kept forever.

### 3.7 Summary and meta

```ts
export const RunSummaryV1 = z.strictObject({
  kind: z.literal('run-summary'), schemaVersion: z.literal(1), runId: Hex32,
  manifestDigest: Hex64, runDigest: Hex64.nullable(), status: z.enum(['complete', 'incomplete', 'failed']),
  endCode: z.enum(['end-tick', 'stop-command', 'error']), nTicks: Count, nEntities: Count, nSegments: Count,
  bytes: z.strictObject({ log: Count, track: Count, snapshot: Count, stored: Count }),
  records: z.array(z.tuple([z.string(), Count])),          // by type, sorted
  scenario: z.strictObject({ uid: Hex32, contentHash: Hex64, coaIds: z.array(CoaId) }),
  pack: z.strictObject({ uid: z.string(), contentHash: Hex64 }),
  assumptionHash: Hex64, seedHex: Hex16, placeholder: z.boolean(),
  modules: z.array(z.tuple([z.string(), z.string(), z.string(), z.enum(['placeholder', 'supplied'])])),
  keyEvents: z.array(KeyEventTupleV1).max(20_000),         // [] until M12's extractor runs (M12 3.5)
  keyEventRule: z.tuple([z.string(), z.int()]).nullable(), // e.g. ['KEYEV-V1', 1]; null = not extracted yet
  lineage: z.strictObject({ parentRunId: Hex32, branchTick: Count }).nullable(),   // null except for branches (M12)
  index: z.strictObject({ version: z.int().min(1), bytes: Count }).nullable(),    // replay.idx (M12 RIX1); null until built
});
export const KeyEventTupleV1 = z.tuple([
  Count,                                   // seq of the record that produced it
  Count,                                   // tick
  z.string().max(48),                      // key-event type key, for example 'contact.first' (types: M12 3.5)
  z.int().min(-1).max(3),                  // side concerned, -1 none
  z.int().min(0).max(15),                  // vis mask, from the record's envelope (0 = umpire only)
  z.int().nullable(),                      // subject: entity stable id (umpire rows) or 0x8000_0000 | local track id
  z.int().nullable(), z.int().nullable(),  // x, y in grid mm, or null
  z.int(),                                 // aux (type-specific, for example lateness ms)
]);
export const RunMetaV1 = z.strictObject({ kind: z.literal('run-meta'), schemaVersion: z.literal(1),
  startedAtMs: z.int(), wallMs: z.int().nullable(), origin: z.enum(['app', 'cli', 'batch', 'branch']),
  mode: z.enum(['realtime', 'turn', 'headless']), appVersion: z.string(),
  batchRef: z.strictObject({ batchId: Hex32, runIndex: z.int().min(0) }).nullable() });   // from the spec (M13)
```

The summary carries everything the `run` row needs (DB-03, R5 D10), so rebuilding the catalogue never opens a log or a track. The summary is derived data under no digest: M8 writes `keyEvents: []`, `keyEventRule: null`, `index: null`, and `lineage` for branches; M12 fills key events and the index and rewrites the file atomically, without a version change.

### 3.8 Shared memory layout v5 (and the final layout table)

From M8 on this section owns the shared memory layout. Every other plan cites this table for offsets and layout versions (reconciled 10 December 2026, README point 1). Each version is valid for the milestone that ships it; the header's `layoutVersion` and `layoutHash` change together, and attach refuses any mismatch (PERF-MEM-01).

**Version history, in build order.**

| `layoutVersion` | Milestone | Change | Kernel ABI |
|---|---|---|---|
| 1 | M0 (3.8) | Hand-written 8 MiB spike layout | 1 |
| 2 | M2 (3.5) | Generated layout: control 1 MiB at `0x0010_0000`, worker blocks 8 × 2 MiB at `0x0020_0000`, tables 10 MiB at `0x0120_0000`, 4 MiB sim reservation at `0x01C0_0000` (empty), tile pool at `0x0200_0000`; fixed part 32 MiB | 2 |
| 3 | M5 (3.9) | Tables region gains the 16 mobility table blocks after the block table; worker counter slots 32 to 47. No offset moves | 3 |
| 4 | M7 (3.4) | `sim.store` (229,440 B) at reservation offset 0, absolute `0x01C0_0000`; rest of the 4 MiB free. `sim.ctrl` and `sim.display` stay in M7's display buffer, outside the Wasm memory | 3, unless M7 raises it for its `sk_store_checksum` export (M7 does not say; README open questions) |
| 5 | M8 (this section) | Sim reservation 32 MiB; tile pool moves to `0x03C0_0000`; fixed part 60 MiB; `sim.store` grows to 385,088 B in place; regions below | 4 |
| 6 | M10 (3.7) | `sim.adj` in the reserved megabyte at reservation offset 31 MiB; `hookMask` column in `sim.store`'s reserved block; `VisParams` fields | 5 |

M9 keeps the version and puts it in a separate sim memory (M9 3.4); M11 and M12 change no region. M13's batch memory is the **batch arrangement** of the current version: the same regions, W sim reservations at `simBase(i) = 0x01C0_0000 + i × 0x0200_0000`, then the batch control block, tile pool and work heap (M13 3.9); its descriptor has its own `layoutHash`, so a batch memory and an interactive memory can never attach to each other's kernels.

**Final absolute layout (v6, from M10; v5 is the same without `sim.adj`).** One memory; offsets of the fixed part are generated, the pool and heap sizes come from the memory class (M2 5.2, M9 3.4):

| Offset | Size | Region | Since |
|---|---|---|---|
| `0x0000_0000` | 1 MiB | Module static data and default stack | v1 |
| `0x0010_0000` | 1 MiB | Control: header (bytes 0 to 15 as M0), cancel epochs, job board, extent table, job parameters | v2 |
| `0x0020_0000` | 16 MiB | Worker blocks 0 to 7, 2 MiB each | v2 |
| `0x0120_0000` | 10 MiB | Tables: page table, tile metadata, block table, mobility table blocks (v3) | v2, v3 |
| `0x01C0_0000` | 32 MiB | Sim reservation (relative table below); 4 MiB in v2 to v4 | v2, v5 |
| `0x03C0_0000` | N × 512 KiB | Tile pool (`0x0200_0000` in v2 to v4) | v5 |
| after the pool | H × 64 KiB | Work heap | v2 |

In the terrain memory of the app from M9 on, the reservation is present and asserted zero (M9 2.3); the run uses the sim memory.

The layout schema gains a tag per column: `const` (set at load), `state` (committed; in snapshots and the state hash), `intent` (written in the intent phase, cleared before commit), `cache` (pure; rebuilt on restore). The generator emits the snapshot column list from the tags, so a new state column cannot be forgotten in a snapshot (SIM-LOG-06, the Factorio lesson).

**Regions.** The sim reservation at `0x01C0_0000` grows from 4 MiB to 32 MiB; the tile pool moves from `0x0200_0000` to `0x03C0_0000` (M2 section 3.5; the fixed part becomes 60 MiB). `sim.store` stays at reservation offset 0, where M7 put it, and grows in place. Offsets are relative to the reservation base (`simBase`, `0x01C0_0000` unless M13 relocates it, section 7.1):

| Offset | Size | Region | Writer |
|---|---|---|---|
| 0 | 385,088 B | `sim.store` v2 (M7 + columns below) | Systems |
| 385,088 | 256 B | `sim.ctrl` (M7 format): headless hosts (CLI, utility process, tests) only; the app uses M7's display buffer and, from M9, the view buffer | As M7; words 48 to 63 become `OPS[16..31]` |
| 385,344 | 246,016 B | `sim.display` (M7 format): headless hosts only, as `sim.ctrl` | Projector |
| 631,360 | 65,536 B | `sim.types`: 1,024 types × 64 B | Run start |
| 696,896 | 4,096 B | `VisParams` and run constants | Sim thread |
| 1 MiB | 1 MiB | Grids, teams, id order | `sk_vis_prepare` |
| 2 MiB | 1 MiB | Crossings: 65,536 × 12 B plus `u32` start per entity | Movement commit |
| 3 MiB | 2 MiB | Visibility matrix: 4,096 × 4,096 bits (IMP-11) | `sk_vis_finish` |
| 5 MiB | 2 MiB | Due list: `u32 × 2^19` | `sk_vis_prepare` |
| 7 MiB | 12 MiB | Pair table, generation 0: `2^19 × 24 B` | Prepare, walk, finish |
| 19 MiB | 12 MiB | Pair table, generation 1 | Same |
| 31 MiB | 1 MiB | Reserved in v5; `sim.adj` from v6 (M10 3.7) | |

**Columns appended to `sim.store`** (capacity 4,096; all offsets multiples of 64; M7's reserved `u8` block at 213,056 holds the four `u8` columns; a new reserved block of 16,384 bytes ends the region):

| Offset | Column | Type | Tag | Meaning |
|---|---|---|---|---|
| 213,056 | `posture` | `u8` | state | Posture index 0 to 3 |
| 217,152 | `moveState` | `u8` | state | 0 idle, 1 waiting, 2 moving, 3 blocked, 4 out of area |
| 221,248 | `nextMoveState` | `u8` | intent | |
| 225,344 | `visFlags` | `u8` | cache | Bit 0 cell changed this tick, bit 1 multi-cell move |
| 229,440 | `prevX`, `prevY` | `i32` | state | Position at t − 1, for sub-tick interpolation |
| 262,208 | `alongMm` | `i32` | state | Distance along the active path of the entity's slot |
| 278,592 | `nextAlongMm` | `i32` | intent | |
| 294,976 | `visCell` | `i32` | state | `(cy << 16) | cx` at the run level |
| 311,360 | `visTick` | `u32` | state | Last tick the vis cell or the heights changed |
| 327,744 | `orderSeq` | `u32` | state | Log seq of the command that set the active order |
| 344,128 | `eyeCm`, `tgtCm` | `u16` | state | From the posture table of the entity type |
| 360,512 | `pathRef` | `u16` | state | Active path, `0xFFFF` none |
| 368,704 | reserved | `u8 × 16,384` | | M10 appends here first |

M7's `posX`, `posY`, `heading`, `blockedMs`, `flags` are `state`; `nextX`, `nextY`, `nextHeading`, `nextFlags` are `intent`; `segCursor`, `bindCursor` are `cache`; `stableId`, `typeId`, `unitIdx`, `side` are `const` (assumed tags of M7 columns).

**`sim.types` record (64 bytes, the flyweight in shared memory, PERF-FLY-01):** `maxSpeedMmPerS i32`, `stepCapMm i32`, `sensorRangeMm i32`, `arcHalfBam u16` (32,768 = full circle), `moveClass u8`, `sensorClass u8`, `eyeCm u16[4]`, `tgtCm u16[4]` (by posture), `flags u8` (bit 0 aggregate, bit 1 can observe), padding.

**Pair record (24 bytes):** `slotA u16`, `slotB u16` (A has the lower stable id), `checkedTick u32`, `clearAB i16`, `clearBA i16` (smallest clearance in cm, saturating, −32,768 unknown), `reqAB i16`, `reqBA i16` (height needed above ground to be seen, cm, saturating), `visMsAB u16`, `visMsBA u16` (visible milliseconds in the last interval), `flagsAB u8`, `flagsBA u8` (bit 0 visible, bit 1 marginal, bit 2 unknown, bit 3 early stop), `rank u8`, `pairFlags u8` (bit 0 due, bit 1 reused, bit 2 new, bit 3 sub-tick sampled). Both generations are sorted by (stable id A, stable id B).

**Crossing record (12 bytes):** `xMm i32`, `yMm i32` (point at mid-cell along the move), `tMs u16` (time of that point within the interval), `durMs u16` (time spent in the cell).

**`VisParams` (256 bytes; generated offsets):** magic "VIS1"; `tick`; `tickMs`; `level`; `cellMm`; `blockMode`; `curvNum`, `curvDen`; `nBands` and four bands (`maxRangeMm`, `period`); `pairCap`; `pairCountPrev`; `pairCountNew` (out); `dueCount` (out); `gen`; `observeMask[4]` (bit s set when side r observes side s); `coarseCellMm`; `fineCellMm` (128,000); `teamCapRadiusMm`; `subtickMinCells` (2); `checked`; terrain page-table offset; margin table offset; area rectangle; status (out).

### 3.9 Capability tables and assumption document v2

M8 adds six capability tables to the built-in templates and fixtures (M3 format; every shipped row `placeholder`, the template flagged fictional): `sensor` (`<type>`: `max_range` m, `arc` deg, `class` count), `posture-height` (`<type>.<posture>`: `eye_height`, `target_height` m), `command-delay` (`<echelon>`: `delay` s), `perception-ageing` (`default`: `fresh_max`, `stale_max`, `drop_after` s), `detection-placeholder` (`r0500`, `r1000`, `r2000`, `r9999`: `rate` 1/min), `sensor-weather` (`<sensorClass>`: `limit_factor`, unit `1`, 0 to 80, a value above 80 refuses the run at binding; a missing row or table means 0, not limited by visibility, and is listed in the run's report). Binding converts once to engine units (section 4.6).

```ts
interface AssumptionDocV2 {
  assumptionSchema: 2;
  bindings: AssumptionDocV1['bindings'];                 // unchanged from M3
  engine: { simVersion: string; tickMs: number; terrainLevel: number;
            named: [id: string, version: number][];      // TER-*, MOB-*, MOVE-*, VIS-*, COND-*, PERC-*, ENG-*
            visibility: [maxRangeMm: number, period: number][] };
  modules: [slot: string, id: string, version: string, contentHash: string, status: string][];
}
```

`assumptionHashV2(doc, run)` is SHA-256 of its compact canonical bytes, computed in `domain`. A scenario manifest keeps its v1 hash (bindings only) for the editor; runs and the catalogue use v2.

### 3.10 Database: migration `0006_runs`

Taken from R5 (DB-58) with one adaptation: digests are 32 bytes because shared 3.2 settled SHA-256 (R5 D9).

```sql
-- 0006_runs (M8; read by the app from M9). Every row is rebuildable from run.json, summary.json, meta.json (DB-03).
CREATE TABLE module_pack (item_pk INTEGER PRIMARY KEY REFERENCES item(item_pk) ON DELETE CASCADE,
  built_by TEXT NOT NULL, kit_passed INTEGER NOT NULL CHECK (kit_passed IN (0,1)), n_modules INTEGER NOT NULL) STRICT;
CREATE TABLE module (module_pk INTEGER PRIMARY KEY,
  content_hash BLOB NOT NULL UNIQUE CHECK (length(content_hash) = 32),
  module_id TEXT NOT NULL, version TEXT NOT NULL, slot TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('placeholder','supplied')),
  validation TEXT NOT NULL DEFAULT 'none' CHECK (validation IN ('none','vectors_passed','validated')),
  pack_item_pk INTEGER REFERENCES module_pack(item_pk) ON DELETE SET NULL,     -- NULL at M8: built-in modules
  declared_json TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(declared_json))) STRICT;
CREATE INDEX module_id_version ON module(module_id, version);
CREATE TABLE binding_list (binding_pk INTEGER PRIMARY KEY,
  binding_hash BLOB NOT NULL UNIQUE CHECK (length(binding_hash) = 32),
  n_bindings INTEGER NOT NULL, n_placeholder INTEGER NOT NULL) STRICT;
CREATE TABLE binding (binding_pk INTEGER NOT NULL REFERENCES binding_list(binding_pk) ON DELETE CASCADE,
  table_key TEXT NOT NULL, row_key TEXT NOT NULL, col_key TEXT NOT NULL, unit TEXT NOT NULL,
  value_scaled INTEGER NOT NULL, scale INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('placeholder','sourced','validated')),
  PRIMARY KEY (binding_pk, table_key, row_key, col_key)) STRICT, WITHOUT ROWID;
CREATE TABLE assumption_set (assumption_pk INTEGER PRIMARY KEY,
  assumption_hash BLOB NOT NULL UNIQUE CHECK (length(assumption_hash) = 32),
  binding_pk INTEGER NOT NULL REFERENCES binding_list(binding_pk), engine_version TEXT NOT NULL,
  tick_ms INTEGER NOT NULL CHECK (tick_ms > 0), visibility_schedule TEXT NOT NULL,
  n_modules INTEGER NOT NULL, n_placeholder_modules INTEGER NOT NULL, first_seen_ms INTEGER NOT NULL) STRICT;
CREATE TABLE assumption_module (assumption_pk INTEGER NOT NULL REFERENCES assumption_set(assumption_pk) ON DELETE CASCADE,
  slot TEXT NOT NULL, module_pk INTEGER NOT NULL REFERENCES module(module_pk),
  PRIMARY KEY (assumption_pk, slot)) STRICT, WITHOUT ROWID;
CREATE INDEX assumption_module_module ON assumption_module(module_pk);
CREATE TABLE run (item_pk INTEGER PRIMARY KEY REFERENCES item(item_pk) ON DELETE CASCADE,
  scenario_item_pk INTEGER REFERENCES scenario(item_pk) ON DELETE CASCADE,
  scenario_hash BLOB NOT NULL CHECK (length(scenario_hash) = 32), coa_uid TEXT, enemy_coa_uid TEXT,
  pack_hash BLOB NOT NULL CHECK (length(pack_hash) = 32),
  assumption_pk INTEGER NOT NULL REFERENCES assumption_set(assumption_pk),
  seed_hex TEXT NOT NULL CHECK (length(seed_hex) = 16 AND seed_hex NOT GLOB '*[^0-9a-f]*'),
  origin TEXT NOT NULL CHECK (origin IN ('app','cli','batch','branch')),
  mode TEXT NOT NULL CHECK (mode IN ('realtime','turn','headless')),
  status TEXT NOT NULL CHECK (status IN ('running','complete','incomplete','failed')),
  format_version INTEGER NOT NULL, n_ticks INTEGER NOT NULL DEFAULT 0, n_entities INTEGER NOT NULL DEFAULT 0,
  manifest_digest BLOB NOT NULL CHECK (length(manifest_digest) = 32),
  run_digest BLOB CHECK (run_digest IS NULL OR length(run_digest) = 32),
  parent_item_pk INTEGER REFERENCES run(item_pk) ON DELETE SET NULL, parent_digest BLOB, branch_tick INTEGER,
  has_track INTEGER NOT NULL DEFAULT 0 CHECK (has_track IN (0,1)),
  log_bytes INTEGER NOT NULL DEFAULT 0, track_bytes INTEGER NOT NULL DEFAULT 0, snapshot_bytes INTEGER NOT NULL DEFAULT 0,
  n_overrides INTEGER NOT NULL DEFAULT 0, n_key_events INTEGER NOT NULL DEFAULT 0, n_notes INTEGER NOT NULL DEFAULT 0,
  placeholder INTEGER NOT NULL DEFAULT 1 CHECK (placeholder IN (0,1)),
  started_at_ms INTEGER NOT NULL, wall_ms INTEGER, reproduced INTEGER CHECK (reproduced IS NULL OR reproduced IN (0,1)),
  CHECK ((parent_digest IS NULL) = (branch_tick IS NULL))) STRICT;
CREATE INDEX run_scenario ON run(scenario_item_pk, started_at_ms DESC);
CREATE INDEX run_comparable ON run(scenario_hash, assumption_pk);
CREATE INDEX run_parent ON run(parent_item_pk) WHERE parent_item_pk IS NOT NULL;
CREATE INDEX run_assumption ON run(assumption_pk);
CREATE INDEX run_manifest ON run(manifest_digest);
```

`item.kind = 'run'` exists since `0001` (M0). The run indexer (`run-indexer.ts`) reads `summary.json`, `run.json` and `meta.json`, fills `module`, `binding_list` (from the `.bind.json` object, at most once per hash), `assumption_set`, `assumption_module` and `run`, and reports a run whose summary disagrees with its chain as `summary_stale` (files win, DB-02). Command-line runs under a library root are found by the library scan. Nothing in `sim` or `tools` opens the database (shared 3.6).

### 3.11 Versions

| Thing | Version | Rule |
|---|---|---|
| `run-spec`, `run-manifest`, `run-summary`, `run-meta` | 1 | Zod strict; newer refused (STD-SCHEMA-02) |
| Command script | 1 | `{ v, atTick, cmd }` lines |
| Run id rule | `RUNID-V1` | In no digest |
| `GZM-V1` | 1 | Reader accepts a single-member object as one part |
| Log format; each event type's `v` | 1 | Additive within a version; a meaning change is a new type; upcasters from M12 (SIM-LOG-05) |
| `TRK1`, `SNP1` | 1 | A frozen fixture per released version, kept forever |
| Layout | v5 (hash) | Any change refuses attach; snapshots name the hash |
| Schedule | schedule hash | In `simVersion = sim/<semver>+sched.<12 hex>` |
| Assumption document | 2 | v1 kept for scenarios |
| Kernel ABI | 4 | Attach refuses a mismatch |
| Catalogue | `0006_runs` | Forward-only (DB-39) |

**Final run-format versions, in build order** (reconciled 10 December 2026; this table is the one reference, the later plans cite it). A later milestone that only fills fields M8 defined does not change a version.

| Format | v1 | v2 | v3 | Fields M8 defines that later milestones fill, without a version change |
|---|---|---|---|---|
| Run spec | M8 | M10: `adjudication` | | `bindingOverrides`, `batchRef` (M13) |
| Run manifest | M8 | M10: `inputs.adjudication` | | `lineage` (M12) |
| Run summary | M8 | M10: `adjudication`, `nOverrides` | | `keyEvents`, `keyEventRule`, `lineage`, `index` (M12) |
| Run meta | M8 | | | `batchRef` (M13) |
| `SNP1` | M8: sections 1 to 9 | M10: sections 10 to 13 | M11: section 14 | |
| Command script | M8 (`atTick`) | | | |
| Run id rule | M8 `RUNID-V1` | | | |
| `GZM-V1` | M8 | | | Reader side (block reads) M12 |
| Assumption document | M3 | M8 | M10 | |
| Layout | M0 | M2 | M5 | v4 M7, v5 M8, v6 M10 (section 3.8) |
| Kernel ABI | M0 | M2 | M5 | 4 M8, 5 M10 |

---

## 4. Algorithms and kernels

Everything is integer arithmetic on recorded paths. Every product is bounded below 2^53 in TypeScript and computed in `i64` in Rust (WASM-23). The one float function, `fd/exp` in the rate conversion, comes from M2's fdlibm port with identical bits everywhere. Named assumptions added by M8 (each in `docs/assumptions/sim.md`, cited in code as `ASSUMPTION(<id>)`, listed in the manifest):

| Id | Choice |
|---|---|
| `MOVE-PACE-V1` | Pace in a cell = `paletteTu[cost] × dirFactorQ10[grade] / 1024`, floored at the type's maximum speed; grade from bilinear bare earth at the cell's entry and exit points |
| `MOVE-GUIDE-V1` | A unit's guide point advances along the leg at the pace of its own cells, never faster than its slowest member; members keep formation slots (M7) and stop at impassable cells |
| `MOVE-COND-V1` | Ground state, snow depth and light are those in force at the start of the tick; load is fixed for the run; the light bands map to two columns by `LIGHT-MOVE-V1` |
| `COND-STEP-V1`, `COND-MOR-V1`, `COND-CONTRAST-V1`, `COND-PATH-V1`, `COND-SIGHT-V1` | Weather in a run (`weather-and-conditions.md` section 3) |
| `MOVE-CORNER-V1` | A traversal through an exact cell corner steps x first |
| `VIS-LEVEL-V1` | One terrain level per run: the finest whose pinned window fits the terrain budget |
| `VIS-SCHED-V1` | Bands: under 300 m every tick; to 1 km every 2; to 2 km every 4; beyond every 4. Due when `(tick + phase) mod period = 0`, `phase = (31 × idA + idB) mod period`; a pair new to the candidate set is due at once |
| `VIS-SUBTICK-V1` | An entity that crossed more than two run-level cells in the interval is sampled at each cell crossed; otherwise once, at the tick |
| `COND-LIGHT-V1` | One light band and one night light estimate for the run area, from `lightBandAt` and `lightUlxAt` at the light point, refreshed every 60 s of sim time |
| `PERC-REFRESH-V1` | A side's track stays fresh while any of its observers has the target in sight, range and arc |
| `ENG-RATE-V1` | A declared rate λ over visible time Δt becomes a chance `p = 1 − exp(−λ Δt)`, threshold `floor(p × 2^32)` |

### 4.1 The tick schedule (`sim/src/kernel/schedule.sim.ts`)

M7's `SystemSpec` (assumed, M7: `{ id, phase, order, everyTicks, offset, reads, writes, effect? }`) and `validateSchedule` are reused. M8's table replaces M7's `legs.advance` with pace-driven movement and adds rows; M7's rehearsal table is unchanged. Validation: within a phase no two rows write one component; intent rows write only `intent`-tagged columns and intent buffers; only rows flagged `effect` write `state` in the read phase; the table hash is in `simVersion`.

| # | Row | Phase | Reads (state at t) | Writes |
|---|---|---|---|---|
| 1 | `cmd.accept` | read (effect) | Command source | Record arena (`cmd/issued`), wheel |
| 2 | `effects.apply` | read (effect) | Wheel bucket for t | Orders, unit guides, `posture`, `eyeCm`, `tgtCm`, perception drops |
| 3 | `plan.bind` (M7) | read (effect) | Compiled plan | Slots, `legIdx`, `group` |
| 4 | `cond.update` | read (effect) | Clock, conditions | Weather period, light (every 60 s of sim time), `cond/changed` |
| 5 | `vis.service` | read | Positions, cells, heights, crossings of t − 1 | Pair table, matrix (section 4.8) |
| 5a | `cond.sight` | read | Matrix, pairs, types, period, fog areas | `seen`: the matrix without pairs beyond the sight limit (`weather-and-conditions.md` 4.3) |
| 6 | `detect.evaluate` | intent | `seen`, pairs, types, association (held or not) | Detection intents, `det/draw` records |
| 7 | `guide.pace` | intent | Guides, paths, cost tiles | Guide intents, guide crossings |
| 8 | `move.intent` (M7, extended) | intent | Slots, guide intents, masks | `nextX`, `nextY`, `nextHeading`, `nextAlongMm`, `nextMoveState`, member crossings |
| 9 | `order.resolve` | resolve | Commands effective at t | One winner per unit by (side, source, sourceSeq); `cmd/refused` for the rest |
| 10 | `detect.resolve` | resolve | Detection intents | Per (side, target): the hit with the lowest observer stable id |
| 11 | `move.commit` (M7, extended) | commit | Intents | `posX`, `posY`, `prevX`, `prevY`, `heading`, `alongMm`, `visCell`, `visTick`, `moveState`, crossings |
| 12 | `perception.commit` | commit | Resolved detections, `seen` | Association, `PerceptionEvent`s, side pictures, drop effects |
| 13 | `order.progress` | commit | Guides | `move/arrived`, `cmd/completed` |
| 14 | `record.emit` | commit | Committed state | Track rows, snapshot at `t mod 64 = 0`, state hash, display sink |

### 4.2 Time-step policy (PA-5)

| Rule | Mechanism |
|---|---|
| 1. Modules declare rates, durations or instants; the engine converts | Module outputs carry a unit kind; `ENG-RATE-V1` and duration-to-ticks conversion are engine code; a module never sees `tickMs` |
| 2. Fast movers are sampled inside the tick | Section 4.4 crossings; `VIS-SUBTICK-V1` |
| 3. Two phases | Read and intent see state at t only (typed `Readonly` views); commit writes t + 1 |
| 4. Scheduled effects in integer ms, ordered by time then stable id | Section 4.3 |

### 4.3 Commands, delays and the effects wheel

**Accept.** A command received while tick t runs (or after `step()` returned at t − 1) gets `issuedTick` = the first tick not yet started; the worker assigns it, never the window (SIM-KRN-05, SIM-WFL-03). Within a tick, commands are ordered by (side, source, sourceSeq). The `cmd/issued` record is written before anything acts on it.

**Delay.** `delayMs` comes from `command-delay` by the unit's echelon (placeholder). `effectiveTick = max(issuedTick + max(1, ceil(delayMs / tickMs)), ceil(notBeforeMs / tickMs))`. The one-tick minimum is what makes the two-phase tick sound (R3 SIM-KRN-01, HLA lookahead). Example [A]: delay 2,500 ms, tick 1,000 ms, issued at 10: effective at 13. The pending command is a wheel item; the delay queue is therefore in every snapshot.

**Wheel** (SIM-KRN-06). 4,096 buckets of one tick (68 minutes at 1 s) plus an overflow list sorted by `dueMs`, refilled when the ring wraps. Items live in a free list threaded through typed arrays: `dueMs i32`, `owner u32`, `seq u32`, `kind u8`, `gen u16`, `payload u32 × 4`; capacity 65,536 (1.9 MB) [A]. Insert is O(1). Cancel is lazy: the owner's generation is bumped and a stale item is skipped when drained. Draining sorts the bucket by (`dueMs`, `owner`, `seq`) with an insertion sort (buckets are small) and applies items in that order. Plan legs become `order/follow-path` commands with `source: 'plan'` and `notBeforeMs` = leg start, issued at tick 0.

### 4.4 Sampling inside a tick (`movement/cell-walk.ts`)

An integer Amanatides and Woo traversal over run-level cells from the start to the end point of a move. Input: `x0, y0, x1, y1` (mm), cell size, the move's duration in ms. Output: crossing records (section 3.8), one per cell entered or left, with the time of the mid-cell point and the time spent, from integer cross-multiplication (`t = tickMs × num / den`, floor; `num, den < 2^40` [A: 2^20 mm × 2^20]). Ties at a corner step x first (`MOVE-CORNER-V1`), so mirrored scenes mirror. Guides produce crossings from the pace walk (section 4.7) with exact times; entities from their straight chord between `prevX, prevY` and `posX, posY`, time proportional to distance. Visibility samples use entity crossings only, so they are a pure function of positions at t − 1 and t (section 4.8.5). Cost: O(cells crossed). The checked build asserts that every crossed cell is passable for the entity's move class (M7's no-impassable rule).

### 4.5 Random streams

**Generator.** Threefry-4x32-20 (Random123): 20 rounds of add, rotate and xor on four 32-bit words, rotation constants R3 SIM-RNG-01, key injection every four rounds with the parity constant `0x1BD11BDA`. TypeScript: `threefry4x32(c0, c1, c2, c3, k0, k1, k2, k3, out: Uint32Array)`, hand-unrolled, `| 0` additions, results via `>>> 0`, no allocation. Rust: `sk_core::rng::threefry4x32(c: [u32; 4], k: [u32; 4]) -> [u32; 4]` with `wrapping_add` and `rotate_left`; export `sk_threefry4x32_fill(ctx, params)` fills N blocks from an address table (KATs, the PractRand stream, M13).

**KATs** (R3 table, quoted from memory there; re-read from Random123's `kat_vectors` at task 3 and corrected if different): counter 0 × 4, key 0 × 4 → `9c6ca96a e17eae66 fc10ecd4 5256a7d8`; all `ffffffff` → `2a881696 57012287 f6c7446e a16a6732`; counter `243f6a88 85a308d3 13198a2e 03707344`, key `a4093822 299f31d0 082efa98 ec4e6c89` → `59cd1dbb b8879579 86b5d00c ac8b6d84`.

**Address** (SIM-RNG-02, C4). Key: run seed low, run seed high, purpose id, owner stable id. Counter: tick (or `dueMs` for effects), subject id, attempt, address layout version 1. A draw uses word 0. Purposes are a registered table (`domain/src/rng/purposes.ts`); ids are never reused: 1 `run-seed`, 2 `detection` (owner = observer, subject = target id).

**Run seed** (`RUNSEED-V1`, SIM-RNG-06): words 0 and 1 of Threefry with counter (replication, 0, 0, 1) and key (batch seed low, batch seed high, 1, 0). It depends on the replication index only.

**Guard** (checked builds and `--verify`). Every address used in a tick goes into an open-addressing table of 65,536 entries × 4 words, cleared at tick end; a second use throws `InvariantError('rng.address-reused')` naming purpose, owner, subject and attempt. The digest with the guard on equals the digest with it off (SIM-VV-03).

**Chance.** `ENG-RATE-V1`: `x = rateUps × visMs / 10^9` (micro-events per second times ms), `p = 1 − exp(−x)` with `fd/exp`, `thresh = min(floor(p × 4,294,967,296), 4,294,967,295)`; hit when `word < thresh`; `p ≥ 1 − 2^−32` is certain and still logged. Every draw logs address, threshold and word, so a reader re-derives each outcome without model code (SIM-RNG-04).

### 4.6 Model interface, registry and binding

```ts
export interface ModelModule<I, P, O> {
  readonly id: string; readonly version: string; readonly status: 'placeholder' | 'supplied';
  readonly fictional: boolean;
  readonly input: RecordSchema<I>; readonly params: ParamSchema<P>; readonly output: OutputSchema<O>;
  readonly draws: readonly DrawDecl[]; readonly promises: readonly PropertyDecl[];
  /** Pure. Writes into `out`; reads only `input`, `params`, and words from `draw`. */
  evaluate(input: Readonly<I>, params: Readonly<P>, draw: DrawFn, out: O): void;
}
```

This is SIM-MOD-01 with one change: output goes to a caller-owned object, so a module call allocates nothing (PERF-DOD-05). The engine calls one module per slot in a loop over that slot's batch, so the call site is monomorphic (PERF-DOD-02, STD-PAT-03).

**Registry** (STD-PAT-07): `models/registry.ts` is an explicit list `[{ slot: 'detection', module: detectionPlaceholderTable }]`. `tools models:hash` writes `registry.gen.ts` with the SHA-256 of each module's bundled source; a run refuses a module whose version matches and hash does not (SIM-MOD-03).

**Binding** (SIM-MOD-05). For each declared parameter: resolve (table, row, column) from the scenario's capability tables; check the unit's dimension; convert `valueScaled` once to engine units with integer arithmetic (`m` → mm: as is; `s` → ms: as is; `deg` → bam16: `divRound(v × 65,536, 360,000)`; `1/min` → micro per second: `divRound(v, 60)`); check the declared range; freeze. The binding list (table, row, column, unit, scale, integer, status) in canonical order is hashed into `inputs.bindings.hash`. Errors name table and row: `bind.missing-row`, `bind.wrong-dimension`, `bind.out-of-range`.

### 4.7 Movement over the cost surface (TypeScript)

**Path compile** (when an order becomes effective): the path's millimetre vertices are clipped to the run area; cumulative lengths by `isqrt53` floor; segment headings by `atan2Bam32`. A path is a flyweight shared by every entity of the unit (M7's path table, assumed).

**Guide pace walk** (`guide.pace`, one per moving unit). Budget `B = tickMs × 10` tu. Starting at the guide's along-distance, traverse cells along the path: for each cell piece of length `L` mm, `pace = max(paletteTu[cost(cell)] × dirFactorQ10[g] / 1024, minPaceTu)` where `g` indexes the along-track grade `400 + round(400 × rise / run)`, clamped to 0 to 800, from bilinear bare-earth heights at the piece's ends (M2 sampler over pinned tiles), and `minPaceTu = ceil(10^7 / slowestMemberMaxSpeedMmPerS)`. Piece time `ceil(pace × L / 1000)` tu; products stay below 2^50 [A: pace < 2^20, L < 2^16, factor < 2^14]. The walk ends inside the piece that exhausts `B`, at `floor((remaining × 1000) / pace)` mm. An impassable cell (palette 255) stops the guide at its edge and raises `move/blocked`. The guide's own cell is tested first: when a new weather period has made it impassable, the guide stays where it is and no pace is computed (`weather-and-conditions.md` section 4.3). Cost: O(cells crossed), about 1 to 15 per tick.

**Members** (`move.intent`, M7 code reused): target = path point at `guideAlong + slotAlong`, offset laterally by `slotLat`; the step is capped by the type's `stepCapMm`; M7's `chordIsClear` stops it at the first impassable cell, with the masks of the ground state in force. An entity that leaves the run area stops with `move/left-area`. An aggregate unit (F-company, DR-13) is one row with the aggregate flag and its own type rows; it moves as a unit of one.

**Closed-form check** [A]: flat, uniform surface, Tobler flat pace 7,148 tu per metre (M5), 1,000 m on 1 m cells: arrival at 714.8 s plus at most 1,000 tu of piece rounding, so within [714.8, 714.9] s at every tick length.

**`MOVE-JOIN-V1`** (`movement/join.ts`; folded from M9 so it is in `engine.named` from M8's first golden and M9 regenerates nothing). When an `order/follow-path` becomes effective for unit u (row `effects.apply`), with guide point g and path vertices v0 … vn in millimetres: if `|g − v0| ≤ cellMm` replace v0 by g, else prepend g. The join chord g→v0 is checked with M7's `chordIsClear` for the unit's movement class; if blocked, `cmd/refused` with `order.join-blocked` and the previous order stays. A follow-path without a path keeps the active path and changes only `formationId` (`order.no-active-path` if none). Lengths use `isqrt53`; example [A]: g = (0, 0), v0 = (3,000, 4,000) mm on 1 m cells: prepend, join length 5,000 mm. Listed in `docs/assumptions/sim.md`.

### 4.8 Visibility service (Rust `sk-core::vis`, TypeScript twin `sim/src/visibility/vis-ts`)

One call per tick from `vis.service`: `sk_vis_tick(ctx, params)`, which runs prepare, walk and finish in one thread. The three stages are also exported separately so walk helpers can share the work (4.8.4). Inputs are the store columns, `sim.types`, crossings, the previous pair generation and pinned terrain; outputs are the next pair generation, the matrix and counters. All iteration is in ascending stable id through the id-order column; no result depends on slots.

**4.8.1 Prepare.**
1. Counting sort of present entities into two uniform grids: coarse cells of `max(256 m, next power of two ≥ largest sensor range)` and fine cells of 128 m (IMP-09, PERF-SPA-02). Fine cells serve the under-300 m band and later neighbour queries (M10, M11).
2. Teams = lowest units. Centre by floor mean, radius by `isqrt53` of the largest squared distance, capped at `teamCapRadiusMm` (500 m); a member beyond the cap is its own singleton team, a deterministic rule (PERF-SPA-03).
3. Team pairs across observing sides from the coarse grid's 3 × 3 neighbourhood; drop a team pair when `dist − rA − rB > max sensor range` of either team. The masking test of R2's group reject is built behind a flag and kept only if it gains 10 % on F-1000-dense, because ground-level rays rarely clear a tile minimum [P: block skipping gave 1.4 times].
4. Entity pairs within surviving team pairs: candidate when `dx² + dy² ≤ max(rangeA, rangeB)²` (`i64` in Rust; below 2^53 in TypeScript for 30 km).
5. Merge with the previous generation (both sorted by stable ids). A pair is due when `VIS-SCHED-V1` says so or it is new. A due pair is re-walked only if `checkedTick < max(visTick[A], visTick[B])`; otherwise its result is reused exactly, because a ray joins cell centres at the run level (M2 `TER-SAMPLE-V1`), so the result depends only on the two cells and the two heights.
6. The due-and-dirty list is sorted by A's fine cell, then pair index (counting sort; IMP-12).

**4.8.2 Walk.** For each listed pair: the M2 walker in both directions in one pass (`eyeB ≥ 0`), early exit on, curvature `TER-CURV-V1`, blocking mode from the manifest, margins `TER-MARGIN-V1`. With `VIS-SUBTICK-V1`, if either entity has more than two crossings, the pair is walked once per crossing of the faster mover, the other end at its linearly interpolated position at that crossing's `tMs`; `visMs` sums `durMs` of the samples that see. Otherwise one sample at t with `visMs = tickMs` when visible. Results go to the pair's own slot.

**4.8.3 Finish.** Clear and rebuild the matrix: bit (A, B) when A sees B and B lies inside A's arc (`arcHalfBam` around `heading`, compared with `atan2Bam32` of the offset). A pair that was not due keeps its stored `visMs` from its last check (stale by design of PA-6). Counters: candidates, due, reused, walks, steps, samples, team pairs tested and dropped.

**4.8.4 Parallel walk.** `sk_vis_walk(ctx, params, from, to)` over a range of the due list; ranges are fixed chunks of 1,024 pairs claimed with one atomic counter; results land in fixed slots; prepare and finish run on the sim thread. Worker count and chunk size therefore change no byte (performance file section 5). Helpers are the run's terrain workers, attached to the same memory with private stacks (WASM-13).

**4.8.5 Purity and rebuild.** Under `VIS-SCHED-V1` the pair result at t equals a fresh check at the pair's last due tick τ ∈ [t − 3, t], with positions and heights at τ; "new at τ" needs membership at τ − 1. So the pair table is a cache over a four-tick history, which the snapshot carries (section 3.6, `visHistory`). `sk_vis_rebuild(ctx, params)` reconstructs the generation after a restore by walking every candidate at its τ: one dense pass, about 250 ms at F-1000-dense [E], acceptable for branching (M12) and never on the tick path. Test: caches off (rebuild every tick) equals caches on.

**4.8.6 References.** The TypeScript twin implements the same stages over the same offsets with M2's TypeScript walker; it is the fallback (IMP-01) and the parity partner (byte-equal pair tables, matrix and counters). `sim/testing/vis-every-pair.ts` is the naive reference: objects, all opposing pairs every tick, no grids or reuse. With `VIS-SCHED-EVERY` its matrix equals both kernels at every tick (SIM-VV-05); with `VIS-SCHED-V1` the difference is the schedule's measured fidelity loss, reported per fixture as mismatched pair-ticks and first-visibility delay (PA-6).

### 4.9 Detection slot (`detection/opportunity.ts`)

| Stage | Computes (this project) | Source |
|---|---|---|
| 1 Geometry | `rangeMm`, `clearMm` (signed, mm), `marginal`, `exposedPermille = clamp(1000 × (tgt − req) / tgt, 0, 1000)`, `visMs`, `concealment` (0 to 3) from the target cell's `cc.<m>` tile, in-arc flag | Pair table, `sim.types`, M5 tiles |
| 2 Conditions | `lightBand` (0 to 3, `COND-LIGHT-V1`), `weatherVisM` (visibility along the line, `COND-PATH-V1`; 0 = not limited), `contrastPermille`, `lightUlx`, `sensorClass`, `observerMoving`, `targetMoving`, `targetPosture` | M6, manifest |
| 3 Module | Rate in micro-events per second | The slot |

`detect.evaluate` builds an opportunity for each bit of `seen` whose target is not yet held by the observer's side (held targets are refreshed, section 4.10), fills one preallocated `OpportunityV1` object, calls the slot's module, converts its rate with `ENG-RATE-V1`, draws at (seed, `detection`, observer; tick, target, 0) and appends `det/draw`. Hits become detection intents.

**Placeholder module** `detection.placeholder-table` v1.0.0, `status: 'placeholder'`, `fictional: true`. It declares two inputs (`rangeMm`, `clearMm`), one purpose (`detection`, at most one draw), four parameters (`detection-placeholder` rows `r0500`, `r1000`, `r2000`, `r9999`, column `rate`, unit `1/min`) and the promise "rate is 0 when `clearMm < 0`". It returns the row for the range band when visible, else 0. The shipped values are arbitrary, labelled "fictional placeholder, not a model", and every record and summary the module touches carries `placeholder: true` (SIM-MOD-07).

### 4.10 Perception (`perception-bridge` and `perception`)

**Truth side** (`perception-bridge/associate.ts`). Holds, per side, `trackOfEntity: Int32Array(4,096)` by slot and a next local id. In `perception.commit`, for each resolved detection of an entity the side does not hold: allocate the next local id, emit `per/track-new` (side-visible), `per/assoc` (umpire only) and a `PerceptionEvent { side, track, kind: NEW, x, y, tick }`. For each held entity in sight of any of the side's observers (`seen` row OR over the side's observers, `PERC-REFRESH-V1`): event `REFRESH` with the true position at t. A held entity out of sight produces nothing.

**Side side** (`perception/side-picture.ts`). A reducer `(picture, events: PerceptionEventBatch, tick) → picture` over SoA columns per side: `localId u32`, `lastTick u32`, `x`, `y i32`, `gen u16`, `flags u8`. It imports only `domain` and its own folder; lint forbids imports from `store`, `movement`, `visibility`, `detection` and `perception-bridge`, and the event batch is plain typed arrays, never an object created in truth code (SIM-PER-01). `SideView` (own units and tracks) is not exported from `@miltiadis/sim`'s index.

**Ageing** (SIM-PER-05). The age class is computed at read time from `t − lastTick` and `perception-ageing` (`fresh_max`, `stale_max`, in ticks after binding); nothing is mutated per tick. On `NEW` and `REFRESH` the reducer schedules a drop effect at `lastTick + drop_after` with a new generation; the older effect is lazily cancelled. When it fires: `per/track-drop`, the association is cleared, and a later detection makes a new local id.

**Side track stream.** `record.emit` writes each side's own entities and its tracks (last known position, state bits for refreshed and age class) into that side's `TRK1` stream. The picture is therefore rebuildable from the side's `per/*` records plus its stream (accuracy file section 6, test 3).

### 4.11 Digest and runner

`record.emit` hands the arena to the encoder; bytes accumulate in the segment buffer (log), the four track builders and the snapshot buffer. At segment close each object is hashed whole and uncompressed with the host's `Hasher` (CLI and utility: `sha256-node`, about 1,250 MB/s [P]; renderer worker: `sha256-wasm` through `createSha256(compressWasm)`, synchronous, about 200 MB/s [E from P]), then gzipped (level 1, `GZM-V1` members, section 3.1) by the sink. Hashing per run [A]: F-platoon about 12 MB in total, 10 ms in Node; F-1000-typical 9,000 ticks about 120 MB, 0.1 s in Node and 0.6 s in a worker, under 0.1 ms per tick either way. In verification runs a 32-bit multiply-xor state hash over the `state` columns in id order is written per tick to `ticks.h32`, so `sim:diff` names the first differing tick (SIM-VV-06).

`run-core.ts` is the same in every host: parse spec, compile, bind, `prepareRunTerrain`, `createSimulation`, loop `step()` until `endTick` or `run/stop`, finish. Modes: `full` (files), `log-only` (log objects only; M13's batch mode), `digest-only` (full records, sink keeps digests only; the renderer worker). `sim:verify` re-runs from `run.json` and the `input` records of the log alone and compares chains (SIM-LOG-01).

### 4.12 Step-size study (`tools sim:step-study`)

Runs a fixture at 1,000, 500 and 250 ms (SIM-KRN-08). Deterministic measures, one run each: arrival time per leg, distance moved, first tick each opposing pair is visible (ms). Stochastic measures over N seeds (default 200 per tick length, reported with Wilson or bootstrap intervals): first detection time per side, detections per side, tracks dropped. Per measure: values at dt, dt/2, dt/4, differences and the observed order `p = log2(|f(dt) − f(dt/2)| / |f(dt/2) − f(dt/4)|)`, computed in `tools` (floating point is allowed there; nothing is recorded). Random draws are addressed by tick, so runs at different tick lengths are not paired; the report says so. Output: `docs/studies/step-size-M8.md` and a JSON record with engine, module and assumption hashes. The expected outcome to check: arrival times agree within one tick plus `MOVE-PACE-V1` rounding; detection-time distributions overlap within their intervals because of `ENG-RATE-V1`.

---

## 5. Performance design

### 5.1 Budgets added to `budgets.json` (M0 format, `since: "M8"`)

**Reference machine.** Every `ref-machine` gate below is measured on the owner's machine (shared 3.5; owner's `lscpu`, `free`, `lspci`, 10 December 2026): AMD Ryzen 7 3700U, 4 physical cores and 8 threads, a 15 W laptop chip; integrated Radeon Vega 10; about 14 GiB of RAM visible to the system; Pop!_OS 22.04. Thread counts count physical cores, not SMT threads. Memory budgets stay at the 8 GB target of shared 3.5, not at the 14 GiB this machine has, so a run that passes here also fits the 8 GB floor; gated measurements force the target memory class (M2 5.2), which the class picker would otherwise raise to large on this machine.

| Id | Fixture | Budget | Gate |
|---|---|---|---|
| `sim.tick.f1000-typical.p50` / `.p99` | F-1000-typical, ticks 100 to 1,100 | 5 ms / 15 ms | ref-machine |
| `sim.tick.f1000-dense.p50` | F-1000-dense, 120 ticks, sim thread plus 2 walk helpers | 100 ms | ref-machine |
| `sim.cond.sight.f1000-dense` | `cond.sight` with 16 fog areas, inside the tick budget above | recorded at task 19, then gated | ref-machine |
| `sim.tick.f1000-dense.1t.p50` | Same, one thread | recorded, not gated | ref-machine |
| `sim.run.f-platoon.full` | F-platoon, 9,000 ticks, `full`, CLI | 3.6 s | ref-machine |
| `sim.tick.f-platoon.log-only.mean` | F-platoon, `log-only` | 0.20 ms (4 cores), 0.33 ms (6 cores); measured at M8 on the reference machine (4 physical cores) and reported against M13's 0.16 ms figure for three workers; gated at M13; a miss goes to the owner as a decision | ref-machine |
| `sim.start.f1000-typical` | Compile, bind, pin (warm tile cache) | 1.5 s [E] | ref-machine |
| `sim.snapshot.f1000` / `sim.restore.f1000` | Take; restore without rebuild | 1 ms / 5 ms [E] | ref-machine |
| `sim.rebuild.f1000-dense` | `sk_vis_rebuild` | 300 ms [E] | ref-machine |
| `sim.gc.f1000-typical` | Collections in ticks 100 to 1,100 (Node) | 0 | counter |
| `sim.ops.<fixture>.<counter>` | Walks, steps, samples, draws, records, bytes over fixed ticks | Exact baseline | counter |
| `sim.ratio.vis.wasm-vs-ts` | F-1000-typical, vis stage | Recorded (R4 expects 1.2 to 1.5) | ci-ratio |

### 5.2 Arithmetic [E unless marked]

Walk cost basis: 1.0 to 1.2 µs per bidirectional 250 to 500-cell ray with early exit in Wasm [P, R4]; about 3 ns per step.

- **F-1000-typical** (company clusters over 20 × 20 km). About 20,000 candidate pairs; under 10 % due and dirty per tick, so about 1,500 walks: 1.7 ms. Prepare and merge 0.3 ms; movement 1,000 entities at about 0.5 µs: 0.5 ms; about 2,000 opportunities with module call and draw: 0.3 ms; arena encoding, track rows and hashing: 0.4 ms. Total about 3.2 ms against 5 ms. R2's target of fewer than 1,800 sight lines per tick at the median is a counter checked here.
- **F-1000-dense** (2 × 2 km). 250,000 opposing candidates [A: 500 × 500]. Share due under `VIS-SCHED-V1` with an estimated range mix (2 % under 300 m, 35 % to 1 km, 50 % to 2 km, 13 % beyond): 0.02 + 0.35 / 2 + 0.63 / 4 = 0.35, so about 88,000 due [A on E]. With one side moving, nearly all are dirty. Mean ray about 1,200 steps, 40 % cut by early exit: about 1.5 µs, 130 ms on one thread; prepare and merge (250,000 pairs at about 15 ns) 4 ms; the rest about 3 ms. With two helpers: about 50 to 55 ms against 100 ms. One thread misses; section 13 lists the fallbacks.
- **F-platoon** (34 against 16; 544 opposing pairs [A]). At most 272 walks per tick while one side moves (mostly the 2-tick band); units move about 30 % of a 9,000-tick run, so about 90 walks per tick on average: 0.1 ms. Movement 0.03 ms; records, track and hashing 0.07 ms. About 0.2 ms per tick, 1.8 s per run against 3.6 s. `log-only` drops track and snapshots: about 0.15 ms mean, 0.35 ms on busy ticks, inside the 0.20 to 0.33 ms batch budget on average.

### 5.3 Memory [A unless marked]

| Item | Size |
|---|---|
| Sim reservation in the shared memory (section 3.8) | 32 MiB, up from 4 MiB |
| Worker heap: wheel 1.9 MB, record arena 1 MiB, three track builders 1.8 MB each at 1,000 entities, log segment buffer up to 8 MiB, snapshot buffers 0.6 MB, perception 0.2 MB, `seen` 2 MiB, chunk pool 16 × 256 KiB | about 22 MB [E] |
| CLI memory: fixed part 60 MiB, tile pool from `terrainBudgetMiB` (default 256), work heap 64 MiB | about 380 MiB |
| Pinned window, 5 × 5 km at 1 m: 100 tile positions × (DTM 512 KiB + DSM 256 KiB + land cover 256 KiB + cost 256 KiB + cc 256 KiB) | 150 MiB |
| Each further ground state in the run's weather, for each movement class: cost tiles and masks of that window | 25 MiB, and at most 4 MiB of masks |
| Disk, F-1000-typical 9,000 ticks: truth track 64 MB, side tracks about 60 MB, snapshots 21 MB, log 10 to 40 MB, before gzip [E] | about 160 to 190 MB, about 50 MB stored [E: 3 to 4 times] |

`VIS-LEVEL-V1` keeps the pinned window inside the budget: 10 × 10 km runs at level 1 (2 m), 20 × 20 km at level 2.

### 5.4 Patterns, gates and measurement

PERF-SPA-01 to -05, IMP-09, -11, -12 (visibility); PERF-DOD-05 and IMP-10 (zero allocation: record arena, caller-owned module outputs, typed-array wheel, no closures or iterators in systems); PERF-IO-01, -02, -05, -06 (log, track, writes, snapshots); PERF-MEM-04, -05 (helpers wake on the job word); PERF-MSR-03 (exact counters in `OPS[0..31]`, compared between kernel sets). Tick times come from `tinybench` cases in `tools/bench/cases/sim.*.bench.ts` running the CLI core in a child process; the GC gate uses a `PerformanceObserver` on `gc` entries around the measured window, plus `--trace-gc` in the nightly job (PERF-MSR-08). The vis kernel never allocates: it has no allocator (WASM-04).

---

## 6. Design patterns used

| Pattern | Where | Why | Deliberately not |
|---|---|---|---|
| Flyweight (STD-PAT-01, PERF-FLY-01, -04, -05) | `sim.types` (type rows in shared memory); paths shared by a unit's entities; M5 mobility palettes; event descriptors and pre-encoded key bytes | 2 bytes per entity reference; Rust and TypeScript read one table | Pair records and per-entity state: they are extrinsic and change every tick; no per-entity overrides in type rows |
| Command (STD-PAT-02) | `CommandInput` and the wheel | Logged, delayed, replayable | Internal per-tick state changes |
| Strategy (STD-PAT-03) | Model slots; `VisKernels` (Wasm or TypeScript); `HasherFactory` | Chosen once per run, batch calls | Per-entity dispatch |
| Registry (STD-PAT-07) | Modules, purposes, record types | Explicit lists, fixed order | Registration by import side effect |
| Memento (STD-PAT-08) | `SNP1` snapshots, warm reset image for M13 | Restore and branch | Caches: rebuilt, not saved |
| Event sourcing (STD-PAT-18) | Input, derived and note records | Re-simulation and audit | The track is derived, not an event stream |
| Double buffer (STD-PAT-17) | Intent columns; pair generations | Order cannot favour a side | |
| Arena and pool (STD-PAT-09) | Record arena, chunk pool, wheel free list, crossing region | No collections in a tick | UI objects |
| Dirty flag (STD-PAT-19) | `visTick` gates re-walks | Stationary pairs cost nothing | Recheck by time budget (banned, PERF-SPA-05) |
| Spatial grid (STD-PAT-20) | Coarse and fine grids | Linear, allocation-free | Tree indexes in `sim` (PERF-SPA-01) |
| Ports, facade (STD-PAT-06, -10, -15) | `createSimulation`, `RunSink`, `PinnedTerrain` | Same core in four hosts | Service locators |
| Observer (STD-PAT-05) | `TickObserver` after `record.emit`, read-only views (built for M13's measures) | Measures read committed state without a hook in any system | Inside the tick: listener order would become a result |

---

## 7. Interfaces

### 7.1 `@miltiadis/sim`

```ts
export interface SimulationDeps {
  readonly memory: WebAssembly.Memory; readonly kernels: KernelSet; readonly vis: VisKernels;
  readonly terrain: PinnedTerrain; readonly hasher: HasherFactory; readonly sink: RunSink;
  readonly helpers?: VisHelperPool; readonly checked: boolean;
  /** Read-only, called after record.emit of each tick and at the end; cannot change results (M13 measures). */
  readonly observers?: readonly TickObserver[];
  /** Base of this run's sim reservation; default 0x01C0_0000. Every generated sim offset is relative to it (M13 batch). */
  readonly simBase?: number;
}
export interface TickObserver {
  /** After record.emit of tick t; views are read-only and valid only during the call. */
  onTick(t: number, view: CommittedTickView): void;
  onEnd(endTick: number, endCode: number, view: CommittedTickView): void;
}
export function createSimulation(run: CompiledRun, deps: SimulationDeps): Result<Simulation, RunSetupError>;
/** Image taken right after createSimulation, before tick 0: const and state columns, sim.types, wheel, perception, counters, inputs with seed blank. */
export function buildResetImage(sim: Simulation): ResetImage;
export interface Simulation {
  readonly manifest: RunManifestV1; readonly manifestDigest: Uint8Array;
  /** Assigns `issuedTick` (the first tick not yet started) and returns it; never reads a clock. */
  submit(cmd: CommandInput): Result<{ issuedTick: number; sourceSeq: number }, CommandRefused>;
  step(): TickResult;                        // { tick, recordCount, status }
  readonly tick: number;
  snapshot(): Uint8Array;                    // SNP1 of the current state
  restore(snp: Uint8Array): Result<void, RestoreError>;   // then sk_vis_rebuild
  /** Copies the image into the reservation, zeroes intent and cache columns, VisParams counters and both pair-table
   *  generations, clears arena, address guard, segment buffer and hasher, reseeds by RUNSEED-V1 for `replication`.
   *  INVARIANT: the const and state hash then equals a fresh createSimulation's; asserted in checked builds. */
  resetForReplication(image: ResetImage, replication: number): Result<void, RestoreError>;
  finish(code: 'end-tick' | 'stop-command' | 'error'): Promise<RunResult>;   // { runDigest, summary }
  counters(): Readonly<SimCounters>;
}
export function compileRun(spec: RunSpecV1, inputs: RunCompileInputs): Result<CompiledRun, RunSetupError>;
export function runToEnd(sim: Simulation, src: CommandSource): Promise<RunResult>;
export interface RunSink {
  putObject(ext: 'log' | 'trk' | 'snp' | 'bind', digest: Uint8Array, bytes: Uint8Array): void;
  appendChain(line: Uint8Array): void; writeRunFile(name: 'run.json' | 'summary.json' | 'meta.json' | 'ticks.h32', bytes: Uint8Array): void;
  /** Resolves when the queue is under its cap (16 MiB); the runner awaits it between ticks (PERF-IO-05). */
  ready(): Promise<void> | null;
}
export interface VisKernels {
  readonly id: 'wasm' | 'ts';
  prepare(ctx: Ptr, params: Ptr): KernelStatus;  walk(ctx: Ptr, params: Ptr, from: number, to: number): KernelStatus;
  finish(ctx: Ptr, params: Ptr): KernelStatus;   rebuild(ctx: Ptr, params: Ptr): KernelStatus;
}
// @miltiadis/sim/testing: visEveryPair, referenceSim, runContractKit, brokenModules, fixtures
// @miltiadis/terrain
export function prepareRunTerrain(t: TerrainService, req: { pack: PackHandle; areaMm: RectMm; budgetMiB: number;
  blockMode: BlockMode; moveClasses: readonly number[];
  groundStates: readonly GroundState[] }): Promise<Result<PinnedTerrain, TerrainError>>;
```

### 7.2 Wasm exports (ABI version 4; imports exactly `env.memory`)

| Export | Arguments | Note |
|---|---|---|
| `sk_vis_tick` | `ctx, params` | Prepare, walk, finish in one thread |
| `sk_vis_prepare`, `sk_vis_finish` | `ctx, params` | Sim thread |
| `sk_vis_walk` | `ctx, params, from, to` | Any attached worker; fixed slots |
| `sk_vis_rebuild` | `ctx, params` | After restore |
| `sk_threefry4x32_fill` | `ctx, params` | Params: count, address table offset, output offset |
| M0 to M7 exports | | Unchanged |

Status codes as M2 plus 7 `PAIR_CAP` (candidates exceed `pairCap`; the run fails with `run/end` code `vis.pair-cap`, deterministically). `pairCap` is set at run start to the worst case, the sum over observing side pairs of nA × nB rounded up to a power of two, at most 2^19; a scenario beyond that is refused before tick 0 with a message naming the counts.

### 7.3 Worker and utility messages

Sim worker (extends M7's union): `{ op: 'run-headless', spec: RunSpecV1, files: RawBundle, packId }` → `{ op: 'run-headless-done', runDigest, ticks, wallMs, kernelSet }` or `{ op: 'fault', code }`. Utility process (`sim-runner.ts`, started with `utilityProcess.fork` by main): the same request over its `MessagePort`, with paths resolved by main; reply as above. Both validated with Zod once (STD-TS-17). IPC channel `diagnostics:engineCheck` (`{}` → `{ worker: Hex64, utility: Hex64, cli: Hex64 | null, equal: boolean }`).

### 7.4 Commands (`pnpm tools <command>`)

| Command | Does |
|---|---|
| `sim:run --spec <file> \| --scenario <dir> --pack <dir> --coa <id>… --seed <hex16> [--replication n] --tick-ms 1000 --ticks n --out <dir> [--kernels ts\|wasm] [--record full\|log-only] [--vis-schedule …] [--threads n] [--verify] [--commands <jsonl>]` | Run; print run digest and summary line |
| `sim:verify <runDir>` | Re-simulate from manifest and inputs; compare chains; exit 1 on mismatch |
| `sim:diff <runA> <runB>` | First differing segment, tick (from `ticks.h32`) and record |
| `sim:dump <runDir> [--log a..b] [--track truth\|side:k] [--snapshot tick]` | Text view of any object |
| `sim:digest-matrix [--full]` | Runs the matrix of section 10.4 and writes `digest-matrix.json` |
| `sim:step-study --fixture <name> [--seeds n]` | Section 4.12 |
| `sim:gc <out>` | Remove unreferenced objects |
| `rng:kat`, `rng:practrand --gib n` | KATs; address-ordered stream to standard output for PractRand (one-off, SIM-RNG-05) |
| `models:hash`, `models:kit` | Registry hashes; contract kit over registered modules |

---

## 8. User interface

No screen (build plan). One developer addition: an "Engine check" button in M0's About and diagnostics dialog runs F-platoon for 900 ticks in the sim worker and the utility process and shows both digests, the CLI digest from the committed golden, and "equal" or "different". Strings `diagnostics.engineCheck.*` in English and Greek through ICU; keyboard and touch reachable (44-pixel target); results announced through the dialog's live region.

---

## 9. Standards and comments

### 9.1 Rules that bite at M8

| Rule | How it is enforced |
|---|---|
| Exact maths only; no `**`; no `crypto`, `performance`, `Date`, `fs` globals in `sim` and `domain` (SIM-DET-02) | M0 lint and the throwing `Math` guard in tests |
| Perception cannot see truth (SIM-PER-01) | New lint rule `local/perception-boundary` with a failing fixture; event batches are typed arrays only |
| No unordered iteration on recorded paths (SIM-KRN-09) | `local/no-unordered-iteration` bans `Map`, `Set` and `Object.keys` iteration in `sim/src/{kernel,movement,visibility,detection,perception*,record}`; Clippy `disallowed_types` for `HashMap`, `HashSet`; `disallowed_methods` for `mul_add` (WASM-21) |
| No allocation in systems (IMP-10) | Lint bans `for…of` over non-arrays, spread, closures and array or object literals inside `kernel/systems/**`; GC gate |
| Every sort ends in a stable id (WASM-21 rule 5) | Review checklist; comparator unit tests |
| Tags | `DETERMINISM:` on every ordering and tie-break; `UNITS:` on every field (mm, ms, tu, cm, bam16, micro per second); `INVARIANT:` on every range assertion; `THREAD:` on every shared region and helper entry; `PERF:` naming its benchmark id; `SAFETY:` on each `unsafe` block in `kernels-wasm`; `ASSUMPTION(<id>)` where a named assumption is applied (STD-CMT) |
| Goldens change only through `pnpm golden:update` with a written reason (STD-TEST-06, SIM-VV-06) | CI refuses a changed digest file without a `golden-reason` line |
| Placeholder wording is fixed (accuracy file section 12) | The placeholder module's description and the summary flag are tested strings |

### 9.2 Files added

- **README.md**: `sim/src/visibility`, `sim/src/perception` (states the no-leak rule and what it may import), `sim/src/perception-bridge`, `sim/src/models` (how to write a module: contract, purity, draws, units), `sim/src/record`, `crates/sk-core/src/vis`.
- **AGENTS.md** updates: `packages/sim/AGENTS.md` (run `pnpm tools sim:digest-matrix` before merging any engine change; "done" includes parity, counter gates, the GC gate and an unchanged digest or a written reason; ask the owner before changing any `MOVE-*`, `VIS-*`, `PERC-*`, `COND-*` or `ENG-*` assumption or any placeholder value); `crates/AGENTS.md` (vis kernel: no allocator, fixed slots, parity with `vis-ts`).
- **Docs**: `docs/formats/run-folder.md`, `run-log.md`, `track-trk1.md`, `snapshot-snp1.md`, `chain.md`; `docs/assumptions/sim.md`; `docs/studies/step-size-M8.md`; `docs/demos/m8.md`.
- **Decision records** (MADR, numbered at merge): log stays canonical JSONL text (settles SIM-OWN-02 against "binary"); SHA-256 chain and content-addressed objects; Threefry-4x32-20 and the address layout; `VIS-SCHED-V1` (PA-6); the pair table as a pure cache over a four-tick history; kernel hash in `provenance`; layout v5 and the final layout table; formats built once for M9 to M13; module output by out-parameter; which hasher each host uses.

### 9.3 Example of a well-commented hot path (`packages/sim/src/rng/draw.ts`)

```ts
/**
 * Random source for one run. Holds the run seed and the current tick; owns its scratch.
 *
 * Pattern: Flyweight-free value object; one instance per Simulation.
 * THREAD: sim thread only. `out` and `guard` are never shared with walk helpers;
 *   Rust kernels that need words call `sk_threefry4x32_fill` with their own buffers.
 */
export interface RandomSource {
  readonly seedLo: number; readonly seedHi: number;   // UNITS: u32 words of the 64-bit run seed (RUNSEED-V1)
  tick: number;                                        // UNITS: tick index; set by the kernel before the read phase
  readonly out: Uint32Array;                           // 4 words, reused for every draw
  readonly guard: AddressGuard | null;                 // non-null in checked builds and `--verify` runs
}

/**
 * Returns the 32-bit word for one random decision.
 *
 * The word is addressed by what the decision is about, never by how many draws came before it:
 * key = (run seed, purpose, owner), counter = (tick, subject, attempt, address layout 1).
 *
 * @param purpose  Registered id from `PURPOSES` (`domain/src/rng/purposes.ts`); never reused.
 * @param owner    Stable id of the entity that owns the decision (never a slot).
 * @param subject  Stable id of what the decision concerns (the target, a cell id), or 0.
 * @param attempt  Attempt index within (tick, subject); 0 unless the module declares more.
 * @returns        Unsigned word in [0, 2^32).
 * @throws InvariantError `rng.address-reused` (checked builds) if this address was already drawn this tick.
 *
 * DETERMINISM: a pure function of its address. Adding an entity, reordering a loop, or changing the
 *   number of walk helpers cannot shift any other draw, which is what common random numbers need
 *   (SIM-RNG-02, SIM-RNG-03, SIM-RNG-07; R3 C4). There is no stream state to snapshot.
 */
export function drawWord(rs: RandomSource, purpose: number, owner: number, subject: number, attempt: number): number {
  // INVARIANT: every argument is a u32; ids come from the scenario counter and are checked
  //   below 2^32 at compile time, so `| 0` inside the generator never truncates a value.
  if (rs.guard !== null) rs.guard.claim(purpose, owner, subject, attempt);
  // PERF: hand-unrolled, allocation-free; about 27 ns per call [E: twice R3's 13.5 ns for 2x32].
  //   Benchmark id: `rng.threefry4x32.ns` in tools/bench/cases/sim.rng.bench.ts.
  threefry4x32(rs.tick, subject, attempt, ADDRESS_LAYOUT_V1, rs.seedLo, rs.seedHi, purpose, owner, rs.out);
  return rs.out[0]!;
}

/**
 * Checked-build assertion that no address is drawn twice in one tick (SIM-RNG-02 test).
 * Open addressing over 65,536 four-word entries; cleared by `reset()` at the end of every tick.
 */
export class AddressGuard {
  readonly #keys = new Uint32Array(65_536 * 4);       // THREAD: sim thread only
  readonly #used = new Uint8Array(65_536);
  #count = 0;
  claim(p: number, o: number, s: number, a: number): void {
    // DETERMINISM: the probe sequence affects only this check, never a result; the digest with the
    //   guard on must equal the digest with it off (SIM-VV-03), and a test asserts exactly that.
    let i = (Math.imul(p ^ Math.imul(o, 0x9e3779b1) ^ Math.imul(s, 0x85ebca6b) ^ a, 0xc2b2ae35) >>> 16) & 0xffff;
    while (this.#used[i] === 1) {
      const k = i * 4;
      if (this.#keys[k] === p && this.#keys[k + 1] === o && this.#keys[k + 2] === s && this.#keys[k + 3] === a)
        throw new InvariantError('rng.address-reused', { purpose: p, owner: o, subject: s, attempt: a });
      i = (i + 1) & 0xffff;
    }
    // INVARIANT: fewer than 49,152 draws per tick (75 % load); F-1000-dense peaks near 30,000 [E].
    if (++this.#count > 49_152) throw new InvariantError('rng.guard-full');
    this.#used[i] = 1; this.#keys.set([p, o, s, a], i * 4);   // checked builds only: the literal is allowed here
  }
  reset(): void { this.#used.fill(0); this.#count = 0; }
}
```

The Rust side follows the same rules; its export headers carry the contract:

```rust
/// Walks due pairs `[from, to)` of the current tick and writes each result into the pair's own slot.
///
/// UNITS: positions mm; heights cm; `vis_ms` ms. Pairs are 24-byte records (layout v5, `PairRec`).
/// THREAD: any attached worker; each call owns a disjoint range, and slots are fixed by pair index,
///   so the number of helpers cannot change a byte (performance file section 5).
/// ASSUMPTION(VIS-SUBTICK-V1), ASSUMPTION(TER-SAMPLE-V1), ASSUMPTION(TER-CURV-V1).
/// # Safety
/// `params` must point to a `VisParams` block that passed `sk_vis_prepare` in this tick.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn sk_vis_walk(ctx: u32, params: u32, from: u32, to: u32) -> u32 { /* … */ }
```

---

## 10. Test plan

**Test allowance** (`test-strategy.md` section 7): up to 120 new tests across all layers and no end-to-end journeys (the one Playwright test of 10.5 exceeds this: it needs reserve released by the owner, or redundant tests removed first). `test-strategy.md` is binding and overrides this heading where they differ (shared decision 8): one guard tag per test; kernel tests on the Wasm set only, with one parity test per kernel over the property generators; 100 runs per property on pull requests and 10,000 nightly; the full digest matrix on pull requests that touch engine paths and on `main`, two runtimes on other pull requests; journeys by mouse on every pull request, by touch on a pull request only when they use a gesture, and every journey by touch on `main` and the milestone pull request.

Fixtures: F-platoon, F-company, F-1000-typical, F-1000-dense (M3), plus analytic scenes built from M2's flat, ridge and wall terrains and fast-check generators of small scenarios (at most 50 entities, 200 ticks).

### 10.1 Unit tests with expected values

| Case | Expected |
|---|---|
| Threefry KATs (TypeScript, Wasm, native Rust) | The three vectors of section 4.5, after re-reading the Random123 file |
| Unrolled against loop generator, 10^6 random inputs | Identical |
| Command delay 2,500 ms, tick 1,000 ms, issued 10 | Effective tick 13; delay 0 gives issued + 1 |
| Wheel: same items, 20 insertion orders | Identical `wheel` section bytes |
| Flat 1,000 m at Tobler flat pace | Arrival in [714.8, 714.9] s at 1,000, 500 and 250 ms ticks |
| Wall: eye 1.7 m, wall 1.0 m at 100 m, target 1.8 m at 200 m, flat | `reqAB` 30 cm (± 1 for curvature), `exposedPermille` 833, visible |
| 15 m/s across a 5 m gap, 1 m cells | `visMs` 333 ± 1 at all three tick lengths (SIM-KRN-07) |
| Corner crossing, mirrored | Mirrored crossing lists |
| Binding: wrong dimension, missing row, out-of-range | `bind.wrong-dimension`, `bind.missing-row`, `bind.out-of-range`, naming table and row |
| Rate 60/min, 1,000 ms visible | `p = 1 − e^−1`, `thresh` = 2,714,937,127 [A: floor(0.6321205588 × 2^32)], identical on every runtime |
| Track codec: delta 32,767 and 32,768 mm; heading 65,535 → 1 | Second uses an escape; heading delta 2 |
| Canonical round trip | `canon(parse(canon(x))) === canon(x)` |
| Chain: flip one byte in segment k | Chain values differ from k on, none before |
| Formats folded from M9, M12, M13 (one case each): `MOVE-JOIN-V1` g = (0, 0), v0 = (3,000, 4,000) mm; `RUNID-V1` random form; `GZM-V1` round trip of 0, 1 and 70,000-byte parts; binding override out of range; `resetForReplication` then run equals a fresh run | Prepend, join 5,000 mm; 32 hex, first 16 equal the manifest digest's; concatenated inflate equals the object and `memberBytes` sums to the file size; `bind.override-out-of-range`; identical digest |

### 10.2 Property, metamorphic and model-based tests (fast-check, fixed seed in pull requests, fresh nightly)

Slot and insertion permutation gives an identical digest (SIM-KRN-10); relabelled ids agree statistically (nightly); an isolated far entity leaves every other entity's records unchanged (SIM-RNG-03); a no-op command changes only its own lines; snapshot, restore and continue equals the whole run at random ticks; snapshot bytes are identical whether reached directly or by restore; caches off equals caches on; checks on equals checks off; 1, 2 and 3 walk helpers and chunk sizes 256, 1,024, 4,096 give identical digests; translating terrain and entities by whole tiles translates every result; the visible set never shrinks when an observer is raised; movement per tick never exceeds the type's maximum; every derived record names its cause; no entity enters an impassable cell. Perception (accuracy file section 6): blind change (mutate an entity side A never detects; A's records, stream and picture byte-identical, SIM-PER-04 generator), divergent truth, rebuild picture from `per/*` records and the side stream equals every snapshot, and a lint fixture proving the import ban. Model-based: command, step, snapshot, restore against a small reference model (SIM-VV-07).

### 10.3 Parity and differential

Kernel sets (`test-strategy.md` C4): apart from the parity tests below and the digest matrix of 10.4, kernel tests run on the Wasm set only; the TypeScript set is covered by one parity test per kernel over the property generators and by the start-up self-test.

`vis-ts` against Wasm on 1,000 generated cases per pull request (pair tables, matrix, counters byte-equal); nightly fuzz (IMP-02). The fast engine against `testing/reference-sim.ts` on fixtures up to 50 entities with `VIS-SCHED-EVERY`: identical logs (SIM-VV-05). `VIS-SCHED-V1` against the every-pair reference on F-platoon and F-1000-typical: mismatched pair-ticks and first-visibility delay reported, not gated (PA-6). Contract kit subset on the placeholder module plus four broken modules (hidden counter, undeclared input read, undeclared purpose, call-order dependence), each rejected.

### 10.4 Golden and digest matrix

One digest per fixture and model version: F-platoon 9,000 ticks at 1,000 ms and 900 ticks at 500 and 250 ms; F-company 900; F-1000-typical 600; F-1000-dense 120. Matrix: {Node 24, Node 26, Electron renderer worker, Electron utility process} × {Windows, Linux} × {`--kernels=ts`, `wasm`}, plus Node 24 `--jitless` (SIM-VV-06). Pull requests that touch engine paths, and every push to `main`, run the full matrix as a required check; other pull requests run F-platoon 900 ticks on two runtimes, Node 24 and the Electron utility process (`test-strategy.md` section 5, C6). The full matrix also runs nightly and at the milestone exit. Each golden stores the run digest, segment digests and the `ticks.h32` file.

### 10.5 Catalogue, benchmarks, milestone rule

`0006_runs` applies on the M6 fixture database; delete and rebuild from run folders gives the same rows (DB-42); a stale summary is reported, not trusted. Benchmarks and gates of section 5.1. F-company loads, renders (M3 path) and simulates 900 ticks with a stable digest (rules for every milestone). End-to-end: none for the engine; one Playwright test presses "Engine check" by mouse and by touch and reads "equal".

---

## 11. Security and offline

M8 adds no network use and no renderer surface beyond one IPC channel (`diagnostics:engineCheck`, empty request, Zod both sides, sender check, STD-SEC-06). New inputs are files read by the CLI and the utility process: run specs, command scripts and run folders. Each is parsed with Zod; paths are resolved by main or the CLI, never by `sim`; object names are validated as 64 hex digits before any file access, so a crafted `chain.jsonl` cannot point outside `objects/` (test). Gzip input is size-capped on decompression (1 GiB per object) against decompression bombs. No third-party crate or npm package is added; the Rust additions are our own code under the existing `cargo-deny` and licence checks. The offline zero-request test and licence report run unchanged.

---

## 12. Work breakdown

| # | Task | Depends on |
|---|---|---|
| 1 | Layout v5: tags, appended columns, `sim.types`, vis regions, `simBase`-relative offsets; generator, both languages; attach refusal test | M7 |
| 2 | Formats in `domain`: spec (with the weather version, binding overrides, `batchRef`), manifest (with the resolved weather, `lineage`), command script v1, `RUNID-V1`, log types and encoder, chain, `TRK1`, `SNP1` with its section registry, summary (with key-event, lineage and index fields), `GZM-V1` codec and writer, scenario object, object store; dump tool; frozen fixtures | 1 |
| 3 | Threefry in TypeScript and Rust, KATs re-read from Random123, purposes, run seed, address guard, `rng:kat` | 1 |
| 4 | Kernel: `schedule.sim.ts` (with rows 4 and 5a and the `COND-*` names from the start; until tasks 18 and 19 they pass one constant period on, so the golden of task 7 does not change), command accept and delays, effects wheel, record arena, `record.emit`, snapshots and restore | 2, 3 |
| 5 | Model API, registry and `models:hash`, binding, contract kit subset, placeholder module and tables | 3 |
| 6 | Movement: path compile, pace walk, cell walk, member intents, `MOVE-JOIN-V1`, closed-form tests; `prepareRunTerrain`, which takes the distinct ground states of the run | 4 |
| 7 | Runner core, CLI `sim:run`, `sim:verify`, `sim:diff`, sink with back-pressure; tick observers, `buildResetImage`, `resetForReplication`; F-platoon golden without visibility | 4, 6 |
| **Stop A** | **Owner review (PA-10): formats final, deterministic headless runs, movement, delays, digest on Node 24 and 26** | 1 to 7 |
| 8 | Visibility in TypeScript (`vis-ts`) and the every-pair reference; equality under `VIS-SCHED-EVERY` | 7 |
| 9 | Visibility in Rust (`sk_vis_*`), parity suite, nightly fuzz entry | 8 |
| 10 | Walk helpers, purity rebuild (`sk_vis_rebuild`), caches-off test | 9 |
| 11 | Detection opportunity, rate conversion, draws, `det/draw` | 5, 8, 19 |
| 12 | Perception bridge, side pictures, ageing, side streams, lint rule, the four perception tests | 11 |
| 18 | Weather in the run (`weather-and-conditions.md` section 4.3): `cond.update`, `cond/changed`, one set of cost tiles and masks for each ground state, movement by period, the stop on ground that turns no-go, restore after a change | 6, 7 |
| 19 | Sight limit and fog areas (`weather-and-conditions.md` sections 4.1 to 4.3): contrast, visibility along the line, `cond.sight`, the table `sensor-weather`; cost measured on both F-1000 fixtures | 8, 18 |
| 13 | `0006_runs` and the run indexer | 2 |
| 14 | Electron worker `run-headless`, utility process runner, Engine check, `sim:digest-matrix` | 7, 12 |
| 15 | Benchmarks, counters, GC gate; tuning; dense measurement with helpers | 10, 12 |
| 16 | Step-size study and report; schedule fidelity report | 12 |
| 17 | Docs, decision records, demo script | all |
| **Stop B** | **Owner review: visibility schedule and its measured loss, perception tests, digest matrix, gates or stated shortfall** | 8 to 17 |

---

## 13. Risks, open questions and fallbacks

### 13.1 Risks

| # | Risk | Likelihood, impact | Fallback |
|---|---|---|---|
| R1 | Dense tick misses 100 ms even with helpers (performance file risk 1) | Medium, high | In order: range-dependent level for rays over 1 km (as M2 `TER-BANDS-V1`); `VIS-SCHED-V2` with period 8 beyond 1 km; stationary-observer raster (IMP-25, M10); otherwise state the measured shortfall at exit as the build plan allows, as an owner decision; the gate is not relaxed by this plan |
| R2 | Batch-mode platoon tick above 0.20 ms on 4 cores | Medium, medium | Measured at M8 on the reference machine (Ryzen 7 3700U, 4 physical cores), gated at M13; same levers as R1, plus fewer sub-tick samples by a higher `subtickMinCells` (a new assumption version); a miss after the levers goes to the owner as a decision, never a silent relaxation |
| R3 | `fd/exp` or V8 differences across Node 24, 26 and Chromium 156 | Low, high | `fd/exp` uses exact operations only; the matrix finds it; fallback: integer exponential table for `ENG-RATE-V1` |
| R4 | Log volume in dense first ticks (tens of thousands of `det/draw` lines) | Medium, low | Gzip; if a run exceeds 1 GB, a compact draw record type (`det/draws` with arrays per observer) as `v` 2 |
| R5 | Pinned window too large for the budget | Low, medium | `VIS-LEVEL-V1` picks a coarser level and the manifest says so |
| R6 | Rust twin drifts from TypeScript | Medium, medium | Parity on every pull request, nightly fuzz, IMP-04 capture |
| R7 | M7 contracts differ from the assumptions in 13.2 | Medium, low | Changes are confined to `schedule.sim.ts`, `movement/guide.ts` and the layout input |

### 13.2 Assumptions about M7 (headings 4 to 14 not read)

`SystemSpec` has `{ id, phase, order, everyTicks, offset, reads, writes }` with phases read, intent, resolve, commit and an `effect` flag can be added; `createKernel` runs a table and exposes `step`, `restore` and counters; the plan compiler exposes per-unit path tables, bindings and slot offsets that `move.intent` reads; `chordIsClear` and the passability mask are reusable for simulated movement; M7's columns can carry the tags of section 3.8; the ABI version after M7 is 3, so M8's is 4; `OPS` words 48 to 63 are free.

### 13.3 Not verified

Threefry-4x32 KATs against the Random123 file; R4's walk timings on Electron 45 and the owner's machine; the dense range mix of section 5.2; snapshot and rebuild timings; whether Electron's utility process exposes `node:crypto` hashing at Node speed (expected, as it is Node).

### 13.4 Open questions for the owner

1. May the dense 100 ms gate use two walk helpers (three threads), as section 5.1 proposes? On the reference machine that is three of its four physical cores (SMT threads are not counted).
2. Accept `VIS-SCHED-V1`'s bands and periods as the default named assumption?
3. Accept `PERC-REFRESH-V1` (a held track stays fresh in sight) as an engine placeholder until a module slot replaces it at M10?
4. Where should weather visibility come from? Answered on 24 December 2026 (card): the scenario's weather versions, from M3; the run spec names one (shared decisions 2.18).
5. Is about 50 MB stored per 1,000-entity, 2.5-hour run acceptable, or should `log-only` be the default for long runs?

---

## 14. Exit checklist

- [ ] `pnpm check` green on Windows and Linux, including lint fixtures for the perception boundary and unordered iteration.
- [ ] Threefry KATs pass in TypeScript, Wasm and native Rust on every matrix runtime.
- [ ] Full digest matrix green for every golden fixture, both kernel sets, plus `--jitless`.
- [ ] `sim:verify` reproduces every golden run from manifest and inputs.
- [ ] Parity suite and every-pair equality under `VIS-SCHED-EVERY` green; schedule fidelity report filed.
- [ ] All property and metamorphic tests of 10.2 green, including the four perception tests and caches-off.
- [ ] Gates of 5.1 met on the reference machine, or the shortfall written in the exit report with the fallback chosen; counter and GC gates green in CI.
- [ ] A run over three weather periods with a fog area is in the digest matrix, and a held track goes stale when fog closes in.
- [ ] Step-size study report committed with engine, module and assumption hashes.
- [ ] `0006_runs` migration and rebuild tests green; F-company simulates.
- [ ] Docs, READMEs, AGENTS updates and decision records merged; both review stops held.

**Demo script (`docs/demos/m8.md`).** (1) `pnpm tools sim:run --scenario fixtures/scenarios/F-platoon.scn --pack fixtures/packs/sample --coa coa.1 --seed 00000000000000a1 --ticks 9000 --out /tmp/a` and note the digest and wall time. (2) Repeat into `/tmp/b`; `pnpm tools sim:diff /tmp/a/runs/<id> /tmp/b/runs/<id>` reports no difference. (3) Repeat with `--kernels ts`; same digest. (4) Open the app, About and diagnostics, press "Engine check": worker, utility and CLI digests are equal. (5) `pnpm tools sim:dump /tmp/a/runs/<id> --log 100..101` and `--track side:1 --ticks 100..101` to show a detection, the new side-local track and its stream row. (6) Read `docs/studies/step-size-M8.md` and the benchmark table.
