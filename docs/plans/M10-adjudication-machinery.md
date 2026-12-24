# M10 Adjudication machinery: technical plan

Written 10 December 2026. This plan follows `00-shared-decisions.md` (binding) and the approved build plan (`build-plan/01-milestones.md`, section "M10 Engagements and adjudication"). The build plan states the goal as "deliver the adjudication machinery and the module slots; the model content is the owner's", and lists model forms and real values as out of scope. This plan therefore describes generic software only: schemas, a module contract and its test kit, resolvers, logging, bookkeeping, user interface, tools and gates. Every module shipped by this milestone is a trivially fictional placeholder (it returns a constant or echoes a value from a table flagged as placeholder) that exists only to exercise the framework. Wherever the build plan says "the approved list of effects", this plan says "the owner's list of effect slots" and treats each slot as an opaque named module.

Evidence labels: **[F]** sourced fact, **[P]** probe result quoted from the research files (4-core cloud VM, not the target machine), **[A]** arithmetic shown here, **[E]** estimate to be confirmed by benchmark, **[U]** unverified. Rule and pattern ids (`STD-…`, `PERF-…`, `SIM-…`, `WASM-…`, `IMP-…`, `DB-…`) point into `research/R1` to `R5`.

**What this plan assumes.** The M0 to M8 plans are complete; their names, paths, formats and signatures are reused, above all M8's model interface (`ModelModule`), registry (`models/registry.ts`, `registry.gen.ts`), parameter binding (`bind-params.ts`), draw addressing (`drawWord`, `PURPOSES`, `AddressGuard`), effects wheel, log envelope and record arena, snapshot format, `0006_runs` and assumption document v2. The M9 plan is being written in parallel; everything assumed about it is marked "(assumed, M9)" at first use and collected in section 13.2. Abbreviations: API (application programming interface), ABI (binary interface of the Wasm module), CLI (command-line interface), DTO (data transfer object, a plain message shape), FSD (Feature-Sliced Design), IPC (inter-process communication), JSONL (JSON Lines), KAT (known-answer test), LOS (line of sight), SoA (structure of arrays), ADR (architecture decision record), UI (user interface), WCAG (Web Content Accessibility Guidelines).

---

## 1. Outcome and scope

### 1.1 Goal

At the end of M10 the engine can turn a request for adjudication into a logged ruling and a logged set of state changes, through one interface with two resolvers: a stochastic resolver that draws from an addressed random stream, and a manual resolver fed by an umpire through a panel (or by a script in tests and on the command line). Every request, proposal, draw, ruling and state change is a record in the M8 log. Modules plug into named slots, declare everything they read, draw and return, and must pass one contract kit; owner-supplied test vectors run through a command-line runner whose results feed a validation log. The assumptions panel shows, for every slot, the module id, version, status and validation state. No module content beyond fictional placeholders is written.

### 1.2 In scope

| # | Item | Build-plan source | Section |
|---|---|---|---|
| 1 | Request, proposal, ruling and outcome schemas as data; slot list and state-definition schemas | WP 1 | 3.2 to 3.5 |
| 2 | Module contract (declared inputs with units and ranges, declared draws, pure function, version, status, fictional flag, promises) and the contract kit with broken-module fixtures | WP 1; accuracy file section 11 | 4.3, 10.2 |
| 3 | Placeholder modules, each flagged fictional, plus the fictional fixture slot list | WP 2 | 4.9 |
| 4 | Resolver interface (Strategy) with stochastic and manual resolvers; ruling sources (panel, script, log) | WP 3; DR-12 | 4.4, 4.5 |
| 5 | Property: a manual ruling equal to the stochastic one gives identical later state | Tests | 4.5, 10.3 |
| 6 | Scheduled effects and follow-up requests on M8's effects wheel | Scope | 4.6 |
| 7 | Generic counters ("stocks"), state flags and enumerated states with "never negative" invariants and conservation checks | WP 4 | 4.7 |
| 8 | Every request, proposal, draw, ruling and effect logged; overrides record author and reason | Scope; data line | 3.6 |
| 9 | Umpire panel listing the inputs a module declares; accept, choose and override flows by mouse, keyboard and touch | WP 5; screen "Simulation: manual umpire, turn based" | 8 |
| 10 | Runner for owner-supplied test vectors (`tools`) and the validation log | WP 6; accuracy file section 10 | 3.9, 4.10 |
| 11 | Fixed placeholder banners and wording | Risks line | 8.4 |
| 12 | Assumptions panel: module id, version, status, validation, placeholder counts, tick length, visibility schedule, seed | Verification line; accuracy file section 12 | 8.3 |
| 13 | Database migration `0007_review` and the validation indexer; `n_overrides` filled | Shared 3.6; R5 | 3.10 |
| 14 | Extended digests: new golden fixtures with adjudication, layout v6, snapshot v2 | Golden test | 3.7, 10.4 |
| 15 | Second step-size study as a harness extension | Verification line | 4.11 |
| 16 | Tick budget 8 ms typical with modules at 1,000 entities | Gate | 5 |
| 17 | Dirty invalidation when an outcome changes an area that cached layers depend on | IMP-08 | 4.8 |

### 1.3 Out of scope

Every model form and every real value: what any slot computes, which inputs it should use, the weights it returns and the effects those imply are the owner's. Also out: the content of the owner's list of effect slots (this plan defines the file it arrives in and ships a fictional fixture list); run-time loading of module code (SIM-MOD-06: modules are built into module packs at build time); the scripted opposing force (M11, which reuses the action command added here); replay, key-event queries and branching (M12; M10 writes the records and snapshot sections they need); batch statistics (M13); recording validation entries from inside the app (CLI only at M10, section 13.4).

### 1.4 Changes against the build plan, and why

Nothing in the build plan's M10 section is dropped.

