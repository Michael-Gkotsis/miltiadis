# M13 Batch runs and analytics: technical plan

Written 10 December 2026. This plan follows `00-shared-decisions.md` (binding) and the approved build plan (`build-plan/01-milestones.md`, section M13; `02-simulation-accuracy.md` sections 7, 8 and 12; `03-performance.md` sections 1, 2.4 and 3). It describes software only. The statistics are generic output analysis over whatever integer measures runs record (counts, durations, distances, flags). The plan defines no outcome model, and every result is a spread of model runs under a stated assumption set, never a prediction.

Evidence labels: **[F]** sourced fact, **[P]** probe result quoted from R2 to R5 (4-core cloud VM, Node 22, not the target machine), **[A]** arithmetic shown here, **[E]** estimate to be confirmed by benchmark, **[U]** unverified. Rule and pattern ids (`STD-…`, `PERF-…`, `SIM-…`, `WASM-…`, `GPU-…`, `IMP-…`, `DB-…`) point into `research/R1` to `R5`.

**What this plan assumes.** The M0 to M8 plans are complete and their names, paths, formats and signatures are reused. M9 to M12 and M14 are being written at the same time; everything M13 assumes from them is marked "(assumed, M10)" and so on at first use and collected in section 13.2. Abbreviations: CRN (common random numbers), OAT (one-at-a-time design), LHS (Latin hypercube sampling), EE (elementary effect, Morris method), CLI (command-line interface), ABI (binary interface of the Wasm module), KAT (known-answer test), JSONL (JSON Lines), ADR (architecture decision record), FSD (Feature-Sliced Design), GC (garbage collection), ETA (estimated time to completion).

---

## 1. Outcome and scope

### 1.1 Goal

Run many seeds of a scenario unattended, in the app and from the command line, and show the spread of the measures the runs record, each figure with its run count, its interval and its assumption hash. At the end of M13, `pnpm tools batch:run --spec <file>` and the Analyse page run the same batch through the same runner core and produce the same SHA-256 batch digest; results are identical for 1, 2 and N workers; sensitivity designs rank which placeholder values move the measures most; and any run of a batch can be regenerated from its seed and opened for review (M12).

### 1.2 In scope

| # | Item | Build-plan source | Section |
|---|---|---|---|
| 1 | Batch specification: designs (single, paired with CRN, nested P × S, OAT, Morris, LHS), replications, seeds, measures, stop rule on index-ordered prefixes at fixed checkpoints | WP 1; accuracy 7 | 3.2, 4.2, 4.3 |
| 2 | Measures as data: a closed set of generic integer collectors over log records and committed state | WP 3 (needed by it) | 3.3, 4.4 |
| 3 | Runner shared by the CLI and an Electron utility process: warm workers reset by state image over shared read-only terrain, worker count, scheduling by one atomic counter, cancellation, resume | WP 2; PERF-BAT-01 to -08 | 2.2, 4.1, 4.5 |
| 4 | Results: fixed-layout integer results file (truth), integer aggregates, histograms and heatmap grids as files; migration `0008_batch` with aggregates and histograms indexed | Data line; shared 3.6 | 3.4 to 3.8 |
| 5 | Statistics as software: exact integer moments, Wilson intervals, t intervals, order-statistic percentile intervals, seeded bootstrap, convergence and split-half, paired differences with the variance ratio, the two kinds of spread | WP 3; SIM-MC-01 to -08 | 4.6 to 4.8 |
| 6 | Sensitivity designs with run costs: OAT (tornado), Morris with a dummy factor, LHS with rank correlation | WP 4; accuracy 8 | 4.3, 4.9, 5.2 |
| 7 | Batch digest equal in the app (utility process) and in Node; identity for 1, 2 and N workers | Tests; exit | 4.10, 10.4 |
| 8 | Analyse pages and charts: Monte Carlo batch, Run statistics, Compare courses of action, sensitivity panel on Capability data tables, result matrix on Courses of action; English and Greek; accessible | WP 5; screens | 8 |
| 9 | Every chart carries run count, interval, assumption hash and its kind of spread | Verification | 4.11, 8.4 |
| 10 | Gate: platoon fixture 500 runs in 5 minutes; scaling of at least 0.8 per added worker; per-tick budget arithmetic | Gate; shared 3.5 | 5 |
| 11 | Heatmaps drawn under the GPU policy | Brief; GPU-05 | 4.12 |
| 12 | Open the median (or any) run: regenerate in full, verify against the batch, hand to M12 | E2E test | 4.13 |

### 1.3 Out of scope