| # | Change | Why | Source |
|---|---|---|---|
| 1 | A request made at tick t is ruled at tick t + 1 in both modes (`ADJ-LOOKAHEAD-V1`); its effects commit in t + 1 | A manual ruling needs a pause between ticks (M9's lifecycle pauses only there), and identical timing in both modes is what makes "manual equal to stochastic gives identical later state" true by construction. It matches M8's one-tick command minimum | SIM-KRN-01; R3 SIM-WFL-01 (`paused why: 'ruling'`) |
| 2 | "A module slot for each effect in the approved list" becomes a slot list file (data) plus a generic placeholder module bound to every slot until the owner supplies one; a fictional fixture slot list exercises the framework meanwhile | Slots stay opaque to the code; the owner's list can arrive or change without engine changes | Build plan scope; open question for the owner |
| 3 | "Stock and state bookkeeping" becomes three generic stores: counters (`i32`, never negative, bounded by a capacity), state flags with declared engine hooks, and enumerated states | One set of invariants and tests covers any stock or state the owner names | Accuracy file section 9 (conservation) |
| 4 | Database migration `0007_review` (validation log index, event and note tables for M12) | The build plan has no database; shared 3.6 adds one | R5 DB-58; shared 3.9 item 3 |
| 5 | Owner test vectors also feed a validation log (`vectors_passed` per module content hash); any change to a module resets its status because status is keyed by content hash | Accuracy file section 10, steps 2, 3 and 7 | SIM-MOD-07 |
| 6 | Format versions (final numbers in build order: M8 3.8 for the layout, M8 3.11 for the run formats): run spec, manifest and summary v2; snapshot `SNP1` version 2 in the section ids M8 reserved (10 to 13); layout v6; assumption document v3; Wasm ABI 5 | New inputs and state must be digested and restorable | STD-SCHEMA-02 |
| 7 | IMP-08 made concrete for runs: area overlays raised by outcomes dirty only the visibility pair rows whose rays cross the changed tiles; the LOS walker reads an overlay height layer | Without it, an area change is either missed (wrong) or forces a full re-walk (slow) | IMP-08; R2 PERF-SPA-04 pitfall |
| 8 | Contract kit adds a cost report and an allocation check (warnings, not failures) | Owner modules run inside the 8 ms tick | PERF-DOD-05; IMP-10 |
| 9 | One optional owner review stop inside M10, after the engine side and before the panel | Confirms the slot list file and the contract before user-interface work builds on them | PA-10 spirit; open question |

Effect on size: the build plan calls M10 L. Items 6 and 7 add about 10 % [E]; item 2 removes the need for per-slot engine code.

### 1.5 What M10 receives and hands on

| From | Used for |
|---|---|
| M3 | Capability tables (values and history CSV), units list and scales, `user.displayName` setting, canonical writers, fixtures F-platoon, F-company, F-1000-typical, F-1000-dense |
| M5 | `PassabilityMask`, derived tile kinds in M2's page table (kinds 5 to 36 taken) |
| M7 | `SystemSpec`, `validateSchedule`, layout generator, entity store and id order |
| M8 | `ModelModule`, registry and `registry.gen.ts`, `bindParams`, `drawWord`, `PURPOSES`, `AddressGuard`, `ENG-RATE-V1`, effects wheel, record arena and log encoder, `SNP1`, chain, `RunSink`, `createSimulation`, `sim:*` tools, `models:kit` subset, `0006_runs` (`module.validation`, `run.n_overrides`), assumption document v2, visibility pair table and `VisParams`, `sk_vis_*` |
| M9 (assumed) | Worker protocol, run lifecycle reducer with `paused { why: 'ruling' }`, turn-based mode, Simulate page, event inspector, order menu by right-click and long-press, view mode (umpire or one side) and the side filter, frame-batched store writes |

| To | Part |
|---|---|
| M11 | `order/act` command for rules to request actions; `SideView` readers of own counters, flags and states; schedule position of `adj.request` after the M11 rules row |
| M12 | `adj/*` records and their `vis` masks; snapshot sections 10 and 11 (pending requests, areas); key-event candidates (`adj/ruling` overrides, flag hooks); `0007_review` tables; branching with pending requests |
| M13 | Stochastic-only batch rule (manual slots refused); per-slot outcome counts as summary measures; common random numbers by addressing |
| M14 | Module packs inside the installer; action commands in tactic recordings |

---

## 2. Architecture

### 2.1 Packages, crates and slices

| Unit | Role in M10 | New or changed |
|---|---|---|
| `domain` | Schemas: slot list, state definitions, area definitions, request, proposal, ruling, effect operations, vector file, validation log, module-pack manifest; record types `adj/*`; purposes 3 and 4; run spec, manifest and summary v2; assumption document v3; layout v4 | Changed |
| `sim` | `adjudication/` (triggers, input providers, input builder, pending table, proposal call, resolvers, ruling sources, effect application, counters, flags, states, areas, invalidation, checks); four schedule rows; placeholder modules; full contract kit, broken modules, vector runner core | Changed (most of M10) |
| `crates/tk-core` | LOS walker reads an optional overlay height tile | Changed (one branch per tile crossing) |
| `crates/sk-core` | `vis/dirty.rs`: mark pair rows whose segment crosses changed rectangles | Changed |
| `crates/kernels-wasm` | Export `sk_vis_dirty_rects`; `VisParams` overlay fields; ABI 5 | Changed |
| `tools` | `adj:vectors`, `modules:pack`, `modules:kit` (full), `validation:append`, `sim:run --rulings`, `sim:step-study` adjudication measures, fixtures | Changed |
| `app` | Slices below; migration `0007_review`; validation indexer; run indexer v2 | Changed |

FSD slices in `app` (STD-FSD):

| Slice | Layer | Content |
|---|---|---|
| `entities/adjudication` | entities | Store of pending-request DTOs, slot labels, formatting of declared input values with units; read-only model |
| `features/rule-on-request` | features | Accept, choose and override actions; reason and author form; ruling validation; undo before resume |
| `features/set-adjudication-mode` | features | Per-slot stochastic or manual toggle (umpire view only) |
| `widgets/umpire-panel` | widgets | Turn header, request queue, request card, declared-inputs table, candidates, ruling bar |
| `widgets/assumptions-panel` | widgets | Module list with status and validation, placeholder counts, run constants, assumption hash |
| `shared/ui/placeholder-banner` | shared | Fixed banner; text cannot be configured |
| `features/issue-order` (M9, extended) | features | "Action" submenu listing slots that accept commands |
| `pages/simulate` (M9, extended) | pages | Right-hand panel slot hosts the umpire panel in umpire view |

No new package: owner modules live in `packages/sim/src/models/owner/` (empty at M10 except its README), behind a lint boundary, and are built into the module pack by `tools modules:pack` (SIM-MOD-06).

### 2.2 Processes and threads

| Host | Thread | M10 work |
|---|---|---|
| Renderer | Main (React) | Umpire panel, assumptions panel, order menu; never runs a module |
| Renderer | Sim worker (M7, M9) | Every adjudication row of the tick; pending table; ruling intake from the panel; posts pending DTOs only in umpire view |
| Renderer | Terrain workers | Unchanged; walk helpers read the overlay tile through shared memory |
| Main | Database thread | `0007_review`; validation indexer; run indexer v2 |
| Utility process, CLI | Main | Same run core; rulings from a script file; vector runner and kit in the CLI |

THREAD rule: the pending table, the outcome buffer and the effect arena are owned by the sim thread; walk helpers read only `VisParams`, the pair table and tiles, as in M8.

### 2.3 Ports (STD-PAT-06, STD-PAT-15)

| Port | Purpose | Adapters |
|---|---|---|
| `RulingSource` | Supplies manual rulings for pending requests at tick t + 1 | Panel (worker message queue), script (JSONL file), log (the `adj/ruling` input records of a run, for `sim:verify`), test arrays |
| `ModuleRegistry` (M8) | Modules by slot | Module pack list; broken-module fixtures in tests |
| `ValidationRepository` | Reads and appends validation log entries | Node file adapter in `tools`; read-only IPC adapter in `app`; in-memory for tests |
| `RunSink` (M8) | Objects and run files | Unchanged; `rulings.meta.jsonl` added to `writeRunFile` names |

### 2.4 Module map

```
packages/domain/src/adjudication/
  slot-list.ts          SlotListV1, SlotDefV1 (Zod); slot index = position in the list sorted by id
  state-defs.ts         StateDefsV1: CounterDef, FlagDef, EnumStateDef, AreaDef
  request.ts            AdjRequestV1 (log data shape), RequestOrigin, ProviderId catalogue
  proposal.ts           ProposalV1, CandidateV1, WeightKind
  effect-ops.ts         EffectOpV1 union, allowed-op sets, canonical op encoding
  ruling.ts             RulingInputV1 (panel and script), RulingRecordV1 (log)
  vectors.ts            VectorFileHeaderV1, VectorCaseV1
  validation-log.ts     ValidationEntryV1, entryHash, chain rule
  module-pack.ts        ModulePackManifestV1
packages/domain/src/run/run-spec.ts, run-manifest.ts, run-summary.ts   v2 (v1 upcasters kept)
packages/domain/src/run/log-types.ts            + adj/* descriptors
packages/domain/src/rng/purposes.ts             + 3 adjudication.select, 4 adjudication.module
packages/domain/src/assumption/assumption-v3.ts AssumptionDocV3, assumptionHashV3
packages/domain/src/layout/sim-regions.layout.ts  layout v6: sim.adj region, overlay fields
packages/domain/fixtures/adjudication/          fixture-slots.json, fixture-state-defs.json, vectors/*.jsonl
packages/sim/src/adjudication/
  compile.ts            slot list + state defs + registry + bindings -> CompiledAdjudication (frozen, flyweight)
  triggers.ts           due actions, due follow-ups, periodic triggers -> canonical request list
  providers.ts          ProviderId -> integer readout (switch on id); units per provider
  input-builder.ts      per-slot compiled provider list; fills the slot's preallocated input record
  pending-table.ts      SoA arena of pending requests and proposals (snapshot section 10)
  propose.ts            calls the slot's module once per request in canonical order; checks the proposal
  resolvers/resolver.ts       Resolver interface (Strategy)
  resolvers/stochastic.ts     ADJ-SELECT-V1
  resolvers/manual.ts         validates and applies RulingInputV1; author and reason rules
  ruling-sources.ts     panel queue, script reader, log reader
  outcome-buffer.ts     effect arena filled in adj.rule, drained in adj.apply
  apply-effects.ts      exhaustive switch over EffectOpV1 (ADJ-ORDER-V1, ADJ-UNDERFLOW-V1)
  counters.ts, flags.ts, states.ts, areas.ts
  invalidate.ts         changed tiles -> overlay tiles, dirty rectangles for sk_vis_dirty_rects
  checks.ts             checked-build invariants (SIM-VV-03 list, extended)
packages/sim/src/kernel/systems/adj-rule.ts, adj-request.ts, adj-apply.ts, adj-check.ts
packages/sim/src/models/placeholder/constant.fictional.ts, table-echo.fictional.ts, rate-echo.fictional.ts
packages/sim/src/models/owner/README.md         where owner modules go; rules; how to run the kit
packages/sim/src/testing/contract-kit.ts        full SIM-MOD-04 (replaces the M8 subset)
packages/sim/src/testing/broken-modules.ts, arbitraries.ts, vector-runner.ts, manual-equals-stochastic.ts
crates/tk-core/src/los/overlay.rs               overlay height lookup per tile crossing
crates/sk-core/src/vis/dirty.rs
packages/tools/src/cli/adj-vectors.ts, modules-pack.ts, validation-append.ts
packages/app/src/entities/adjudication/, features/rule-on-request/, features/set-adjudication-mode/,
  widgets/umpire-panel/, widgets/assumptions-panel/, shared/ui/placeholder-banner/
packages/app/src/main/storage/migrations/0007_review.sql
packages/app/src/main/storage/indexers/validation-indexer.ts, run-indexer.ts (v2)
```

### 2.5 Data flow

**Run start.** `compileRun` (M8) also reads the slot list and state definitions from the module pack (or the fixture set), compiles them with the registry and bindings into a frozen `CompiledAdjudication`, puts their hashes into the manifest and the assumption document v3, initialises counters and records each slot's starting mode.

**Tick t, intent phase.** `adj.request` turns due actions, follow-ups and periodic triggers into requests, calls each slot's module and stores request and proposal in the pending table (section 4.2). If a manual slot has a pending request, `step()` reports `awaiting > 0` and M9 pauses with `why: 'ruling'` (assumed, M9). **Between ticks** the panel, a script or the log supplies rulings. **Tick t + 1.** `adj.rule` (read phase) resolves every pending request; `adj.apply` (commit) applies the outcomes and schedules delayed ones; changed areas dirty the visibility pairs that `vis.service` re-walks at t + 2 (sections 4.4 to 4.8).

---

## 3. Data design

All rules of M8 section 3 hold: little-endian binary, canonical text (M3 section 3.1), integers only in digested bytes, no wall time, path, host or locale-formatted number under a digest (SIM-LOG-10). Free text (ruling reasons, author names) is NFC UTF-8, at most 500 code points for a reason and 60 for an author (M3's `user.displayName` limit), control characters other than LF rejected, stored as JSON strings.

### 3.1 Vocabulary

| Term | Meaning in the software |
|---|---|
| Slot | A named place where one module plugs in. Defined by the slot list; opaque to the engine apart from its declared triggers, subjects, outcome codes and allowed effect operations |
| Request | One call for adjudication: a slot, an actor entity, 0 to 16 subject entities, an origin, and the input record built from state at tick t |
| Proposal | The module's output for one request: 1 to 8 candidates, each an outcome code, a weight and a list of effect operations |
| Ruling | The choice of one candidate (or, for an override, a replacement list of effect operations), by the stochastic or the manual resolver |
| Outcome | The effect operations of the ruling, applied in commit or scheduled on the wheel |
| Effect operation | One generic state change: counter add or transfer, flag set or clear, enumerated state set, area set or clear, follow-up request, note |

### 3.2 Slot list (`domain/src/adjudication/slot-list.ts`)

```ts
export const SlotId = z.string().regex(/^[a-z][a-z0-9-]*(\.[a-z0-9-]+){1,3}$/).max(64);
export const EffectOpCode = z.enum(['counter.add', 'counter.transfer', 'flag.set', 'flag.clear',
  'enum.set', 'area.set', 'area.clear', 'follow-up', 'note']);
export const InputDeclV1 = z.strictObject({
  name: AsciiKey,                                   // field name the module reads
  provider: ProviderId,                             // section 4.2 catalogue
  role: z.enum(['actor', 'subject0', 'request']),
  ref: AsciiKey.nullable(),                         // counter, flag or enum id for state.* providers
  unit: EngineUnit,                                 // mm, ms, permille, count, class, bool, bam16, micro-per-s
  min: z.int(), max: z.int(),                       // INVARIANT: checked on every built record (checked builds)
});
export const SlotDefV1 = z.strictObject({
  id: SlotId, label: Localised, description: Localised,
  triggers: z.array(z.enum(['command', 'follow-up', 'periodic'])).min(1).max(3),
  periodic: z.strictObject({ everyMs: z.int().min(1_000).max(3_600_000),
    actorFlag: FlagId.nullable(), actorTypeClass: z.int().min(0).max(255).nullable() }).nullable(),
  subjects: z.strictObject({ min: z.int().min(0).max(16), max: z.int().min(0).max(16),
    relation: z.enum(['any', 'same-side', 'opposing']), requiresTrack: z.boolean(),
    maxRangeMm: z.int().min(0).max(100_000_000).nullable() }),
  actorExcludedFlags: z.array(FlagId).max(24),     // precondition: refused if any is set
  outcomes: z.array(z.strictObject({ code: AsciiKey, label: Localised })).min(1).max(8),
  weightKind: z.enum(['chance', 'rate']),           // 'rate' requires exactly two outcomes (section 4.4)
  allowedOps: z.array(EffectOpCode).max(9),
  maxOpsPerCandidate: z.int().min(0).max(16),
  defaultMode: z.enum(['stochastic', 'manual']), manualAllowed: z.boolean(),
  visibility: z.strictObject({ effects: z.enum(['owner-side', 'umpire']), areas: z.enum(['all', 'umpire']) }),
  maxRequestsPerTick: z.int().min(1).max(4_096),
});
export const SlotListV1 = z.strictObject({
  kind: z.literal('adj-slot-list'), schemaVersion: z.literal(1),
  origin: z.enum(['owner', 'fixture']), fictional: z.boolean(),
  slots: z.array(SlotDefV1).max(64),                // sorted by id; slot index = position (DETERMINISM)
});
```

The slot list is data. The owner's list arrives as `packages/sim/src/models/owner/slot-list.json` (empty `slots` until supplied); the fixture list `domain/fixtures/adjudication/fixture-slots.json` has `origin: 'fixture'`, `fictional: true` and three slots, `fixture.alpha` (command trigger, chance, counter and flag operations), `fixture.beta` (periodic and follow-up triggers, rate) and `fixture.gamma` (command trigger, area operations). Each slot names an input list per module, not per slot: the module declares its inputs (section 4.3), and `compile.ts` checks each declared input against the provider catalogue.

### 3.3 State definitions (`state-defs.ts`)

```ts
export const CounterDefV1 = z.strictObject({ id: AsciiKey, label: Localised,
  capacity: TableRef, initial: TableRef,           // TableRef = { table, col }; row = entity type key
  underflow: z.enum(['refuse-op', 'clamp']) });     // ADJ-UNDERFLOW-V1 default 'refuse-op'
export const FlagDefV1 = z.strictObject({ id: AsciiKey, label: Localised, bit: z.int().min(8).max(31),
  hooks: z.array(z.enum(['no-move', 'no-observe', 'not-observable', 'absent'])).max(4) });
export const EnumStateDefV1 = z.strictObject({ id: AsciiKey, label: Localised,
  values: z.array(AsciiKey).min(2).max(16) });     // value 0 is the initial value
export const AreaDefV1 = z.strictObject({ code: AsciiKey, label: Localised,
  visAdd: TableRef.nullable(),                      // height added above the surface, unit m, stored in dm
  impassable: z.boolean(), maxDurationMs: z.int().min(0).max(86_400_000) });
export const StateDefsV1 = z.strictObject({ kind: z.literal('adj-state-defs'), schemaVersion: z.literal(1),
  counters: z.array(CounterDefV1).max(8), flags: z.array(FlagDefV1).max(24),
  enums: z.array(EnumStateDefV1).max(4), areas: z.array(AreaDefV1).max(16) });   // each sorted by id or code
```

Hooks are the only engine meaning a flag can carry, and each is plain software behaviour: `no-move` (movement intent keeps the entity still), `no-observe` (the visibility service does not use it as an observer), `not-observable` (not used as a target), `absent` (presence cleared, as if removed). Flag bits 0 to 7 stay M7's and M8's. Capacities and initial values come from capability tables (`adj-counters`, rows `<type>.<counter>`, columns `capacity` and `initial`, unit `count`); area heights from `adj-areas` (row `<code>`, column `vis_add`, unit `m`). In the fixture set every row is `placeholder` and the table template is flagged fictional.

### 3.4 Proposals and effect operations (`proposal.ts`, `effect-ops.ts`)

A module never sees an entity id (SIM-MOD-01). Its effect operations name entities by role: 0 is the actor, 1 to 16 are subjects in request order; the engine resolves roles to stable ids.

```ts
export type EffectOpV1 =
  | { op: 'counter.add'; role: number; counter: number; delta: number; delayMs: number }
  | { op: 'counter.transfer'; fromRole: number; toRole: number; counter: number; amount: number; delayMs: number }
  | { op: 'flag.set' | 'flag.clear'; role: number; flag: number; delayMs: number }
  | { op: 'enum.set'; role: number; state: number; value: number; delayMs: number }
  | { op: 'area.set'; code: number; shape: 0 | 1; a: number; b: number; c: number; d: number;  // 0 rect x0,y0,x1,y1 mm offsets from the actor; 1 circle dx,dy,r,0
      durationMs: number; delayMs: number }
  | { op: 'area.clear'; code: number; role: number; delayMs: number }   // clears areas of this code raised by role's requests
  | { op: 'follow-up'; slot: number; subjectRoles: number; delayMs: number }   // bit mask of roles carried over
  | { op: 'note'; code: number; delayMs: number };                            // no state change; logged only
export interface CandidateV1 { code: number; weight: number; ops: readonly EffectOpV1[] }
export interface ProposalV1 { kind: 'chance' | 'rate'; exposureMs: number; candidates: readonly CandidateV1[] }
```

Bounds, checked by `propose.ts` on every proposal in checked builds and by the contract kit always: `delta`, `amount` in [−2^30, 2^30]; `delayMs`, `durationMs` in [0, 86,400,000]; area offsets within ±20,000,000 mm, radius at most 5,000,000 mm; `code` below the slot's outcome count; op codes in `allowedOps`; at most `maxOpsPerCandidate` ops. For `kind: 'chance'`, weights are integers in units of 2^−32 summing to exactly 4,294,967,296 (exact in a double). For `kind: 'rate'`, exactly two candidates: candidate 1 carries a rate in micro-events per second, candidate 0 has weight 0, and the engine converts with `ENG-RATE-V1` over `exposureMs` (section 4.4). A module therefore states rates and durations and never a tick count (PA-5 rule 1).

**Binary form in the worker.** The pending table (`pending-table.ts`) is a set of typed arrays with capacity 8,192 requests: `reqId u32`, `tick u32`, `slot u8`, `mode u8`, `origin u8`, `nSubj u8`, `state u8` (0 pending, 1 ruled, 2 applied), `modelPick i8`, `word u32`, `actor u32`, `originRef u32`, `subjOff u32`, `inputOff u32`, `candOff u32`, `nCand u8`. Subjects: `u32 × 16` per request. Inputs: `i32 × 32` per request. Candidates: `weight f64` (integer-valued), `code u8`, `nOps u8`, `opOff u32`. Effect operations live in an `Int32Array` arena of 65,536 records × 8 words: `[opCode, roleOrSlot, key, value, delayMs, aux0, aux1, aux2]`. Memory [A]: 8,192 × (48 + 64 + 128) B + 65,536 candidates × 16 B + 65,536 ops × 32 B ≈ 1.9 + 1.0 + 2.0 MiB, about 5 MiB of worker heap, allocated once at run start. A request whose proposal does not fit the remaining arena is refused with `pending.cap`, deterministically.

### 3.5 Rulings (`ruling.ts`)

```ts
/** What the panel, a script or the log supplies for one pending request in a manual slot. */
export const RulingInputV1 = z.strictObject({
  req: z.int().min(0),                               // reqId of a pending request
  action: z.enum(['accept', 'choose', 'override', 'draw']),   // 'draw' = "resolve with the module", by the umpire
  pick: z.int().min(0).max(7).nullable(),            // required for 'choose'
  ops: z.array(EffectOpV1Schema).max(16).nullable(), // required for 'override'; slot's allowedOps only
  author: UserText(60), reason: UserText(500),
}).superRefine(requireAuthorAndReasonFor(['choose', 'override']));
```

`accept` takes the candidate the stochastic resolver selects (`modelPick`, shown on the panel); `draw` is the same selection made explicit by the umpire (logged as such); `choose` takes another candidate; `override` replaces the effect list. Reason and author are required for `choose` and `override` and optional for `accept` and `draw`. A run with manual slots records each ruling as an input record (section 3.6) and its wall time only in `runs/<runId>/rulings.meta.jsonl` (`{ req, wallMs }`), outside every digest, so the audit trail has a time without breaking reproducibility.

### 3.6 Log records added (`domain/src/run/log-types.ts`)

Envelope, ordering and `seq` rules are M8's (section 3.3 there). Within a tick, adjudication records follow their schedule row and, inside a row, ascending `reqId`, then local index.

| Type | Kind | Vis | Data | Cause |
|---|---|---|---|---|
| `adj/request` | derived | 0 | `req`, `slot`, `mod` (module index), `origin` (0 follow-up, 1 command, 2 periodic), `originRef` (seq of `cmd/issued` or of the parent `adj/ruling`, or the period index), `actor`, `subjects` (ids), `inputs` (integers in declared order), `bind` (binding-list index) | `cmd/effective` or parent ruling; none for periodic |
| `adj/request-refused` | derived | actor's side | `slot`, `actorTrack` or `actor` (own side), `code` (`subject.not-perceived`, `subject.out-of-range`, `actor.excluded`, `slot.per-tick-cap`, `pending.cap`, `subject.track-lost`) | as above |
| `adj/proposal` | derived | 0 | `req`, `kind`, `exposureMs`, `codes`, `weights`, `nOps` per candidate, `ops` (flattened 8-word records) | `adj/request` |
| `adj/draw` | derived | 0 | `req`, `purpose`, `owner`, `subject`, `attempt`, `word`, `thresholds` (cumulative), `pick` | `adj/request` |
| `adj/ruling` | **derived** when stochastic, **input** when manual | 0 | `req`, `resolver` (`stochastic` or `manual`), `action` (`draw`, `accept`, `choose`, `override`), `pick` (−1 for override), `modelPick`, `author`, `reason`, `ops` (override only) | `adj/request` |
| `adj/effect` | derived | owner side of the entity, or 0 per slot setting | `req`, `op`, `entity`, `key`, `before`, `after` | `adj/ruling` |
| `adj/effect-refused` | derived | 0 | `req`, `op`, `entity`, `code` (`counter.underflow`, `counter.over-capacity`, `entity.absent`, `area.cap`) | `adj/ruling` |
| `adj/area` | derived | all or 0 per slot | `area`, `code`, `x0`, `y0`, `x1`, `y1` (cell-aligned mm), `untilMs`, `set` (1 set, 0 cleared or expired) | `adj/ruling` or none (expiry) |
| `adj/mode` | input | 0 | `slot`, `mode` | none |
| `adj/pending-at-end` | derived | 0 | `count`, `reqs` | none |

`adj/draw` and `adj/ruling` are written at the same positions in both modes (section 4.5). Every derived adjudication record names its cause (SIM-LOG-02). `CommandInput` (M8) gains two kinds: `order/act { side, source, sourceSeq, unit | entity, slot, subjects: track ids (side view) or entity ids (umpire view), notBeforeMs }` and `umpire/set-mode { slot, mode }`; the second is accepted only from the umpire view and the CLI.

### 3.7 Shared memory layout v6 and snapshot `SNP1` version 2

Layout v6 is the last version in M8 section 3.8's final table (v5 is M8's); offsets here are relative to the sim reservation base.

**Region `sim.adj`** takes M8's reserved megabyte at offset 31 MiB of the sim reservation:

| Offset | Size | Content | Tag |
|---|---|---|---|
| 0 | 131,072 B | `counters i32 [8][4,096]` | state |
| 131,072 | 16,384 B | `adjFlags u32 [4,096]` (bits 8 to 31 owner-declared) | state |
| 147,456 | 16,384 B | `enums u8 [4][4,096]` | state |
| 163,840 | 8,192 B | Area table: 256 × 32 B (`id u32`, `code u8`, `ownerSlot u8`, `pad u16`, `x0 y0 x1 y1 i32`, `untilMs i32`, `raisedBy u32`) | state |
| 172,032 | 32,768 B | `capacity i32 [1,024 types][8]` (flyweight per type, PERF-FLY-01) | const |
| 204,800 | 1,024 B | Overlay tile index: 64 × 16 B (`tileRef u32`, `slot u32`, `rev u32`, pad) | cache |
| 205,824 | 4,096 B | Dirty rectangles: 256 × 16 B (`x0 y0 x1 y1 i32`, mm) | cache |
| 209,920 | rest | Reserved | |

M8's reserved `u8` block in `sim.store` (offset 368,704) gives one column, `hookMask u8` (cache): bit 0 no-move, 1 no-observe, 2 not-observable, 3 absent, recomputed from `adjFlags` in `adj.apply`. Rust reads `hookMask`, never the flag definitions. `VisParams` gains `hookMaskOff`, `overlayKind` (37), `overlayIndexOff`, `dirtyRectOff`, `dirtyRectCount`; layout hash and ABI version change (layout v6, ABI 5).

**Overlay tile kind 37** (`ovl.run`) is registered in M2's derived page table (kinds 4 to 51; M5 holds 5 to 36): `u8 [512 × 512]` decimetres added above the surface, 256 KiB, a half-block of the tile pool. A tile with no area is the page-table constant 0 (no slot; PERF-FLY-07). At most 64 overlay tiles per run (16 MiB) [A].

**Snapshot version 2.** Header version 2; sections 1 to 9 unchanged; new sections, each in ascending id order:

| Id | Section | Content |
|---|---|---|
| 10 | `adjPending` | Every request with state 0: header fields, subjects, inputs, candidates and their ops, `word`, `modelPick` |
| 11 | `adjAreas` | Area table entries with `id ≠ 0` |
| 12 | `adjModes` | Mode per slot index |
| 13 | `adjColumns` | `counters`, `adjFlags`, `enums` in stable-id order (generated from the layout tags) |
| 9 | `counters` (extended) | + next `reqId`, next area id |

Overlay tiles, the dirty list and `hookMask` are caches rebuilt on restore from sections 11 and 13. A reader of version 1 snapshots treats adjudication as absent (frozen fixture kept, M8 rule).

### 3.8 Run spec, manifest, summary and assumption document

```ts
// run-spec.ts v2 = v1 plus:
adjudication: z.strictObject({
  set: z.enum(['none', 'fixture', 'owner']),          // which slot list and state definitions
  modes: z.array(z.tuple([SlotId, z.enum(['stochastic', 'manual'])])).max(64),   // overrides of defaultMode
  rulingsPath: z.string().max(1024).nullable(),      // JSONL of RulingInputV1 with a `tick` field (CLI, tests)
}),
// run-manifest.ts v2: inputs gain
adjudication: z.strictObject({ slotListHash: Hex64, stateDefsHash: Hex64, modulePackHash: Hex64,
  slots: z.array(z.tuple([SlotId, z.int(), z.enum(['stochastic', 'manual'])])) }),   // [id, index, mode at start]
// run-summary.ts v2 gains
adjudication: z.strictObject({ requests: Count, refused: Count, effects: Count, effectsRefused: Count,
  rulings: z.strictObject({ stochastic: Count, draw: Count, accept: Count, choose: Count, override: Count }),
  pendingAtEnd: Count, bySlot: z.array(z.tuple([SlotId, Count, z.array(Count)])) }),   // outcome counts per slot
nOverrides: Count,                                    // choose + override; fills run.n_overrides
```

`AssumptionDocV3` = v2 plus `adjudication: { slotListHash, stateDefsHash, areaDefsHash }` and the `ADJ-*` ids in `engine.named`; `assumptionHashV3` is computed in `domain` from canonical bytes (R5 D7). Modes and rulings are not assumptions; a run with manual rulings is marked by `nOverrides` and the `adj/ruling` input records. v1 manifests and summaries are upcast to v2 with `set: 'none'` (STD-SCHEMA-02). These are the only v2 of the run spec, manifest and summary (M8 3.11, final numbers in build order): each v2 keeps every v1 field M8 defined, including the fields M12 and M13 fill (`lineage`, key events, index, binding overrides, `batchRef`).

### 3.9 Test vectors, validation log, module pack

**Vector file** (`*.vectors.jsonl`, SIM-MOD-07). Line 1 is a header; every other line is a case. Comparison is exact on integers.

```ts
export const VectorHeaderV1 = z.strictObject({ kind: z.literal('adj-vectors'), schemaVersion: z.literal(1),
  module: z.strictObject({ id: z.string(), version: z.string() }), slot: SlotId,
  params: z.union([z.strictObject({ tables: z.string() }), z.record(AsciiKey, DecimalText)]) });  // table folder, or inline values
export const VectorCaseV1 = z.strictObject({ case: z.string().max(80),
  input: z.record(AsciiKey, z.int()),                // every declared input, nothing else
  draws: z.array(z.int().min(0).max(4_294_967_295)).max(64),   // words the module's own declared draws return, in order
  expected: z.strictObject({ kind: z.enum(['chance', 'rate']), exposureMs: z.int(),
    candidates: z.array(z.strictObject({ code: AsciiKey, weight: z.int(), ops: z.array(EffectOpV1Schema) })) }),
  selection: z.strictObject({ word: z.int(), pick: AsciiKey }).nullable() });   // optional check of ADJ-SELECT-V1
```

**Validation log** (`<library>/validation/validation-log.jsonl`, the truth; DB-03). Append-only, canonical, hash-chained like M3's history files: `{ seq, kind: 'vectors_passed' | 'validated' | 'revoked', subjectKind, subjectRef, assumptionHash, source, rangeOfUse, evidence, vectorsHash, recordedBy, recordedAtMs, prevHash }`; `entryHash = SHA-256(line bytes)`. `subjectRef` for a module is its content hash, so any change to a module leaves it without entries ("any change resets its status", accuracy file section 10 step 7). `validated` requires a non-empty `source`; `vectors_passed` is written only by `tools adj:vectors` after a full pass and carries `vectorsHash`.

**Module pack manifest** (`module-pack.json`, written by `tools modules:pack`): `{ kind: 'module-pack', schemaVersion: 1, name, fictional, slotListHash, stateDefsHash, modules: [{ slot, id, version, contentHash, status, fictional, kitReportHash }], builtBy }`. A build that contains a module whose kit failed is refused; `registry.gen.ts` (M8) is generated from this file. Built-in packs ship inside the app and are not catalogue items, so `module_pack` stays empty at M10 and `module.pack_item_pk` stays NULL (as at M8).

### 3.10 Database: migration `0007_review`

Taken from R5 (`0007_review.sql`) with one adaptation: `validation_entry` gains a `kind` column, because the module's status (`module.validation` from `0006`) is derived from entry kinds and R5's table has no field that says what an entry asserts.

```sql
-- 0007_review (M10: validation log index and n_overrides; M12 fills event_type, run_key_event, run_note)
CREATE TABLE validation_entry (            -- [I] truth: <library>/validation/validation-log.jsonl
  entry_hash      BLOB PRIMARY KEY CHECK (length(entry_hash) = 32),
  kind            TEXT NOT NULL CHECK (kind IN ('vectors_passed','validated','revoked')),
  subject_kind    TEXT NOT NULL CHECK (subject_kind IN ('module','cap_table','cap_row','terrain','scenario')),
  subject_ref     TEXT NOT NULL,           -- module content hash (hex), table key, 'table/row/col', pack uid
  assumption_hash BLOB CHECK (assumption_hash IS NULL OR length(assumption_hash) = 32),
  source          TEXT NOT NULL CHECK (length(trim(source)) > 0),
  range_of_use    TEXT NOT NULL DEFAULT '',
  evidence        TEXT NOT NULL DEFAULT '',
  vectors_hash    BLOB CHECK (vectors_hash IS NULL OR length(vectors_hash) = 32),
  recorded_by     TEXT NOT NULL DEFAULT '',
  recorded_at_ms  INTEGER NOT NULL,
  CHECK (kind <> 'vectors_passed' OR vectors_hash IS NOT NULL)
) STRICT, WITHOUT ROWID;
CREATE INDEX validation_subject ON validation_entry(subject_kind, subject_ref, recorded_at_ms);
-- event_type, run_key_event (+ index run_key_event_type), run_note (+ index run_note_tick)
-- and trigger run_note_ad: verbatim from R5 0007_review.sql; created now, filled from M12.
```

**Indexers.** `validation-indexer.ts` (new, indexer version 1) reads the validation log, checks the chain (a broken chain is an `index_problem`, files win, DB-02), upserts `validation_entry`, then sets `module.validation` for each module content hash: `validated` if a `validated` entry is not followed by a `revoked` one, else `vectors_passed` if such an entry is, else `none`. `run-indexer.ts` version 2 reads `summary.json` v2 and fills `run.n_overrides`; version 1 summaries give 0. Neither `sim` nor `tools` opens the database (shared 3.6). Rebuild from files yields the same rows (DB-42).

### 3.11 Versions

| Thing | Version | Rule |
|---|---|---|
| `adj-slot-list`, `adj-state-defs`, `adj-vectors`, `module-pack`, validation entry | 1 | Zod strict; newer refused |
| `run-spec`, `run-manifest`, `run-summary` | 2 | v1 upcast (adjudication `none`) |
| Each `adj/*` record type | `v` 1 | Additive within a version (SIM-LOG-05) |
| `SNP1` | 2 | v1 readable; frozen fixtures of both |
| Layout | v6 (hash; M8 3.8) | Attach refuses a mismatch |
| Assumption document | 3 | v2 kept for M8 runs |
| Kernel ABI | 5 | Attach refuses a mismatch |
| Catalogue | `0007_review` | Forward-only (DB-39) |

---

## 4. Algorithms and kernels

All adjudication code is TypeScript on the sim thread (WASM-35: the owner supplies modules and vectors, and the orchestration must stay readable). The only Rust changes are the overlay lookup in the LOS walker and the dirty-rectangle pass, each with a TypeScript twin and parity tests. Every recorded path is integer arithmetic below 2^53 in TypeScript. Named assumptions added (in `docs/assumptions/sim.md`, cited in code as `ASSUMPTION(<id>)`, listed in the manifest):

| Id | Choice |
|---|---|
| `ADJ-LOOKAHEAD-V1` | A request made in the intent phase of tick t is ruled in the read phase of t + 1 and its immediate effects commit in t + 1, whatever the resolver |
| `ADJ-ORDER-V1` | Requests are ordered by (origin: follow-up, command, periodic; actor stable id; slot index; origin reference); effects apply by (`reqId`, op index); a later set on the same field wins |
| `ADJ-SELECT-V1` | Candidate k is selected when `cum(k−1) ≤ word < cum(k)` over cumulative weights in 2^−32 units |
| `ADJ-UNDERFLOW-V1` | A counter operation that would go below 0 or above capacity is refused whole (`refuse-op`) unless the counter declares `clamp` |
| `ADJ-PERIODIC-V1` | A periodic slot is due for entity e when `(tick + e mod P) mod P = 0`, `P = ceil(everyMs / tickMs)` |
| `ADJ-AREA-V1` | An area covers every run-level cell whose centre lies inside the shape; its height adds to the surface for blocking; dirtying is conservative |

### 4.1 Schedule rows (extends M8's table in `schedule.sim.ts`)

| M8 row | New row | Phase | Reads (state at t) | Writes |
|---|---|---|---|---|
| after 2 `effects.apply` | `adj.rule` | read (effect) | Pending table entries with `tick = t − 1`; ruling queue | `adj/draw`, `adj/ruling`; outcome buffer; pending state 1 |
| after 6 `detect.evaluate` | `adj.request` | intent | Due actions and follow-ups (put there by `effects.apply`), periodic triggers, store, perception association, pair table, counters, flags, states | Pending table; `adj/request`, `adj/proposal`, `adj/request-refused` |
| after 11 `move.commit` | `adj.apply` | commit | Outcome buffer | Counters, `adjFlags`, `enums`, `hookMask`, presence, area table, overlay tiles, dirty rectangles, wheel items; `adj/effect`, `adj/effect-refused`, `adj/area` |
| after 14 `record.emit` | `adj.check` | commit (checked builds) | Everything above | Nothing, or `InvariantError` |

`move.intent` reads `hookMask` bit 0; `sk_vis_prepare` skips observers with bit 1 or 3 and targets with bit 2 or 3. `validateSchedule` (M7) confirms that `adj.rule` writes only the pending table and the outcome buffer in the read phase and that `adj.apply` writes state only in commit. The schedule hash, and so `simVersion`, change. M11 will insert its rules row before `adj.request` in the intent phase; rules issue `order/act` commands, which pass through the command queue with M8's one-tick minimum, so no rule and no request read each other's output in one tick.

### 4.2 Triggers, preconditions and input building

**Triggers** (`triggers.ts`). Three sources, merged into one list and sorted by `ADJ-ORDER-V1` with an insertion sort on typed arrays (lists are short; O(n²) worst case with n ≤ 4,096): (a) follow-ups due at t from the wheel; (b) `order/act` commands effective at t; (c) periodic slots due at t under `ADJ-PERIODIC-V1`, iterating entities in stable-id order filtered by `actorFlag` and `actorTypeClass`. The phase rule spreads periodic requests evenly over the period, as `VIS-SCHED-V1` does for pairs.

**Preconditions**, in this order, each refusal logged with its code: actor present and not excluded by `actorExcludedFlags`; subject count within `[min, max]`; each subject present and of the declared relation; for `requiresTrack`, the actor's side holds a track of the subject (the worker maps side-local track ids to entities through M8's private association; a dropped track gives `subject.track-lost`); range within `maxRangeMm` when set; per-slot count below `maxRequestsPerTick`; pending table below capacity (`pending.cap`).

**Providers** (`providers.ts`). The catalogue of readouts the engine can offer a module. Each is an integer with a fixed engine unit, read from state at t; adding a provider is an engine change with an ADR.

| Provider id | Unit | Source |
|---|---|---|
| `geom.range` | mm | `isqrt53` of squared offset, actor to subject 0 |
| `geom.clear`, `geom.required` | mm | Pair table `clearAB`, `reqAB` × 10; `−2^31` when the pair is not a candidate. `geom.*` values are terrain geometry and ignore weather on purpose; a module that needs the weather declares `cond.weather-vis` or `cond.contrast` |
| `geom.exposed`, `geom.visible-ms`, `geom.in-arc` | permille, ms, bool | Pair table and `sim.types` (M8 section 4.9 stage 1) |
| `geom.concealment` | class | `cc.<m>` tile at subject 0's cell |
| `cond.light`, `cond.weather-vis` | class, m | M8 stage 2 |
| `cond.contrast`, `cond.light-ulx`, `cond.precip`, `cond.precip-level`, `cond.wind-speed`, `cond.wind-from`, `cond.temperature`, `cond.humidity`, `cond.ground` | permille, µlx, class, class, mm/s, degrees true, 0.1 °C, per cent, class | The weather period in force (`weather-and-conditions.md` section 9). A declared value that the scenario does not give refuses the run at its start |
| `state.posture`, `state.moving` | class, bool | Store, by role |
| `state.counter:<id>`, `state.flag:<id>`, `state.enum:<id>` | count, bool, class | `sim.adj`, by role |
| `type.class` | class | `sim.types.sensorClass` or `moveClass`, by role |
| `req.subjects`, `req.depth`, `req.age-ms` | count, count, ms | Request: subject count; follow-up depth; ms since the root request |
| `side.relation`, `side.tracked` | class, bool | Sides; association |