Outcome models and real values (the owner's; M10 slots); any claim of prediction, any ranking or "winner" (accuracy 7, "many comparisons"); Sobol indices (cost in SIM-MC-07: 34 hours after screening; the `0008` CHECK keeps the name reserved); ranking-and-selection procedures (SIM-MC-06); networked or multi-machine batches; Arrow or Parquet export (DB-49, IMP-27); batches with a red cell or with manual rulings (they need a person; refused at setup); WebGPU compute for any batch result (GPU-02).

### 1.4 Changes against the build plan, and why

Nothing in the build plan's M13 section is dropped.

| # | Change | Why | Source |
|---|---|---|---|
| 1 | Gate restated: 500 runs in 5 minutes on 3 workers (4 cores) or 5 workers (6 cores), not 6; per-tick budget 0.20 or 0.33 ms; the CLI may use every physical core | 4 to 6 cores with one kept for the interface | Shared 3.5; R2 C2; PERF-BAT-02; M0 5.2 |
| 2 | "Summaries only are kept" becomes: per-run integer records in a columnar results file (truth, digested), integer aggregates and histograms as files and in SQLite, heatmap grids as files; logs are hashed, never stored | One statistics implementation; no per-run rows in the database | Shared 3.6; DB-48; IMP-24; SIM-MC-01 |
| 3 | Percentile intervals use order statistics (exact, distribution-free); the seeded bootstrap is kept for statistics with no closed form (paired medians, rank correlations, Morris indices) | Cheaper and exact; bootstrap where needed | SIM-MC-04 |
| 4 | The stop rule applies to single and paired designs only, evaluated on index-ordered replication prefixes at fixed checkpoints; sensitivity and nested designs run a fixed S | Identity across worker counts; designs need balanced points | SIM-MC-03, -05; R3 C8 |
| 5 | The approved batch screen's "each run draws placeholder values from uniform ranges" is replaced by the nested P × S design; chance and parameter doubt are reported separately | Mixing them over-reads the spread | Accuracy 7; SIM-MC-08 |
| 6 | Morris gains a dummy factor whose effect estimates the chance floor; LHS is centred and integer | Shows which effects stand above noise; exact parameter values | SIM-MC-07 (extended) |
| 7 | "Optional GPU heatmap display": heatmaps are integer grids from the CPU, coloured by a WebGL2 shader that is always on; WebGPU is not used at M13 | GPU-05 says heatmaps do not need WebGPU; GPU-02 forbids GPU batch statistics | GPU-02, GPU-05, GPU-12 |
| 8 | Migration `0008_batch` (none in the build plan) | Shared 3.9 item 3 | R5 section 11 |
| 9 | Measures are defined as data (`MeasureDefV1`) over record types and state columns, not code per scenario | Generic analysis; M10 and M11 record types usable without code | This plan |
| 10 | Run statistics for one run come from a verified re-simulation with the same collectors | One implementation; the run's digest is re-checked for free | This plan |
| 11 | Uses what M8 now builds for M13 (reconcile pass, 10 December 2026; M8 3.2, 7.1): `resetForReplication`, tick observers, a relocatable sim base, and the run spec's `bindingOverrides` and `batchRef` (fields of M8's spec v1, carried in M10's v2; M13 adds no run spec version) | Warm reset (PERF-BAT-03), measures, N workers in one memory, sensitivity points | M8 handed "warm reset by snapshot image" |
| 12 | The utility-process entry may import one Node-only sub-path, `@miltiadis/tools/batch-host`, so the CLI and the app run literally the same host module | "Same module as the command-line runner" | `03-performance.md` section 3; ADR |
| 13 | Added budgets: reset, reduction, open-analysis, bootstrap, chart draw; a pre-start cost estimate shown to the user | PA-1 | Section 5 |

Effect on size: the build plan says L. Items 6, 9 and 10 add about 10 % [E]; no Rust kernel is added (statistics stay TypeScript, R4 section 2).

### 1.5 What M13 receives and hands on

| From | Used for |
|---|---|
| M0 | `HardwareProfile` (`physicalCores`, `workers.knee`, `memory`), `budgets.json`, bench harness, `defineChannel` and `registerChannel`, utility-process spike S-04, `Hasher` |
| M2 | Shared `WebAssembly.Memory` (layout v2 at M2; v6 by M13, final table in M8 3.8), worker blocks, tile pool, `TerrainPool` on `worker_threads`, `DisplayLayerPort`, `detmath` |
| M3 | Capability tables (`CapRow`, `valueScaled`, `rangeLo`, `rangeHi`, units and scales), assumption hash, canonical writers, `noFormulaLead`, fixtures F-platoon and F-company |
| M4, M6 | Course-of-action ids, graphics (objective areas as polygons), print-to-PDF pipeline with banner |
| M5 | `CompiledMobility` and its hash, cost tiles |
| M8 | `compileRun`, `createSimulation`, `runToEnd`, `RunSpecV1`, `RunManifestV1`, `record: 'log-only'`, digest-only sink, `RUNSEED-V1`, `threefry4x32`, `PURPOSES`, record arena and `log-types.ts` descriptors, `prepareRunTerrain`, `0006_runs`, run indexer, `sim:run` |
| M9 (assumed) | Runs stored beside the scenario; the `run` row with `origin = 'batch'` |
| M10 (assumed) | Module registry and statuses; resolver choice per slot (stochastic or manual); stock and state record types and `state` columns; assumptions panel widget |
| M11 (assumed) | Scenario v5 `opforMode`; scripted enemy courses of action with rules; `rule/fired` records |
| M12 (assumed) | Opening one run for review by run id |

| To | Part |
|---|---|
| M14 | `@miltiadis/sim/stats`; `batch:scaling` and the batch budgets for certification on the owner's hardware; the batch report export; measure library; Greek strings of the Analyse pages for the translation check |
| Owner | Ranked sensitivity results to choose which placeholder values to source first (accuracy 8 and 10) |

---

## 2. Architecture

### 2.1 Packages, crates and slices

| Unit | Role in M13 | New or changed |
|---|---|---|
| `domain` | `BatchSpecV1`, `BatchManifestV1`, `BatchSummaryV1`, `MeasureDefV1`; results file `BRS1`, heatmap file `HMG1`, aggregates document; record layout and its hash; design-point canonical form | Changed |
| `sim` | `batch/` (coordinator, worker loop, reset, stop rule, reduction, heatmap blocks), `measures/` (collectors), `design/` (OAT, Morris, LHS, nested generators), `stats/` (exact moments, intervals, bootstrap, paired, decomposition, sensitivity indices); `Simulation` extensions | Changed (most of M13) |
| `terrain` | `prepareBatchTerrain` (one pinned window for all points; mobility variants keyed by `CompiledMobility.tileHash`) | Changed (one module) |
| `crates/*` | No change. `sk_threefry4x32_fill` is not needed: bootstrap draws stay TypeScript (section 4.7) | Unchanged |
| `tools` | `batch:*` and `stats:*` commands; `src/batch/host/` (Node adapters: `worker_threads`, files, journal) exported as `@miltiadis/tools/batch-host` | Changed |
| `app` | Main: batch service, IPC, `app://bundle/~batch/` route, batch indexer, `0008_batch`; utility process `batch-runner.ts`; renderer stats worker; FSD slices below | Changed |

FSD slices (renderer, STD-FSD; planned destinations, code may start in the page, R1 finding 7):

| Layer | Slice | Content |
|---|---|---|
| pages | `analyse` | Routes `analyse/batches`, `analyse/batch/:batchId`, `analyse/run/:runId`, `analyse/compare`, `analyse/sensitivity/:batchId` |
| widgets | `batch-setup` | Design picker, pairings, parameter list, measures, stop rule, cost estimate, assumptions panel (M10) |
| widgets | `batch-results` | Outcome shares, distributions, percentiles table, convergence, heatmap legend |
| widgets | `sensitivity-panel` | Tornado, Morris plane, LHS scatter; also embedded on Capability data tables |
| widgets | `coa-result-matrix` | Pairing matrix on Courses of action |
| widgets | `run-statistics` | One-run measures and detail tables |
| features | `run-batch` | Start, cancel, resume, progress |
| features | `compare-courses-of-action` | Paired differences, box plots, the planner's own weighted criteria |
| features | `open-batch-run` | Regenerate a run and open it in Review (M12) |
| features | `export-batch-report` | PDF report through the M6 print pipeline; CSV of results |
| entities | `batch` | Batch list store, open batch handle, figures cache |
| shared | `charts` | Canvas chart kit drawing from typed arrays; `BatchFigure` rendering; table alternative |
| shared | `heatmap-layer` | `u32-count` kind for the M2 `DisplayLayerPort` |

### 2.2 Processes and threads

| Host | Thread | Work |
|---|---|---|
| CLI `pnpm tools batch:run` | Main (coordinator) | Parse spec, compile points, prepare terrain, spawn workers, journal, reduce, write files |
| CLI | Run workers, `worker_threads`, W = physical cores by default (`--workers`) | Claim runs, reset, simulate in `log-only` with a digest-only sink, collect measures, write result slots |
| Electron main | Main and database thread | Batch service (spawns and supervises the utility process), IPC, indexer |
| Electron utility process `batch-runner` | Main (coordinator), same module as the CLI | As the CLI coordinator |
| Utility process | Run workers, W = physical cores − 1 (M0 rule: 3 on 4 cores, 5 on 6) | As the CLI workers |
| Renderer | Stats worker (one, on demand) | Reads results and aggregates through `app://`, computes figures, prepares chart arrays |

The renderer's terrain pool is lowered to one worker while a batch runs (`setConcurrency(1)`, M2); the sim worker is idle unless the user starts an interactive run, in which case the batch stops claiming on its highest-numbered worker (a pause word, section 4.5) so threads never exceed cores minus one (shared 3.5). Pausing a worker changes no result (fixed slots).

**One memory for the batch.** The utility process (and the CLI) creates one shared `WebAssembly.Memory` holding the M2 fixed part, one 32 MiB sim reservation per run worker, a tile pool sized to the pinned window, and a small work heap (section 5.3). Terrain is pinned once and read-only afterwards (PERF-BAT-04), so kernels need no synchronisation. M8 defines sim offsets relative to the reservation (M8 section 3.8); M13 makes the base a field of the worker context block (`simBase`), set once per worker (change 11). A compiled `WebAssembly.Module` is posted to each worker and instantiated there (WASM-13).

### 2.3 Ports (STD-PAT-06, STD-PAT-15)

| Port | Purpose | CLI and utility adapter | Test adapter |
|---|---|---|---|
| `BatchThreads` | Start W workers on one memory, post the job, join | `worker_threads` (`@miltiadis/tools/batch-host`) | Inline (all runs on the calling thread) |
| `BatchSink` | Write `batch.json`, results, aggregates, layers, summary, meta; atomic rename | Node `fs` | In-memory |
| `ProgressJournal` | Append completed run records; read back on resume | `progress.bin` file, fsync every 2 s | In-memory |
| `RunSink` (M8) | Per run: digest only | `DigestOnlySink` | Same |
| `HasherFactory` (M0) | SHA-256 | `sha256-node` | `sha256-ts` |
| `PinnedTerrain` (M8) | Read-only window for every run | `prepareBatchTerrain` | Analytic terrains |
| `ProgressPort` | Non-digested progress to the host (counts, wall times) | `MessagePort` to main; stdout lines in the CLI | Array |
| `ResultsSource` (renderer) | Ranged reads of batch files | `fetch('app://bundle/~batch/<id>/…')` | Bytes in memory |

Wall time enters only `ProgressPort`, `meta.json` and the journal's non-digested fields (SIM-KRN-11).

### 2.4 Module map

```
packages/domain/src/batch/
  batch-spec.ts            BatchSpecV1 (input), Zod
  batch-manifest.ts        BatchManifestV1: inputs (digested) + provenance (not)
  batch-summary.ts         BatchSummaryV1, BatchMetaV1
  design-point.ts          DesignPointV1, canonical point list, point assumption hash
  measure-def.ts           MeasureDefV1, selectors, MEAS-* assumption ids
  record-layout.ts         layout from measures; layoutHash
  results-codec.ts         BRS1 encode/decode (columnar)
  heatmap-codec.ts         HMG1 encode/decode
  aggregates.ts            AggregatesV1 (canonical, integers as decimal strings above 2^53)
packages/domain/src/rng/purposes.ts       + ids 64..71 reserved for M13 (section 4.2)
packages/sim/src/
  batch/coordinator.ts     job board, checkpoints, stop decision, reduction, digest
  batch/worker-loop.ts     claim, reset, run, collect, write slot (section 9.3)
  batch/control-block.ts   generated offsets of the batch control region
  batch/reset-image.ts     per-point images over M8's buildResetImage and resetForReplication
  batch/stop-rule.ts       pure function of a prefix
  batch/reduce.ts          aggregates, histograms, heatmap block sums
  batch/batch-digest.ts
  batch/log-only-digest.ts recompute a log-only run digest from a full run's chain
  measures/collector.ts    TickObserver; MeasureSet compiled from MeasureDefV1[]
  measures/kinds/*.ts      one file per measure kind (section 4.4)
  measures/polygon.ts      integer point-in-polygon
  design/{single,paired,nested,oat,morris,lhs}.ts
  design/param-grid.ts     integer levels within ranges
  design/design-rng.ts     designWord(batchSeed, purpose, …)
  stats/moments.ts         exact n, sum, sum of squares; mean and variance
  stats/wilson.ts, stats/t-interval.ts, stats/t-table.gen.ts
  stats/order-stat.ts      percentile intervals by binomial ranks
  stats/bootstrap.ts       seeded percentile bootstrap
  stats/paired.ts          differences, variance ratio, Bonferroni
  stats/spread.ts          within and between parameter-set variance
  stats/convergence.ts     prefix estimates, split half
  stats/sensitivity.ts     tornado rows, Morris mu* and sigma, Spearman
  stats/hist-bins.ts       integer histogram bins
  stats/figure.ts          BatchFigure value object
packages/terrain/src/run/prepare-batch-terrain.ts
packages/tools/src/batch/host/{threads,sink,journal,worker-entry}.ts   -> @miltiadis/tools/batch-host
packages/tools/src/cli/batch-run.ts, batch-resume.ts, batch-verify.ts, batch-report.ts,
                    batch-dump.ts, batch-open-run.ts, batch-design.ts, batch-scaling.ts, stats-coverage.ts
packages/app/src/main/batch/batch-service.ts          utility-process supervisor, queue of one batch
packages/app/src/main/utility/batch-runner.ts          imports @miltiadis/tools/batch-host
packages/app/src/main/protocol/batch-route.ts          app://bundle/~batch/<id>/<file>
packages/app/src/main/storage/indexers/batch-indexer.ts
packages/app/src/main/storage/migrations/0008_batch.sql
packages/app/src/ipc-contract/batch.ts
packages/app/src/workers/stats.worker.ts
packages/app/src/renderer/{pages/analyse, widgets/*, features/*, entities/batch, shared/charts, shared/heatmap-layer}
```

### 2.5 Data flow

**Setup.** The user (or a spec file) chooses a design. `compileBatch` resolves the scenario and pack, expands the design into an explicit list of design points (pairing plus binding overrides), compiles each point with M8's `compileRun` over a shared base (overrides patch the binding list; section 4.1), builds the record layout from the measures, and writes `batch.json`. The manifest digest names the batch: `batchId` = first 32 hex digits.

**Prepare.** `prepareBatchTerrain` pins the operating window once and derives cost and concealment tiles for each distinct `CompiledMobility` hash in use (section 4.1). For each point a `ResetImage` is built once: the tick-0 state, `sim.types` rows and compiled tables.

**Run.** Workers claim run indices from one atomic counter (PERF-BAT-05). Run index → (point, replication) by the design's order (section 4.2). A worker resets its sim reservation from the point's image, sets the run seed `RUNSEED-V1(batchSeed, replication)`, and runs to the end in `log-only` with a digest-only sink and the measure collectors attached. It writes the run record (measures, censoring bits, status, run digest) into slot `runIndex` of the shared results buffer, adds heatmap counts into its block grid, and appends the record to the journal through the coordinator.

**Checkpoint.** When all runs of the replication prefix up to a checkpoint are complete, the coordinator evaluates the stop rule on that prefix only (section 4.3). On stop it sets `STOP_AT`; runs at or beyond it are discarded, even if finished.

**Finish.** The coordinator reduces the kept prefix in index order: aggregates, histograms, heatmap sums. It writes `results.bin`, `aggregates.json`, `layers/*.hmg`, computes the batch digest (section 4.10), writes `summary.json` and `meta.json`, deletes `progress.bin`, and (in the app) main asks the database thread to index the folder in one transaction (R5: about 1 ms for 66 rows [P]).

**Analyse.** The renderer opens the batch through the catalogue, the stats worker reads `results.bin` and `aggregates.json` by `app://`, computes figures (intervals, bootstraps) with `@miltiadis/sim/stats`, and sends chart arrays as transferred buffers (PERF-MEM-06). React never holds a per-run object.

---

## 3. Data design

All text files are canonical (M3 section 3.1: UTF-8, LF, final newline, integers only, keys in UTF-16 code-unit order); all binary files are little-endian with magic, version and a dump command (STD-SCHEMA-03). No digested byte holds a wall time, a path, a host name, a worker count or a locale-formatted number (SIM-LOG-10).

### 3.1 Batch folder

```
<out>/
  batches/<batchId>/
    batch.json            BatchManifestV1 (section 3.6); inputs digested
    results.bin           BRS1 columnar run records (section 3.4); truth; digested
    aggregates.json       AggregatesV1 (section 3.6); digested
    layers/<key>.<point>.hmg   HMG1 heatmap grids (section 3.5); digested
    summary.json          BatchSummaryV1; the catalogue reads this, batch.json and aggregates.json only (DB-03, R5 D10)
    meta.json             BatchMetaV1: wall times, workers, host, kernel set; under no digest
    report.json           derived statistics at the default confidence (section 4.11); not digested, regenerable
    progress.bin          resume journal (section 3.8); deleted at completion
  runs/<runId>/…          runs regenerated from the batch (M8 layout; origin 'batch')
  objects/…               M8 content-addressed objects of regenerated runs
```

`batchId` is the first 32 hex digits of the manifest digest, as M8's `runId`. Starting a spec whose `batchId` already holds a complete batch offers "open" or "verify", never a silent rerun.

### 3.2 Batch specification (input)

```ts
// domain/src/batch/batch-spec.ts: the CLI and app input; paths never enter the manifest
export const Pairing = z.strictObject({ friendly: CoaId, enemy: CoaId.nullable() });   // null: no opposing plan
export const ParamRef = z.strictObject({ table: AsciiKey, row: AsciiKey, col: AsciiKey });
export const ParamRange = z.strictObject({
  ref: ParamRef,
  lo: DecimalText.nullable(), hi: DecimalText.nullable(),      // null: from the CSV range columns, else base ±25 %
});
export const DesignSpec = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('single'), pairing: Pairing }),
  z.strictObject({ kind: z.literal('paired'), pairings: z.array(Pairing).min(2).max(8) }),
  z.strictObject({ kind: z.literal('nested'), pairing: Pairing, params: z.array(ParamRange).min(1).max(64),
                   sets: z.int().min(2).max(64) }),                              // P parameter sets, centred LHS
  z.strictObject({ kind: z.literal('one-at-a-time'), pairing: Pairing, params: z.array(ParamRange).min(1).max(128) }),
  z.strictObject({ kind: z.literal('morris'), pairing: Pairing, params: z.array(ParamRange).min(2).max(128),
                   trajectories: z.int().min(4).max(50), levels: z.literal(4), dummy: z.boolean() }),
  z.strictObject({ kind: z.literal('latin-hypercube'), pairing: Pairing, params: z.array(ParamRange).min(1).max(128),
                   points: z.int().min(10).max(2_000) }),
]);
export const StopTarget = z.strictObject({
  measure: AsciiKey, statistic: z.enum(['share', 'mean', 'median']),
  halfWidth: z.int().min(1),                 // UNITS: measure units; for shares, basis points (100 = 1 point)
});
export const BatchSpecV1 = z.strictObject({
  kind: z.literal('batch-spec'), schemaVersion: z.literal(1),
  scenario: z.strictObject({ path: z.string().max(1024), expectContentHash: Hex64.optional() }),
  pack: z.strictObject({ path: z.string().max(1024) }),
  design: DesignSpec,
  replications: z.strictObject({ max: z.int().min(1).max(100_000), min: z.int().min(1), checkpointEvery: z.int().min(10).max(1_000) }),
  batchSeedHex: Hex16,
  tickMs: z.union([z.literal(250), z.literal(500), z.literal(1000)]),
  endTick: z.int().min(1).max(345_600),
  visibilitySchedule: z.enum(['VIS-SCHED-V1', 'VIS-SCHED-EVERY']),
  weatherVersionIds: z.array(Id).min(1).max(4),       // every pairing runs under each, same seeds (weather-and-conditions.md 9)
  measures: z.array(MeasureDefV1).min(1).max(64),
  stopRule: z.strictObject({ targets: z.array(StopTarget).min(1).max(8), confidencePermille: z.literal(950) }).nullable(),
  heatmaps: z.array(HeatmapDefV1).max(4),
  terrainBudgetMiB: z.int().min(32).max(1024),
  workers: z.union([z.literal('auto'), z.int().min(1).max(15)]),           // host choice; NOT in the manifest inputs
}).superRefine(checkBatchSpec);   // stopRule only with single/paired; min <= max; min >= 100 when stopRule set (accuracy 7);
                                  // points x max replications <= 2^20 (doneBits, section 3.9)
```

`HeatmapDefV1 = { key: AsciiKey, kind: 'presence' | 'detected-at' | 'exposure', select: Selector, cellM: 10 | 25 | 50 | 100 }`. Heatmaps are kept for designs with at most 8 points; for sensitivity designs only the base point gets them.

**Design points** (`design-point.ts`, canonical and digested):

```ts
export interface DesignPointV1 {
  index: number;                         // 0-based, dense, in design order (section 4.2)
  pairing: { friendly: string; enemy: string | null };
  weatherVersionId: number;
  paramSet: number;                      // 0 = base set
  overrides: [table: string, row: string, col: string, valueScaled: number][];   // sorted, unique; base value excluded
  role: 'base' | 'pairing' | 'nested-set' | 'oat-low' | 'oat-high' | 'morris' | 'morris-dummy' | 'lhs';
  factor: number;                        // OAT and Morris: parameter index moved from the previous point; -1 otherwise
  assumptionHash: string;                // AssumptionDocV2 hash of this point (M8 section 3.9)
}
```

### 3.3 Measures

A measure is a named integer extracted from one run by a collector of a closed set of kinds. Measures name record types and fields from M8's `log-types.ts` descriptor table (and those M10 and M11 add); names are resolved and type-checked at compile time, so an unknown type or a non-integer field is a `DataError` before any run starts.

```ts
export const Selector = z.strictObject({                  // which entities; all present filters must match
  side: z.int().min(0).max(3).optional(), unitSubtree: StableId.optional(), entityType: StableId.optional(),
});
export const RecordFilter = z.strictObject({
  type: z.string().regex(/^[a-z]+\/[a-z-]+$/),            // e.g. 'per/track-new'
  where: z.array(z.tuple([AsciiKey, z.enum(['eq', 'ne', 'in', 'ge', 'le']), z.array(z.int()).min(1).max(32)])).max(4),
  entityField: AsciiKey.optional(), select: Selector.optional(),   // filter by the entity a field names
});
export const MeasureDefV1 = z.strictObject({
  key: AsciiKey, label: Localised,                        // label for display only; not in the digest
  unit: z.enum(['count', 'ms', 'mm', 'flag', 'amount']),
  source: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('count-records'), filter: RecordFilter }),
    z.strictObject({ kind: z.literal('sum-field'), filter: RecordFilter, field: AsciiKey }),
    z.strictObject({ kind: z.literal('first-time'), filter: RecordFilter }),          // ms; censored if none
    z.strictObject({ kind: z.literal('any-record'), filter: RecordFilter }),          // flag
    z.strictObject({ kind: z.literal('state-at-end'), column: AsciiKey, select: Selector,
                     reduce: z.enum(['sum', 'min', 'max', 'count-nonzero']) }),      // a 'state'-tagged column
    z.strictObject({ kind: z.literal('distance-moved'), select: Selector }),          // mm
    z.strictObject({ kind: z.literal('area-first-entry'), select: Selector, graphic: GraphicId,
                     quorum: z.int().min(1).max(4_096) }),                            // ms; censored if never
    z.strictObject({ kind: z.literal('area-dwell'), select: Selector, graphic: GraphicId }),   // entity-ms
    z.strictObject({ kind: z.literal('exposure'), select: Selector, bySide: z.int().min(0).max(3) }),   // entity-ms
    z.strictObject({ kind: z.literal('end-code'), codes: z.array(z.string()).min(1).max(8) }),        // flag
  ]),
  bins: z.strictObject({ lo: z.int(), width: z.int().min(1), n: z.int().min(1).max(4_096) }).nullable(),  // null: auto (section 4.6)
});
```

**Named measure assumptions** (in `docs/assumptions/measures.md`, listed in the manifest like M8's):

| Id | Choice |
|---|---|
| `MEAS-EXPOSURE-V1` | An entity accrues `tickMs` of exposure in a tick when at least one observer of `bySide` has its bit set in `seen` (sight, range, arc and weather, M8 row 5a); sub-tick `visMs` is not used |
| `MEAS-AREA-V1` | "Inside" is the integer point-in-polygon test at the committed position at each tick (section 4.4); `quorum` entities must be inside at the same tick |
| `MEAS-CENSOR-V1` | A time measure with no event by `endTick` (or by a `run/end` record) is censored: stored as the run's end time with its censoring bit set, counted and never dropped (accuracy 7) |
| `MEAS-DIST-V1` | Distance per tick is `isqrt53(dx² + dy²)` of the committed chord (`prevX`, `prevY` to `posX`, `posY`), floor |

The built-in default set (offered, editable) is generic and outcome-free: first entry of the selected friendly unit into each objective graphic of the course of action, first detection per side (`per/track-new`), exposure of the friendly side to the enemy side, distance moved per side, tracks dropped per side, `run/end` code not `end-tick`, and, when M10 is present, one `state-at-end` per stock column the scenario declares (assumed, M10). Labels in the setup screen are the planner's own words.

### 3.4 Record layout and results file `BRS1`

The **record layout** is derived from the measure list: one column per measure, width by unit (`count`, `flag` → `u32` and `u8`; `ms` → `i32`; `mm`, `amount` → `i64`), plus system columns. `layoutHash` = SHA-256 of the canonical layout JSON; it is shared by every batch with the same measures (`record_layout`, Flyweight).

| Column id | Name | Type | Meaning |
|---|---|---|---|
| 0 | `point` | `u16` | Design point index |
| 1 | `replication` | `u32` | Replication index |
| 2 | `status` | `u8` | 0 complete; 1 failed in the run (deterministic, e.g. `vis.pair-cap`, an invariant); 2 failed in the host (retry exhausted) |
| 3 | `censored` | `u64` | Bit m set when measure m is censored |
| 4 | `endTick` | `u32` | Last simulated tick |
| 5 | `runDigest` | `bytes32` | M8 run digest of the `log-only` run |
| 16 + m | measure m | as above | Value; for a censored time, the run's end time in ms |

**File.** Preamble 64 bytes: magic `42 52 53 31` ("BRS1"), `u16` version 1, `u16` flags (bit 0 little-endian, always 1), `u32` header length H, `u32` run count n, `u32` column count, 44 bytes reserved (0). Then H bytes of canonical JSON (`{"batchId", "columns":[{"id","name","type","offset","length"}], "layoutHash", "manifestDigest", "nRuns"}`), padded with spaces to a multiple of 8. Then the columns, each `n` values in run-index order, each starting on an 8-byte boundary, so one measure is one typed-array view (DB-48, IMP-24). Size [A]: 32 measures of 4 to 8 bytes plus 48 bytes of system columns is about 250 bytes per run; 500 runs 125 KB; a Morris study of 8,000 runs 2 MB.

Only the kept prefix (section 4.3) is written. `tools batch:dump --results` prints it as text.

### 3.5 Heatmap file `HMG1`

Header 64 bytes: magic "HMG1"; `u16` version 1; `u8` kind (0 presence, 1 detected-at, 2 exposure); `u8` reserved; `u32` point; `u32` cell size mm; `u32` cols; `u32` rows; `i32` origin x mm; `i32` origin y mm (south-west corner in the pack frame); `u32` runs; `u32` unit (0 entity-ticks, 1 events); `u32` tick length ms; 16 bytes reserved. Then `u32` counts, row 0 at the southern edge, west to east. Counts saturate at `2^32 − 1` and the saturation is a flag bit in the header (never silently wrapped). Size [A]: 5 × 5 km at 25 m is 200 × 200 cells, 160 KB per layer.

### 3.6 Manifest, aggregates, summary, meta

```ts
export const BatchInputsV1 = z.strictObject({
  scenario: z.strictObject({ uid: Hex32, contentHash: Hex64 }),
  pack: z.strictObject({ uid: z.string(), contentHash: Hex64 }),
  design: z.strictObject({ kind: DesignKind, order: z.enum(['replication-major', 'point-major']),
                           points: z.array(DesignPointV1) }),
  replications: z.strictObject({ max: z.int(), min: z.int(), checkpointEvery: z.int() }),
  seed: z.strictObject({ batchSeedHex: Hex16, rule: z.literal('RUNSEED-V1'), designRule: z.literal('DESIGN-RNG-V1') }),
  run: z.strictObject({ tickMs: z.int(), endTick: z.int(), visibilitySchedule: z.string(),
                        weather: z.array(WeatherVersion).min(1).max(4), fogAreas: z.array(FogArea).max(64),   // resolved, whole
                        record: z.literal('log-only') }),
  engine: RunInputsV1.shape.engine,                    // M8: simVersion, scheduleHash, layoutHash, formats, eventSchema
  modules: RunInputsV1.shape.modules,
  baseAssumptionHash: Hex64,
  measures: z.strictObject({ layoutHash: Hex64, defs: z.array(MeasureDefCanon), named: z.array(z.tuple([z.string(), z.int()])) }),
  stopRule: StopRuleCanon.nullable(), heatmaps: z.array(HeatmapDefCanon),
});
export const BatchManifestV1 = z.strictObject({
  kind: z.literal('batch-manifest'), schemaVersion: z.literal(1), batchId: Hex32,
  inputs: BatchInputsV1,                               // manifestDigest = SHA-256(canonCompact(inputs))
  provenance: z.strictObject({ kernelSet: z.enum(['wasm', 'ts']), kernelHash: Hex64, toolsVersion: z.string(),
                               runtime: z.string(), os: z.string(), origin: z.enum(['app', 'cli']) }),   // not digested
});
```

`MeasureDefCanon` drops `label` (display text must not change a digest). **`AggregatesV1`** (canonical): for each (measure, point) and for each measure pooled over points (only over points that share one assumption hash and one weather version; the row of the version at place v of `weatherVersionIds` has `point: -1 - v`): `n`, `nCensored`, `nFailed`, `sum`, `sumSq`, `min`, `max` (integers; values beyond 2^53 written as decimal strings, a rule of the type), and `bins: { lo, width, counts[] }` with underflow and overflow counts. Flags get `n` and `sum` only (the share is `sum / n`).

```ts
export const BatchSummaryV1 = z.strictObject({
  kind: z.literal('batch-summary'), schemaVersion: z.literal(1), batchId: Hex32,
  manifestDigest: Hex64, batchDigest: Hex64.nullable(),
  status: z.enum(['complete', 'stopped', 'failed']), stoppedByRule: z.boolean(),
  nRunsPlanned: Count, nRuns: Count, nReplicationsKept: Count, nCensored: Count, nFailed: Count,
  design: DesignKind, nPoints: Count, layoutHash: Hex64,
  scenario: z.strictObject({ uid: Hex32, contentHash: Hex64 }), pack: z.strictObject({ uid: z.string(), contentHash: Hex64 }),
  baseAssumptionHash: Hex64, pointAssumptionHashes: z.array(Hex64),
  placeholder: z.boolean(),                            // any placeholder binding or module in any point
  layers: z.array(z.strictObject({ key: AsciiKey, point: Count, file: z.string(), contentHash: Hex64 })),
});
export const BatchMetaV1 = z.strictObject({ kind: z.literal('batch-meta'), schemaVersion: z.literal(1),
  startedAtMs: z.int(), wallMs: z.int().nullable(), workers: z.int(), resumedCount: z.int(),
  runsDiscarded: z.int(), perTickMeanUs: z.int().nullable(), appVersion: z.string() });
```

### 3.7 Run spec fields used by batches

M13 adds no run spec version (final numbers: M8 3.11). It uses two fields M8 defines in spec v1 and M10's v2 keeps: `bindingOverrides: [table, row, col, valueScaled][]` (sorted, unique, at most 512) and `batchRef: { batchId, runIndex } | null` (M8 3.2). Overrides enter M8's binding step after table resolution and before range checks; an override outside the row's declared range is refused (`bind.override-out-of-range`). They change `inputs.bindings.hash` and the assumption hash, so they are digested; `batchRef` goes to `meta.json` only. A batch run's spec is the current `RunSpecV2` (M10). The run manifest schema is unchanged.

### 3.8 Resume journal `progress.bin`

Header 64 bytes: magic "BPJ1", version, manifest digest (32 bytes), record bytes R, reserved. Entries of fixed size `16 + R + 4`: `u32` run index, `u32` flags (bit 0 counted, bit 1 heatmap block closed), `u32` worker, `u32` wall ms of the run (not digested), the R-byte run record as one row of section 3.4, CRC-32C. A torn last entry is detected by its CRC and dropped. Heatmap block grids are written as `layers/.blocks/<key>.<point>.<block>.hmg` when a block closes (section 4.5).

### 3.9 Shared memory: batch layout and control block

One memory per batch host. Offsets from the generated layout (IMP-03), with the M2 fixed part unchanged. This is the **batch arrangement** of layout v6 in M8 section 3.8's final table: same regions and relative offsets, its own `layoutHash`:

| Offset | Size | Region |
|---|---|---|
| `0x0000_0000` | 28 MiB | M2 fixed part: static data, control, worker blocks 0 to 7, tables |
| `0x01C0_0000` | W × 32 MiB | Sim reservations 0 to W − 1 (each the v6 sim reservation of M8 3.8), `simBase(i) = 0x01C0_0000 + i × 0x0200_0000` |
| after | 256 KiB | Batch control block (below) |
| after | pool | Tile pool sized by `prepareBatchTerrain` (window plus coarse tier plus mobility variants) |
| after | 64 MiB | Work heap |

**Batch control block** (`Int32Array` view; every field the coordinator and workers share; each worker's private words in its own 64-byte line, PERF-BAT-08):

| Word | Field | Writer |
|---|---|---|
| 0 | `NEXT_RUN` | `Atomics.add` by workers |
| 1 | `STOP_AT` (initially total runs) | Coordinator, `Atomics.store` |
| 2 | `CANCEL` (0, 1 cancel) | Coordinator |
| 3 | `DONE_COUNT` | Workers, `Atomics.add` |
| 4 | `WAKE` | Workers notify the coordinator |
| 16 + 16 × w | Worker w line: `state`, `currentRun`, `paused`, `runsDone`, `ticksDone` (low, high), `lastStatus` | Worker w (except `paused`, coordinator) |
| 4,096 | `doneBits`: one bit per run index, up to 2^20 runs, `Atomics.or` | Workers |

Result slots are not in the Wasm memory: the coordinator allocates one `SharedArrayBuffer` per results column (sized to the planned run count) and posts them once; a worker writes row `runIndex` of each column. Heatmap block grids are per worker (`Uint32Array` in the worker's heap), merged by the coordinator.

### 3.10 Database: migration `0008_batch`

Taken from R5 (`0008_batch.sql`). Adaptations, each for a reason stated in this plan:

1. `batch.batch_digest` is exactly 32 bytes (shared 3.2 settled SHA-256; R5 D9).
2. `layout_measure.kind` adds `'amount'` (generic integer quantities from M10 stocks) and `byte_offset` is the column's offset in `results.bin` (the file is columnar, section 3.4).
3. `batch.status` adds `'stopped'` meaning "by the user"; `stopped_by_rule` stays.
4. `batch_point` gains `assumption_hash` and `role`, so "never merge different assumption hashes" (accuracy 12) is a query, not a file read.
5. `batch.n_measures` is not added; it is `record_layout.n_measures`.

```sql
-- 0008_batch (M13). Per-run records stay in the batch's results.bin (DB-48). Rebuildable from batch.json,
-- summary.json and aggregates.json (DB-03); nothing here is under a digest.
CREATE TABLE record_layout (layout_pk INTEGER PRIMARY KEY,
  layout_hash BLOB NOT NULL UNIQUE CHECK (length(layout_hash) = 32),
  record_bytes INTEGER NOT NULL CHECK (record_bytes > 0), n_measures INTEGER NOT NULL) STRICT;
CREATE TABLE layout_measure (layout_pk INTEGER NOT NULL REFERENCES record_layout(layout_pk) ON DELETE CASCADE,
  measure_index INTEGER NOT NULL, measure_key TEXT NOT NULL, unit TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('count','duration','distance','flag','amount')),
  byte_offset INTEGER NOT NULL, byte_width INTEGER NOT NULL CHECK (byte_width IN (1,2,4,8)),
  hist_lo INTEGER, hist_width INTEGER CHECK (hist_width IS NULL OR hist_width > 0),
  hist_bins INTEGER CHECK (hist_bins IS NULL OR hist_bins BETWEEN 1 AND 4096),
  PRIMARY KEY (layout_pk, measure_index), UNIQUE (layout_pk, measure_key)) STRICT, WITHOUT ROWID;
CREATE TABLE batch (item_pk INTEGER PRIMARY KEY REFERENCES item(item_pk) ON DELETE CASCADE,
  scenario_item_pk INTEGER REFERENCES scenario(item_pk) ON DELETE CASCADE,
  scenario_hash BLOB NOT NULL CHECK (length(scenario_hash) = 32),
  pack_hash BLOB NOT NULL CHECK (length(pack_hash) = 32),
  assumption_pk INTEGER NOT NULL REFERENCES assumption_set(assumption_pk),      -- base set; points may override
  design TEXT NOT NULL CHECK (design IN ('single','paired','nested','one_at_a_time','morris','latin_hypercube','sobol')),
  batch_seed_hex TEXT NOT NULL CHECK (length(batch_seed_hex) = 16 AND batch_seed_hex NOT GLOB '*[^0-9a-f]*'),
  n_points INTEGER NOT NULL CHECK (n_points >= 1), n_replications INTEGER NOT NULL CHECK (n_replications >= 1),
  n_runs_planned INTEGER NOT NULL, n_runs INTEGER NOT NULL,
  n_censored INTEGER NOT NULL DEFAULT 0, n_failed INTEGER NOT NULL DEFAULT 0,
  stopped_by_rule INTEGER NOT NULL DEFAULT 0 CHECK (stopped_by_rule IN (0,1)),
  stop_rule_json TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(stop_rule_json)),
  layout_pk INTEGER NOT NULL REFERENCES record_layout(layout_pk),
  batch_digest BLOB CHECK (batch_digest IS NULL OR length(batch_digest) = 32),
  placeholder INTEGER NOT NULL DEFAULT 1 CHECK (placeholder IN (0,1)),
  origin TEXT NOT NULL CHECK (origin IN ('app','cli')),
  status TEXT NOT NULL CHECK (status IN ('running','complete','stopped','failed')),
  n_workers INTEGER, wall_ms INTEGER, finished_at_ms INTEGER) STRICT;
CREATE INDEX batch_scenario   ON batch(scenario_item_pk, finished_at_ms DESC);
CREATE INDEX batch_comparable ON batch(scenario_hash, assumption_pk);
CREATE TABLE batch_point (item_pk INTEGER NOT NULL REFERENCES batch(item_pk) ON DELETE CASCADE,
  point_index INTEGER NOT NULL CHECK (point_index >= 0), coa_uid TEXT, enemy_coa_uid TEXT,
  weather_version INTEGER NOT NULL,
  param_set INTEGER NOT NULL DEFAULT 0, label TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL CHECK (role IN ('base','pairing','nested-set','oat-low','oat-high','morris','morris-dummy','lhs')),
  assumption_hash BLOB NOT NULL CHECK (length(assumption_hash) = 32),
  PRIMARY KEY (item_pk, point_index)) STRICT, WITHOUT ROWID;
CREATE INDEX batch_point_assumption ON batch_point(assumption_hash);
CREATE TABLE batch_point_override (item_pk INTEGER NOT NULL, point_index INTEGER NOT NULL,
  table_key TEXT NOT NULL, row_key TEXT NOT NULL, col_key TEXT NOT NULL, value_scaled INTEGER NOT NULL,
  PRIMARY KEY (item_pk, point_index, table_key, row_key, col_key),
  FOREIGN KEY (item_pk, point_index) REFERENCES batch_point(item_pk, point_index) ON DELETE CASCADE) STRICT, WITHOUT ROWID;
CREATE INDEX batch_override_param ON batch_point_override(table_key, row_key, col_key, item_pk);
CREATE TABLE batch_aggregate (item_pk INTEGER NOT NULL REFERENCES batch(item_pk) ON DELETE CASCADE,
  measure_index INTEGER NOT NULL, point_index INTEGER NOT NULL CHECK (point_index >= -4),   -- -1 - v: pooled over the points of weather version v
  n INTEGER NOT NULL CHECK (n >= 0), n_censored INTEGER NOT NULL DEFAULT 0,
  sum INTEGER NOT NULL, sum_sq TEXT NOT NULL CHECK (sum_sq NOT GLOB '*[^0-9]*'),
  min INTEGER, max INTEGER, PRIMARY KEY (item_pk, measure_index, point_index)) STRICT, WITHOUT ROWID;
CREATE TABLE batch_histogram (item_pk INTEGER NOT NULL REFERENCES batch(item_pk) ON DELETE CASCADE,
  measure_index INTEGER NOT NULL, point_index INTEGER NOT NULL,
  bins BLOB NOT NULL CHECK (length(bins) % 4 = 0), PRIMARY KEY (item_pk, measure_index, point_index)) STRICT, WITHOUT ROWID;
CREATE TABLE batch_layer (item_pk INTEGER NOT NULL REFERENCES batch(item_pk) ON DELETE CASCADE,
  layer_key TEXT NOT NULL, point_index INTEGER NOT NULL, cell_mm INTEGER NOT NULL, cols INTEGER NOT NULL,
  rows INTEGER NOT NULL, origin_x_mm INTEGER NOT NULL, origin_y_mm INTEGER NOT NULL, rel_path TEXT NOT NULL,
  bytes INTEGER NOT NULL, content_hash BLOB NOT NULL CHECK (length(content_hash) = 32),
  PRIMARY KEY (item_pk, layer_key, point_index)) STRICT, WITHOUT ROWID;
ALTER TABLE run ADD COLUMN batch_item_pk   INTEGER REFERENCES batch(item_pk) ON DELETE SET NULL;
ALTER TABLE run ADD COLUMN batch_run_index INTEGER;
CREATE INDEX run_batch ON run(batch_item_pk, batch_run_index) WHERE batch_item_pk IS NOT NULL;
-- NOT APPLIED IN VERSION 1 (DB-48): batch_run_value (item_pk, measure_index, run_index, value), kept as R5 wrote it.
```

`item.kind = 'batch'` exists since `0001`. `sum` above 2^63 cannot occur [A: 2^20 runs × 2^42 mm]; `sum_sq` is decimal text because it can exceed 64 bits. The indexer (`batch-indexer.ts`, version 1) fills `record_layout` once per hash, then the batch, points, overrides, aggregates, histograms and layers in one `BEGIN IMMEDIATE` transaction, reports a summary that disagrees with `results.bin` length as `summary_stale` (files win, DB-02), and sets `assumption_pk` through M8's assumption-set path. Neither `sim` nor `tools` opens the database (shared 3.6).

Settings added to the M0 registry: `batch.workers` (`'auto' | 1..15`, default `'auto'`), `batch.defaultReplications` (500), `batch.checkpointEvery` (50), `analyse.confidencePermille` (`900 | 950 | 990`, default 950; display only, never in a digest), `analyse.showTables` (false).

### 3.11 Versions

| Thing | Version | Rule |
|---|---|---|
| `batch-spec`, `batch-manifest`, `batch-summary`, `batch-meta`, `aggregates` | 1 | Zod strict; newer refused (STD-SCHEMA-02) |
| `run-spec` | Unchanged (v1 M8, v2 M10; M8 3.11) | `bindingOverrides`, `batchRef` filled |
| `BRS1`, `HMG1`, `BPJ1` | 1 | Frozen fixture per released version |
| Measure kinds, `MEAS-*` | 1 each | A meaning change is a new id; old batches keep theirs |
| `DESIGN-RNG-V1` | 1 | Purposes and address layout of section 4.2 |
| Catalogue | `0008_batch` | Forward-only (DB-39) |

---

## 4. Algorithms and kernels

Everything that decides a digested byte is integer arithmetic or exact-subset float arithmetic (`+ − × ÷`, `sqrt`, comparisons; SIM-DET-01). No transcendental function is needed anywhere in M13: quantiles come from committed tables and binomial weights from ratio recurrences. All code is TypeScript (R4 section 2: statistics stay TypeScript).

| Algorithm | Language, file | Complexity | Reference or oracle |
|---|---|---|---|
| Point compile and reset image | TS, `batch/reset-image.ts` | O(state bytes) once per point | Fresh `createSimulation` |
| Design generators | TS, `design/*.ts` | O(points × k) | Property tests (stratification, trajectory shape) |
| Measure collectors | TS, `measures/kinds/*.ts` | O(records + selected entities) per tick | Recompute from a full run's log and track (`batch:verify --measures`) |
| Stop rule | TS, `batch/stop-rule.ts` | O(targets) per checkpoint, from prefix sums | Brute recomputation from the prefix |
| Reduction | TS, `batch/reduce.ts` | O(runs × measures) | Naive BigInt loop |
| Intervals and bootstrap | TS, `stats/*.ts` | Section 4.7 | Textbook cases, Agresti-Coull, coverage simulation |

### 4.1 Compiling points and the reset image

`compileBatch(spec, inputs)` compiles the base point with M8's `compileRun` and keeps its `CompiledRun`. Each other point is the base plus an override patch: the binding list is re-resolved for the overridden keys only, range-checked, and the point's `AssumptionDocV2` hash computed (M8 section 3.9). Compiled tables are shared by reference; a point owns only the type rows and mobility palette its overrides change (Flyweight, section 6). Overrides are classified once: **type-row** (changes `sim.types` rows or module parameters), **mobility** (changes `CompiledMobility`, hence cost tiles), **delay** and **perception** (bound tables). A mobility override yields a new `CompiledMobility` hash; `prepareBatchTerrain` derives one cost and concealment tile set per distinct hash (about 25 MiB per move class for a 5 × 5 km window [A: 100 tiles × 256 KiB]) and keeps at most W + 1 sets resident under an LRU, which is why mobility-varying designs run point-major (section 4.2).

`ResetImage` for a point = the bytes of every `const` and `state` column of `sim.store` (M8 layout tags), the `sim.types` region, the wheel's sorted item list, the perception and association sections, and the counters, taken right after `createSimulation` before tick 0, plus the canonical run inputs with the seed fields blank. About 60 KB at platoon size, 450 KB at 1,000 entities [E].

`resetForReplication(image, replication)` (built at M8, M8 7.1; described here because M13 is its user): copy the image into the worker's reservation; zero every `intent` and `cache` column, `VisParams` counters and both pair-table generation headers (`pairCountPrev = 0`, so stale rows are unreachable); clear the record arena, the address guard and the segment buffer; reset the hasher; set the seed words from `RUNSEED-V1(batchSeed, replication)`; re-hash the run inputs to get the manifest digest (about 2 KB of canonical bytes, a few microseconds [E]). INVARIANT: after reset, the hash of `const` and `state` columns equals the hash after a fresh `createSimulation` with the same spec; checked builds assert it per run.

### 4.2 Designs, run order and design draws

| Design | Points | Order | Stop rule |
|---|---|---|---|
| `single` | 1 | replication-major (trivially) | Allowed |
| `paired` | m pairings (2 to 8), same seeds | replication-major: run `r × m + j` is replication r of pairing j, so pair members are adjacent (PERF-BAT-05) | Allowed |
| `nested` | P sets drawn by centred LHS | point-major: run `j × S + r` | No |
| `one-at-a-time` | 1 + 2k | point-major | No |
| `morris` | r(k + 1), plus r with `dummy` | point-major | No |
| `latin-hypercube` | N | point-major | No |

**Weather versions.** With V versions the table's points are repeated V times: point `v × P + j` is point j of the P above under version v, and the orders above then run over all V × P points (a paired design has m × V points, so its replications stay adjacent and one stop position serves every version). Paired differences, sensitivity measures and the stop rule are computed for each version alone; a stop rule must hold in every version. The limit of 2^20 runs counts V × P points.

Every point uses replications 0 to S − 1, so CRN holds across all points of a batch (SIM-RNG-06, -07): run seed depends on the replication only.

**Integer levels** (`param-grid.ts`). A parameter's range `[lo, hi]` in its unit's scaled integers (M3 section 3.4). From the CSV's `range_lo` and `range_hi`; when absent, `lo = base − divRound(|base|, 4)`, `hi = base + divRound(|base|, 4)`, and the point is labelled `rangeSource: 'arbitrary-25pct'` on every chart (accuracy 8). Level `i` of `L` levels: `lo + divRound((hi − lo) × i, L − 1)`.

**Design draws** (`DESIGN-RNG-V1`). `designWord(batchSeed, purpose, owner, c0, c1, c2)` = word 0 of Threefry-4x32-20 with key (batch seed low, batch seed high, purpose, owner) and counter (c0, c1, c2, 1). Purposes 64 `design-lhs`, 65 `design-morris`, 66 `design-nested`, 67 `stats-bootstrap`; 68 to 71 reserved (`domain/src/rng/purposes.ts`; the range 64 to 79 is reserved for M13 so concurrent M10 and M11 additions cannot collide; ids are never reused). Integer in `[0, n)` from a word: Lemire's method with rejection, `m = word × n` (exact below 2^53 for `n < 2^21`), reject when `m mod 2^32 < (2^32 − n) mod n`, retry with the next attempt index in c2.

- **Centred LHS** (N points, k parameters): for parameter i, a Fisher-Yates shuffle of strata 0 to N − 1 with `designWord(seed, 64, i, position, 0, attempt)`; point j takes stratum `π_i(j)`, value at the stratum centre `lo + divRound((hi − lo) × (2s + 1), 2N)`. Nested designs use the same generator with purpose 66.
- **Morris** (k parameters, 4 levels, Δ = 2 levels): for trajectory t, base levels in {0, 1} per parameter and a factor order from `designWord(seed, 65, t, …)`; each step raises or lowers one factor by 2 levels so it stays on the grid. With `dummy`, a (k + 1)-th factor moves in the design but binds to nothing; its point carries role `morris-dummy` and the same overrides as its predecessor, so its EE measures chance alone.
- **OAT**: base, then for each parameter its low and high level with everything else at base.

### 4.3 Stop rule on index-ordered prefixes (SIM-MC-03, -05; R3 C8)

Checkpoints at replication counts `c_q = min + q × checkpointEvery` up to `max`. The coordinator evaluates checkpoint q only when every run of replications `[0, c_q)` is complete (`doneBits`), and the rule reads only those records. For each target: `share` uses the Wilson half-width; `mean` uses the t half-width; `median` uses half the order-statistic interval width (section 4.7). The rule holds when every target's half-width ≤ its `halfWidth` for every point (paired: also for every pairwise paired difference). On the first checkpoint that holds, `STOP_AT = c_q × points`; runs at or beyond it are discarded, even if finished (PERF-BAT-06). The result is "stopped by rule at n = c_q", printed beside every figure (SIM-MC-05). Wasted work at most one checkpoint interval plus W runs [A].

DETERMINISM: the decision uses integer prefix sums and exact-subset float operations only, so 1, 2 or N workers, and the app or Node, stop at the same n.

### 4.4 Measure collectors (`measures/`)

A compiled `MeasureSet` is one `TickObserver` (section 7.1) called after M8's `record.emit` with read-only views: the tick's binary record arena, the committed store columns, the visibility matrix, `seen`, and the tick. It holds one accumulator row per measure in a preallocated `Float64Array` of integers (exact below 2^53, asserted) and a `u64` censoring mask. Per kind:

| Kind | Per-tick work | Finalise |
|---|---|---|
| `count-records`, `sum-field`, `first-time`, `any-record` | Scan the arena once; records of interest are found by type index (a `Uint8Array` map from type index to a list of measures); field predicates on 32-bit words | As accumulated; `first-time` unset → censored (`MEAS-CENSOR-V1`) |
| `state-at-end` | None | Reduce the named `state` column over the selector's entities at the last tick |
| `distance-moved` | Selected entities with `moveState = moving`: `isqrt53` of the chord | Sum |
| `area-first-entry`, `area-dwell` | Selected entities inside the polygon's bounding box, then the integer crossing-number test (cross products of mm offsets below 2^50) | First tick with `quorum` inside, × `tickMs`; dwell sums `tickMs` |
| `exposure` | OR the `seen` rows of `bySide`'s observers into a 4,096-bit scratch (128 words), test selected targets | Sum `tickMs` per exposed entity-tick (`MEAS-EXPOSURE-V1`) |
| `end-code` | None | 1 if the `run/end` code is listed |

Selectors are compiled to a sorted `Uint16Array` of slots per selector (by ascending stable id) at reset. Heatmap collectors add into the worker's current block grid: `presence` +1 per selected entity-tick at its cell; `detected-at` +1 at the target's true cell on each `per/track-new`; `exposure` +1 per exposed entity-tick (the header's tick length converts to time).

THREAD and DETERMINISM: collectors run on the run's own thread, never write simulation memory (typed `Readonly` views; a checked-build test asserts the run digest with collectors equals the digest without), and consume no random draws.

### 4.5 Worker loop, cancellation and resume

The loop is in section 9.3. Each worker: one untimed warm-up run of 900 ticks at replication `2^31 − 1` on point 0, discarded (PERF-BAT-03, PERF-WASM-07); then claim with `Atomics.add(NEXT_RUN, 1)` until the index reaches `STOP_AT` or `CANCEL` is set; `paused` makes it wait on `WAKE` without claiming. A run that throws `InvariantError` or ends with a deterministic failure code is recorded with `status = 1` and counted, never retried, because it would fail again identically. A worker that dies (out of memory, a host fault) is replaced; its in-flight run is re-queued once through a retry list read before `NEXT_RUN`; a second host failure records `status = 2` and the batch status becomes `failed` (its digest would not be reproducible elsewhere).

**Heatmap blocks.** Block b holds replications `[c_b, c_{b+1})`, the stop-rule checkpoints (or fixed blocks of 50 replications without a stop rule). A worker keeps one grid per open block it has runs in; with interval ≥ W at most two are open per worker. On stop, only blocks wholly inside the kept prefix are summed. Integer addition makes the sum independent of which worker ran which run.

**Cancel.** The coordinator sets `CANCEL`; workers abort at the next tick boundary (a word read per tick). The kept result is the longest complete replication prefix at a block boundary; status `stopped`, "stopped by the user at n". **Resume** (`batch:resume`, the Resume button): read `progress.bin`, verify its manifest digest against `batch.json`, set `doneBits` for journaled runs whose heatmap blocks are closed (otherwise re-run them), and restart the loop; runs claimed but not journaled are re-run. Results are identical to an uninterrupted batch (test `resume-equals-straight`).

### 4.6 Reduction and exact moments (SIM-MC-01)

Per (measure, point) over the kept prefix in index order: `n` (complete runs), `nCensored`, `nFailed`, `sum = Σx`, `sumSq = Σx²` as `BigInt`, `min`, `max`; flags keep `n` and `Σx`. Failed runs are excluded from `n` and counted; censored values are included at their censoring value in histograms and order statistics (they sort after every observed value of their run length) and excluded from means (a mean of a censored measure is shown only when `nCensored = 0`; otherwise the screen shows "mean not defined: n censored").

**Mean and variance** from integers: `mean = Number(sum) / n`; `var = Number(n × sumSq − sum²) / (n × (n − 1))` with the numerator exact in `BigInt` and one rounding at the end. This is what Welford's recurrence approximates; it is exact, order-free and merges by addition, so Welford's float form is not used for any stored or printed number (SIM-MC-01 pitfall). The convergence chart uses the same sums over prefixes, updated online in index order as runs complete.

**Histogram bins** (when `bins` is null): integer Freedman-Diaconis over the kept values, `width = max(1, ceilDiv(2 × IQR, icbrt(n)))` with integer quartiles (lower-rank rule) and an integer cube root, `lo = min`, `n_bins = min(4,096, ceilDiv(max − min + 1, width))`. Bins are computed once at reduction, so they are a pure function of the kept records.

### 4.7 Intervals and bootstrap

| Quantity | Method | Inputs | Notes |
|---|---|---|---|
| Share (flags, outcome bands) | Wilson score, z from the table | k, n | Exact subset: one `sqrt` |
| Mean | Student t, quantiles from `t-table.gen.ts` (df 1 to 1,000, then normal), committed as decimal text with 15 significant digits and parsed with `Number` (correctly rounded by specification) | n, sum, sumSq | |
| Percentile q | Order-statistic interval: the narrowest symmetric rank pair (l, u) with `P(l ≤ B < u) ≥ 1 − α`, `B ~ Binomial(n, q)` | sorted column | Binomial weights by the ratio recurrence from the mode, normalised by their sum: `+ × ÷` only. Median of 500: ranks 228 and 273; of 100: 40 and 61 [A] |
| Paired difference, numeric | t interval on `D_r = A_r − B_r` | paired columns | With `Var(D) / (Var(A) + Var(B))` shown (SIM-RNG-07) |
| Paired difference, share | Mean of D ∈ {−1, 0, 1}, t interval | | |
| Paired median difference, rank correlation, Morris indices | Seeded percentile bootstrap, B = 2,000 | | Draws `designWord(seed, 67, statId, resample, index, attempt)` |
| More than two alternatives | All pairwise intervals at `α / (m(m − 1)/2)` (Bonferroni) | | Valid under CRN (SIM-MC-06) |

`statId = (measure << 16) | (pointA << 8) | (pointB << 2) | statKind`, so a bootstrap is reproducible from its identity. Cost: 2,000 × 500 index draws at about 27 ns [E, M8] is 27 ms per statistic; percentiles of each resample by a counting pass over the pre-ranked column, about 2,000 × 500 = 10^6 steps [A]. The Rust fill (`sk_threefry4x32_fill`, 1.8 to 2 times faster [P]) is not used: the stats worker would need its own Wasm memory for a 27 ms saving.

Intervals, bootstraps and every derived number are outside the digest (SIM-MC-02) but computed only with exact-subset arithmetic and committed tables, so `report.json` is byte-identical from the CLI and the app (test).

### 4.8 Convergence, split half and the two kinds of spread

**Convergence** (SIM-MC-04, accuracy 7): at every checkpoint (or every 10 replications without a stop rule) the estimate and its interval over the prefix; drawn as a line with a band. **Split half**: the estimate over replications `[0, n/2)` against `[n/2, n)` as a paired-free difference with its interval; a difference whose interval excludes zero is flagged "halves disagree" (a symptom of too few runs or of a rare-event measure), never hidden.

**Two kinds of spread** (nested, P sets × S seeds; SIM-MC-08): `within = mean over sets of the set variance` (chance), `between = max(0, var(set means) − within / S)` (parameter doubt over the stated ranges), both from exact per-set sums. The chart shows the family of per-set distributions and the two components side by side, with the fixed sentence that the ranges are themselves placeholders where they are (accuracy 8).

### 4.9 Sensitivity indices

- **OAT tornado**: for each parameter, the paired difference (same replications) between its low point and the base and between its high point and the base, in the chosen statistic (median by bootstrap, mean by t, share by paired share), each with its interval; bars sorted by the larger absolute end of the interval, ties by parameter key. Cost `(2k + 1) × S` runs.
- **Morris**: per replication r and step, `EE = (y_after − y_before) × (L − 1) / Δ` with Δ in levels, so EE is in measure units per full range of the parameter, computed on the per-replication values (CRN makes EE low-noise); `μ* = mean |EE|`, `σ = sd(EE)` over trajectories × replications, bootstrap intervals over trajectories. The dummy factor's `μ*` interval is drawn as a horizontal noise floor; a parameter whose interval lies inside it is labelled "not distinguishable from chance at this run count". Cost `r(k + 2) × S`.
- **LHS**: Spearman rank correlation of each parameter's value against the measure across points (ranks with average ties; computed exactly on integer ranks), bootstrap interval over points; scatter per parameter. Cost `N × S`.
- **Decision flip** (accuracy 8 item 3) is not automated at M13: the tornado and the paired-difference panel show, per top parameter, whether the paired difference between two pairings changes sign between its low and high points. A search is a later option.

### 4.10 Batch digest

```
resultsDigest = SHA-256(results.bin)                      // includes every kept run's run digest (column 5)
aggDigest     = SHA-256(aggregates.json)
layersDigest  = SHA-256(‖ SHA-256(file) for each layer file sorted by (key, point))
batchDigest   = SHA-256("TKBAT\x01" ‖ manifestDigest ‖ resultsDigest ‖ aggDigest ‖ layersDigest ‖ u32le(nRuns))
```

`report.json`, `summary.json`, `meta.json` and labels are outside it (SIM-MC-02). **Run regeneration check** (`log-only-digest.ts`): a run regenerated in `full` mode has a different manifest digest (M8 puts `record` in the inputs). Its batch-equivalent digest is recomputed from its `run.json` with `record` set to `'log-only'` (new manifest digest) and its `chain.jsonl` `log` entries: `h(i) = SHA-256(h(i−1) ‖ SHA-256(logDigest_i))`, then M8's final step. Equality with the batch's column-5 value proves the regenerated run is the batch's run, byte for byte in its log.

### 4.11 Figures and wording (SIM-VV-09, accuracy 12)

`BatchFigure` (section 7.1) is the only thing a chart or table accepts: a value or distribution together with `n`, `nCensored`, the interval and its method and confidence, `assumptionHash` (or the list when a chart spans points), `spread: 'chance' | 'parameter' | 'chance-and-parameter-separated'`, `placeholder`, `stoppedByRule`, and the fixed caption key. A chart component cannot render a bare number (type-level), and exports refuse to render without the banner fields. A comparison of points with different assumption hashes carries the warning key `analyse.warning.differentAssumptions`; pooling across them is never offered. Wording keys use "model runs" and "spread", never "prediction", "forecast", "probability of success" or "winner" (a lint over the English and Greek message files rejects those words in `analyse.*`).

### 4.12 Heatmap display

The CPU integer grid (`HMG1`) is uploaded once as an `R32UI` texture through M2's `DisplayLayerPort` with the new kind `'u32-count'`; the fragment shader normalises by `runs × ticks` (or the maximum, by user choice), takes the colour from a 256 × 1 lookup texture (PERF-REN-10), and hatches cells below a minimum count of runs so sparse cells do not look certain. An optional smoothing is two WebGL2 passes, display only, labelled "smoothed". This is ordinary rendering, always on, outside the GPU toggle (GPU-05). WebGPU is not used: nothing here would be faster in compute shaders at these sizes, and GPU-02 forbids GPU batch statistics. If a later version adds a WebGPU display path, it goes behind M5's toggle and the `DisplayOnly<Raster>` brand.

### 4.13 Opening a run of a batch

`openBatchRun(batchId, runIndex)`: build `RunSpecV2` from the manifest (point's pairing and overrides, replication, `record: 'full'`, `batchRef`), run it in the utility process with M8's runner, verify the log-only digest (section 4.10) against `results.bin`, index it with `batch_item_pk` and `batch_run_index`, then hand the run id to M12 (assumed, M12). "Median run" picks the kept run whose value of the chosen measure is the lower median; ties by lowest run index; censored runs sort last. Platoon cost about 1.8 s [E, M8].

**Run statistics** (`analyse/run/:runId`) for any stored run: re-simulate from its `run.json` and input records (M8 `sim:verify` path) in `digest-only` with the collectors of the active measure set; compare the run digest with the stored one (a mismatch is shown and the figures are refused); cache `runs/<runId>/measures.<layoutHash>.json`. One-run detail tables come from the same pass: first detection per (side, observing unit, target track), and distributions of an integer field over matching records (for example a range field of an M10 record type).

---

## 5. Performance design

### 5.1 Budgets added to `budgets.json` (M0 format, `since: "M13"`)

| Id | Fixture | Budget | Gate |
|---|---|---|---|
| `batch.f-platoon.500.wall` | F-platoon, 500 replications, 9,000 ticks, `single`, app utility process | 300 s with W = 3 (4 cores) or 5 (6 cores) | ref-machine |
| `batch.f-platoon.tick.mean` | Same, mean single-worker tick | 0.16 ms (4 cores) / 0.27 ms (6 cores) | ref-machine |
| `batch.scaling.efficiency` | `batch:scaling`, 1 to W workers, 60 runs each | ≥ 0.80 at every N (`compare: min`) | ref-machine |
| `batch.reset.f-platoon` / `.f1000` | `resetForReplication` | 0.2 ms / 1 ms [E] | ref-machine |
| `batch.reduce.500x32` | Reduction and digest | 50 ms [E] | ref-machine |
| `analyse.open.500x32` | Open a batch to first chart frame | 300 ms [E] | ref-machine |
| `stats.bootstrap.2000x500` | One paired-median bootstrap | 60 ms [E] | ref-machine |
| `analyse.chart.draw.p95` | Any chart, 500 runs, canvas | 8 ms | ref-machine |
| `batch.gc.worker` | Collections inside measured runs (warm) | 0 | counter |
| `batch.ops.f-platoon.<counter>` | Runs, ticks, records, walks, draws per batch of 20 | Exact baseline | counter |

M8's `sim.tick.f-platoon.log-only.mean`, recorded at M8, becomes gated here through `batch.f-platoon.tick.mean`.

### 5.2 Arithmetic

**Gate** [A]: 500 runs × 9,000 ticks = 4.5 million ticks in 300 s. With W workers at efficiency e, the single-worker tick must be at most `300 s × W × e / 4.5 M`: 0.16 ms at W = 3, 0.27 ms at W = 5 (e = 0.8); 0.20 and 0.33 ms at e = 1 (shared 3.5).

**Per-tick estimate, F-platoon in batch mode** [E]:

| Part | ms per tick | Basis |
|---|---|---|
| M8 core, `log-only`, digest-only sink (movement, visibility, detection, perception, log text, SHA-256) | 0.15 | M8 section 5.2 |
| M10 modules on F-platoon (assumed) | 0.02 | Scaled from M10's 8 ms at 1,000 entities minus M8's 5 ms, × 50 / 1,000 |
| M11 scripted rules (assumed) | 0.04 | 0.5 ms for 200 rules × 100 units, scaled to about 30 rules × 50 units |
| Measure collectors (10 measures, 2 heatmaps) | 0.01 | 50 entities, one arena scan |
| Total | **0.22** | |

At 0.22 ms: 500 × 9,000 × 0.22 ms = 990 s of work; on 5 workers at 0.8, 248 s (passes); on 3 workers at 0.8, 413 s (misses by 38 %) [A]. The 4-core gate therefore depends on the levers in section 13 (R1), in this order: (1) `records-only` digest: hash the fixed binary record arena per segment instead of encoding JSONL text, saving the encoder share of the 0.15 ms (estimated 0.03 to 0.05 ms [E]); full runs compute the same record digest so regeneration stays verifiable; (2) M11 rule indexing tuned for small unit counts; (3) visibility levers of M8 R2. The figures are estimates until M8's measured per-tick cost exists; the gate is checked at task 13. The reference machine is a 4-core machine (AMD Ryzen 7 3700U: 4 physical cores, 8 SMT threads, 15 W; shared 3.5), so the 4-core gate is the one that applies to it: W = 3 counts physical cores, and SMT threads add no workers. The per-tick cost is first measured at M8 on that machine; the 300 s wall gate is measured over the whole 500-run batch on mains power, because a 15 W chip may lower its clock under sustained load. If the gate misses there after the levers, the measured time goes to the owner as a decision (question 6); the gate is not relaxed by this plan.

**Overheads per run** [E]: reset 0.2 ms; manifest digest a few microseconds; finalise measures under 0.1 ms; result write and journal append 0.05 ms. Under 0.03 % of a 2 s run. Warm-up: 900 ticks per worker once, about 0.2 s.

**Sensitivity cost** (k = 38 placeholders, S = 20, F-platoon at 2 s per run [E: 0.22 ms × 9,000]):

| Design | Runs | 3 workers (4 cores) | 5 workers (6 cores) |
|---|---|---|---|
| OAT, 2k + 1 = 77 points | 1,540 | 21 min | 13 min |
| Morris r = 10 with dummy, r(k + 2) = 400 points | 8,000 | 111 min | 67 min |
| LHS N = 380 | 7,600 | 106 min | 63 min |
| Nested P = 20, S = 100 | 2,000 | 28 min | 17 min |

[A: runs × 2 s / (W × 0.8)]. The setup screen shows this estimate before start, from a 300-tick timed calibration run on one worker (not digested).

**1,000 entities** (performance file 2.4): F-1000-typical at about 3.5 ms per tick with modules [E] is 31.5 s per run; 500 runs on 3 workers at 0.8 take about 1.8 hours [A]. Allowed, with the estimate shown; whether this is a supported case is an open question (13.4).

### 5.3 Memory [A unless marked]

| Item | Size |
|---|---|
| M2 fixed part | 28 MiB |
| Sim reservations, W = 3 / 5 (pair tables mostly untouched at platoon size; Windows commits the whole reservation, WASM-14) | 96 / 160 MiB |
| Tile pool: 5 × 5 km window 150 MiB, coarse tier 49 MiB, up to W + 1 mobility variants × 25 MiB (a variant is a `tileHash`; with weather, one for each distinct ground state in the versions as well; light and load add none) | 200 to 350 MiB |
| Work heap | 64 MiB |
| Worker isolates and heaps, about 40 MB each [E] | 120 / 200 MB |
| Results columns, journal, block grids (8,000 runs × 250 B; 4 grids × 160 KB × 2 per worker) | under 10 MB |
| **Batch process total** | **about 0.55 GB (W = 3) to 0.8 GB (W = 5) [E]** |

With the app at about 3.3 GB (shared 3.5), the total stays near 4.1 GB on 8 GB. If `freeBytesAtProbe` style checks at start find under 1.5 GB free, the batch starts with one worker fewer and says so (results unchanged). Renderer side: a 500-run results file is 125 KB; the stats worker holds the columns plus sorted copies, under 5 MB.

### 5.4 Patterns, gates and measurement

PERF-BAT-01 to -08 (one utility process, threads, warm workers reset by image, read-only shared terrain, one atomic counter with fixed slots, checkpoints, lean mode, 64-byte worker lines); PERF-DOD-05 and IMP-10 (collectors allocate nothing per tick); PERF-MEM-06 (transferred chart buffers); PERF-UI-08 (canvas charts from typed arrays prepared in a worker); PERF-MSR-03 (exact counters per batch). `batch:scaling` measures runs per second for 1 to W workers, efficiency `T1 / (N × TN)`, and records processor frequency where the platform exposes it (PERF-BAT-08). Wall times come from the bench harness running the CLI host in a child process; the app gate runs the same spec through the utility process from a Playwright-driven build.

---

## 6. Design patterns used

| Pattern | Where | Why | Deliberately not |
|---|---|---|---|
| Flyweight (STD-PAT-01, PERF-FLY-01) | Base `CompiledRun` shared by every point, points hold override patches; one `record_layout` per layout hash; read-only terrain and mobility tile sets shared by all workers; interned measure descriptors (type index to measure list) | Memory and compile time scale with differences, not points | Per-run objects of any kind (IMP-24); per-point copies of unchanged tables |
| Memento (STD-PAT-08) | `ResetImage` | Warm reset in microseconds | Caches: zeroed, not saved |
| Strategy (STD-PAT-03) | Design generators; interval methods; measure kinds; `VisKernels` (M8) | Chosen once per batch or figure | Per-run dispatch on design kind inside the loop |
| Registry (STD-PAT-07) | Measure kinds, design kinds, purposes, chart kinds | Explicit lists, fixed order | Side-effect registration |
| Value object | `BatchFigure` | A chart cannot show a number without n, interval and hash (SIM-VV-09) | Bare numbers in props |
| Ports and adapters (STD-PAT-06, -15) | `BatchThreads`, `BatchSink`, `ProgressJournal`, `ResultsSource` | Same core in CLI, utility process and tests | Service locators |
| Observer (STD-PAT-05) | `TickObserver` for collectors; progress events to the window | Read-only, after commit, cannot change results | Inside the tick schedule; no listener writes state |
| Command (STD-PAT-02) | Batch start, cancel and resume as IPC commands; the planner's comparison weights as scenario commands (M3 store) | Undoable criteria; logged control | |
| State machine | Batch lifecycle `idle → preparing → running ⇄ paused → reducing → complete | stopped | failed` (a hand-written reducer, as M6 chose for workflows) | Testable model-based (SIM-VV-07) | |

Not used, with reasons: Welford's float recurrence and t-digest (non-associative, order-dependent; SIM-MC-01); Arrow or Parquet in the app (DB-49); deck.gl aggregation layers (PERF-REN-08: one more library tied to MapLibre internals for a heatmap that is one texture); a chart library (section 8.3).

---

## 7. Interfaces

### 7.1 `@miltiadis/sim`

```ts
// Built at M8 (M8 7.1, runner/run-core.ts); repeated here for reference
export interface TickObserver {
  /** After record.emit of tick t; views are read-only and valid only during the call. */
  onTick(t: number, view: CommittedTickView): void;
  onEnd(endTick: number, endCode: number, view: CommittedTickView): void;
}
export interface SimulationDeps { /* M8 fields */ readonly observers?: readonly TickObserver[]; readonly simBase?: number }
export interface Simulation { /* M8 members */
  /** Restores `image` and reseeds for `replication`; asserts reset completeness in checked builds. */
  resetForReplication(image: ResetImage, replication: number): Result<void, RestoreError>;
}
export function buildResetImage(sim: Simulation): ResetImage;

// batch
export function compileBatch(spec: BatchSpecV1, inputs: RunCompileInputs): Result<CompiledBatch, BatchSetupError>;
export function estimateBatchCost(cb: CompiledBatch, usPerTick: number, workers: number): CostEstimate;
export interface BatchHost { readonly threads: BatchThreads; readonly sink: BatchSink; readonly journal: ProgressJournal;
  readonly progress: ProgressPort; readonly hasher: HasherFactory; readonly memory: WebAssembly.Memory; readonly kernels: KernelSet }
export function runBatch(cb: CompiledBatch, host: BatchHost, opts: { workers: number; resume: boolean }): Promise<Result<BatchResult, BatchError>>;
export interface BatchControl { cancel(): void; pauseWorker(w: number, paused: boolean): void }
export function batchWorkerMain(job: BatchWorkerJob, env: WorkerEnv): Promise<void>;   // entry for each thread
export function logOnlyDigestOfRun(runJson: Uint8Array, chainJsonl: Uint8Array, hasher: HasherFactory): Uint8Array;

// @miltiadis/sim/stats (pure; runs in Node, workers and tests)
export interface Moments { readonly n: number; readonly sum: bigint; readonly sumSq: bigint; readonly min: number; readonly max: number }
export function momentsOf(col: ArrayLike<number> | BigInt64Array, from: number, to: number, skip?: Uint8Array): Moments;
export function meanVar(m: Moments): { mean: number; variance: number };
export function wilson(k: number, n: number, confPermille: 900 | 950 | 990): Interval;
export function tMean(m: Moments, confPermille: 900 | 950 | 990): Interval;
export function percentileInterval(sorted: Float64Array, q: number, confPermille: number): { value: number; lo: number; hi: number; ranks: [number, number] };
export function bootstrap(stat: BootStat, data: BootData, seed: BatchSeed, statId: number, b?: 2000): Interval;
export function paired(a: Column, b: Column, kind: 'numeric' | 'share', conf: number): PairedResult;  // + varianceRatio
export function spreadDecomposition(perSet: readonly Moments[], s: number): { within: number; between: number };
export function tornado(rows: OatRows, stat: StatKind, seed: BatchSeed): TornadoBar[];
export function morris(ee: MorrisInput, seed: BatchSeed): MorrisRow[];          // muStar, sigma, intervals, dummy floor
export function spearman(x: Int32Array, y: Column, seed: BatchSeed, statId: number): Interval & { rho: number };
export interface BatchFigure<T> { readonly value: T; readonly n: number; readonly nCensored: number; readonly interval: Interval | null;
  readonly method: IntervalMethod; readonly confPermille: number; readonly assumptionHashes: readonly string[];
  readonly spread: 'chance' | 'parameter' | 'chance-and-parameter-separated'; readonly placeholder: boolean;
  readonly stoppedByRule: number | null; readonly captionKey: AnalyseCaptionKey }
```

### 7.2 Worker, utility and IPC messages

Utility process (`batch-runner.ts`, `utilityProcess.fork` by main; one batch at a time; Zod once per message, STD-TS-17): `{ op: 'start', spec: BatchSpecV1, resolved: { scenarioDir, packDir, outDir }, workers }`, `{ op: 'cancel' }`, `{ op: 'pause-worker', w, paused }`, `{ op: 'open-run', batchDir, runIndex }` → events `{ op: 'progress', done, kept, failed, checkpoint, stopAt, perTickUs, etaS }` (at most 4 per second), `{ op: 'checkpoint', q, n, targets: [measure, halfWidth][] }`, `{ op: 'done', batchId, batchDigest, status }`, `{ op: 'fault', code }`. Workers receive `{ op: 'job', module, memory, controlOffset, columns: SharedArrayBuffer[], points, images, w }` once.

IPC channels (`ipc-contract/batch.ts`; sender check and Zod both sides, STD-SEC-06; no channel takes a path, the scenario is named by its catalogue id):

| Channel | Request | Response |
|---|---|---|
| `batch:estimate` | `{ scenarioItem, specDraft }` | `{ runs, points, perRunS, wallS: { w3, w5 }, memoryMb, warnings }` |
| `batch:start` | `{ scenarioItem, spec: BatchSpecV1 without paths }` | `{ batchId }` |
| `batch:cancel`, `batch:resume` | `{ batchId }` | `{}` |
| `batch:list` | `{ scenarioItem?, cursor? }` | rows from `batch` (query 17 of R5) |
| `batch:open` | `{ batchId }` | `{ summary, manifestInputs, urls: { results, aggregates, layers[] } }` |
| `batch:openRun` | `{ batchId, runIndex } \| { batchId, median: measureKey, point }` | `{ runId }` |
| `batch:exportCsv`, `batch:exportReport` | `{ batchId, confPermille }` | `{ saved, bytes }` (main shows the dialog) |
| `analyse:runStatistics` | `{ runId, layoutHash }` | `{ url }` of `measures.<hash>.json` |
| Event `batch:progress` | | as the utility `progress` event |

`app://bundle/~batch/<batchId>/<file>` serves only the five file names of section 3.1 and `layers/*.hmg`, with ranged reads (M1 protocol handler), resolved by main from the catalogue.

### 7.3 Commands (`pnpm tools <command>`)

| Command | Does |
|---|---|
| `batch:run --spec <file> --out <dir> [--workers n] [--kernels ts\|wasm] [--checked]` | Run; print batch digest and a one-line summary |
| `batch:resume <batchDir>` | Continue from `progress.bin` |
| `batch:verify <batchDir> [--runs all\|sample:n] [--measures]` | Re-run runs and compare run digests (and measures from full logs) |
| `batch:report <batchDir> [--format md\|json\|csv] [--conf 950]` | Figures and intervals (same code as the app) |
| `batch:dump <batchDir> --results \| --layer <key>.<point> \| --journal` | Text views |
| `batch:open-run <batchDir> (--run i \| --median <measure> --point j)` | Regenerate a full run and check its log-only digest |
| `batch:design --spec <file>` | List points, overrides and run cost without running |
| `batch:scaling --fixture <name> [--max-workers n]` | Efficiency table for the gate |
| `stats:coverage [--samples 10000]` | Nightly coverage simulation (section 10.2) |

---

## 8. User interface

### 8.1 Screens (approved mock-ups)

| Screen | Layout | Components |
|---|---|---|
| **Monte Carlo batch** (`analyse/batch/:id`) | Setup panel left (`widgets/batch-setup`); results centre | Setup: pairing pickers, design picker, replications and stop rule, seed, workers, "Vary placeholder values" list (the design's parameters with their ranges and range source), measures, assumptions panel (M10, assumed), cost estimate, Run. Results: title line with runs kept of planned, wall time, assumption hash and stop note; the fixed banner; outcome-band shares with Wilson intervals; distribution cards (histogram with median marker and its interval); percentiles table (P10, median, P90 each with interval, runs); convergence chart; heatmap toggle (draws on the shared map); "Open median run", "Sensitivity" |
| **Run statistics** (`analyse/run/:id`) | Measures of one run, detail tables | Key figures (run count 1, no interval, labelled "one run"), first-detection table, field distributions, per-run heatmap |
| **Compare courses of action** (`analyse/compare`) | Pairings as columns | Box plots per pairing (P25 to P75 box, median line, P5 to P95 whiskers, each percentile's interval available in the table view); paired-difference panel with intervals and variance ratio; the planner's own weighted criteria matrix with batch figures shown beside as evidence ("Scores are yours", from the mock-up); no total is computed from batch figures |
| **Sensitivity panel** (`analyse/sensitivity/:id`, and embedded on Capability data tables, M3) | Tornado or Morris plane or LHS scatter | On a capability row: "ranks r of k for measure m in batch b (n runs)" with a link; ranks come from interval-sorted bars |
| **Result matrix** on Courses of action (M4 page) | Friendly courses of action as rows, enemy as columns | Median with percentile interval per measure per pairing, run count and hash in the caption, the banner sentence "Model results with placeholder values. Use them to ask questions, not as predictions." |

Every chart shows run count, interval, assumption hash and a spread chip ("chance only: same values, 500 seeds" or "parameter doubt over stated ranges"), with hatching that distinguishes the two so colour is not the only signal (STD-A11Y-03).

### 8.2 Stores and state

`entities/batch`: a vanilla Zustand store of batch rows and the open batch's summary; progress from `batch:progress` through the M0 frame bus (no React render per event, PERF-UI-03). Figures live in the stats worker; the page asks for chart arrays by figure id and receives transferred buffers held outside React and drawn by ref. Comparison weights and scores are scenario data through M3's command store (undoable, saved with the scenario).

### 8.3 Charts (`shared/charts`)

A small canvas kit, about 1,500 lines [E], for six chart kinds: histogram, box, interval dot plot, line with band, tornado, scatter. Chosen over a library because every chart must take a `BatchFigure` (enforced by types), draw hatching and the banner identically in the export, and stay offline and dependency-free; uPlot covers only lines and bars. Canvas from typed arrays, redraw only on change (PERF-REN-12), device-pixel-ratio aware.

### 8.4 Mouse, touch, keyboard, languages, accessibility

All controls 44 pixels (STD-A11Y-02). Chart marks are focusable through a roving cursor (arrow keys move between bars or points; Enter opens the detail); touch: tap selects, long-press opens the same detail card, nothing on hover only (SC 1.4.13). Each chart has a "Show as table" toggle giving every value with its interval and n (STD-A11Y-01), and an `aria-label` summary generated from the figure. Progress and checkpoint results are announced through a live region (SC 4.1.3); the convergence animation respects `prefers-reduced-motion`. English and Greek via ICU messages in the `analyse`, `batch-setup`, `sensitivity` namespaces; numbers formatted with `Intl.NumberFormat` in the interface only (Greek decimal comma), intervals as "33 (31–35)"; hashes, seeds and run indices never localised (STD-I18N-04). Greek labels may be longer: chart legends wrap, never clip.

---

## 9. Standards and comments

### 9.1 Rules that bite at M13

| Rule | Enforcement |
|---|---|
| No wall clock, `Math.random`, `Map`/`Set` iteration or float accumulation on digested paths (SIM-DET-02, SIM-KRN-09) | M0 and M8 lint extended to `sim/src/{batch,measures,design,stats}`; stats may use `Number` division and `Math.sqrt` only (allow-list) |
| No result may depend on completion order (SIM-MC-01, -03) | Fixed slots, index-ordered reduction; identity tests |
| Collectors are read-only (SIM-PER-01 spirit) | `Readonly` view types; checked-build digest-equality test |
| Wording (accuracy 12) | Lint over `analyse.*` messages for banned words in English and Greek |
| Every figure carries n, interval and hash (SIM-VV-09) | `BatchFigure` is the only chart prop type |
| Tags | `DETERMINISM:` on every ordering, rounding and stop decision; `THREAD:` on every shared word and column; `UNITS:` on measure values and ranges; `PERF:` naming a budget id; `INVARIANT:` on reset completeness and saturation; `ASSUMPTION(MEAS-…)` where applied |

### 9.2 Files added

- **README.md**: `sim/src/batch`, `sim/src/measures` (how to add a measure kind; read-only rule), `sim/src/design`, `sim/src/stats` (methods, references, what is digested and what is not), `tools/src/batch/host`; FSD slices `pages/analyse`, `widgets/batch-setup`, `widgets/batch-results`, `widgets/sensitivity-panel`, `widgets/coa-result-matrix`, `widgets/run-statistics`, `features/run-batch`, `features/compare-courses-of-action`, `features/open-batch-run`, `features/export-batch-report`, `entities/batch`, `shared/charts`, `shared/heatmap-layer`.
- **AGENTS.md** updates: `packages/sim/AGENTS.md` ("done" for batch work includes the 1/2/N identity test, `resume-equals-straight`, the app-and-Node digest golden; ask the owner before changing a `MEAS-*` assumption, the default confidence, the stop-rule defaults or any banner sentence); `packages/app/AGENTS.md` (charts take `BatchFigure` only).
- **Docs**: `docs/formats/batch-folder.md`, `results-brs1.md`, `heatmap-hmg1.md`, `progress-bpj1.md`; `docs/assumptions/measures.md`; `docs/statistics.md` (methods, coverage results, what each chart means); `docs/demos/m13.md`.
- **Decision records** (MADR, numbered at merge): columnar results file as truth (DB-48); stop rule on index-ordered prefixes, single and paired only; order-statistic percentiles with bootstrap fallback; reset by image with relocatable sim base; measures as data; Run statistics by verified re-simulation; utility process imports `@miltiadis/tools/batch-host`; own chart kit; heatmaps on WebGL2 without WebGPU; `records-only` digest lever (written only if adopted).

### 9.3 Example of a well-commented hot path (`packages/sim/src/batch/worker-loop.ts`)

```ts
/**
 * Runs batch replications on one worker thread until the batch is exhausted, stopped or cancelled.
 *
 * Contract: for every claimed run index `i < STOP_AT`, writes exactly one row `i` of every results
 * column and sets bit `i` of `doneBits`. Never writes another row, never reads another row.
 *
 * THREAD: one call per worker. Shared state is the control block (Atomics only) and the result
 *   columns (row ownership by run index). The sim reservation at `env.simBase` is private.
 * DETERMINISM: what a run computes depends only on (point, replication), never on this worker,
 *   on timing or on which runs came before it (reset by image; PERF-BAT-03). Results are therefore
 *   identical for 1, 2 and N workers, which `batch.identity.workers` tests.
 * PERF: no allocation per run or per tick after warm-up. Bench: batch.f-platoon.tick.mean.
 */
export async function runClaimLoop(env: WorkerEnv, job: BatchWorkerJob): Promise<void> {
  const ctl = env.control;                          // Int32Array over the batch control block
  const line = WORKER_LINE_BASE + 16 * env.worker;  // INVARIANT: 64-byte line per worker (PERF-BAT-08)
  for (;;) {
    if (Atomics.load(ctl, line + W_PAUSED) === 1) { await waitOnWake(ctl); continue; }
    // DETERMINISM: the retry list is drained before new indices so a host fault is re-run
    //   exactly once and in no other place (section 4.5).
    const i = takeRetry(ctl) ?? Atomics.add(ctl, NEXT_RUN, 1);
    // Runs at or beyond STOP_AT may still complete elsewhere; they are discarded by the coordinator.
    if (i >= job.totalRuns || i >= Atomics.load(ctl, STOP_AT) || Atomics.load(ctl, CANCEL) === 1) return;

    const point = job.pointOf(i), rep = job.replicationOf(i);   // fixed by the design order, not by us
    const reset = env.sim.resetForReplication(job.images[point]!, rep);
    if (!reset.ok) throw new InvariantError('batch.reset-failed', { run: i });
    env.measures.reset(point);                      // selectors and accumulators; no allocation

    Atomics.store(ctl, line + W_CURRENT_RUN, i);
    const out = await runToEnd(env.sim, NO_COMMANDS, () => Atomics.load(ctl, CANCEL) === 1);
    if (out.status === 'cancelled') return;        // partial run: nothing written, bit not set

    // UNITS: measure values in their declared units (ms, mm, count, amount); censored times
    //   hold the run's end time with the censoring bit set (ASSUMPTION(MEAS-CENSOR-V1)).
    env.measures.writeRow(env.columns, i);
    env.columns.status[i] = out.status === 'complete' ? 0 : 1;   // 1: deterministic failure, counted
    env.columns.endTick[i] = out.endTick;
    env.columns.runDigest.set(out.runDigest, i * 32);
    env.heatmaps.addRunToBlock(job.blockOf(rep));   // integer adds: order-free (section 4.5)

    // THREAD: the row is written before its done bit; Atomics.or is a full fence, so the
    //   coordinator that reads the bit sees the row (ECMAScript memory model, PERF-MEM-03).
    Atomics.or(env.doneBits, i >>> 5, 1 << (i & 31));
    Atomics.add(ctl, DONE_COUNT, 1);
    Atomics.notify(ctl, WAKE, 1);
  }
}
```

---

## 10. Test plan

**Test allowance** (`test-strategy.md` section 7): up to 60 new tests across all layers, of which up to 2 end-to-end journeys. `test-strategy.md` is binding and overrides this heading where they differ (shared decision 8): one guard tag per test; kernel tests on the Wasm set only, with one parity test per kernel over the property generators; 100 runs per property on pull requests and 10,000 nightly; the full digest matrix on pull requests that touch engine paths and on `main`, two runtimes on other pull requests; journeys by mouse on every pull request, by touch on a pull request only when they use a gesture, and every journey by touch on `main` and the milestone pull request. The end-to-end flows in this heading are written as at most 2 journeys; more needs reserve released by the owner, or redundant tests removed first.

Fixtures: F-platoon and F-company (M3) with a scripted enemy course of action (assumed, M11) and placeholder modules (assumed, M10); `F-batch-mini` (12 entities, 600 ticks, 2 pairings, 4 parameters) for fast property tests; synthetic response functions for statistics tests (no simulation).

### 10.1 Unit tests with expected values

| Case | Expected |
|---|---|
| Wilson 0 of 100, 95 % | [0, 0.036993] (accuracy 7: "3.7 %") |
| Wilson 50 of 100 | [0.403832, 0.596168] |
| Wilson 0 of 20; 20 of 20; 10 of 20 | [0, 0.161125]; [0.838875, 1]; [0.299298, 0.700702] |
| Wilson against Agresti-Coull, 10^4 random (k, n) | Wilson inside Agresti-Coull in every case (SIM-MC-04 oracle) |
| Median ranks, 95 % | n = 500: (228, 273); n = 100: (40, 61) |
| t interval, D = [1, 2, 3, 4, 5] | [1.036757, 4.963243] (t(4) = 2.776445) |
| Variance of [10^9+4, 10^9+7, 10^9+13, 10^9+16] | exactly 30 (naive float fails) |
| Paired A = [30, 34, 29, 41, 36], B = [27, 33, 25, 40, 31] | mean D 2.8, sd 1.788854, variance ratio 0.055459 |
| Spread: sets [1, 2, 3] and [5, 6, 7], S = 3 | within 1, between 7.666667 |
| Morris on y = 3·u1 + 0·u2 (u = position in the range, 0 to 1), no noise | μ*(u1) = 3, σ = 0; μ*(u2) = 0 |
| Spearman of a strictly increasing response | ρ = 1, interval [1, 1] |
| LHS N = 10, k = 5 | Each stratum used once per parameter; values at stratum centres |
| Levels with no range, base 1,000 | lo 750, hi 1,250, labelled arbitrary |
| `area-first-entry` on a straight approach at 1 m/s into a square 100 m ahead | 100,000 ms ± one tick |
| Censored first-time | Value = end time, bit set, excluded from mean, sorted last |
| `BRS1` and `HMG1` round trip; torn journal entry | Identical bytes; last entry dropped by CRC |
| Log-only digest of a regenerated full run | Equals the batch column-5 value |

### 10.2 Property, metamorphic and model-based tests

**Identity** (build plan): `F-batch-mini` and F-platoon 40 runs with 1, 2, 3 and 7 workers, and with random pause and resume points: identical `results.bin`, `aggregates.json`, layers and batch digest. **Reset**: run k on a reused worker equals run k in a fresh process for random k (PERF-BAT-03). **Stop rule**: with a stop rule and random completion orders (an inline scheduler that permutes), the same n and digest. **Collectors**: run digest with and without collectors equal; measures from collectors equal measures recomputed from a full run's log and track for 50 random runs. **CRN**: a pairing compared with itself gives D = 0 for every run. **Metamorphic**: adding a measure leaves every other column byte-identical; relabelling point order in a paired design permutes columns only. **Lifecycle**: model-based test of the batch state machine (start, pause, cancel, resume, fault) against a small reference model (SIM-VV-07). **Coverage** (nightly, `stats:coverage`): 10,000 synthetic samples from known binomial, normal, skewed and censored distributions; each interval's coverage within 1.5 points of nominal, the stop rule included (SIM-MC-04, -05); the report is committed.

### 10.3 Golden and parity

`batch:run` of F-platoon, 100 replications, `single`, and of `F-batch-mini` `paired` and `morris`: batch digests committed; equal on Node 24, Node 26 and the Electron utility process, Windows and Linux, with `--kernels ts` and `wasm` (demo of the build plan). `report.json` bytes equal from the CLI and the app's stats worker.

### 10.4 End-to-end (Playwright, by mouse and by touch)

Open F-platoon, Analyse, set up `single` with 20 replications, run, wait for done; check every chart shows "20 runs", an interval and the hash; open the median run (Review opens, M12); open Sensitivity of an OAT batch fixture and find the tornado; switch to Greek and check the banner; table view of each chart passes axe-core. Long-press on a tornado bar opens its detail card (touch project).

### 10.5 Catalogue and benchmarks

`0008_batch` applies on the M12 fixture database; delete and rebuild from batch folders gives identical rows (DB-42); a stale summary is reported. Budgets of section 5.1; counter and GC gates in CI; scaling and wall gates on the reference machine. Aggregate-company fixture: a 20-run batch completes (rules for every milestone).

---

## 11. Security and offline

New inputs: batch specs (Zod, size caps), results, heatmap and journal files read back by main, the utility process and the renderer (magic, version, header length, column bounds checked against file length before any view is made; a crafted header cannot make an out-of-range view; fuzz test). The renderer reaches batch files only through `app://bundle/~batch/<id>/` with a fixed file-name allow-list resolved by main from the catalogue (no path from the renderer, STD-SEC-06). CSV export: numeric fields only plus labels passed through `noFormulaLead` (STD-SEC-09). Worker threads get `resourceLimits` (old generation 256 MB) so a runaway run cannot take the process down. No network use; the zero-request test covers the utility process during a batch. No new dependency, npm or crate; the chart kit is our own code.

---

## 12. Work breakdown

| # | Task | Depends on |
|---|---|---|
| 1 | `domain` formats: spec (with its weather versions), manifest, summary, design point, measures, layout, `BRS1`, `HMG1`, `BPJ1`, aggregates; dump commands; frozen fixtures | M8 |
| 2 | Batch host over M8's observers, relocatable `simBase`, `buildResetImage` and `resetForReplication` (built at M8): W reservations, per-point images, reset-completeness check per run | 1 |
| 3 | Measure collectors and polygon test; equality with log-and-track recomputation | 2 |
| 4 | Batch memory layout, control block, `prepareBatchTerrain` with mobility variants | 2 |
| 5 | Coordinator (points over pairings and weather versions), worker loop, `@miltiadis/tools/batch-host`, `batch:run`, journal, cancel, resume; identity and reset tests | 3, 4 |
| 6 | Designs (paired, nested, OAT, Morris with dummy, LHS), `DESIGN-RNG-V1`, `batch:design` | 1 |
| 7 | Stop rule, reduction, histograms, heatmap blocks, batch digest, log-only digest of regenerated runs | 5 |
| **Stop A** | **Owner review: formats, determinism (identity, app and Node), measure set, measured per-tick cost against the 4-core gate and the lever chosen** | 1 to 7 |
| 8 | `@miltiadis/sim/stats`: moments, Wilson, t table generator, order statistics, bootstrap, paired, spread, sensitivity; coverage job | 1 |
| 9 | Utility process host, batch service, IPC, `app://` route, `0008_batch`, indexer | 5, 7 |
| 10 | Stats worker, `BatchFigure`, chart kit with table views | 8 |
| 11 | Pages and widgets (each figure names its weather version, and none is averaged over versions): Monte Carlo batch, Run statistics, Compare, Sensitivity, result matrix, capability-row rank; Greek | 9, 10 |
| 12 | Heatmap layer kind and shader | 7, 10 |
| 13 | Open-run flow to M12; Run statistics by verified re-simulation | 9 |
| 14 | Benchmarks, scaling, gates, tuning (levers of 13.1 R1 if needed) | 7 |
| 15 | Export (PDF report through M6, CSV), end-to-end tests, docs, decision records, demo | all |
| **Stop B** | **Owner review: screens and wording, statistics report, gates or stated shortfall** | 8 to 15 |

---

## 13. Risks, open questions and fallbacks

### 13.1 Risks

| # | Risk | Likelihood, impact | Fallback |
|---|---|---|---|
| R1 | 4-core gate missed (estimate 0.22 ms per tick against 0.16 ms) | High, medium | In order: `records-only` digest (section 5.2); M11 rule indexing for small unit counts; M8 visibility levers; then the measured time goes to the owner as a decision (question 6), never a silent relaxation. The reference machine has 4 physical cores, so the 6-core gate, expected to pass, does not cover it |
| R2 | Scaling below 0.8 from memory bandwidth or thermal limits | Medium, medium | Smaller pinned window by `VIS-LEVEL-V1`; fewer workers by measured knee; report frequency with the result |
| R3 | Reset misses a piece of state (results then depend on the worker) | Medium, high | Reset-completeness assertion per run in checked builds; reused-versus-fresh property test; fallback: recreate the `Simulation` per run (about 10 ms [E], 0.5 % of a run) |
| R4 | Memory: N sim reservations plus app exceed 8 GB comfort | Low, medium | Fewer workers at start; pair-table regions sized by a smaller `pairCap` class for batches (a layout variant with its own hash) |
| R5 | Users over-read placeholder spreads | High, high | Fixed banners and wording, `BatchFigure`, spread chips, dummy-factor floor; no totals, no winner |
| R6 | M10, M11 or M12 contracts differ from 13.2 | Medium, low | Changes confined to measure filters, setup refusals and the open-run hand-off |
| R7 | Sequential stopping lowers coverage | Medium, low | Minimum 100 replications, fixed checkpoints, coverage simulation with the rule; "stopped by rule at n" shown |

### 13.2 Assumptions about M9 to M12

- **M10**: slots run a stochastic or a manual resolver chosen per slot in the scenario or run spec; a batch requires stochastic for every slot and is refused otherwise (`batch.needs-manual-ruling`). Stocks are `state`-tagged columns in M8's reserved block with record types such as `stock/change` carrying integer fields; the assumptions panel is a widget M13 can embed with a list of (slot, module id, version, status); every module status enters the assumption hash as in M8.
- **M11**: scenario v5 holds `opforMode` (`none`, `scripted`, `red_cell`); a batch requires `none` or `scripted` (`batch.needs-red-cell` otherwise); enemy courses of action are selectable by id like friendly ones; rule firing is logged (`rule/fired`), so measures can count it.
- **M12**: a run is opened for review by run id (route `review/:runId` or an equivalent feature call); key events of a regenerated run are indexed by M12's own indexer.
- **M9**: regenerated runs are stored beside the scenario like interactive runs, and the run list shows `origin = 'batch'`.

### 13.3 Not verified

Every timing in section 5 (no M8 measurement yet); `worker_threads` in a utility process sharing one Wasm memory at W = 5 (M0 spike S-04 proves three); `R32UI` textures through the M2 layer on every target driver; Electron utility-process `resourceLimits` behaviour; the 40 MB per-worker heap estimate.

### 13.4 Open questions for the owner

1. Must batches run at 1,000 entities, and in what wall time? (Default: allowed with an estimate; about 1.8 hours for 500 runs on 4 cores.)
2. Accept 95 % as the default confidence and these stop-rule defaults: shares ± 5 points, medians ± 2 minutes, minimum 100, checkpoint every 50?
3. Accept "base ± 25 %, labelled arbitrary" where a capability row has no range?
4. Which measures should the default set contain beyond the generic ones of section 3.3?
5. May the CLI use every physical core, leaving none for other work?
6. If the 4-core gate is missed after the levers, is 0.22 ms per tick (about 7 minutes for 500 runs on 3 workers) acceptable?

---

## 14. Exit checklist

- [ ] `pnpm check` green on Windows and Linux, including the wording lint and the extended determinism lint.
- [ ] Identity test green: 1, 2, 3 and 7 workers, pause and resume, stop rule under permuted completion.
- [ ] Batch digest goldens equal on Node 24, Node 26 and the utility process, both systems, both kernel sets; `report.json` equal from CLI and app.
- [ ] Reused-versus-fresh reset test and reset-completeness assertion green; collectors-on equals collectors-off.
- [ ] Statistics unit tests of 10.1 green; coverage report committed.
- [ ] `0008_batch` migration and rebuild tests green.
- [ ] Gates of 5.1 met on the reference machine or the shortfall written with the lever chosen; scaling ≥ 0.8; counter and GC gates green.
- [ ] End-to-end by mouse and by touch green; every chart shows run count, interval, assumption hash and spread kind; axe-core clean.
- [ ] Docs, READMEs, AGENTS updates, decision records merged; both review stops held.

**Demo script (`docs/demos/m13.md`).** (1) `pnpm tools batch:run --spec fixtures/batches/f-platoon-single-100.json --out /tmp/b` and note the batch digest. (2) Open the app, Analyse, start the same spec; when done, compare the digest shown in the batch header with step 1. (3) Run it again with `--workers 1` and `--workers 3`: same digest. (4) In the app, open the median run and see it in Review. (5) Open the OAT fixture batch's Sensitivity: the tornado with intervals and the "arbitrary range" labels. (6) Open Compare courses of action on the paired fixture: paired differences with the variance ratio, the banner, and no declared winner. (7) `pnpm tools batch:report /tmp/b/batches/<id> --format md` and compare its figures with the screen.