**Input builder** (`input-builder.ts`). At run start each slot's module declaration compiles into a small `Int32Array` program of (provider code, role, ref) triples and a preallocated input object whose fields are created in declared order (one hidden class per slot, PERF-DOD-02). At request time a loop over the triples calls `readProvider(code, …)`, a `switch` on an integer (R2: per-entity choice by integer id), and writes the field. Checked builds assert each value inside its declared `[min, max]`; a value outside is a module-declaration error (`adj.input-out-of-range`, naming slot, field and value), never silently clamped (SIM-MOD-05 pitfall). Cost: about 30 ns per field [E]; 10 fields, 0.3 µs per request.

### 4.3 The module contract

M8's interface is reused unchanged; an adjudication module is a `ModelModule` whose output type is the proposal:

```ts
export type AdjudicationModule = ModelModule<AdjInput, AdjParams, ProposalOut> & {
  readonly slot: SlotId;                           // a module serves exactly one slot
  readonly inputs: readonly InputDeclV1[];         // = `input` schema, in a form the panel can list
};
/** Caller-owned output; reset by the engine before each call (M8: no allocation in a module call). */
export interface ProposalOut { kind: 'chance' | 'rate'; exposureMs: number; nCand: number;
  readonly weight: Float64Array; readonly code: Uint8Array; readonly nOps: Uint8Array; readonly ops: Int32Array }
```

Contract, enforced by the kit (section 10.2) and, for bounds, by `propose.ts` in checked builds: pure (SIM-MOD-02); reads only declared inputs and bound parameters; draws only through `draw` with declared purposes and counts (module-internal draws use purpose 4, `adjudication.module`); returns weights and ops inside the bounds of section 3.4; keeps its declared promises (`PropertyDecl`: `bounds`, `monotone-in`, `zero-when`); states rates and durations, never ticks; carries `id`, semver `version`, `status` and `fictional`; content hash checked against `registry.gen.ts` (SIM-MOD-03). **Call pattern** (`propose.ts`): requests of a tick are grouped by slot in slot-index order, and each slot's module is called in a loop over its own requests, so every call site sees one module (PERF-DOD-02, STD-PAT-03).

### 4.4 Stochastic selection (`resolvers/stochastic.ts`)

The selection word is addressed by the request, never by when or how it is ruled: key (run seed, purpose 3 `adjudication.select`, actor stable id), counter (request tick t, subject 0 stable id or 0, attempt, address layout 1), with `attempt = (slotIndex << 16) | k`, where k counts earlier requests in the same tick with the same actor, slot and subject 0 in canonical order. The address is unique per tick by construction; M8's `AddressGuard` checks it.

For `chance`: cumulative sums `cum(k)` of the weights; the pick is the first k with `word < cum(k)` (`ADJ-SELECT-V1`); `cum` of the last candidate is 2^32 so a pick always exists. For `rate`: `thresh` from `ENG-RATE-V1` with `x = rateUps × exposureMs / 10^9`; pick 1 when `word < thresh`, else 0; the record holds the threshold, so a reader re-derives the pick without module code (SIM-RNG-04). The word and `modelPick` are computed in `adj.request` (tick t) and stored with the pending entry, so the panel can show the module's selection before the umpire rules. Cost: one Threefry call, about 27 ns [E, M8].

### 4.5 Manual resolution and the equality property (`resolvers/manual.ts`)

**One interface** (DR-12). `adj.rule` holds one resolver per mode and calls `resolve(entry, out)` for every pending entry of tick t − 1 in `reqId` order. The stochastic resolver writes `pick = modelPick`. The manual resolver pulls the entry's ruling from the `RulingSource`; `accept` and `draw` give `pick = modelPick`; `choose` gives the chosen candidate; `override` copies the supplied ops (validated against the slot's `allowedOps` and the bounds of section 3.4) into the outcome buffer and sets `pick = −1`. A missing ruling cannot happen inside a tick: `step()` refuses to start tick t + 1 while any manual entry of tick t has no queued ruling and returns `{ status: 'awaiting-rulings', awaiting: n }`. The CLI with manual slots and no `--rulings` file fails before tick 0 (`adj.no-ruling-source`). A batch (M13) refuses manual slots.

**Ruling queue.** Rulings arrive between ticks, are validated at once (Zod at the boundary, STD-TS-17; then semantic checks), and may be replaced until the run resumes ("Undo ruling" on the panel). Only the last queued ruling per request is consumed and logged. A mode change (`umpire/set-mode`) is a command effective at the next tick; requests already pending keep the mode they were made in.

**Why equality holds.** Between the two modes, for the same seed and inputs: the request, input record, proposal, word and `modelPick` are computed in tick t from the same state by the same code; `adj/draw` is written in both; the `adj/ruling` record occupies the same position, so every later `seq` is equal; the outcome buffer is filled from the same candidate. Hence, by induction over ticks, the state at every later tick is identical, and the logs differ only in that request's `adj/ruling` line. The wall time spent paused never enters the tick (SIM-KRN-11). The property test (section 10.3) checks this directly, and checks the converse: a different `choose` changes state only from t + 1 on.

**Re-simulation.** `sim:verify` uses the log adapter of `RulingSource`: it reads the `adj/ruling` input records and supplies them at their ticks, so runs with umpire rulings reproduce exactly (SIM-LOG-01).

### 4.6 Scheduled effects and follow-ups

An op with `delayMs = 0` applies in `adj.apply` of the ruling tick. An op with `delayMs > 0` becomes an M8 wheel item, kind `adj.op`, due at `rulingTickMs + delayMs`, owner = the entity resolved from its role (actor for area ops), payload = the op's arena index and `reqId`; `effects.apply` applies it at the first tick whose start is at or after the due time, in (`dueMs`, owner, seq) order (PA-5 rule 4). The effect arena entry stays allocated until the item fires (free list, generation-checked). A `follow-up` op schedules a wheel item of kind `adj.request` that `adj.request` picks up as origin "follow-up" at its due tick; follow-up depth is capped at 8 (`req.depth`), beyond which the op is refused (`follow-up.depth`). Areas with a duration schedule their own expiry item. Pending wheel items and arena entries are in the snapshot's `wheel` section (M8) plus section 10, so a restore resumes them.

### 4.7 Counters, flags and states (`apply-effects.ts`, `counters.ts`, `flags.ts`, `states.ts`)

`adj.apply` walks the outcome buffer in (`reqId`, op index) order with an exhaustive `switch` over op codes (STD-TS-06):

- `counter.add`: `next = v + delta`; if `next < 0` or `next > capacity[type][c]`: under `refuse-op`, log `adj/effect-refused` and leave `v`; under `clamp`, apply the clamped value and log the requested and applied delta. Otherwise write and log `before` and `after`.
- `counter.transfer`: both sides checked first; applied together or refused together, so the sum over the two entities is conserved exactly.
- `flag.set`, `flag.clear`: only declared bits (checked at compile time); `hookMask` recomputed for that entity; the `absent` hook clears presence through M8's presence path (M8's state bit, track rows continue with the presence bit cleared).
- `enum.set`: value below the declared count.
- Any op on an absent entity is refused (`entity.absent`), except `flag.clear` of `absent` itself.

**Invariants** (`checks.ts`, run by `adj.check` in checked builds and `--verify`; SIM-VV-03): every counter in `[0, capacity]`; for every counter, the change over the tick equals the sum of `after − before` in that tick's `adj/effect` records; every transfer conserves the pair sum; no undeclared flag bit is set; every enum below its count; every pending request of tick t − 1 is in state 2 after `adj.apply`; every `adj/effect` has a ruling as cause; the area table has no overlapping ids. The digest with checks on equals the digest with checks off.

### 4.8 Areas and dirty invalidation (IMP-08)

`area.set` rasterises the shape at the run level (`ADJ-AREA-V1`; rectangle by integer bounds, circle by squared distance of cell centres, both offsets from the actor's position at t), clipped to the run area; the area table stores the cell-aligned bounding rectangle and `untilMs`. For each run-level tile the rectangle touches, `areas.ts` rebuilds that overlay tile from every active area touching it (maximum height per cell; a tile left with no area returns to the constant 0) and the impassable bit plane. It then appends the changed rectangle to the dirty list.

**Visibility.** Before `prepare`, `vis.service` calls `sk_vis_dirty_rects(ctx, params)`: for every pair in the previous generation, an integer Liang–Barsky clip of segment AB against each dirty rectangle expanded by one cell (conservative); a hit sets pair flag bit 4 (`area-dirty`), which makes the pair due and dirty in this tick. The walker adds `overlay × 100` mm to the surface height when the tile's page-table entry for kind 37 is not the constant 0, so tiles without areas cost one extra page-table read per tile crossing, not per cell. Cost [A on E]: F-1000-typical, 20,000 pairs × at most 4 rectangles × about 8 ns = 0.64 ms on a tick with an area change, none otherwise; F-1000-dense, 250,000 pairs, 2 to 8 ms on such a tick.

**Movement.** The impassable bit plane is checked by M7's `chordIsClear` and by the guide pace walk after the cost lookup, so M5's cost tiles are not re-derived during a run (work proportional to the change, IMP-08). A unit whose path enters an impassable area stops at its edge with `move/blocked`.

**Other caches.** Planning-time layers (M2 viewsheds, M5 cost tiles, M6 product rasters) are keyed by scenario content and never see run overlays; the run's display of areas is a separate map layer fed from `adj/area` records through the side filter. Test: caches off (full re-walk every tick) equals caches on with random area changes, byte for byte.

### 4.9 Placeholder modules (`models/placeholder/*.fictional.ts`)

Each has `status: 'placeholder'`, `fictional: true`, a description string fixed and tested ("Fictional placeholder. Exercises the adjudication framework. Not a model."), and passes the full contract kit.

| Module | Version | Declares | Returns |
|---|---|---|---|
| `placeholder.constant` | 1.0.0 | No input, no parameter, no draw | One candidate, outcome code 0, weight 2^32, one `note` op |
| `placeholder.table-echo` | 1.0.0 | Input `req.subjects`; parameters `adj-placeholder` rows `<slot>.<code>`, columns `weight` (unit `1`) and `amount` (unit `count`) | One candidate per outcome code of the slot: weight echoed from the table (normalised so the sum is 2^32, remainder to the last), ops echoed from the slot's fixture op list with `amount` from the table |
| `placeholder.rate-echo` | 1.0.0 | Input `geom.visible-ms` as `exposureMs`; parameter `adj-placeholder` row `<slot>.rate`, unit `1/min` | `rate` proposal: candidate 1 rate echoed from the table, candidate 0 weight 0 |

Every slot in the owner's list is bound to `placeholder.table-echo` until a supplied module replaces it; `compile.ts` fills the table rows with equal weights and amount 0 when the owner's tables lack them, and marks those rows `placeholder` in the binding list. The shipped values are arbitrary, labelled "fictional placeholder, not a model", and every record and summary the module touches carries the placeholder flag (SIM-MOD-07).

### 4.10 Runner for owner-supplied test vectors (`testing/vector-runner.ts`, `tools adj:vectors`)

For each case: build the module's input object from `input` (unknown or missing fields fail the case before the call), bind parameters from the header (a table folder through M8's `bindParams`, or inline values converted by M3's `parseDecimal` and M8's unit rules), construct a `draw` that returns the case's `draws` in order and fails on an undeclared purpose or an extra call, call `evaluate` twice (repeat check), and compare the proposal with `expected` exactly. With `selection`, also check `ADJ-SELECT-V1`. Output: a canonical JSON report (`{ module, contentHash, vectorsHash, cases, passed, failed: [{ case, path, expected, actual }] }`) and a text summary; exit code 0 only when every case passes and the contract kit passes. With `--record-validation --source <text> [--range-of-use <text>]`, a full pass appends a `vectors_passed` entry to the validation log (author from `--author` or the `user.displayName` setting file). Cost: dominated by the module; about 5 µs per case for the placeholders [E].

### 4.11 Second step-size study (`tools sim:step-study`, extended)

The M8 harness runs a fixture at 1,000, 500 and 250 ms; M10 adds the measures, not a new tool: requests per slot and side, outcome counts per slot and code, counter totals at fixed sim times, time from the first request to its first effect, area cell-seconds. Fixture: F-platoon-adj (section 10), 200 seeds per tick length with intervals (Wilson for shares, seeded bootstrap for times), deterministic measures once. Expected and checked: for `rate` slots the outcome rate per sim-second agrees across tick lengths within intervals (`ENG-RATE-V1`); request-to-effect latency is one tick by `ADJ-LOOKAHEAD-V1`, so it scales with tick length, and the report states this as a known, named dependence; periodic counts per sim-hour agree within one period. Output: `docs/studies/step-size-M10.md` and its JSON record with engine, module, slot-list and assumption hashes. With placeholder modules the study verifies the engine's time handling only; it says nothing about any real effect.

---

## 5. Performance design

**Budgets** added to `budgets.json` (M0 format, `since: "M10"`):

| Id | Fixture | Budget | Gate |
|---|---|---|---|
| `sim.tick.f1000-adj.p50` / `.p99` | F-1000-typical-adj, ticks 100 to 1,100, stochastic | 8 ms / 20 ms [p99 E] | ref-machine |
| `sim.adj.request.mean` | Same; `adj.request` + `adj.rule` + `adj.apply` per request, placeholders | 4 µs | ref-machine |
| `sim.adj.dirty.f1000-dense` | One area change, 250,000 pairs | 8 ms | ref-machine |
| `sim.tick.f-platoon-adj.log-only.mean` | F-platoon-adj, `log-only` | 0.20 to 0.33 ms; recorded, gated at M13 | ref-machine |
| `sim.gc.f1000-adj` | Collections in ticks 100 to 1,100 | 0 | counter |
| `sim.ops.f*-adj.<counter>` | Requests, refusals, draws, effects, overlay tiles, dirty pairs | Exact baseline | counter |
| `ui.umpire.panel-ready` | Pause with 50 pending requests to panel interactive | 100 ms [E] | ref-machine |
| `kit.module.ns-per-call` | Each registered module | Reported; warning above 5 µs | report |

**Arithmetic for the 8 ms gate** [E unless marked]. M8's F-1000-typical estimate is about 3.2 ms. F-1000-typical-adj adds `fixture.beta` as a periodic slot every 10 s over 1,000 entities (100 requests per tick [A]) and `order/act` commands for about 50 more: 150 requests × (input build 0.3 µs + module 0.2 µs + proposal check 0.1 µs + five records encoded 1.5 µs + draw 0.03 µs + two ops applied 0.2 µs) ≈ 0.35 ms. Area changes occur on about 1 % of ticks: mean 0.01 × 0.64 ms ≈ 0.01 ms, worst tick about 1.3 ms with overlay rebuild (4 tiles × 256 KiB cleared and refilled, about 0.15 ms each). Total about 3.6 ms typical, inside 8 ms with room for owner modules: 150 requests at 20 µs each would still fit (3 ms) [A]. The kit's cost report gives the owner the number to compare.

**Memory** [A]: `sim.adj` 0.2 MiB inside the existing reservation; worker heap about 5 MiB (section 3.4); overlay tiles at most 16 MiB from the tile pool; log growth at 150 requests per tick about 5 records of about 120 bytes each, 90 KB per tick before gzip, 0.8 GB over 9,000 ticks at 1,000 entities [E], the largest new cost; the fallback is a compact `adj/batch` record (one per slot per tick, arrays) as record `v` 2 (section 13).

**Patterns.** PERF-DOD-02 (one module per call site, batch by slot); PERF-DOD-05 and IMP-10 (caller-owned `ProposalOut`, typed-array pending table and effect arena, no closures or literals in systems); PERF-FLY-01 (capacities per type, compiled slot and state definitions shared frozen); PERF-FLY-07 (constant overlay tile); PERF-SPA-04 with IMP-08 (dirty pair rows only); PERF-IO-01 (records encoded from the arena). UI: pending DTOs posted at most once per pause and on change, never per tick; panel lists above 100 rows virtualised (STD-REACT-10).

**Measurement.** Tick and per-request times come from `tools/bench/cases/sim.adj.bench.ts` (tinybench, CLI core in a child process, as M8); counters in `OPS[32..39]`; GC gate as M8; `--trace-deopt` on the module call sites (PERF-MSR-07); the panel figure from a Playwright trace with the M0 performance marks.

---

## 6. Design patterns used

| Pattern | Where | Why | Deliberately not |
|---|---|---|---|
| Strategy (STD-PAT-03) | `Resolver` (stochastic, manual); modules per slot; `RulingSource` adapters | One interface (DR-12); chosen once per mode and per run; batch calls | Per-request dispatch through a map of closures |
| Registry (STD-PAT-07) | Slot list, module pack, provider catalogue, purposes, record types | Explicit lists, fixed order, hashed | Registration by import side effect; run-time module loading (SIM-MOD-06) |
| Flyweight (STD-PAT-01, PERF-FLY-01, -07) | Compiled slot and state definitions; capacity table per type; input-builder programs per slot; constant overlay tile; pre-encoded record keys | Shared and frozen; entities hold a type id | Pending requests, counters, flags, areas: extrinsic, per entity or per request |
| Command (STD-PAT-02) | `order/act`, `umpire/set-mode`; rulings as input records | Logged, delayed, replayable, re-simulated | Effects inside the tick (plain arena records) |
| Interpreter over a closed union (STD-PAT-13) | `apply-effects.ts` exhaustive `switch` over `EffectOpV1` | Compiler finds a missing op | Class hierarchy of effect objects |
| Event sourcing (STD-PAT-18) | Manual rulings as inputs; everything else derived | `sim:verify` reproduces umpire runs | — |
| Memento (STD-PAT-08) | Snapshot sections 10 to 13 | Restore and branch with pending requests | Caches: overlay tiles, dirty list, `hookMask` |
| Arena and pool (STD-PAT-09) | Pending table, effect arena, outcome buffer | Zero allocation in the tick | UI objects |
| Dirty flag (STD-PAT-19) | Area-dirty pair bit; overlay tile rebuild | Work in proportion to the change | Re-walk of every pair after a change |
| State (STD-PAT-04) | Panel ruling flow (`idle`, `editing`, `queued`, `applied`); M9 lifecycle `paused: ruling` | Explicit, testable transitions | — |
| Ports, facade (STD-PAT-06, -10) | `RulingSource`, `ValidationRepository`; `Simulation` facade extended | Same core in app, CLI, tests | Service locators |
| Observer (STD-PAT-05) | Worker to panel store only | — | Inside the tick (order would become a result) |

---

## 7. Interfaces

### 7.1 `@miltiadis/sim`

```ts
export interface Resolver {
  readonly mode: 'stochastic' | 'manual';
  /** Fills `out` with the pick (or override ops) for one pending entry; writes no state. */
  resolve(entry: PendingEntryView, out: RulingOut): Result<void, RulingRefused>;
}
export interface RulingSource {
  /** Ruling queued for `reqId`, or null. Pure lookup; the queue is filled between ticks. */
  take(reqId: number): RulingInputV1 | null;
}
export interface Simulation {                      // M8 facade, extended
  // … M8 members unchanged …
  /** Pending requests made at the current tick that await a manual ruling. Umpire-only data. */
  pending(): readonly PendingRequestDto[];
  /** Validates and queues; replaces an earlier ruling for the same request. */
  submitRuling(r: RulingInputV1): Result<{ req: number }, RulingRefused>;
  withdrawRuling(req: number): Result<void, RulingRefused>;
}
export type TickResult = { tick: number; recordCount: number; status: 'ok' | 'ended' | 'awaiting-rulings'; awaiting: number };
export function compileAdjudication(slots: SlotListV1, defs: StateDefsV1, registry: ModuleRegistry,
  bindings: BindingList): Result<CompiledAdjudication, AdjSetupError>;   // codes adj.slot-unbound, adj.provider-unknown, adj.op-not-allowed …
// @miltiadis/sim/testing
export function runContractKit(m: AdjudicationModule, slot: SlotDefV1,
  opts?: { vectors?: VectorFile; runs?: number; seed?: number }): Promise<KitReport>;
export function runVectors(m: AdjudicationModule, file: VectorFile): VectorReport;
export const brokenModules: readonly BrokenModuleFixture[];
export function manualEqualsStochastic(fx: SmallScenario, seed: bigint): Promise<EqualityReport>;
```

`PendingRequestDto`: `{ req, tick, slot, actor: { id, label, side }, subjects: { id, label }[], inputs: { name, provider, unit, value, source: 'engine' | 'state' | 'param', status?: 'placeholder' | 'sourced' | 'validated' }[], params: { table, row, col, unit, valueScaled, scale, status }[], candidates: { code, weight, ops: EffectOpV1[] }[], kind, modelPick, module: { id, version, status, fictional } }`. Values are integers and codes; the panel formats them (STD-I18N-05).

### 7.2 Wasm exports (ABI 5)

| Export | Arguments | Note |
|---|---|---|
| `sk_vis_dirty_rects` | `ctx, params` | Marks pairs crossing the dirty rectangles; sim thread, before `sk_vis_prepare` |
| `sk_vis_*`, `tk_los_*` | as M8, M2 | Read `hookMask` and overlay kind 37 through `VisParams` |

### 7.3 Worker messages and IPC (extends M9's unions, assumed)

| Direction | Message | Shape |
|---|---|---|
| Worker → window | `adj-pending` | `{ tick, requests: PendingRequestDto[] }`; sent only when the view mode is umpire (through M9's `post(view, SideSafe<…>)`, which rejects it for side views at the type level) |
| Worker → window | `adj-ruling-ack` / `adj-ruling-refused` | `{ req }` / `{ req, code }` |
| Worker → window | `adj-assumptions` | Once per run: modules, slots, modes, placeholder counts, hashes |
| Window → worker | `adj-rule`, `adj-withdraw`, `adj-set-mode` | `RulingInputV1`, `{ req }`, `{ slot, mode }`; refused outside umpire view |
| IPC | `catalogue:moduleValidation` | `{ hashes: Hex64[] (≤ 64) }` → `{ items: { hash, validation, lastAtMs }[] }`; Zod both sides, sender check (STD-SEC-06) |

### 7.4 Commands (`pnpm tools <command>`)

| Command | Does |
|---|---|
| `adj:vectors --module <id>@<ver> --vectors <file> [--report <out>] [--record-validation --source <text> [--range-of-use <text>] [--author <name>]]` | Section 4.10 |
| `modules:kit [--module <id>] [--runs n] [--seed n]` | Full contract kit over registered modules and the broken-module fixtures |
| `modules:pack --slots <file> --state-defs <file> --out <dir>` | Lint, kit, hash; writes `module-pack.json`, regenerates `registry.gen.ts` |
| `validation:append --kind validated\|revoked --subject <kind>:<ref> --source <text> …` | Appends to the validation log with chain check |
| `sim:run … [--adj none\|fixture\|owner] [--adj-mode <slot>=manual]… [--rulings <jsonl>]` | M8 runner with adjudication |
| `sim:dump <runDir> --adj [--req n]` | Request, proposal, draw, ruling and effects of one request as text |

---

## 8. User interface

### 8.1 Umpire panel (`widgets/umpire-panel`, `features/rule-on-request`)

From the approved screen "Simulation: manual umpire, turn based": the map on the left, the panel on the right of the Simulate page (M9), a turn header, stacked request cards, and a footer with "Undo ruling" and "Next". The mock-up's sample rows are illustrative text only; the panel renders whatever the module declares, nothing else.

| Element | Content and behaviour |
|---|---|
| Header | Turn and sim time range; "Umpire: <display name>"; count of pending requests; slot mode toggles (`features/set-adjudication-mode`) |
| Request card | Slot label, actor, subjects; collapsed when ruled. The first unruled card is focused and expanded |
| Declared inputs table | One row per declared input: label from the slot list, value formatted with its unit (decimal comma in Greek; grid references and bearings never localised), source (`engine`, `state`, `parameter`) and, for parameters, the status chip (placeholder, sourced, validated) with text, never colour alone (STD-A11Y-03) |
| Candidates | One row per candidate: outcome label, weight as a percentage formatted from the integer, its ops in plain words from message templates; the module's selection marked "Module result" |
| Ruling bar | "Accept module result", one "Choose" button per other candidate, "Override…" (opens an op editor limited to `allowedOps`, numeric fields with unit and range), "Resolve with module" (`draw`). Reason field (required for choose and override, counter of remaining characters); author prefilled from `user.displayName`, required when empty |
| Footer | "Undo ruling" (withdraws the last queued ruling before resume), "Apply and continue" (enabled when every manual request has a ruling) |

**State.** `entities/adjudication` holds a Zustand vanilla store (`pending`, `queued`, `slots`) written once per worker message, read through selectors with `useSyncExternalStore` (STD-REACT-03 to -05). The card flow is an explicit state machine per request (`idle → editing → queued → applied`, with `withdraw` back to `editing`), unit-tested as a transition table.

**Mouse, keyboard, touch.** Every control is at least 44 by 44 pixels; nothing is hover-only; long-press on an actor symbol in the map opens its pending requests (the same as right-click); keyboard: `Tab` order follows the card; while the panel has focus, `Y` accept, `1` to `8` choose, `O` override (single-key shortcuts only with focus inside the panel, WCAG 2.1.4; `Y`, because `A` is M1's Area tool; `docs/design/keys.md`); `Ctrl+Enter` apply and continue; each shortcut is shown in the button's accessible name. New requests and acceptance are announced in a polite live region; focus returns to the next unruled card. A request whose actor or subject is off screen offers "Show on map".

**Views.** The panel exists only in umpire (ground-truth) view. In a side view the right panel shows "Awaiting umpire ruling" and a count, and no request content reaches the window (section 10.5). This is screen discipline on one machine, not access control (accuracy file section 6).

### 8.2 Order menu (`features/issue-order`, extended)

An "Action" submenu lists slots with a `command` trigger whose subject relation fits the clicked target; in a side view, targets are the side's tracks (side-local ids). Choosing a slot issues `order/act`. Refusals arrive as `adj/request-refused` (side-visible) and appear in the event inspector with a translated message by code.

### 8.3 Assumptions panel (`widgets/assumptions-panel`)

A tab in the Simulate side panel and a dialog from the run header, in every view. Table per slot: slot label, module id, version, status (placeholder, supplied), fictional flag, validation (none, vectors passed, validated, from `catalogue:moduleValidation`), short content hash, mode. Below: placeholder counts per capability table (from the binding list), terrain data card link, tick length, visibility schedule, seed, run digest when finished, assumption hash. A "Copy" action puts the canonical assumption document on the clipboard. Rows are a native table with headers and scopes, sortable by keyboard.

### 8.4 Fixed banner and wording

`shared/ui/placeholder-banner` shows whenever the manifest lists any module with `status: 'placeholder'` or `fictional: true`, or any bound row is `placeholder`. It is derived from the manifest, has no setting, and appears on the Simulate page, the assumptions panel, every export and print (with the M3 configurable banner, never replacing it). Messages (ICU, keys `adjudication.banner.*`): English "PLACEHOLDER MODELS IN USE. Fictional values for testing the software. Model run, not a prediction."; Greek "ΧΡΗΣΗ ΠΡΟΣΩΡΙΝΩΝ ΜΟΝΤΕΛΩΝ. Φανταστικές τιμές για δοκιμή του λογισμικού. Εκτέλεση μοντέλου, όχι πρόβλεψη." (upper case without accents, `lang="el"`; the translator owns final wording). The strings are tested; changing them needs an ADR. Wording rules (accuracy file section 12): "model run", "module result", "ruling"; never "prediction", "forecast" or game terms.

---

## 9. Standards and comments

### 9.1 Rules that bite at M10

| Rule | Enforcement |
|---|---|
| Module purity (SIM-MOD-02): a module file imports only the model API and `detmath`; no module-level `let`, `var`, mutable statics or closures over mutable state | New lint rule `local/module-purity` on `models/placeholder/**` and `models/owner/**`, with failing fixtures; the kit's repeat and reorder checks |
| Modules never see ids, ticks or other sides' data | Types: `AdjInput` has no id field and providers have no clock readout; the kit's recording proxy |
| No allocation in `adj.*` systems (IMP-10) | M8's lint on `kernel/systems/**` extended to `adjudication/**` except `ruling-sources.ts` and `compile.ts`; GC gate |
| Exhaustive op handling (STD-TS-06) | `switch` with a `never` default in `apply-effects.ts`, the panel's op formatter and `sim:dump` |
| Umpire-only data cannot reach a side view (SIM-PER-03) | `PendingRequestDto` is not `SideSafe`; `post` rejects it at compile time for side views; property test |
| Free text is data | Reasons rendered as text nodes only; length and character checks in Zod (STD-SEC) |
| Fixed wording | Banner strings and placeholder descriptions are tested strings (section 8.4) |
| Tags | `DETERMINISM:` on every ordering, address and tie-break; `INVARIANT:` on every bound and conservation check; `UNITS:` on every field; `PERF:` naming its benchmark; `THREAD:` on the pending table and overlay tiles; `ASSUMPTION(ADJ-…)` where applied; `SAFETY:` on the new `unsafe` exports |

### 9.2 Files added

- **README.md**: `sim/src/adjudication` (the request-to-effect path, the two resolvers, the equality property and what may be imported), `sim/src/models/owner` (how to write, test and pack a module; the contract; what the kit checks; vectors), `sim/src/models/placeholder` (why these exist and why their output means nothing), each new FSD slice (`entities/adjudication`, `features/rule-on-request`, `features/set-adjudication-mode`, `widgets/umpire-panel`, `widgets/assumptions-panel`, `shared/ui/placeholder-banner`).
- **AGENTS.md** updates: `packages/sim/AGENTS.md` (run `pnpm tools modules:kit` and `sim:digest-matrix` before merging; "done" includes the manual-equals-stochastic property and the conservation checks; never write model content, never change a placeholder value or banner text, never add a provider or effect op without asking the owner); `crates/AGENTS.md` (overlay and dirty pass keep parity with the TypeScript twins).
- **Docs**: `docs/formats/adj-slot-list.md`, `adj-state-defs.md`, `adj-vectors.md`, `validation-log.md`, `module-pack.md`; `docs/guides/writing-a-module.md` (for the owner's module authors); `docs/assumptions/sim.md` (ADJ ids); `docs/studies/step-size-M10.md`; `docs/demos/m10.md`.
- **Decision records** (MADR, numbered at merge): one resolver interface with ruling at t + 1 in both modes; the draw computed in both modes and the `adj/ruling` record's dual kind; slots as data with a generic placeholder per slot; modules see roles, never ids; counter underflow policy; overlay height layer and conservative pair dirtying; validation status keyed by content hash and the `kind` column added to `validation_entry`; build-time module packs only (SIM-MOD-06).

### 9.3 Example of a well-commented hot path (`packages/sim/src/adjudication/apply-effects.ts`, excerpt)

```ts
/**
 * Applies one `counter.add` operation of a ruled outcome, or refuses it, and appends the record.
 *
 * Pattern: Interpreter over a closed union (STD-PAT-13); called from the exhaustive switch in
 * `applyOutcome`, once per operation in (reqId, op index) order. ASSUMPTION(ADJ-ORDER-V1).
 *
 * @param st     Adjudication state views over the `sim.adj` region (layout v6).
 * @param slot   Store slot of the entity the operation's role resolved to.
 * @param c      Counter index, 0 to 7, checked against the state definitions at compile time.
 * @param delta  Requested change. UNITS: count. Range [-2^30, 2^30], checked in `propose.ts`.
 * @returns      true if applied (fully or clamped), false if refused.
 *
 * INVARIANT: after this call `0 <= counters[c][slot] <= capacity[type][c]`. A counter never goes
 *   negative: under `refuse-op` (ASSUMPTION(ADJ-UNDERFLOW-V1)) the value is left unchanged and
 *   `adj/effect-refused` is logged, so conservation checks can account for every requested change.
 * DETERMINISM: integer arithmetic only; `next` stays below 2^31 because both terms are bounded by
 *   2^30. No order dependence beyond the canonical op order fixed by the caller.
 */
export function applyCounterAdd(st: AdjStateViews, rec: RecordArena, req: number, slot: number,
                                c: number, delta: number, clamp: boolean): boolean {
  const col = st.counters[c]!;                       // THREAD: sim thread only; walk helpers never read `sim.adj`
  const before = col[slot]!;
  const cap = st.capacity[st.typeOf[slot]! * 8 + c]!;   // Flyweight: one capacity row per entity type
  const next = before + delta;
  if (next >= 0 && next <= cap) {
    col[slot] = next;
    rec.effect(req, OP_COUNTER_ADD, st.stableId[slot]!, c, before, next);
    return true;
  }
  if (!clamp) {
    // Refused whole: a partial apply would hide the shortfall from the umpire and from the log.
    rec.effectRefused(req, OP_COUNTER_ADD, st.stableId[slot]!, next < 0 ? REFUSE_UNDERFLOW : REFUSE_OVER_CAPACITY);
    return false;
  }
  const applied = next < 0 ? 0 : cap;
  col[slot] = applied;
  // The record carries the applied value; the requested delta is recoverable from the proposal.
  rec.effect(req, OP_COUNTER_ADD, st.stableId[slot]!, c, before, applied);
  return true;
}
```

---

## 10. Test plan

**Test allowance** (`test-strategy.md` section 7): up to 80 new tests across all layers, of which up to 2 end-to-end journeys. `test-strategy.md` is binding and overrides this heading where they differ (shared decision 8): one guard tag per test; kernel tests on the Wasm set only, with one parity test per kernel over the property generators; 100 runs per property on pull requests and 10,000 nightly; the full digest matrix on pull requests that touch engine paths and on `main`, two runtimes on other pull requests; journeys by mouse on every pull request, by touch on a pull request only when they use a gesture, and every journey by touch on `main` and the milestone pull request. The end-to-end flows in this heading are written as at most 2 journeys; more needs reserve released by the owner, or redundant tests removed first.

Fixtures: F-platoon-adj and F-1000-typical-adj (M3 fixtures plus the fictional fixture slot list, state definitions, `adj-placeholder` tables and a command script), F-1000-dense-adj (areas), analytic scenes from M2 (flat, wall), and fast-check generators of small scenarios (at most 50 entities, 200 ticks, random requests and rulings).

### 10.1 Unit tests with expected values

| Case | Expected |
|---|---|
| `ADJ-SELECT-V1`, weights [2^31, 2^31], words 0, 2^31 − 1, 2^31, 2^32 − 1 | Picks 0, 0, 1, 1 |
| Weights [0, 2^32]; word 0 | Pick 1 (a zero-weight candidate is never selected) |
| Rate 60/min over 1,000 ms exposure | Threshold 2,714,937,127 (M8 `ENG-RATE-V1` vector) |
| Counter 5, capacity 10: add −5, −6, +11 (refuse-op) | 0 applied; refused `counter.underflow` (stays 0); refused `counter.over-capacity` (stays 0) |
| Same with `clamp` | 0; 0 (requested −6 recoverable from the proposal); 10 |
| Transfer 3 from a counter holding 2 | Both refused; totals unchanged |
| Request at tick 10, delay 0 | `adj/ruling` at 11; counter changes visible to reads at 12 |
| Op with delay 2,500 ms, tick 1,000 ms, ruled at 11 (11,000 ms) | Applied at tick 14 (first tick starting at or after 13,500 ms) |
| `ADJ-PERIODIC-V1`, every 10 s, tick 1 s, entity 7 | Due at ticks 3, 13, 23 … |
| Precondition codes | Each of the six refusal codes from a crafted request |
| Circle area r = 5,000 mm on 1 m cells, actor at a cell centre | 81 cells (lattice points within radius 5) |
| Dirty pass: segment crossing a rectangle corner by one cell | Marked (conservative); a segment two cells away is not |
| Override with an op outside `allowedOps` | `adj-ruling-refused` with `ruling.op-not-allowed` |
| `choose` without reason | Zod refusal `reason_required` |

### 10.2 Contract kit (per module, `describe.each` over the registry) and the kit's own test

Checks, each named in the report: K1 repeat (same inputs and draws, identical output); K2 reorder (a batch in two orders); K3 undeclared read (recording proxy over frozen inputs and parameters); K4 input mutation (frozen objects); K5 draw accounting (declared purposes and counts only); K6 output bounds (weights, ops, codes, counts, `allowedOps`); K7 promises under 10,000 generated inputs from the declared ranges (fast-check arbitraries generated from `InputDeclV1`); K8 parameters exist, dimensions match, unused rows flagged; K9 time rule (outputs declared as chance, rate or duration; no tick readout exists); K10 content hash equals `registry.gen.ts`; K11 owner vectors pass when supplied; K12 cost and allocation (report, warning only). Every placeholder module passes all twelve. **Broken modules** (each must fail its named check): hidden counter (K1), order dependence (K2), undeclared read (K3), input mutation (K4), undeclared purpose and too many draws (K5), weights summing to 2^32 − 1 and a disallowed op (K6), a broken `monotone-in` promise (K7), a parameter with the wrong dimension (K8). Nightly: mutation testing of the kit (SIM-VV-08).

### 10.3 Property and metamorphic tests (fast-check; fixed seed in pull requests, fresh nightly)

- **Manual equals stochastic.** Run A stochastic; run B with every slot manual and a scripted source answering `accept` (and, in a variant, `choose` with A's pick): per-tick state hashes (`ticks.h32`) and track bytes identical; logs identical after normalising the `adj/ruling` lines. Converse: one different `choose` at request r leaves every tick up to r's ruling tick identical.
- **Never negative and conservation.** Random op sequences including transfers, clamps and refusals: every counter stays in `[0, capacity]`; per-tick change equals the logged sum; transfers conserve pair sums.
- Snapshot at random ticks with pending requests, restore, continue equals the whole run; checks on equals checks off; caches off (full re-walk) equals caches on with random areas; slot and insertion permutation gives an identical digest; an isolated entity with no requests leaves every other record unchanged; `sim:verify` reproduces runs with manual rulings from the log alone; blind change (M8) extended to `adj/*` side-visible records.

### 10.4 Parity, golden and digest matrix

`sk_vis_dirty_rects` and the overlay-aware walker against the TypeScript twins on 1,000 generated cases per pull request (pair tables, flags, matrix byte-equal), nightly fuzz (IMP-02). New goldens: F-platoon-adj 9,000 ticks stochastic, F-platoon-adj-manual 900 ticks with a committed rulings script (accept, choose, override), F-1000-typical-adj 600 ticks, F-1000-dense-adj 120 ticks with areas. M8's full matrix: {Node 24, Node 26, Electron worker, utility process} × {Windows, Linux} × {ts, wasm}, plus `--jitless`. M8 goldens change (layout v6, schedule hash) with a written reason; their adjudication-free logs must be unchanged apart from the manifest.

### 10.5 End-to-end (Playwright, mouse and keyboard project and touch project)

1. Open F-platoon-adj, set `fixture.alpha` manual, run turn-based; the panel lists the module's declared inputs with values, units and status chips; **accept** the first request; **override** the second with a reason; continue. Export the log through `sim:dump --adj` in the test harness and find both `adj/ruling` records (`accept`; `override` with author and reason) and their `adj/draw` records.
2. Switch to a side view while requests are pending: no `adj-pending` message reaches the window (message spy) and no request content is in the DOM; "Awaiting umpire ruling" shows.
3. Assumptions panel lists every slot with module id, version, status and validation; the banner is present on screen and in a print-to-PDF export.
4. Long-press an actor to open its pending requests (touch); right-click does the same (mouse). axe-core passes on the panel; every control measures 44 pixels.

### 10.6 Catalogue and tools

`0007_review` applies on the M8 fixture database; rebuild from files gives the same rows (DB-42); a broken validation chain is an `index_problem`; `module.validation` follows entry kinds. `adj:vectors` on the committed fixture vectors: all pass, exit 0; one altered expected weight: exit 1 naming the case and path; `--record-validation` writes one chained entry.

---

## 11. Security and offline

M10 adds no network use. New inputs: slot lists, state definitions, vector files, rulings scripts and the validation log (all Zod-parsed, size-capped at 16 MiB, paths resolved by main or the CLI, never by `sim`); free-text reasons and author names (length and character checks; rendered as text, never as HTML); four worker messages and one IPC channel (`catalogue:moduleValidation`, Zod both sides, sender check, at most 64 hashes, no SQL or path; STD-SEC-06). Module code is never loaded at run time: modules are compiled into the app by `modules:pack`, which runs lint, the kit and hashing, and a run refuses a module whose content hash differs from `registry.gen.ts` (SIM-MOD-03, SIM-MOD-06); the content security policy stays without `eval`. Owner module source enters the repository under review like any code and is subject to the licence report. No new dependency. The offline zero-request test and licence report run unchanged.

---

## 12. Work breakdown

| # | Task | Depends on |
|---|---|---|
| 1 | `domain` schemas: slot list, state definitions, proposal, ops, ruling, vectors, validation log, module pack; record types; purposes 3 and 4; run spec, manifest, summary v2 with upcasters; assumption document v3; fixture files | M8 |
| 2 | Layout v6 (`sim.adj`, `hookMask`, `VisParams` fields), generator, attach refusal test | 1 |
| 3 | `compile.ts`, providers (weather among them), input builder, triggers, preconditions, pending table; `adj.request` row | 1, 2 |
| 4 | Resolver interface, stochastic resolver, manual resolver, ruling sources (script, log, queue); `adj.rule` row; `step()` awaiting status | 3 |
| 5 | Effect application, counters, flags, states, wheel kinds, follow-ups; `adj.apply` and `adj.check`; snapshot v2 | 4 |
| 6 | Placeholder modules; full contract kit; broken modules; `modules:kit`, `modules:pack` | 3 |
| 7 | Manual-equals-stochastic and conservation properties; F-platoon-adj goldens; `sim:verify` with rulings; `sim:dump --adj` | 5, 6 |
| **Stop A (optional)** | **Owner review: slot list file, state definitions, module contract, kit report, equality property** | 1 to 7 |
| 8 | Areas: rasterisation, overlay tiles, impassable plane, `sk_vis_dirty_rects` and walker overlay in Rust and TypeScript; parity; caches-off test | 5 |
| 9 | Vector runner, `adj:vectors`, validation log and `validation:append` | 6 |
| 10 | `0007_review`, validation indexer, run indexer v2, `catalogue:moduleValidation` | 9 |
| 11 | Worker messages; `entities/adjudication`; `features/rule-on-request`, `set-adjudication-mode`; `widgets/umpire-panel`; order menu "Action" | 7 (M9) |
| 12 | `widgets/assumptions-panel`; `shared/ui/placeholder-banner`; English and Greek strings | 10, 11 |
| 13 | End-to-end tests by mouse and by touch; view-leak extension | 11, 12 |
| 14 | Benchmarks, counters, GC gate; F-1000-typical-adj and dense measurements; tuning | 8 |
| 15 | Step-size study M10; digest matrix | 8, 14 |
| 16 | Docs, READMEs, AGENTS updates, decision records, demo script | all |
| **Stop** | **Milestone review (build plan rule)** | all |

---

## 13. Risks, open questions and fallbacks

### 13.1 Risks

| # | Risk | Likelihood, impact | Fallback |
|---|---|---|---|
| R1 | Placeholder output is read as meaningful (build plan risk) | Medium, high | Fixed banner on screen and in every export; fixed wording; `fictional` flag in every record and summary; placeholder modules echo tables only, so they have no behaviour to misread |
| R2 | Owner modules exceed the tick budget | Medium, medium | Kit cost report per module; batch call per slot; if needed, a per-slot request cap in the slot list, or the module moves to Rust behind the same contract with a TypeScript twin (WASM-33) |
| R3 | Log volume at 150 requests per tick (about 0.8 GB per long dense run before gzip) | Medium, medium | `adj/batch` compact record (arrays per slot per tick) as `v` 2; `log-only` for long runs |
| R4 | Area dirtying cost in dense scenes | Low, medium | Rectangles merged per tick; pair bounding-box pre-test; worst case 8 ms on a change tick, within the 100 ms dense budget |
| R5 | The owner's slots need a readout the provider catalogue lacks | High, low | Adding a provider is a small engine change with an ADR and a version bump; the catalogue is designed to grow |
| R6 | The one-tick lookahead is unwanted for some slot | Low, medium | A later `ADJ-LOOKAHEAD-V2` with same-tick stochastic rulings for slots that never allow manual mode; the equality property then applies per slot |
| R7 | M9 contracts differ from the assumptions in 13.2 | Medium, low | Changes are confined to `entities/adjudication` and the worker message adapter |

### 13.2 Assumptions about M9 (plan written in parallel)

The worker protocol is a discriminated union of window-to-worker commands and worker-to-window events, batched per frame, with a single choke point `post(view, SideSafe<Msg>)`; the run lifecycle reducer in `entities/run` has `paused { why: 'user' | 'turn' | 'ruling' }` and turn-based mode as `running` with `stopAt` (R3 SIM-WFL-01); the Simulate page has a right-hand panel slot; the order menu in `features/issue-order` accepts extra submenus; the view mode is `'umpire' | { side }`; the event inspector shows records filtered by `vis`; the worker exposes the `Simulation` facade's new methods through its command union.

### 13.3 Not verified

Per-request and per-field cost estimates; the dense dirty-pass cost; log volume at F-1000-typical-adj; the panel-ready time; whether 64 overlay tiles suffice for the owner's slots.

### 13.4 Open questions for the owner

1. The owner's list of effect slots: is the slot list format of section 3.2 acceptable, and when will the list arrive? Until then the fictional fixture list exercises the framework.
2. Counter underflow default: refuse the operation (proposed) or clamp?
3. Is a one-tick delay from request to ruling acceptable (`ADJ-LOOKAHEAD-V1`)?
4. Who may record "validated", and is a free-text display name enough as the author on a single machine? Should recording move into the app later?
5. Should the umpire be able to switch a slot's mode during a run (proposed: yes, logged as an input)?
6. Is the reason optional for "accept" (proposed) and required for "choose" and "override"?
7. Take the optional review stop A?

---

## 14. Exit checklist

- [ ] `pnpm check` green on Windows and Linux, including `local/module-purity` fixtures and the extended allocation lint.
- [ ] Contract kit green for every registered module (build-plan exit); every broken module rejected by its named check.
- [ ] Manual-equals-stochastic, never-negative and conservation properties green; caches-off with areas green.
- [ ] Parity suite for the dirty pass and overlay walker green; nightly fuzz entry added.
- [ ] Full digest matrix green for the new goldens and the re-based M8 goldens; `sim:verify` reproduces the manual-ruling golden from its log.
- [ ] End-to-end tests green in both input projects: accept and override found in the log; no request content in a side view; assumptions panel and banner present.
- [ ] Gates of section 5 met on the reference machine (8 ms typical with modules), or the shortfall written with the fallback chosen; GC and counter gates green.
- [ ] Step-size study M10 committed with its hashes.
- [ ] `0007_review` and rebuild tests green; `adj:vectors` passes on the fixture vectors and fails correctly on an altered one.
- [ ] Docs, READMEs, AGENTS updates and decision records merged.

**Demo script (`docs/demos/m10.md`).** (1) `pnpm tools modules:kit` and read the report: every placeholder passes, every broken module fails its check. (2) `pnpm tools adj:vectors --module placeholder.table-echo@1.0.0 --vectors packages/domain/fixtures/adjudication/vectors/table-echo.vectors.jsonl`: all cases pass. (3) `pnpm tools sim:run --scenario fixtures/scenarios/F-platoon.scn --pack fixtures/packs/sample --coa coa.1 --seed 00000000000000a1 --ticks 900 --adj fixture --out /tmp/s`; then the same with `--adj-mode fixture.alpha=manual --rulings fixtures/adjudication/accept-all.rulings.jsonl --out /tmp/m`; `sim:diff` reports equal state hashes and only `adj/ruling` lines differing. (4) In the app, open F-platoon-adj, umpire view, turn-based: accept one request, override another with a reason, and show both rulings and their draws with `sim:dump --adj`. (5) Switch to a side view: no request content. (6) Open the assumptions panel and point at the banner. (7) Read `docs/studies/step-size-M10.md` and the benchmark table.
