# M11 Opposing force: technical plan

Written 10 December 2026. This plan follows `00-shared-decisions.md` (binding) and the approved build plan (`build-plan/01-milestones.md`, section "M11 Enemy"). It describes software only: a rule engine whose rules are data, a library of fictional templates, a planning screen with a structured rule editor, and the handover between two planners on one machine. Rules **select** among movement and battle drill templates that already exist as data, and request adjudication actions through M10's slots; they contain no outcome modelling. Every template shipped is fictional sample data; real doctrine content is the owner's and arrives as a doctrine pack.

Evidence labels: **[F]** sourced fact, **[P]** probe result quoted from the research files (4-core cloud VM, not the target machine), **[A]** arithmetic shown here, **[E]** estimate to be confirmed by benchmark, **[U]** unverified. Rule and pattern ids (`STD-…`, `PERF-…`, `SIM-…`, `WASM-…`, `IMP-…`, `DB-…`) point into `research/R1` to `R5`.

**What this plan assumes.** The M0 to M8 plans are complete and their names, paths, formats and signatures are reused: above all M4's trigger expression (`TriggerExpr`, Kleene evaluation, `TriggerFacts`) and course-of-action schemas, M6's doctrine pack and `BattleDrillTemplateV1`, M7's `SystemSpec`, formation tables and `chordIsClear`, and M8's schedule table, command queue and effects wheel, side pictures, `SideView`, log envelope and record arena. M10 was readable in part (headings 1 to 3) and is followed where it names M11 (`order/act`, `SideView` readers of own counters, flags and states, `SNP1` version 2, the rules row before `adj.request`). M9 is being written in parallel. Assumptions about M9 and M10 are marked "(assumed, M9)" or "(assumed, M10)" and collected in section 13.2 with fallbacks.

Abbreviations: OPFOR (opposing force), COA (course of action), DP (decision point), ML and MD (most likely and most dangerous COA), ORBAT (order of battle), SoA (structure of arrays), IPC (inter-process communication), CDP (Chrome DevTools Protocol), FSD (Feature-Sliced Design), ADR (architecture decision record), CLI (command-line interface), JSONL (JSON Lines), PID (operating-system process id), UI (user interface), CPF-1 (M3's pretty canonical JSON form), HS (M4 plan seconds relative to a time base).

---

## 1. Outcome and scope

### 1.1 Goal

At the end of M11 a scenario can carry an opposing side in one of two modes. **Scripted:** each enemy COA holds a time-based plan (phases, movement legs, held legs) plus an ordered list of reactive rules over that side's perceived picture and own state; the rule engine runs at a fixed row of the tick, chooses one rule per unit by priority then stable id, and turns its actions into logged commands that start movement legs, routes, positions, battle drills or M10 actions. **Red cell:** a second planner runs the opposing side on the same computer; the two planners alternate through a handover that blanks the screen, replaces the renderer process, and loads only the incoming side's data, with a test that proves the previous side's picture is absent from every memory the renderer can reach. Every rule decision is explainable (which rule fired, why, and on demand why another did not) in the inspector and the log, and a scripted reaction is reproducible by seed.

### 1.2 In scope

| # | Item | Build-plan source | Section |
|---|---|---|---|
| 1 | Rule schema as data over the perceived picture and own state: scope, condition (M4 trigger nodes plus typed comparisons), actions, priority; no scripts | WP 1; technical choices | 3.3 to 3.5 |
| 2 | Rule engine at a fixed row of the tick; deterministic selection by priority, then stable id; commands through M8's queue | WP 2 | 4.2 to 4.4 |
| 3 | Rule indexing (scope, wake and shared facts) for 200 rules over 100 units in 0.5 ms | Gate; SIM-RUL-05 | 4.3, 5 |
| 4 | Battle drill execution from M6 templates (rules choose, templates sequence) | Verification line; SIM-RUL-01 | 4.5 |
| 5 | Explainability: `rule/fired` with the facts read; "why not" by re-evaluation; inspector integration | Risks line; SIM-RUL-04 | 4.7, 8.4 |
| 6 | Fictional template library; ML and MD COA records | WP 3; scope | 3.7 |
| 7 | Scenario v5: OPFOR mode, enemy COAs, templates applied, rules; migration `v4-to-v5` | Data line | 3.1, 3.12 |
| 8 | Enemy planning screen and structured rule editor with validation, English and Greek; enemy cards on Courses of action | WP 4; screens | 8 |
| 9 | Red cell handover with a blank screen between sides; proof of absence from renderer-reachable memory | WP 5; tests | 4.10, 4.11, 10.4 |
| 10 | Blind-change property test on rule decisions; reproducibility golden by seed | Tests; exit | 10.2, 10.3 |
| 11 | Scenario indexer v5, doctrine pack indexer v2 (no migration) | R5 milestone table | 3.11 |

### 1.3 Out of scope

Networking (build plan). Any model of outcomes, morale or decision quality: rules read integers produced elsewhere and select templates; what an M10 action yields is the owner's module. Random choice inside rules (the choice between ML and MD across runs is M13's pairing). Route search inside a tick. Replay and per-side review (M12), batch runs (M13 refuses red cell). Real doctrine content and thresholds. Security between planners: on one machine, hiding a side's picture is screen discipline, not security (accuracy file section 6); the proof is that the software never hands the data to the window.

### 1.4 What M11 receives, and what it assumes

| From | Used for |
|---|---|
| M3 | One id space (`nextId`), `Unit` (side, echelon), canonical writers, command store with undo, `ScenarioRepository`, atomic save and journal, Greek folding, fixtures F-platoon and F-company |
| M4 | `Coa`, `Phase`, `DecisionPoint`, `Branch`, `Graphic` and catalogue draw rules, `TriggerExpr` v1 and its limits, `evaluateTrigger` (Kleene reference), `TriggerFacts` port, `coa/duplicate` id plan, `widgets/coa-cards`, `features/edit-decision-point` trigger editor |
| M5 | `RouteV3` and route paths in level-0 cells |
| M6 | `DoctrinePack` loader, `BattleDrillTemplateV1`, `DrillAssignmentV4`, `MovementLegV4`, `PositionV4`, `0005_doctrine`, doctrine pack indexer v1 |
| M7 | `SlotRole`, `FormationTable`, `SystemSpec`, `validateSchedule`, `chordIsClear`, `bam16FromVector` |
| M8 | Schedule table (section 4.1 there), `CommandInput`, wheel, `order.resolve`, record arena and log encoder, `PerceptionEvent`, side pictures with read-time ageing, `SideView`, `local/perception-boundary` lint, `utility/sim-runner.ts`, digest matrix, `sim:*` tools |
| M9 (assumed except the `SimHost` port, which M9 2.4 and 7.2 now define for both hosts) | Worker protocol and `SimHost` port; run lifecycle reducer with turn-based `stopAt`; `ViewMode` and the side choke point; Simulate page; event inspector; order menu; view-leak harness with an IPC tap |
| M10 (assumed beyond the part read) | `order/act` command; per-entity counters, flags and enumerated states in `sim.adj`; `SNP1` version 2 sections 10 to 13; run spec and manifest v2; umpire view; `adj.request` in the intent phase |

### 1.5 What M11 hands on

| To | Part |
|---|---|
| M12 | Records `rule/*`, `drill/*`, `side/flag`, `rule/command` with `vis` masks and causes; snapshot section 14 (rule and drill state); `explainRules()` over a restored state; `SessionGuard` in main (a red-cell session may open only its own side's review) |
| M13 | Scenario v5 `opforMode`; scripted enemy COAs as batch pairings; `rule/fired` and `drill/*` counts as measures; rule state in the warm-reset image; refusal of red-cell and manual-drill setups |
| M14 | Rule sets and enemy templates as tactic content (rules reference ids that the anchor transform remaps); the handover screen in the release checklist |

### 1.6 Changes against the build plan, and why

Nothing in the build plan's M11 section is dropped.

| # | Change | Why | Source |
|---|---|---|---|
| 1 | Red-cell sessions host the simulation in the Electron utility process and replace the renderer process at every handover | The renderer's sim worker shares a process and Wasm memory with the window, so "absent from memory the renderer can reach" could not be proved there; a fresh process proves it by construction. M8 already certified the utility process in the digest matrix | Build plan test line; STD-SEC-08; M8 2.2 |
| 2 | A side projection of the scenario: in a red-cell session main sends the window only the records of its side (and common ones, read-only) | Planning data is a picture too; a blue COA in red's renderer heap would fail the proof | Accuracy file section 6; DB-23 |
| 3 | Enemy COAs may use the time base `exercise-start` instead of H-hour | H-hour is friendly planning data; red must be able to plan without it | This plan, section 3.2 |
| 4 | `drills.json` of the doctrine pack goes to schema version 2: each action key binds to an engine primitive, each trigger key to a condition, and a step may complete on `arrived` | M6 left action and trigger keys unbound ("M11 binds it to perceived events") | M6 3.2 |
| 5 | The engine is side-agnostic; friendly drill assignments run too when the scenario enables `friendlyDrills` (default off) | M6 says "M11 executes the templates that M6 stores"; one engine keeps the mirrored-sides test meaningful | M6 1.3; SIM-KRN-03 test |
| 6 | Rule firing semantics are "selection change", not "every tick while true" (`RULE-SEM-V1`) | Level firing would issue a command per tick; edge firing per rule interacts badly with first-match. A named assumption the owner can see | SIM-RUL-02 pitfall |
| 7 | Rule conditions compile to a deduplicated atom table and a short bytecode program instead of closures; a spike confirms | R3 estimates no margin for closures at 25 ns per evaluation; shared atoms remove most work | SIM-RUL-05; PERF-DOD-02 |
| 8 | The template library is a file kind of the doctrine pack (`enemy-templates.json`); schemas and loader are in `domain`, the built-in content in the fictional sample pack | The owner's real templates then arrive the same way as real drills | Build plan WP 3; M6 3.2 |
| 9 | Rules request engagement-like actions only through M10's `order/act`; the sample "Indirect fire" template binds to a fixture slot | No outcome modelling in rules | M10 1.5 |
| 10 | `routes.json` and exposure sets gain a `side` field in v5 | A blue route is blue planning data; projection needs an owner | Section 3.8 |
| 11 | Budgets added: handover times, editor validation, "why not" re-evaluation; the rule gate is measured on two fixtures, typical and adversarial | PA-1 | Section 5 |
| 12 | No database migration; scenario indexer v5 and doctrine pack indexer v2 only | As R5's milestone table | R5 section 11 |

Effect on size: the build plan calls M11 L. Items 1 and 2 add about 15 % [E]; items 6 and 7 are design, not volume.

---

## 2. Architecture

### 2.1 Packages, crates and slices

| Unit | Role in M11 | New or changed |
|---|---|---|
| `domain` | Rule, action and fact schemas; fact catalogue `FACTS-V1`; rule compiler front end (validation, interning, scope keys); enemy template schema, loader and `applyEnemyTemplate`; `drills.json` v2 and its migration; side projection table, `projectScenario`, `mergeSideProjection`; scenario v5 and `v4-to-v5`; natural-language rendering model (message keys and arguments, no locale code) | Changed |
| `sim` | `rules/` (compiled set, wake index, fact builders, atom and program evaluator, selection, explanation), `drills/` (drill executor), `sideview-bridge/own-units.ts` (truth side), four schedule rows, new record types and command kinds, snapshot section 14, reference interpreter | Changed |
| `crates/` | Nothing. Rules stay TypeScript (kernel language table, R4: auditability over speed) | Unchanged |
| `tools` | `rules:explain`, `rules:check`, `rules:bench-fixture`, `opfor:apply-template`; fixtures F-opfor-platoon and F-rules-200x100; red-cell end-to-end harness | Changed |
| `app` main | `red-cell/` session reducer, `SessionGuard`, side-projection handlers, process replacement, utility-process run host wiring; scenario indexer v5; doctrine pack indexer v2 | Changed |
| `app` renderer | Slices below; handover screen | Changed |

FSD slices (STD-FSD; pages first, STD-FSD-03):

| Slice | Layer | Content |
|---|---|---|
| `pages/plan` (M4, extended) | pages | "Enemy" mode: template list, OPFOR mode, enemy COA chips, map with enemy graphics, right panel (scripted plan and rule list) |
| `pages/handover` | pages | Blank handover screen; nothing but the incoming role, a turn counter and one button |
| `features/edit-enemy-rules` | features | Rule cards, condition tree editor, action editor, priority reordering, enable toggles, inline validation |
| `features/apply-enemy-template` | features | Template preview, role and reference binding checklist, one undoable command |
| `features/hand-over-side` | features | "End turn" and "Hand over" actions, confirmation, turn status; sends `redcell:*` IPC |
| `features/explain-rule` | features | "Why" and "Why not" popover over a `rule/fired` record or a unit at a tick |
| `entities/rule` | entities | Selectors over rule sets, compiled issue list, rendered rule sentences |
| `entities/course-of-action` (M4, extended) | entities | Side, ML or MD role, OPFOR block; `CoaBadge` gains the role chip |
| `widgets/coa-cards` (M4, extended) | widgets | Enemy cards: concept, trigger summary, source template |
| `widgets/event-inspector` (M9, extended, assumed) | widgets | Row renderers for `rule/*`, `drill/*`, `side/flag` records with the explain link |

### 2.2 Processes and threads

| Mode | Process, thread | Work |
|---|---|---|
| Planning (any mode) | Renderer main | Editor, template application, validation (debounced, section 5.1) |
| Scripted run | Renderer sim worker (M7, M9) | The whole tick including the four rule rows; no new thread |
| Scripted run, CLI and batch | CLI main or utility process (M8) | Same run core |
| Red-cell run | Utility process (`main/utility/sim-runner.ts`, M8) | The whole tick; side filter; posts side frames over a `MessagePort` |
| Red-cell, any time | Main | `RedCellSession` reducer, side projection and merge, `SessionGuard` on every scenario and catalogue handler, process replacement |
| Red-cell, any time | Renderer (one per side session, replaced at each handover) | Side session UI; its own terrain workers; no sim worker |

On 4 cores the red-cell run uses the utility process's one sim thread plus up to two walk helpers (M8), and the renderer keeps its terrain pool idle during a turn; never more threads than cores minus one (shared 3.5).

### 2.3 Ports (STD-PAT-06, STD-PAT-15)

| Port | Purpose | Adapters |
|---|---|---|
| `TriggerFacts` (M4) | Answer trigger nodes | M4 test tables; `RuleFactsAdapter` over a side's picture and own-unit table (reference evaluation and "why not") |
| `SideView` (M8, extended) | Read-only side picture, own-unit table, own counters, flags and enums | Built by the kernel per side; not exported from `@miltiadis/sim`'s index |
| `SimHost` (M9 2.4 and 7.2) | Commands in, events and frames out; the window's `SimClient` is built on it | `WorkerSimHost`, the renderer-side sim worker (M9; scripted runs); `UtilitySimHost` over a `MessagePort` from main to the utility process (red cell; side frames copied into a window-owned buffer in M9's `viewBuf` layout, orders as port messages in the ring encoding; the renderer is replaced at each handover); in-memory (tests) |
| `SideSession` (new, `app/src/ipc-contract/red-cell.ts`) | The window's only door to scenario data in a red-cell session | Main handlers behind `SessionGuard`; fake in slice tests |
| `TemplateSource` | Enemy templates and drills by id and version | Doctrine pack loader (renderer, through the storage bridge); Node file adapter in `tools`; fixtures |

### 2.4 Module map

```
packages/domain/src/
  rules/schema.ts              RuleV1, RuleSetV1, RuleExprV1, FactRef, RuleActionV1 (Zod)
  rules/facts.ts               FACTS-V1 catalogue: key, args, unit, group, temporal, subject kinds
  rules/actions.ts             ACTIONS-V1 catalogue: key, args, command kind, side effects
  rules/trig-map.ts            TRIG-MAP-V1: M4 state words -> fact atoms
  rules/validate.ts            rule set checks -> RuleIssue[]; unreachable-rule detection
  rules/front-end.ts           RuleSetV1[] + doc + pack -> RuleIR (interned facts, atoms, programs, scopes)
  rules/render.ts              rule -> RuleSentence (message keys and typed arguments)
  doctrine/drills-v2.ts        DoctrineDrillsV2, BattleDrillTemplateV2, DrillPrimitive
  doctrine/migrations/drills-v1-to-v2.ts
  opfor/template-schema.ts     EnemyTemplateV1, DoctrineEnemyTemplatesV1
  opfor/apply-template.ts      applyEnemyTemplate(doc, tpl, bindings) -> ScenarioCommand
  side/projection-table.ts     SIDE_RULES: every record kind -> side rule (exhaustive mapped type)
  side/project.ts              projectScenario(doc, side) -> SideProjection
  side/merge.ts                mergeSideProjection(full, side, projected) -> Result<ScenarioDoc, MergeError>
  scenario/migrations/v4-to-v5.ts
  commands/recipes-rules.ts    rule/*, ruleset/*, coa/set-role, opfor/set-mode, template/apply-enemy
  testing/rule-arbitraries.ts, rule-builders.ts
doctrine/sample-fictional/drills.json            v2, fictional
doctrine/sample-fictional/enemy-templates.json   six fictional templates (section 3.7)
packages/sim/src/
  rules/compiled-rules.ts      CompiledRules: frozen typed arrays (section 3.10)
  rules/compile.ts             RuleIR + CompiledRun -> CompiledRules (unit indices, slot ids, paths)
  rules/wake.ts                per-unit dirty groups, own-state signatures, wake ticks
  rules/fact-builders.ts       per-unit picture facts, side facts (areas, lines), own facts
  rules/track-grid.ts          per-side 256 m grid over the side's tracks (cache)
  rules/evaluate.ts            atoms with stamps, bytecode interpreter, temporal horizon
  rules/select.ts              RULE-SEM-V1 selection, cooldown, once
  rules/explain.ts             explainUnit(): full trace with the reference interpreter
  rules/state.ts               RuleState SoA (snapshot section 14)
  drills/drill-exec.ts         DRILL-SEM-V1 executor; step completion; primitive to command
  sideview-bridge/own-units.ts truth side: own-unit tables per side (cache)
  kernel/systems/rules-evaluate.ts, drill-advance.ts, rules-commit.ts, sideview-own.ts
  rules/reference-eval.ts      tree walk over RuleExprV1 with M4's Kleene rules, tracing; no index, no wake
                               (used by explain.ts; re-exported as rulesReference from @miltiadis/sim/testing)
packages/app/src/
  main/red-cell/session.ts     RedCellSession reducer and effects
  main/red-cell/guard.ts       SessionGuard: which handlers answer, with which projection
  main/red-cell/replace-renderer.ts
  main/red-cell/utility-host.ts   MessagePort wiring to sim-runner.ts; side tag set by main
  main/ipc/side-session-handlers.ts
  main/storage/indexers/scenario-indexer.ts (v5), doctrine-pack-indexer.ts (v2)
  ipc-contract/red-cell.ts
  renderer/pages/handover/, features/edit-enemy-rules/, features/apply-enemy-template/,
  renderer/features/hand-over-side/, features/explain-rule/, entities/rule/
packages/tools/src/cli/rules-explain.ts, rules-check.ts, opfor-apply-template.ts
packages/tools/src/fixtures/gen-opfor-fixtures.ts
packages/tools/src/e2e/red-cell-handover.spec.ts, heap-canary.ts
```

### 2.5 Data flow

**Plan.** Applying a template is one `template/apply-enemy` command (COA, phases, held legs, rule set with pending references); a checklist then binds roles and references. Rule edits are undoable M3 commands; validation runs debounced.

**Run start.** `compileRun` (M8) calls `compileRules`: the `domain` front end validates and interns rule sets, drill assignments and DP triggers into a `RuleIR`; `sim/rules/compile.ts` resolves ids to unit indices, legs and routes to paths, slot ids to slot indices, and builds the scope index. A setup error refuses the run before tick 0, naming the rule. A `rule/set` record logs the program hash.

**Tick t.** `rules.evaluate` (intent) picks the units to evaluate (wake index), builds facts from `SideView` (pictures and own-unit tables committed in t − 1) and the weather in force, which both sides know,, runs the programs and selects one rule per unit. `drill.advance` (intent) checks running drill steps. `rules.commit` (commit) applies rule, drill and flag state and puts every resulting order on the wheel at its effective tick, with its records. `sideview.own` (commit) refreshes the own-unit tables for t + 1. No rule sees its own output in the tick it fired.

**Red-cell turn.** Main blanks the window by killing its renderer, reloads a fresh one on the handover page, and on confirmation opens the side session, which receives only the side projection (`side:open`) and side frames from the utility process over a port that main tagged with the side. "End turn" merges the projection back (`side:commit`); after the last side, main runs the turn while the handover page shows "Running turn n".

---

## 3. Data design

All M3 rules hold: CPF-1 canonical files, integers only, strict Zod objects with `.describe()` texts (omitted here, STD-CMT-21), ids from the scenario counter under brands (SIM-EDT-03), no time stamp under a hash.

### 3.1 Scenario bundle v5

`scenario.json` and the manifest go to version 5. One file kind is added per COA that has rules; four files change shape.

| Path | Change |
|---|---|
| `scenario.json` | `opfor` block (below) |
| `plan/coa-<id>.json` | `schemaVersion` 2: `Coa` gains `side: 'friendly' \| 'enemy'`, `timeBase`, `opfor` (section 3.2) |
| `plan/rules-<id>.json` | New, one per COA with a rule set (section 3.3); written only when non-empty |
| `routes.json`, `exposure-sets.json` | `schemaVersion` 2: each record gains `side: Side \| null` (section 3.8) |

```ts
export const OpforMode = z.enum(['none', 'scripted', 'red-cell']);   // catalogue stores 'red_cell' (R5 CHECK)
export const ScenarioHeaderV5 = ScenarioHeaderV4.extend({
  schemaVersion: z.literal(5),
  opfor: z.strictObject({
    mode: OpforMode,
    exerciseStartUtcS: UtcS.nullable(),          // time base for enemy COAs; common to both sides
    friendlyDrills: z.boolean(),                 // run friendly drill assignments (change 5); default false
    redCell: z.strictObject({
      turnS: z.int().min(10).max(3_600),         // UNITS: s of simulated time per turn
      firstRole: z.enum(['friendly', 'enemy']),
      umpireRole: z.boolean(),                   // offers a third, ground-truth role at handover
    }).nullable(),                               // INVARIANT: non-null exactly when mode = 'red-cell'
  }),
});
```

### 3.2 Course of action v2

```ts
export const CoaV2 = Coa.extend({
  side: z.enum(['friendly', 'enemy']),           // M4 reserved the widening (M4 3.3)
  timeBase: z.enum(['h-hour', 'exercise-start']),// how HS values of this COA are read; enemy default 'exercise-start'
  opfor: z.strictObject({
    role: z.enum(['most-likely', 'most-dangerous']).nullable(),   // catalogue: 'most_likely', 'most_dangerous'
    triggerSummary: UserText(200),               // planner's words on the enemy card
    template: z.strictObject({ uid: z.string(), id: TemplateId, version: z.int().min(1) }).nullable(),
  }).nullable(),                                 // INVARIANT: non-null exactly when side = 'enemy'
});
```

Hard rules added to `plan/validate.ts`: at most one ML and one MD COA per side; an enemy COA's tasks, legs, positions and drill assignments name enemy units only; `selected` stays a friendly status. The M4 `MatrixRow.kind: 'enemy'` row remains the friendly planner's text expectation and is unrelated to enemy COAs.

### 3.3 Rule schema (Specification pattern, STD-PAT-12)

The condition language **is M4's `TriggerExpr`**, widened by two subject kinds and two node kinds, so the M4 trigger editor and evaluator are reused. Depth at most 6, at most 48 nodes, checked after parsing.

```ts
export const RuleId = Id.brand<'RuleId'>();
const SubjectV2 = z.discriminatedUnion('kind', [
  ...Subject.options,                                              // M4: { unit } | { text }
  z.strictObject({ kind: z.literal('self') }),                     // the unit the rule is evaluated for
  z.strictObject({ kind: z.literal('role'), role: AsciiKey }),     // a template role bound to an own unit
]);
export const FactRef = z.strictObject({
  fact: FactKey,                                                   // FACTS-V1 key, section 3.4
  subject: SubjectV2.optional(),                                   // own-state facts only; default self
  args: z.array(z.union([z.int(), AsciiKey, RefOrPending])).max(3),// typed per fact by the catalogue
});
export const RuleExprV1: z.ZodType<RuleExprV1> = z.lazy(() => z.discriminatedUnion('op', [
  ...TriggerExprNodes(SubjectV2),                                  // all, any, not, state, crossed, time, phase, report
  z.strictObject({ op: z.literal('cmp'), ref: FactRef,
    cmp: z.enum(['lt', 'le', 'eq', 'ne', 'ge', 'gt']), value: z.int() }),   // UNITS: the fact's file unit
  z.strictObject({ op: z.literal('in'), ref: FactRef, set: z.array(z.int().min(0).max(31)).min(1).max(32) }),
]));
const RefOrPending = z.union([z.int().min(1),                     // a GraphicId, RouteId, LegId, PositionId, DP id
  z.strictObject({ pending: AsciiKey })]);                         // template reference not yet bound

export const RuleActionV1 = z.discriminatedUnion('act', [
  z.strictObject({ act: z.literal('drill'), drill: DrillKey, version: z.int().min(1) }),
  z.strictObject({ act: z.literal('leg'), leg: RefOrPending }),          // a held leg of this COA
  z.strictObject({ act: z.literal('route'), route: RefOrPending }),      // join a planned route
  z.strictObject({ act: z.literal('occupy'), position: RefOrPending }),  // M6 position, straight chord
  z.strictObject({ act: z.literal('halt') }), z.strictObject({ act: z.literal('resume') }),
  z.strictObject({ act: z.literal('posture'), posture: z.int().min(0).max(3) }),
  z.strictObject({ act: z.literal('face-threat') }),
  z.strictObject({ act: z.literal('act'), slot: z.union([SlotId, z.strictObject({ pending: AsciiKey })]),
    target: z.enum(['none', 'nearest-fresh-track']) }),                  // M10 order/act
  z.strictObject({ act: z.literal('flag'), key: AsciiKey, value: z.boolean() }),
  z.strictObject({ act: z.literal('report'), code: AsciiKey }),
]);
export const RuleV1 = z.strictObject({
  id: RuleId, name: UserText(80), enabled: z.boolean(),
  priority: z.int().min(0).max(999),             // higher first; equal priorities resolve by rule id (build plan)
  scope: z.strictObject({ units: z.array(UnitId).max(64).nullable(), roles: z.array(AsciiKey).max(16).nullable(),
    echelons: z.array(Echelon).max(6).nullable() }),     // null = no filter; all filters intersect
  when: RuleExprV1,
  then: z.array(RuleActionV1).min(1).max(4),     // applied in list order
  delayS: z.int().min(0).max(3_600),             // reaction delay, a planner value shown as placeholder
  cooldownS: z.int().min(0).max(86_400), once: z.boolean(),
  note: UserText(300),
  from: z.strictObject({ templateId: TemplateId, ruleKey: AsciiKey }).nullable(),
});
export const RuleSetV1 = z.strictObject({
  kind: z.literal('scenario-rules'), schemaVersion: z.literal(1), coa: CoaId,
  roles: z.array(z.strictObject({ role: AsciiKey, unit: UnitId.nullable() })).max(32),   // sorted by role
  heldLegs: z.array(z.strictObject({ leg: LegId, hook: AsciiKey })).max(64),             // not issued at tick 0
  rules: z.array(RuleV1).max(256),                                                       // sorted by id
});
```

A rule's side is its COA's side. Hard rules (`rules/validate.ts`; a command that breaks one is refused): every subject is own-side (`rule.subject-not-own`; an enemy rule naming a friendly unit is rejected, so a rule cannot read the other side's truth by construction); `text` subjects and `report` nodes are allowed but always answer unknown and are flagged; fact arguments match the catalogue; a held leg belongs to this COA. Soft issues (listed, saved): pending references (the rule cannot be enabled at run start), an empty scope, an unreachable rule (section 4.8), an action whose M10 slot is absent from the active slot list, a drill with a `manual` step in an unattended run.

### 3.4 Fact catalogue `FACTS-V1` (`domain/src/rules/facts.ts`)

Facts are integers computed only from the side's picture, the side's own-unit table, own counters, flags and enums (M10), the side's flags, the weather and the clock. File units are what the editor and files hold; engine units are what the evaluator compares; compile converts constants once. "Temporal" facts change with time alone and feed the wake horizon (section 4.4). Unknown is a value, never an error.

| Key | Args | File unit, engine unit | Group | Temporal | Unknown when |
|---|---|---|---|---|---|
| `own.move` | | enum: idle, waiting, moving, blocked, out-of-area | OWN | | |
| `own.posture` | | enum 0 to 3 | OWN | | |
| `own.activity` | | enum: none, plan, order, drill, halted | OWN | | |
| `own.drill-active`, `own.drill-done` | drill key | bool | OWN | | |
| `own.leg` | held-leg hook | enum: held, active, done | OWN | | hook not in the COA |
| `own.halted-for` | | s, ms | OWN | yes | moving |
| `own.since-order` | | s, ms | OWN | yes | no order yet |
| `own.at` | graphic | bool (`RULE-AT-V1`) | OWN | | |
| `own.crossed` | line graphic | bool, sticky since run start | OWN | | |
| `own.counter` | counter id | permille of capacity, summed over the unit's entities | OWN | | counter undeclared (M10) |
| `own.flagged` | flag id | count of the unit's entities with the flag | OWN | | flag undeclared (M10) |
| `own.enum` | enum id, value | count of entities in that value | OWN | | enum undeclared (M10) |
| `pic.nearest` | age: fresh or known | m, mm (guide to last known position) | PIC | | no such track |
| `pic.within` | age, range m | count | PIC | | |
| `pic.newest-age` | | s, ms since the newest track appeared | PIC | yes | no track |
| `pic.count` | age | count (side-level) | PIC | | |
| `pic.in-area` | age, area graphic | count (side-level) | PIC | | |
| `pic.past-line` | age, line graphic, left or right | count (side-level) | PIC | | |
| `side.flag` | key | bool | SIDE | | |
| `side.dp` | decision point | bool, sticky | SIDE | | |
| `cond.visibility`, `cond.light`, `cond.precip`, `cond.ground` | | m, enum, enum, enum; visibility at the unit, fog areas included (`weather-and-conditions.md` section 9) | COND, dirty at `cond/changed`; with fog areas present, visibility is part of `ownSig` too, so a moving unit wakes | | |
| `time.coa` | | s (HS in the COA's time base), ms | TIME | yes | time base unset |
| `rule.since-fired` | rule, self or side | s, ms | RULE | yes | never fired |

`fresh` and `known` follow M8's read-time ageing (`known` = fresh or stale; lost tracks count for neither). The M4 nodes map to atoms through `TRIG-MAP-V1`: `moving` = `own.move = moving`; `halted` = `own.move ∈ {idle, waiting, blocked}`; `established at G for N` = halted ∧ `own.at G` ∧ `own.halted-for ≥ N`; `in-contact` = `pic.within(fresh, RULE-CONTACT-V1 range) ≥ 1`; `suppressed` = `own.flagged(suppressed) ≥ 1` when the M10 state definitions declare a flag `suppressed`, else unknown; `withdrawing` = some held leg with hook `withdraw` is active; `not-present` = `own.counter(personnel) = 0` when declared, else unknown; `task-complete` = the unit's active leg or drill is done; `observed` and `reinforced` are always unknown (a side cannot know it is observed). `crossed` = `own.crossed`; `time` and `phase` read `time.coa` and the phase window; `report` is unknown.

### 3.5 Actions `ACTIONS-V1` and command kinds

Each action becomes one or more M8 `CommandInput` records with `source: 'rule'` or `'drill'` and `side` = the rule's side. M8's source enum gains both values; the precedence in `order.resolve` becomes `ui` > `rule` > `drill` > `script` > `plan` (a person's order beats an automatic one in the same tick; otherwise M8's `(side, source, sourceSeq)` tie-break is unchanged).

| Action | Command | Payload built at decision time | Refused (`cmd/refused` code) when |
|---|---|---|---|
| `drill` | `order/start-drill` (new) | drill index, version | drill missing from the pack (compile error instead) |
| `leg` | `order/follow-path` | compiled path of the held leg, formation and technique of the leg | leg already done |
| `route` | `order/follow-path` | guide position, then the route from its vertex nearest the guide (ties: lower vertex index) | connecting chord blocked (`move.chord-blocked`) |
| `occupy` | `order/follow-path` | two vertices: guide, position (`RULE-OCCUPY-V1`) | chord blocked or longer than 2 km |
| `halt`, `resume`, `posture` | M8 kinds | | |
| `face-threat` | `order/face` (new) | `bam16FromVector` to the nearest fresh track's last known position | no fresh track |
| `act` | `order/act` (M10) | slot, subject = nearest fresh track id (side-local) | as M10 (`subject.not-perceived` …) |
| `flag` | `side/set-flag` (new) | key, value | |
| `report` | `side/report` (new) | code; no state change | |

Two more command kinds come from the interface: `order/drill-advance { unit, step }` completes a `manual` drill step (red cell or umpire), and `rule/set-enabled { coa, rule, enabled }` lets the umpire switch a rule off during a run (input record, effective next tick).

### 3.6 Doctrine pack `drills.json` version 2

```ts
export const DrillPrimitive = z.enum(['hold', 'halt', 'resume', 'posture', 'face-threat', 'occupy',
  'start-leg', 'act', 'set-flag', 'report']);                        // DRILL-PRIM-V1 = ACTIONS-V1 minus drill and route
export const DoctrineDrillsV2 = z.strictObject({
  kind: z.literal('doctrine-drills'), schemaVersion: z.literal(2),
  triggers: z.array(z.strictObject({ key: AsciiKey, name: Localised,
    when: RuleExprV1.nullable() })).max(64),                         // id-free: only self, picture, clock facts
  actions: z.array(z.strictObject({ key: AsciiKey, name: Localised, primitive: DrillPrimitive,
    arg: z.union([z.int(), AsciiKey]).nullable() })).max(64),        // e.g. posture 1, position role 'alternate'
  drills: z.array(BattleDrillTemplateV2).max(128),                   // sorted by id
});
// BattleDrillTemplateV2 = V1 with `done` widened by { kind: 'arrived' } (the step's movement order completed)
```

A pack trigger's `when` may not name a scenario id (the validator walks the tree): it uses only `self`, `pic.*` with constant ranges and `time.*`. `drills-v1-to-v2` is pure: triggers get `when: null`, actions get `primitive: 'hold'`, each with a pack `ValidationIssue` (`drill.trigger-unbound`, `drill.action-unbound`). An unbound trigger disables auto-start; an unbound action holds. The fictional sample pack ships bound v2 content, for example trigger `contact.fictional` = `pic.within(fresh, 800) ≥ 1` and drill `drill.react-to-contact.fictional` (steps: element `posture 1` done after 5 s; weapons `face-threat` done after 2 s; element `occupy alternate` done on `arrived`). All values are placeholders and labelled so.

### 3.7 Enemy templates and the fictional library

`enemy-templates.json` (kind `doctrine-enemy-templates`, `schemaVersion` 1) is a new optional file of the doctrine pack; packs without it load as before.

```ts
export const EnemyTemplateV1 = z.strictObject({
  id: z.string().regex(/^opfor\.[a-z0-9.-]+$/), version: z.int().min(1), name: Localised, summary: Localised,
  echelon: Echelon, fictional: z.boolean(), source: z.string().max(200),
  defaultRole: z.enum(['most-likely', 'most-dangerous']).nullable(),
  concept: Localised, triggerSummary: Localised,
  roles: z.array(z.strictObject({ key: AsciiKey, name: Localised, echelon: Echelon.nullable() })).max(16),
  refs: z.array(z.strictObject({ key: AsciiKey, name: Localised,
    kind: z.enum(['graphic', 'route', 'position', 'slot']), graphicType: GraphicTypeKey.nullable() })).max(16),
  phases: z.array(z.strictObject({ key: AsciiKey, name: Localised, startS: z.int().nullable(),
    endState: Localised })).max(12),            // startS relative to the time base; null = event-driven
  heldLegs: z.array(z.strictObject({ hook: AsciiKey, role: AsciiKey, route: AsciiKey })).max(8),
  drills: z.array(z.strictObject({ role: AsciiKey, drill: DrillKey, version: z.int() })).max(16),
  rules: z.array(RuleV1.omit({ id: true, from: true }).extend({ key: AsciiKey })).max(64),   // refs as { pending: key }
});
```

The built-in library (all `fictional: true`, wording "fictional sample, not doctrine"), from the approved mock-up "Enemy courses of action":

| Id | Echelon | Default role | Roles and references | Rules (summary) |
|---|---|---|---|---|
| `opfor.hasty-defence.squad` | squad | ML | mg, op, element; alt-pos (area), rte-alt (route) | contact: react drill; held on position 60 s under flag `suppressed`: leg `to-alt` |
| `opfor.delay.section` | section | | rear, front; pl (line), rte-back | tracks past `pl`: leg `fall-back`; then flag `phase-2` |
| `opfor.counterattack.section` | section | MD | reserve, fix; pl (line), catk (route) | tracks past `pl` and not `side.flag reserve-committed`: leg `catk`, flag |
| `opfor.linear-ambush.squad` | squad | | assault, cut-off; kill-zone (area) | tracks in `kill-zone` ≥ 1: `act` fire slot; withdraw after 120 s |
| `opfor.raid.team` | team | | team; obj (area), rte-in, rte-out | at `obj` for 60 s: leg `out` |
| `opfor.indirect-request.team` | team | | observer; fire (slot) | fresh track within 2 km: `act` on the bound slot, cooldown 300 s |

### 3.8 Side projection table (`domain/src/side/projection-table.ts`)

Every record kind of `ScenarioDoc` has exactly one row; the table's type is a mapped type over the document's collection keys, so adding a collection without a row is a compile error.

| Records | Rule | In a side session |
|---|---|---|
| Header, pack reference, origin, capability set, mobility, entity types used by own units | common | read-only |
| Units, entities | `unit.side` | own only |
| Entity types and capability rows keyed by entity type | used by own units | own only, read-only |
| COAs and everything with `coaId` (phases, rows, tasks, DPs, branches, legs, positions, fire control, drill assignments, task organisation, rule sets, COA graphics) | the COA's side | own only |
| Graphics with `coa: null` | common | read-only |
| Routes, exposure sets | `side` (v5) | own and `null` (read-only) |
| Mission, time plan, workflow state, product records | friendly | friendly only |
| `opfor` header block | common, but `redCell` hidden from both | read-only |

`nextId` is passed through; it reveals the total number of records, a side channel accepted and documented (section 13.1, risk 6). `mergeSideProjection` replaces exactly the own records, refuses a change to any read-only or other-side record (`merge.foreign-change`), takes `nextId = max`, and is property-tested (section 10.2).

### 3.9 Scenario commands added

M3 command conventions (results, not intentions; explicit ids; one command per gesture).

| Kind | Payload | Coalesces |
|---|---|---|
| `opfor/set-mode` | mode, exercise start, red-cell settings | yes |
| `coa/set-side-role` | COA id, side (only while it has no tasks), ML or MD role, trigger summary | yes |
| `template/apply-enemy` | template id and version, new COA record, phases, held legs, rule set, `idMap` contiguous from `nextId` in a fixed order (COA, phases by template order, rules by key) | |
| `ruleset/bind` | COA, role or reference key, unit or record id (replaces every `{ pending: key }`) | |
| `ruleset/hold-leg`, `ruleset/release-leg` | COA, leg, hook | |
| `rule/add`, `rule/update`, `rule/delete` | record; id and fields (`when` and `then` replaced whole); ids | update: yes |
| `rule/reorder` | COA, `[ruleId, priority][]` for every changed rule | |
| `rule/set-enabled` | COA, rule, enabled | |

### 3.10 Compiled rules and rule state (sim worker heap)

`CompiledRules` is frozen after run start (Flyweight shared by every unit using a rule). Typed arrays, indexed by small integers assigned in ascending id order (PERF-FLY-04).

| Array | Type | Meaning |
|---|---|---|
| `factKey`, `factArg0..2`, `factSubject` | `u8`, `i32 × 3`, `u16` | Interned fact slots; subject = own-unit index or `0xFFFF` self |
| `atomFact`, `atomOp`, `atomK`, `atomMask` | `u16`, `u8`, `i32`, `u32` | Interned atoms: slot, comparison, constant in engine units, or enum bit mask |
| `prog`, `progStart` | `i32`, `u32` | Bytecode of every rule, concatenated (section 4.2) |
| `ruleSide`, `rulePrio`, `ruleId`, `ruleFlags`, `ruleDelayTicks`, `ruleCooldownTicks` | `u8`, `u16`, `u32`, `u8`, `u16`, `u32` | Per compiled rule; flags: once, enabled, kind (0 rule, 1 drill trigger, 2 DP) |
| `ruleDeps` | `u8` | OR of the groups its atoms read: OWN 1, PIC 2, SIDE 4, RULE 8, TEMPORAL 16, COND 32 |
| `actStart`, `actWords` | `u16`, `i32` | Actions as fixed 6-word records `[kind, a0..a4]` |
| `unitRulesStart`, `unitRules` | `u32`, `u16` | Scope index: each unit's applicable rules sorted (priority desc, id asc) |
| `unitFacts` | `u16` | Each unit's fact slots, deduplicated |
| `unitAtoms` | `u16` | Each unit's atoms |

**Rule state** (`state` tag in the M8 sense; snapshot section 14, in stable-id order of units and ascending rule index): per unit `selected u16` (`0xFFFF` none), `wakeTick u32`, `ownSig u32` (cache, rebuilt), `crossedBits u32` (one bit per line fact slot of the unit, at most 32); per (unit, scoped rule) `lastFiredTick u32` (`0xFFFFFFFF` never) and `exhausted u1`; per side `flags` (sorted `(key index, value)` pairs, at most 256), `dpTrue` bits, `pictureEpoch u32` (cache). **Drill state** per unit: `drill u16`, `startTick u32`, `stepStartTick u32 × 24`, `stepState u2 × 24` (waiting, running, done, failed), `orderSeq u32 × 24` (the command whose completion means `arrived`). Snapshot `SNP1` goes to version 3 (M10 made it 2): section 14 `rules` holds both; a reader of versions 1 and 2 treats rules as absent.

### 3.11 Log records added (`domain/src/run/log-types.ts`)

| Type | Kind | Vis | Data | Cause |
|---|---|---|---|---|
| `rule/set` | derived | that side | `side`, `coa`, `program` (hex of SHA-256 of the compiled program, 16 digits), `rules`, `atoms`, `facts` (version) | none (tick 0) |
| `rule/fired` | derived | that side | `unit`, `rule`, `kind` (0 rule, 1 drill trigger, 2 DP), `prio`, `hash` (rule content, 16 hex), `prev` (previously selected rule or −1), `facts` (flattened `[slot, value]` for every fact the selection read), `unknown` (atoms that answered unknown) | none |
| `rule/command` | derived | that side | the `CommandInput`, `rule` or `drill`, `effectiveTick` | `rule/fired` or `drill/step` |
| `drill/start`, `drill/end` | derived | that side | `unit`, `drill`, `code` (end: done, replaced, failed) | `cmd/effective` |
| `drill/step` | derived | that side | `unit`, `drill`, `step`, `state` (running, done, failed), `code` | `drill/start` or previous step |
| `side/flag` | derived | that side | `side`, `key`, `value` | `rule/command` |
| `side/report` | derived | that side | `side`, `unit`, `code` | `rule/command` |
| `rule/enabled` | input | that side and umpire | `coa`, `rule`, `enabled` | none |

Rule-made commands are logged as derived `rule/command` records and never as `cmd/issued` (input), so `sim:verify`, which replays input records only, regenerates them instead of issuing them twice. All `rule/*`, `drill/*` and `side/*` records carry only the rule side's bit in `vis`: a friendly side view never receives an enemy rule decision (the view-leak test checks it).

### 3.12 Database: no migration

`0004_scenario` already holds `scenario.opfor_mode` and enemy rows in `scenario_coa`; `0005_doctrine`'s `template.kind` already allows `enemy_coa` (R5, DB-58).

- **Scenario indexer v5** reads the v5 manifest summary (DB-03) and in its one transaction per bundle sets `opfor_mode` (`'red-cell'` stored as `'red_cell'`) and writes `scenario_coa` rows with `side` and `role` (`most_likely`, `most_dangerous`) for every COA.
- **Doctrine pack indexer v2** adds one sub-document `item` and one `template` row (`kind 'enemy_coa'`, `side 'enemy'`, `echelon`, `fictional`) per enemy template, and indexes folded English and Greek names in `search_fts` (DB-41, R5 D6).
- **Side filter** (DB-23): in a red-cell session every catalogue handler takes the side from `SessionGuard`, never from the request; `scenario_coa` queries add `side = :side`, and library, search and recent-file handlers answer only the open scenario (section 4.10).

### 3.13 Versions and migration

| Thing | Version | Rule |
|---|---|---|
| Scenario document and manifest | 5 | `migrateV4ToV5`: pure; `opfor: { mode: 'none', exerciseStartUtcS: null, friendlyDrills: false, redCell: null }`; every COA becomes v2 with `side: 'friendly'`, `timeBase: 'h-hour'`, `opfor: null`; routes and exposure sets get `side` from the legs and COAs that use them (one side only: that side; else `null`); no id allocated, no clock read; frozen v4 fixture and golden v5 output; `<name>.backup-v4` on first save |
| `plan/rules-<id>.json` | 1 | New |
| `drills.json` | 2 | `drills-v1-to-v2` |
| `enemy-templates.json` | 1 | New optional pack file |
| Fact and action catalogues | `FACTS-V1`, `ACTIONS-V1` | Additive only within a version; a changed meaning is a new key |
| `SNP1` | 3 | Section 14 added, the id M8 reserved (final version table: M8 3.11; v1 M8, v2 M10, v3 M11) |
| Schedule | hash | Four rows added; `simVersion` changes |
| Catalogue | `user_version` unchanged | Scenario indexer 5, doctrine pack indexer 2 |

### 3.14 Named assumptions added (`docs/assumptions/rules.md`, cited as `ASSUMPTION(<id>)`, listed in the manifest)

| Id | Choice |
|---|---|
| `RULE-SEM-V1` | Per unit, the selection is the first applicable, enabled, not exhausted, not cooling rule in (priority desc, id asc) whose condition is true; unknown is not true. Actions are issued only when the selection changes to a rule; a lapse to "none" issues nothing |
| `RULE-LATENCY-V1` | A rule reads state at t (pictures committed in t − 1); its commands are issued at t and take effect at `t + max(1, ceil(delayS × 1000 / tickMs))` |
| `RULE-AT-V1` | "At" a graphic: inside an area; within 25 m of a point; within 10 m of a line |
| `RULE-CONTACT-V1` | The `in-contact` state word means a fresh track within 1,500 m (placeholder, editable per scenario in a future version) |
| `RULE-OCCUPY-V1` | Occupy moves along the straight chord if `chordIsClear` and at most 2 km |
| `DRILL-SEM-V1` | A step starts when every earlier step has started and its actor role is free; steps of one role run in order; the drill ends when every step is done or failed |
| `DRILL-ROLE-V1` | An actor role resolves to the unit's children placed in formation slots of that role; `any`, or no child with the role, means the whole unit |
| `RULE-DRILLPRIO-V1` | A drill assignment acts as a rule of priority 500 whose condition is the pack trigger's binding |

---

## 4. Algorithms and kernels

All TypeScript (kernel language table: rules stay TypeScript). Recorded paths use integers and `det-math` only (SIM-DET-02); no `Map`, `Set` or object-key iteration in `sim/src/rules` and `sim/src/drills` (`local/no-unordered-iteration`); no allocation inside the four rule systems (IMP-10).

### 4.1 Compile (`domain/rules/front-end.ts`, `sim/rules/compile.ts`), once per run

1. **Collect.** Rule sets of the run's COAs; drill assignments of those COAs (friendly ones only when `friendlyDrills`) become rules of kind 1 with id = assignment id, priority 500, scope = the unit, `when` = the pack trigger's binding, `then` = `drill`; DPs of those COAs become side-level rules of kind 2 whose action sets `side.dp`.
2. **Validate** with `rules/validate.ts`; any hard error or an enabled rule with a pending reference is a `RunSetupError` naming COA, rule and field.
3. **Lower M4 nodes** through `TRIG-MAP-V1` into `cmp` and `in` nodes, so the engine sees one node family.
4. **Intern** fact slots (key, args, subject) and atoms (slot, op, constant) in canonical order (sorted by their canonical bytes), converting constants to engine units (m → mm × 1,000; s → ms × 1,000, then `ceil` to ticks only where a tick count is needed).
5. **Emit bytecode** per rule (below), and `ruleDeps` as the OR of its atoms' groups; `wakeOn` is therefore derived, never written by hand (SIM-RUL-05 exactness condition).
6. **Scope index.** For each unit of each side in ascending stable id: the rules whose side, unit, role and echelon filters admit it, sorted by (priority desc, id asc); its fact slots and atoms are the union over those rules.
7. **Hash** the canonical program (fact table, atom table, bytecode, scope index, actions) with SHA-256 → `rule/set.program`.

Cost: O(R × N + nodes) for R rules and N units; 200 × 100 is 20,000 scope tests, under 5 ms [E].

**Bytecode.** One `Int32Array`; values are Kleene truth values 0 false, 1 true, 2 unknown. Opcodes, two words each: `ATOM i` (push atom i), `NOT`, `AND_INIT` and `OR_INIT` (push the group's neutral value, true or false), `AND_STEP end` and `OR_STEP end` (pop the child's value and fold it into the group value below it; if the group value is now false, or true, jump to `end` and skip the group's remaining children), `END`. The stack depth never exceeds the expression depth plus one (at most 7). Kleene rules are M4's: `all` is false if any argument is false, else unknown if any is unknown, else true; `any` is the dual; `not` swaps true and false (M4 4.11).

### 4.2 Per-tick evaluation (`rules.evaluate`, intent phase)

For each side s with rules, for each unit u of s in ascending stable id:

1. **Wake test.** Evaluate u when `(ruleDeps(u) & dirty(s, u)) ≠ 0` or `t ≥ wakeTick[u]`, where `dirty` has OWN if `ownSig[u]` changed (a 32-bit multiply-xor over the own-unit row, the unit's counter sums, flag counts and enum counts), PIC if `pictureEpoch[s]` changed, SIDE if the side's flag or DP bits changed, COND if `cond/changed` was written in this tick (a period, a fog area or the light band), RULE if any rule of s fired at t − 1. Otherwise skip: by construction its inputs are unchanged, so its selection is unchanged.
2. **Facts.** Fill u's fact slots into a scratch `Int32Array` (section 4.3); unknown is `−2^31`.
3. **Atoms** are evaluated lazily with a per-tick stamp: an atom read by several rules of u is computed once.
4. **Programs** of u's rules run in scope order. The first rule that is enabled, not exhausted, past its cooldown (`t − lastFiredTick ≥ cooldownTicks`) and returns true is the selection; later rules are not run.
5. **Temporal horizon.** While running, every temporal atom reports the earliest tick at which its value can change (section 4.4); `wakeTick[u]` = the minimum over atoms read and cooldown expiries of rules skipped, or `∞`.
6. **Fire.** If the selection differs from `selected[u]` and is a rule: write a fire intent `(u, rule, facts read)`; `rules.commit` will issue its actions. A change to "none" only updates `selected`.

Side-level rules (kind 2) run once per side before units, with the same steps and `self` facts forbidden. Nothing a rule writes is visible to another rule in the same tick: intents are applied in commit and commands take effect at t + 1 or later (SIM-RUL-02).

### 4.3 Facts (`sim/rules/fact-builders.ts`, `sideview-bridge/own-units.ts`, `track-grid.ts`)

**Own-unit table** (truth side, `sideview.own` row, commit phase): for each side, one row per own unit with guide x and y (mm), previous guide x and y, `moveState`, posture, activity, active leg and drill, `haltedSinceTick`, `lastOrderTick`, and the unit's counter sums, flag counts and enum counts from M10's `sim.adj` columns. It is a cache over committed state (rebuilt on restore). It is the only route by which own truth reaches rules, and it contains only own units.

**Track grid** (per side, cache): when `pictureEpoch[s]` changed, a counting sort of the side's known tracks into 256 m cells over the run area; O(T).

| Fact | Algorithm | Cost |
|---|---|---|
| `pic.nearest` | Ring search in the track grid from the guide's cell, stopping when the ring's inner distance exceeds the best; squared distances in integers (below 2^53 for 30 km) | O(tracks in the rings) |
| `pic.within` | One pass over cells within the largest range among u's slots; each track's squared distance is compared with every range slot of u (ranges sorted) | O(tracks within range) |
| `pic.count`, `pic.in-area`, `pic.past-line` | Side-level, once per picture change: crossing-number point-in-polygon in grid millimetres with integer cross products; "past a line" is the sign of the cross product against the polyline segment nearest the point (ties: lower segment index), `left` meaning positive | O(T × edges) per side |
| `own.at`, `own.crossed` | Point-in-area or distance to point and line with integers; `crossed` sets a sticky bit when the guide's step from previous to current position intersects the line (integer segment test, touching counts) | O(edges) |
| `own.counter` | `1000 × sum / capacity sum`, floor; unknown if the capacity sum is 0 | O(1) |

Graphics are converted to grid millimetres once at compile with M4's analysis frame.

### 4.4 Temporal horizon

For a temporal fact f(t) = `base + (t − t0) × tickMs` (ms since an event) compared with constant k, the comparison can flip only at `t* = t0 + ceil((k − base) / tickMs)` (for `ge` and `gt`; one tick later for `gt` when exact); `time.coa` is the same with `t0 = 0`. A comparison already past its flip point reports `∞`. Unknown temporal facts report `∞` (they change only by an event, which sets a dirty group). The unit sleeps until the minimum. This makes the wake index exact for time conditions without per-tick polling; a differential test (section 10.2) proves it.

### 4.5 Drill execution (`sim/drills/drill-exec.ts`, `DRILL-SEM-V1`)

- **Start.** An `order/start-drill` that wins `order.resolve` at tick E is handed to `rules.commit`: the previous drill of the unit, if any, ends with code `replaced`; the new drill state is set; step starts are computed at once, and each starting step's primitive becomes a `drill`-source command with effective tick E + 1.
- **Advance** (`drill.advance`, intent, each tick, units with a running drill only). A running step is done when its condition holds at t: `elapsed` (`t − stepStartTick ≥ ceil(seconds × 1000 / tickMs)`), `steps-done` (every named step done or failed), `arrived` (the command `orderSeq` has a `cmd/completed` or `move/arrived`), `manual` (an `order/drill-advance` for this step is effective). A step whose primitive was refused is `failed`, and the drill continues. Then every waiting step whose earlier steps have all started and whose actor role has no running step starts. Step time limits: a step not done within 3,600 s fails with `drill.step-timeout`.
- **Actors** (`DRILL-ROLE-V1`) resolve to child units at compile time through M7's `FormationTable` slot roles; commands go to each actor unit.
- **End.** When all steps are done or failed: `drill/end` (`done` or `failed`), activity returns to `none`, and the unit's plan does not resume by itself (a rule or `resume` action does that).

A drill with a `manual` step is refused at setup in unattended runs (CLI without a rulings file, batch): `rules.manual-drill-unattended`.

### 4.6 Explanation (`sim/rules/explain.ts`, SIM-RUL-04)

"Why": the `rule/fired` record already holds the fact values the selection read and the atoms that answered unknown; the inspector renders them with `domain/rules/render.ts`. "Why not rule X at tick t": `explainUnit(state, unit, t)` restores the nearest snapshot at or before t (at most 63 ticks to re-step), then runs the **reference interpreter** (`rules/reference-eval.ts`, a tree walk over `RuleExprV1` with no index and no wake) over every rule of the unit with tracing: for each rule, enabled, exhausted, cooling, scope, and each node's value. Pure and side-safe: the request names a unit of the asking side, and the trace reads only that side's `SideView`. Budget in section 5.

### 4.7 Unreachable rules (`domain/rules/validate.ts`)

Rule B is unreachable when a rule A with higher order has a scope that includes B's scope and a condition that B's condition implies. The check is exact for conjunctions of atoms: normalise each condition to a set of atoms when it is an `all` of `cmp` and `in` nodes; B is implied when, for every atom of A, B holds an atom on the same fact slot that is at least as strict (`ge 400` implies `ge 300`; `in {1}` implies `in {1,2}`). Other shapes are not judged. O(R² × atoms), 200 rules in about 2 ms [E].

### 4.8 Rendering rules as sentences (`domain/rules/render.ts`)

Each fact, comparison and action has an ICU message with typed arguments (`app.rules.fact.pic.within` = "{count, plural, one {a track} other {# tracks}} {age, select, fresh {seen} other {known}} within {range} m"); `render` returns `RuleSentence = { when: MsgRef[]; then: MsgRef[] }` and the interface formats it (STD-I18N-03, -05). Greek whole-sentence messages live in `el/rules.json`; engines carry no locale code.

### 4.9 Side projection, merge and the guard (`domain/side/*`, `main/red-cell/guard.ts`)

`projectScenario(doc, side)` walks `SIDE_RULES` and copies records into a new `ScenarioDoc` with structural sharing; O(records). `mergeSideProjection(full, side, projected)` diffs own records by id (replace, add, delete), checks that every common or foreign record is byte-identical in canonical form to the full document's, sets `nextId`, and returns the merged document or `merge.foreign-change` naming the record. `SessionGuard` holds the current role in main and wraps every scenario, run and catalogue handler: in a side session only `side:*`, `run:*` (side view), terrain, settings and diagnostics channels answer; each answer passes the projection or the `vis` filter; anything else returns `{ error: 'side-session' }`.

### 4.10 Red-cell session (`main/red-cell/session.ts`, STD-PAT-04)

```ts
export type Role = 'friendly' | 'enemy' | 'umpire';
export type RedCellState =
  | { s: 'off' }
  | { s: 'blanking'; to: Role; turn: number; reason: 'start' | 'end-turn' | 'turn-ran' | 'switch' }
  | { s: 'handover'; to: Role; turn: number; pid: number }          // fresh renderer shows pages/handover
  | { s: 'session'; role: Role; turn: number; pid: number; dirty: boolean }
  | { s: 'committing'; role: Role; turn: number }
  | { s: 'running-turn'; turn: number; untilTick: number }
  | { s: 'failed'; code: RedCellError };
export type RedCellEvent =
  | { e: 'start'; first: Role } | { e: 'renderer-gone'; pid: number } | { e: 'renderer-ready'; pid: number }
  | { e: 'confirm'; role: Role } | { e: 'end-turn' } | { e: 'commit-done' } | { e: 'commit-failed'; code: MergeError }
  | { e: 'turn-done'; tick: number } | { e: 'switch-role'; to: Role } | { e: 'stop' };
export function transition(st: RedCellState, ev: RedCellEvent): { state: RedCellState; effects: RedCellEffect[] };
```

Effects are data (`kill-renderer`, `reload-handover`, `send-projection`, `commit`, `run-turn`, `post-side-tag`). Turn order is `firstRole`, then the other side; after the second side commits, `running-turn` asks the utility process to run with `stopAt = tick + turnS × 1000 / tickMs` (M9 turn-based mode, assumed); `turn-done` blanks to the first role. The umpire role, when enabled, is reached only by `switch-role` from the handover page.

**Replacing the renderer** (`replace-renderer.ts`): set the window's background to the blank colour, call `webContents.forcefullyCrashRenderer()`, wait for `render-process-gone` and for the old PID to exit (poll `process.kill(pid, 0)` until `ESRCH`, at most 2 s), then `webContents.reload()` into `app://bundle/index.html#/handover`, which Electron starts in a new process after a forced crash [U, Electron documentation; verified by spike S1]. The window object stays, so STD-SEC-01's one window holds. Fallback if the spike fails: destroy the window and create a new one with the same options. The handover page receives no scenario data; it can call only `redcell:confirm` and `redcell:switchRole`.

### 4.11 Template application (`domain/opfor/apply-template.ts`)

`applyEnemyTemplate(doc, tpl, { name, units, role })` returns one `template/apply-enemy` command: a new enemy COA (`timeBase: 'exercise-start'`, ML or MD from the template), one phase per template phase, one matrix row per role, held legs for every `heldLegs` entry whose route reference is already bound (else listed as pending), and the rule set with every reference as `{ pending: key }` and every rule `enabled: false` until its references are bound. Ids are contiguous from `nextId` in a fixed order (COA, phases, rows, rules by key); the recipe re-derives the map and refuses a mismatch (`id_mismatch`, as M4's duplicate). `ruleset/bind` replaces pending keys and enables rules whose references are all bound and that were enabled in the template.

---

## 5. Performance design

### 5.1 Budgets added to `budgets.json` (M0 format, `since: "M11"`)

| Id | Fixture | Budget | Gate |
|---|---|---|---|
| `sim.rules.f200x100.adversarial.p99` | F-rules-200x100: 100 units, 200 rules all in scope of every unit, wake index off, every unit evaluated every tick, conditions false until the last rule | 0.5 ms (the build plan gate) | ref-machine |
| `sim.rules.f200x100.typical.p50` | Same rules with realistic scopes (about 20 per unit) and the wake index on, contact phase | 0.1 ms [E] | ref-machine |
| `sim.rules.f-opfor-platoon.mean` | F-opfor-platoon, `log-only`, 9,000 ticks: the four rule rows together | 0.01 ms | ref-machine; protects M13's 0.20 ms per tick |
| `sim.rules.compile.f200x100` | Compile at run start | 10 ms | ref-machine |
| `sim.rules.explain.f-opfor-platoon` | "Why not" re-evaluation, worst case 63 ticks re-stepped | 150 ms | ref-machine |
| `ui.rules.validate.200` | Validation and unreachable-rule check of a 200-rule set after one edit | 8 ms, off the input path (debounced 150 ms, idle callback) | ref-machine |
| `ui.redcell.blank` | "End turn" press to blank window | 100 ms p95 | e2e |
| `ui.redcell.handover-ready` | Blank to handover page in a fresh process | 1.5 s [E] | e2e |
| `ui.redcell.session-interactive` | Confirm to first map frame with side data | 3 s (the cold-start budget) | e2e |
| `redcell.commit.f-company` | `side:commit` merge and atomic save | 200 ms [E] | ref-machine |
| `sim.rules.ops.<fixture>.<counter>` | Units evaluated, atoms, opcodes, facts built, fires per fixed tick window | Exact baseline | counter |
| `sim.gc.f-opfor-platoon` | Collections in ticks 100 to 1,100 | 0 | counter |

### 5.2 Arithmetic [E unless marked]

**Adversarial fixture.** 100 units × 200 rules = 20,000 rule evaluations per tick [A], R3's 25 ns each with closures, exactly 0.5 ms, so no margin. With interning, the 200 rules are built from 40 distinct atoms over 12 fact slots (the generator is constrained so). Per unit: 12 fact slots, of which 4 picture facts over 100 tracks through the grid (about 0.2 µs per unit), the rest O(1) (about 0.1 µs); 40 atoms at about 4 ns: 0.16 µs; 200 programs of about 6 opcodes at about 1.5 ns per opcode with atoms already stamped: 1.8 µs. Per unit about 2.3 µs; 100 units 0.23 ms; side-level facts once (100 tracks × 8 graphics × 10 edges × 2 ns = 16 µs); intents and selection 10 µs. **Total about 0.26 ms against 0.5 ms.** The spike in task 3 measures closures against bytecode on this fixture; the faster is kept, and bytecode is required if closures exceed 0.4 ms.

**Typical (contact phase).** Pictures change every tick during contact, so every unit with picture rules is dirty; the scope index cuts 200 to about 20 rules per unit and first match stops early (about 5 programs): per unit about 0.5 µs, 100 units 0.05 ms.

**F-opfor-platoon** (16 enemy entities in 5 units, 18 rules, 9,000 ticks). Wake index: units are evaluated on about 8 % of ticks (contact, own state changes and temporal wakes) [E], about 0.4 units per tick × 1 µs, plus the own-unit table (5 rows, 0.5 µs) and the signature pass (0.3 µs): about 1.5 µs mean, well under 0.01 ms. M13's per-tick budget of 0.20 to 0.33 ms is therefore not at risk from rules.

**Handover.** Killing a renderer and reloading a page: about 0.3 to 1 s [E]; the side session's map, style and first tiles: within M1's 3 s cold-start budget. A turn of 60 s at 10x in the utility process with F-company: about 6 s of wall time plus no rendering.

### 5.3 Memory [A]

Compiled rules at 200 rules, 100 units: bytecode 200 × 12 words × 4 B = 9.6 KB; scope index 20,000 × 2 B = 40 KB (adversarial); atom and fact tables under 4 KB; per-(unit, rule) state 20,000 × 5 B = 100 KB; drill state 100 × 260 B = 26 KB; track grid per side (run area 20 × 20 km in 256 m cells: 6,241 cells × 4 B + T × 4 B) about 26 KB. Under 0.3 MB of worker heap in the worst case. Snapshot section 14 at F-opfor-platoon: about 2 KB.

### 5.4 Patterns, gates and measurement

Patterns: PERF-FLY-01 and -04 (compiled rule tables shared by every unit, indices by sorted id); PERF-DOD-02 (one monomorphic interpreter loop); PERF-DOD-05 and IMP-10 (scratch fact arrays and stamped atoms allocated once; no closures, iterators or literals inside the systems); STD-PAT-19 (wake by dirty groups and signatures); STD-PAT-20 (track grid); SIM-RUL-05 steps 1 to 3. Operation counters live in M8's `OPS` block (words 32 to 39, assumed free after M10) and are compared exactly in CI. Tick timings come from `tools/bench/cases/sim.rules.*.bench.ts` running the CLI core; the GC gate uses M8's `PerformanceObserver` method. Handover times come from Playwright timestamps around main-process events in the e2e build.

---

## 6. Design patterns used

| Pattern | Where | Why | Deliberately not |
|---|---|---|---|
| Specification (STD-PAT-12) | `RuleExprV1`, pack trigger bindings, DP triggers | Rules stay data: saved, shown, checked, compiled before the loop | No `eval`, no `new Function`, no JsonLogic evaluator (SIM-RUL-03) |
| Flyweight (STD-PAT-01, PERF-FLY-01) | `CompiledRules` tables, interned facts and atoms, compiled leg paths shared by a unit's entities, template library rows | 2-byte rule and atom indices per unit; one copy of each program | Rule state per (unit, rule): extrinsic, changes per tick |
| Interpreter over bytecode | `rules/evaluate.ts` | One hot loop, hashable program, no per-node calls | Inside Rust: rules stay TypeScript (R4 kernel table) |
| Command (STD-PAT-02) | Rule and drill actions as `CommandInput`; scenario edits | Logged, delayed, replayable; undo in the editor | Internal rule state changes |
| State (STD-PAT-04) | `RedCellSession` reducer; drill steps; `RULE-SEM-V1` selection | Explicit, testable states with a transition table | Boolean flags for session modes |
| Strategy (STD-PAT-03) | `SimHost` (worker or utility); closures or bytecode, chosen once at build time after the spike | One interface, chosen once | Per-rule dispatch |
| Dirty flag (STD-PAT-19) | Wake index, picture epoch, own signatures | Clean units cost nothing | Periodic re-evaluation every k ticks (would change results; would need a named assumption) |
| Spatial grid (STD-PAT-20) | Track grid per side | Linear, allocation-free | The truth grids of M8 (they would leak truth into rules) |
| Ports and facade (STD-PAT-06, -10) | `SideView`, `SideSession`, `TemplateSource` | Rules cannot name truth; the window cannot name the full scenario | Service locators |
| Repository (STD-PAT-11) | Side projection behind `side:*` | Storage hidden; testable in memory | |
| Observer (STD-PAT-05) | Not inside the tick | Listener order would become a result | |
| Rete forward chaining | Not used | Joins are pre-computed facts and chaining is excluded (SIM-RUL-05) | |
| Flow fields (PERF-SPA, R2) | Not used at M11 | Rules pick planned routes; no in-tick search | |

---

## 7. Interfaces

### 7.1 `@miltiadis/domain`

```ts
export function validateRuleSet(doc: ScenarioDoc, set: RuleSetV1, pack: DoctrinePack | null,
  slots: SlotListV1 | null): readonly RuleIssue[];
export function buildRuleIR(doc: ScenarioDoc, coaIds: readonly CoaId[], pack: DoctrinePack,
  opts: { friendlyDrills: boolean; unattended: boolean }): Result<RuleIR, RuleSetupError>;
export function renderRule(rule: RuleV1, ctx: RenderContext): RuleSentence;      // message keys and arguments
export function findUnreachable(rules: readonly RuleV1[]): readonly { rule: RuleId; shadowedBy: RuleId }[];
export function applyEnemyTemplate(doc: ScenarioDoc, tpl: EnemyTemplateV1,
  b: { name: string; units: Readonly<Record<string, UnitId>> }): Result<ScenarioCommand, TemplateError>;
export function projectScenario(doc: ScenarioDoc, side: 'friendly' | 'enemy'): SideProjection;
export function mergeSideProjection(full: ScenarioDoc, side: 'friendly' | 'enemy',
  projected: SideProjection): Result<ScenarioDoc, MergeError>;
export const FACTS_V1: readonly FactDef[]; export const ACTIONS_V1: readonly ActionDef[];
export function migrateV4ToV5(raw: RawBundle): RawBundle;
export function migrateDrillsV1ToV2(raw: unknown): DoctrineDrillsV2;
```

### 7.2 `@miltiadis/sim`

```ts
export function compileRules(ir: RuleIR, run: CompiledRun): Result<CompiledRules, RunSetupError>;
// Internal to sim, used by the rule systems; SideView is not exported from the package index (SIM-PER-02).
export interface SideView {
  readonly side: number;
  readonly picture: SidePictureRead;            // M8: tracks, read-time age class
  readonly own: OwnUnitTable;                   // M11: one row per own unit (section 4.3)
  readonly counters: OwnCounterRead; readonly flags: OwnFlagRead; readonly enums: OwnEnumRead;   // M10 (assumed)
  readonly sideFlags: SideFlagsRead;
}
export interface RuleTrace {                    // the answer to "why not"
  readonly unit: number; readonly tick: number; readonly selected: number;
  readonly rules: readonly { rule: number; enabled: boolean; exhausted: boolean; coolingUntil: number;
    value: 0 | 1 | 2; nodes: readonly { path: string; value: 0 | 1 | 2; fact?: number }[] }[];
}
export interface Simulation {                   // M8 facade, extended
  /** Pure; restores from the nearest snapshot into a scratch state; never changes the running state. */
  explainRules(unit: number, tick: number): Result<RuleTrace, ExplainError>;
}
// @miltiadis/sim/testing: rulesReference(state, side): Decision[]; ruleArbitraries; blindChangeHarness
```

Schedule rows (M8 table, extended; M10's rows assumed as its plan states):

| Row | Phase | Position | Reads (state at t) | Writes |
|---|---|---|---|---|
| `rules.evaluate` | intent | after `detect.evaluate`, before `adj.request` (M10) and `guide.pace` | `SideView` of each side, conditions (common to all sides), rule state, compiled rules | Fire intents, scratch facts, `wakeTick` intents |
| `drill.advance` | intent | after `rules.evaluate` | Drill state, own-unit table, completed orders at t | Step intents |
| `rules.commit` | commit | after `perception.commit` and M10's `adj.apply` | Fire and step intents; `order.resolve` winners of kind `order/start-drill` | Rule and drill state, side flags, wheel items, `rule/*`, `drill/*`, `side/*` records |
| `sideview.own` | commit | after `rules.commit`, before `record.emit` | Committed units, guides, M10 columns | Own-unit tables (cache) |

`validateSchedule` confirms that the intent rows write only intents and scratch, and that only `rules.commit` writes rule and drill state.

### 7.3 IPC channels (`ipc-contract/red-cell.ts`; Zod both sides; sender frame checked, STD-SEC-06)

| Channel | Request | Reply | Allowed in state |
|---|---|---|---|
| `redcell:start` | `{ scenarioPath }` (from a normal session) | `{ ok }`; main then blanks | `off` |
| `redcell:confirm` | `{ role }` | `{ ok }` | `handover` (the role must equal `to`, or umpire when enabled) |
| `redcell:switchRole` | `{ to }` | `{ ok }` | `handover` |
| `side:open` | `{}` | `{ role, turn, projection: SideProjectionDTO, runView: { tick, status } }` | `session` |
| `side:command` | `{ batch: ScenarioCommand[] }` (for the journal) | `{ ok }` | `session` |
| `side:commit` | `{ projection }` | `{ ok } \| { error: MergeError }` | `session` |
| `redcell:endTurn` | `{}` | `{ ok }` | `session` |
| `redcell:status` | `{}` | `{ s, role?, turn }` (no scenario content) | any |

The side and role are never taken from a request: `SessionGuard` supplies them. The run channel is a `MessagePort` that main transfers to the side renderer after `side:open`; the utility process receives a `set-view { kind: 'side', side }` control message from main only.

### 7.4 Utility process messages (extends M8's `sim-runner.ts` protocol)

`{ op: 'host-run', spec: RunSpecV2, files: BundleRef }` (main only); `{ op: 'set-view', view }` (main only); `{ op: 'run-turn', untilTick }` (main only) → `{ op: 'turn-done', tick }`; over the renderer port: M9's command and event messages (assumed), plus `{ op: 'explain', unit, tick }` → `{ op: 'explain-result', trace }`, refused unless `unit` is an own unit of the port's side. Side frames are posted as transferred `ArrayBuffer`s holding M7's display slot layout for own units and side tracks only.

### 7.5 Commands (`pnpm tools <command>`)

| Command | Does |
|---|---|
| `rules:check <scenario> [--coa id]` | Validate rule sets, unreachable rules, pending references; exit 1 on hard errors |
| `rules:explain <runDir> --unit <id> --tick <n> [--side k]` | Print the `RuleTrace` as text |
| `rules:bench-fixture --rules 200 --units 100 [--adversarial]` | Generate F-rules-200x100 |
| `opfor:apply-template <scenario> --template <id> --bind role=unit … --out <scenario>` | Apply a template headlessly (fixtures, tests) |
| `sim:run … --unattended` (M8, extended) | Refuses manual drill steps and red-cell scenarios |

---

## 8. User interface

### 8.1 Screens (approved mock-ups "Enemy courses of action", `mockups-generator/s_enemy.py`, and "Courses of action side by side", `s_coas.py`)

- **Plan page, Enemy mode.** Left (270 px): "Doctrine templates" with the chip "OPFOR, fictional", the template list (selection marked by border and text, not colour alone), and the OPFOR mode radio group ("Scripted plan and behaviour rules", "Red cell planner, same computer"). Centre: map with enemy graphics, friendly units dimmed (absent in an enemy red-cell session), chips "EN COA 1 · Most likely", "EN COA 2 · Most dangerous", "+". Right (340 px): "Scripted plan" (phases and legs in the COA's time base) and "Reactive behaviours": one card per rule with "WHEN" and "THEN" sentences, a footnote (delay, M10 slot, placeholder), an enable switch, "+ Rule", and the mock-up's footer text.
- **Rule editor** (`features/edit-enemy-rules`, a sheet): name; scope chips; "When" as a tree of rows (fact, comparison, value with m, s or %) inside "all of", "any of", "not" groups, reusing M4's trigger rows; "Then" as up to four action rows whose pickers offer only valid choices; delay, cooldown, once; live sentence preview; issues inline.
- **Template application** (`features/apply-enemy-template`): preview, then a checklist binding each role to an enemy unit and each reference to an existing record or "Draw now" (M4's drawing tool); "3 of 5 bound".
- **Courses of action page**: enemy cards with role badge, concept, trigger and source template (mock-up).
- **Simulate page** (M9, assumed): inspector rows for `rule/fired` ("Rule 3 fired for 2nd Sqn: friendly tracks past PL ZINC = 2 ≥ 1"), `drill/*`, `side/flag`, with "Why" and "Why not…" (`features/explain-rule`); in umpire view "Disable for this run".
- **Handover page**: neutral background, "Hand over to the enemy planner", turn number, one 64-pixel button, optional "Umpire". No map, no data.

### 8.2 Stores and state

Rule sets live in M3's command store (the scenario document); `entities/rule` derives sentences and issues per revision with memoised selectors (one rule edit re-renders one card, PERF-UI). The editor's draft tree is local component state until "Apply" dispatches one `rule/update`. Red-cell state lives in main; the renderer mirrors `redcell:status` in a small Zustand vanilla store read with `useSyncExternalStore` (STD-REACT-04).

### 8.3 Mouse, touch and keyboard

Every action has a 44-pixel target and no hover-only affordance (STD-A11Y-02). Rule priority: drag the card handle (mouse) or long-press then drag (touch), with "Move up" and "Move down" in the card menu and Alt+Up and Alt+Down on the focused card; the drop dispatches one `rule/reorder`. Condition rows: Enter adds a sibling, Tab moves between pickers, Delete removes the row with undo. "End turn" asks for confirmation (a second tap, or Enter on the focused dialog button), because it destroys the session.

### 8.4 English and Greek

All new strings are ICU messages under `plan.enemy.*`, `rules.*`, `redcell.*`, `drills.*`, with whole-sentence rule renderings per fact and action (STD-I18N-03); plural and select forms for counts and age words; Greek templates' names come from the pack's `Localised` fields. The missing-key check covers both locales; a pseudo-locale run at M14 will catch truncation in rule cards.

### 8.5 Accessibility

The rule list is a list with `aria-roledescription` "rule, priority n"; reordering announces the new position through a live region; the condition tree is a `tree` with levels; issues are linked by `aria-describedby`; the handover page sets focus on its button and announces the role; colour is never the only carrier of side (text labels "Enemy", "Friendly"). Contrast and focus checks run in the axe pass of the e2e suite (STD-TEST-16).

---

## 9. Standards and comments

### 9.1 Rules that bite at M11

| Rule | Enforcement |
|---|---|
| Rules cannot reach truth (SIM-PER-01, -02) | New lint rule `local/rules-boundary`: `sim/src/rules` and `sim/src/drills` may import only `domain`, `sim/src/perception` (read types) and their own folders; a failing fixture proves it (STD-TEST-15). Only `sideview-bridge` may read the store |
| No unordered iteration, no allocation in systems (SIM-KRN-09, IMP-10) | M8's lint rules extended to the two folders; GC gate |
| Every tie-break ends in a stable id (WASM-21 rule 5) | `DETERMINISM:` comment at each sort; comparator tests |
| The window never names a side | `SessionGuard` is the only code that sets a side; lint bans `side` fields in `side:*` request schemas |
| Fictional wording is fixed | Template and drill descriptions and the chip "OPFOR, fictional" are tested strings |
| Tags | `DETERMINISM:` on selection order and every evaluation order; `UNITS:` on every fact (mm, ms, permille, count); `INVARIANT:` on Kleene values and scope sorting; `THREAD:` on scratch arrays (sim thread only); `PERF:` naming its benchmark id; `ASSUMPTION(RULE-…)`, `ASSUMPTION(DRILL-…)` where applied |

### 9.2 Files added

- **README.md**: `domain/src/rules` (the language, catalogues, how to add a fact: a new key, never a changed meaning), `domain/src/side` (projection table, merge rule), `domain/src/opfor`, `sim/src/rules` (semantics, wake exactness, what it may import), `sim/src/drills`, `sim/src/sideview-bridge`, `app/src/main/red-cell` (states, the proof, what "screen discipline" means), and one per new FSD slice.
- **AGENTS.md** updates: `packages/sim/AGENTS.md` (run the indexed-against-reference differential and the blind-change test before merging any rule change; ask the owner before changing any `RULE-*` or `DRILL-*` assumption or adding a fact that reads anything beyond `SideView`); `packages/app/AGENTS.md` (never add a channel that answers in a red-cell session without `SessionGuard`; the handover e2e must pass).
- **Docs**: `docs/formats/rules.md`, `docs/formats/enemy-templates.md`, `docs/assumptions/rules.md`, `docs/red-cell.md` (the threat model in plain words), `docs/demos/m11.md`.
- **Decision records** (MADR, numbered at merge): rules as M4 trigger nodes plus typed comparisons; bytecode with interned atoms (or closures, per the spike); `RULE-SEM-V1` selection-change firing; red-cell hosting in the utility process with renderer replacement; side projection and merge in main; drills v2 binding of action and trigger keys; enemy templates as a doctrine pack file.

### 9.3 Example of a well-commented hot path (`packages/sim/src/rules/evaluate.ts`)

```ts
/**
 * Evaluates the rules in scope of one unit and returns the selected compiled rule index, or NONE.
 *
 * Contract: reads only the unit's fact slots in `ws` (built from this unit's SideView), rule state and the
 * frozen program tables; writes only scratch in `ws`, including `ws.wake`. Pure with respect to simulation state.
 * INVARIANT: the wake tick stays exact under short-circuiting: a skipped atom cannot change the result until an
 *   evaluated atom changes, and that happens only by an event (a dirty group) or at a recorded flip tick.
 * Pattern: Interpreter over a compiled Specification (STD-PAT-12); bytecode emitted by `compile.ts`.
 * ASSUMPTION(RULE-SEM-V1): first enabled, not exhausted, not cooling rule whose condition is TRUE wins;
 *   UNKNOWN never fires.
 * THREAD: sim thread only; `ws` is the per-run scratch owned by the `rules.evaluate` system.
 */
export function selectForUnit(cr: CompiledRules, rs: RuleState, ws: RuleScratch, unit: number, tick: number): number {
  const stamp = ws.stamp = (ws.stamp + 1) >>> 0;       // new stamp: every atom of this unit is stale
  ws.wake = NO_WAKE;
  const end = cr.unitRulesStart[unit + 1]!;
  // DETERMINISM: unitRules is sorted by (priority desc, rule id asc) at compile time, so "first match"
  //   is the build plan's "equal priorities resolve by stable id" without any sort in the tick.
  for (let k = cr.unitRulesStart[unit]!; k < end; k++) {
    const r = cr.unitRules[k]!;
    if ((cr.ruleFlags[r]! & FLAG_ENABLED) === 0 || rs.exhausted(k)) continue;
    const last = rs.lastFired[k]!;
    if (last !== NEVER && tick - last < cr.ruleCooldownTicks[r]!) {
      // The rule may become selectable when the cooldown ends; wake then, so the index stays exact.
      const due = last + cr.ruleCooldownTicks[r]!;
      if (due < ws.wake) ws.wake = due;
      continue;
    }
    if (runProgram(cr, ws, r, stamp, tick) === TRUE) return r;
  }
  return NONE;
}

/** Runs one rule's bytecode with Kleene logic. Returns FALSE 0, TRUE 1 or UNKNOWN 2. */
function runProgram(cr: CompiledRules, ws: RuleScratch, r: number, stamp: number, tick: number): number {
  const p = cr.prog; const st = ws.stack; let sp = 0;
  // PERF: one switch in one loop keeps the call site monomorphic; about 1.5 ns per opcode [E].
  //   Benchmark id: `sim.rules.f200x100.adversarial.p99` (tools/bench/cases/sim.rules.bench.ts).
  for (let pc = cr.progStart[r]!; ; pc += 2) {
    switch (p[pc]) {
      case OP_ATOM: {
        const a = p[pc + 1]!;
        // Each atom is computed at most once per unit per tick, however many rules read it.
        if (ws.atomStamp[a] !== stamp) { ws.atomVal[a] = evalAtom(cr, ws, a, tick); ws.atomStamp[a] = stamp; }
        st[sp++] = ws.atomVal[a]!; break;
      }
      case OP_NOT: { const v = st[sp - 1]!; st[sp - 1] = v === UNKNOWN ? UNKNOWN : 1 - v; break; }
      case OP_AND_INIT: st[sp++] = TRUE; break;
      case OP_OR_INIT: st[sp++] = FALSE; break;
      case OP_AND_STEP: {
        // Kleene AND (M4 4.11): FALSE dominates, then UNKNOWN. On FALSE skip the remaining children.
        const v = st[--sp]!; const g = st[sp - 1]!;
        st[sp - 1] = v === FALSE || g === FALSE ? FALSE : (v === UNKNOWN || g === UNKNOWN ? UNKNOWN : TRUE);
        if (st[sp - 1] === FALSE) pc = p[pc + 1]! - 2;    // INVARIANT: target is the group's end, inside this rule
        break;
      }
      case OP_OR_STEP: {
        const v = st[--sp]!; const g = st[sp - 1]!;
        st[sp - 1] = v === TRUE || g === TRUE ? TRUE : (v === UNKNOWN || g === UNKNOWN ? UNKNOWN : FALSE);
        if (st[sp - 1] === TRUE) pc = p[pc + 1]! - 2;
        break;
      }
      case OP_END: return st[sp - 1]!;
      default: throw new InvariantError('rules.bad-opcode', { rule: r, pc });
    }
  }
}
```

`evalAtom` compares the fact slot's integer (`UNITS:` per the catalogue; unknown is `−2^31` and yields UNKNOWN) with the atom's constant and, for temporal slots, lowers `ws.wake` to the flip tick of section 4.4. The reference interpreter in `rules/reference-eval.ts` carries the same contract and is deliberately naive.

---

## 10. Test plan

**Test allowance** (`test-strategy.md` section 7): up to 60 new tests across all layers, of which up to 3 end-to-end journeys. `test-strategy.md` is binding and overrides this heading where they differ (shared decision 8): one guard tag per test; kernel tests on the Wasm set only, with one parity test per kernel over the property generators; 100 runs per property on pull requests and 10,000 nightly; the full digest matrix on pull requests that touch engine paths and on `main`, two runtimes on other pull requests; journeys by mouse on every pull request, by touch on a pull request only when they use a gesture, and every journey by touch on `main` and the milestone pull request. The end-to-end flows in this heading are written as at most 3 journeys; more needs reserve released by the owner, or redundant tests removed first.

Fixtures: F-platoon, F-company (M3); **F-opfor-platoon** (F-platoon with an enemy squad under `opfor.hasty-defence.squad`, all references bound, ML; and a second COA under `opfor.counterattack.section`, MD); **F-rules-200x100** (generated, section 5.1); **F-redcell** (F-opfor-platoon in red-cell mode, with canary strings in every friendly name and note and canary coordinates); fast-check scenarios of at most 30 units, 40 rules, 300 ticks.

### 10.1 Unit tests with expected values

| Case | Expected |
|---|---|
| Kleene truth tables for `all`, `any`, `not` with 0, 1, 2 | As M4 4.11; bytecode and reference agree on all 3^3 combinations of three-argument groups |
| Each fact on hand-built pictures: `pic.within(fresh, 400)` with tracks at 399.999 m and 400.001 m | 1 (squared distance in mm: `399,999² ≤ 400,000²`; `400,001²` is not) |
| `pic.past-line`, point exactly on the line | Neither side (cross product 0); ties to the lower segment index |
| `own.crossed`, guide step touching the line at an end point | Sets the bit (touching counts) |
| Temporal: `own.halted-for ge 60 s`, halted at tick 100, 1,000 ms ticks | `wakeTick` 160; at 250 ms ticks, 340 |
| Cooldown 30 s, fired at 50, 1,000 ms | Not selectable at 79; selectable at 80; `wakeTick` 80 |
| `RULE-SEM-V1`: rule A true for ticks 10 to 20, rule B (lower) true throughout | Fires B at 1 (if no A yet), A at 10, B at 21 (selection changed back); never twice in a row |
| Equal priorities 500, ids 41 and 17 | Rule 17 evaluated first |
| Latency (`RULE-LATENCY-V1`): track created at tick t, rule with `drill`, delay 0, 1,000 ms | `rule/fired` at t + 1; `order/start-drill` effective and `drill/start` at t + 2; first step's command effective at t + 3 |
| Same, delay 2.5 s | Effective at t + 1 + 3 = t + 4 |
| Each action: refusal codes of section 3.5 | As listed |
| `DRILL-SEM-V1` on a three-step drill (element posture 5 s; weapons face-threat 2 s; element occupy on arrived) | Steps 0 and 1 start together; step 2 starts when step 0 is done |
| `drills-v1-to-v2` on M6's frozen sample | Unbound triggers and actions listed; golden v2 output |
| `migrateV4ToV5` on the frozen v4 fixture | Golden v5 bundle; route sides derived as specified |

### 10.2 Property, metamorphic and differential tests (fast-check; fixed seed in pull requests, fresh nightly)

- **Blind change on rule decisions** (accuracy file section 6, test 5; SIM-PER-04): generate a scenario and a mutation of friendly entities that the enemy side never perceives; precondition (`fc.pre`) that every record whose `vis` includes the enemy bit and that is not produced by enemy rules or drills (detections, tracks, M10 effects on enemy entities) is identical in both runs; assert that the enemy's `rule/*`, `drill/*`, `rule/command` and `side/*` records, its flags and its snapshot section 14 are byte-identical. Mutations start outside every enemy sensor's range, then tighten (R3 pitfall).
- **Indexed equals naive** (SIM-RUL-05 test): wake index, scope index, atoms and bytecode against `rulesReference` (every rule, every unit, every tick, tree walk): identical decisions and identical `rule/fired` bytes over random scenarios and random rule sets, including temporal and cooldown facts.
- **Bytecode equals tree walk** on random expressions and random fact values (SIM-RUL-03 test).
- **Slot and insertion-order permutation** gives an identical digest (SIM-KRN-10); **mirrored sides** (swap friendly and enemy with mirrored rules) give mirrored rule records.
- **Projection and merge**: for random documents and random own-record edits, `merge(full, s, edit(project(full, s)))` changes only own records, and `project(merge(…), s') = project(full, s')` for the other side; `projectScenario` never outputs a record whose side rule names the other side (exhaustive over `SIDE_RULES`).
- **Red-cell reducer** model-based test: random event sequences never reach an undefined state, never send a projection outside `session`, and never pass `running-turn` while a renderer PID is alive in `session` (STD-PAT-04).
- **Unreachable rules**: every rule flagged is indeed never selected in 10,000 random fact assignments.
- **Rules off equals M10 engine**: with no rule sets, every log line except `run/start` and every track byte equal the pre-M11 engine's on F-platoon (the schedule hash changes only `simVersion`).

### 10.3 Golden and digest matrix

New goldens with written reasons (STD-TEST-06): F-opfor-platoon at seeds `00000000000000a1` and `00000000000000b2`, 3,600 ticks, both enemy COAs; F-company with `friendlyDrills`. The full M8 matrix (Node 24, Node 26, Electron worker, utility process; Windows, Linux; both kernel sets) runs nightly and at exit. **Reproducibility (exit test):** the same seed twice gives the same digest and the same sequence of `rule/fired`; the build plan's verification line is a named test, `opfor.reacts-to-contact-with-template-drill`: in F-opfor-platoon the first `per/track-new` for the enemy is followed one tick later by `rule/fired` of the drill trigger and one tick after that by `drill/start` of `drill.react-to-contact.fictional`.

### 10.4 End-to-end (packaged app; mouse and keyboard project and touch project)

1. **Enemy plan from a template:** apply "Counterattack, section", bind roles and references (one by drawing), set MD, see the enemy card; save, reopen, identical.
2. **Rule editor:** add a rule by pickers, reorder by drag and by long-press drag, see the unreachable warning, undo; Greek sentence check.
3. **Explain:** run F-opfor-platoon to first contact in umpire view; "Why not" shows the failing node.
4. **Red-cell handover, no residue** (`red-cell-handover.spec.ts`), both directions: the window blanks within 100 ms of "End turn"; the old renderer PID has exited and the new one differs; CDP heap snapshots (`HeapProfiler.takeHeapSnapshot`) of the handover page, the incoming session page and every worker contain none of the outgoing side's canary strings; no IPC reply (M9 tap) or side frame carries a canary, an outgoing-side entity id, or a position within 1 mm of an undetected entity; the handover screenshot equals its golden in English and Greek.
5. **Catalogue in a side session:** searching the other side's COA name returns nothing; the library page is unavailable.

### 10.5 Benchmarks and counters

Section 5.1 gates; operation counters exact in CI; the closures-or-bytecode spike report committed as `docs/studies/rules-eval-M11.md`.

---

## 11. Security and offline

M11 adds IPC channels and a new process role, but no network use and no dependency. Every `side:*` and `redcell:*` channel is Zod-validated on both sides with a sender-frame check (STD-SEC-06), and `SessionGuard` refuses everything else in a side session, including file dialogs, so a side session cannot open another scenario or a run of the other side. Rule sets, templates and packs are untrusted files (STD-SEC-09): size limits (256 rules per COA, 48 nodes per expression, 64 templates per pack), schema validation, no string evaluated as code, fact keys resolved through a fixed table (SIM-RUL-03 safety rules; the content security policy forbids `eval` anyway). `forcefullyCrashRenderer` and `reload` are main-only calls; the handover page's preload exposes two functions. The autosave journal (IMP-19) is kept per side (`<scenario>.journal.friendly`, `.enemy`) and main serves only the session's own. The documented limit stays: this is screen discipline on one machine; the scenario file on disk holds both sides, and `nextId` reveals a total count (section 3.8). The offline zero-request test and the licence report run unchanged.

---

## 12. Work breakdown

| # | Task | Depends on |
|---|---|---|
| 1 | Schemas: rules, facts, actions, scenario v5, COA v2, `v4-to-v5` with frozen fixture; drills v2 and migration; enemy template schema | M10 |
| 2 | Front end (weather facts included): validation, `TRIG-MAP-V1` lowering, interning, bytecode, unreachable check, renderer of sentences; `rules:check` | 1 |
| 3 | Spike: closures against bytecode on F-rules-200x100; decision record | 2 |
| 4 | Sim: own-unit bridge, track grid, fact builders (weather facts included), evaluator, selection, wake index, temporal horizon; reference interpreter; differential tests | 2, 3 |
| 5 | Sim: command kinds, `rule/command`, `rules.commit`, drill executor, records, snapshot section 14 (`SNP1` v3), schedule rows | 4 |
| 6 | Blind-change, permutation, mirrored and rules-off tests; goldens; digest matrix entries; benchmarks and counters | 5 |
| 7 | Template library content (fictional), `applyEnemyTemplate`, `opfor:apply-template`; doctrine pack indexer v2; scenario indexer v5 | 1 |
| **Checkpoint** | **Optional owner review: rule semantics (`RULE-SEM-V1`, `-LATENCY-V1`, `DRILL-SEM-V1`) and the gate results before UI work** | 1 to 7 |
| 8 | Plan page Enemy mode, rule editor, template application, enemy cards; English and Greek | 5, 7 |
| 9 | Inspector rows, explain feature, `explainRules`, umpire disable | 5, M9 |
| 10 | Side projection and merge, `SessionGuard`, per-side journal, catalogue side filter | 1 |
| 11 | Spike S1: renderer replacement and PID proof on Windows and Linux; then the red-cell reducer, handover page, utility-process hosting, side frames over a port | 10, M9 |
| 12 | End-to-end suite (section 10.4) by mouse and by touch; heap-canary harness | 8 to 11 |
| 13 | Docs, READMEs, AGENTS updates, decision records, demo script | all |

---

## 13. Risks, open questions and fallbacks

### 13.1 Risks

| # | Risk | Likelihood, impact | Fallback |
|---|---|---|---|
| 1 | Adversarial gate missed | Low, medium | Closures or bytecode per spike; then a per-side shared-atom pass; then state the shortfall (the typical fixture has a wide margin) |
| 2 | `forcefullyCrashRenderer` plus `reload` reuses the old process on one platform [U] | Medium, medium | Destroy and recreate the window (one window at a time still holds); about 0.5 s more [E] |
| 3 | Heap snapshot misses strings held only in GPU or compositor memory | Medium, low | The PID proof covers the process; GPU textures die with the context. Documented as screen discipline |
| 4 | Rule interactions surprise planners (first match hides rules) | High, medium | Unreachable warnings, "why not", the sentence preview, and the rule order shown as numbers |
| 5 | Pipeline latency depends on tick length (`RULE-LATENCY-V1` is in ticks) | Medium, medium | The M8 step-size study gains "reaction time" as a measure; the owner may choose a 250 ms tick for reactive scenarios |
| 6 | `nextId` and file sizes reveal the other side's activity | Certain, low | Accepted, documented; per-side id ranges would change M3's id rule (open question 4) |
| 7 | M9 or M10 contracts differ from section 13.2 | Medium, medium | Changes are confined to `SideView` construction, the schedule positions and `utility-host.ts` |

### 13.2 Assumptions about M9 and M10

**M9:** the `SimHost` port is now defined by M9 (sections 2.4 and 7.2, reconcile pass of 10 December 2026) with both adapters named, `WorkerSimHost` (M9) and `UtilitySimHost` (this plan), so this is no longer an assumption; turn-based mode as `running` with `stopAt` (fallback: `run-turn` steps the simulation itself); an event inspector with pluggable row renderers (fallback: M11 adds a renderer map in its slice); a view-leak harness with an IPC tap (fallback: M11's e2e build adds the tap in main).
**M10:** `order/act` as specified in M10 section 3.6; per-entity counters, flags and enums readable through `SideView` (fallback: `own.counter`, `own.flagged` and `own.enum` answer unknown, and templates that use them are flagged); `SNP1` version 2 (fallback: M11's section becomes version 2 with id 14 unchanged); `adj.request` and `adj.apply` rows as stated (fallback: the rule rows move by order number only).

### 13.3 Not verified

The Electron 45 behaviour of `forcefullyCrashRenderer` followed by `reload`; heap-snapshot access to dedicated workers through Playwright on Electron; the cost estimates of section 5.2; whether M6's frozen `drills.json` v1 already declares `triggers` and `actions` arrays in the shape `drills-v1-to-v2` expects (M6 names them but does not show the top-level schema).

### 13.4 Open questions for the owner

1. Accept `RULE-SEM-V1` (fire on selection change) and `RULE-LATENCY-V1` as the default semantics?
2. Accept `DRILL-SEM-V1` (roles run in parallel, steps of one role in order) as the reading of M6's drill steps, and `arrived` as a new completion kind?
3. Should friendly drill assignments run in simulation by default, or stay off (`friendlyDrills: false`) as proposed?
4. Is the `nextId` side channel acceptable, or should red-cell scenarios use per-side id ranges (a change to M3's single counter)?
5. Should the red cell see H-hour? The plan hides it and gives enemy COAs an `exercise-start` time base.
6. Who supplies real enemy templates and trigger bindings, and is "Indirect fire" correctly a request to an M10 slot rather than a rule effect?

---

## 14. Exit checklist

- [ ] `pnpm check` green on Windows and Linux, including the `local/rules-boundary` lint fixture.
- [ ] Reproducibility test green: same seed, same digest and same `rule/fired` sequence on the full digest matrix; `opfor.reacts-to-contact-with-template-drill` green.
- [ ] Blind-change, indexed-equals-naive, bytecode-equals-tree, permutation, mirrored and rules-off tests green.
- [ ] Gates of section 5.1 met on the reference machine (adversarial 0.5 ms p99) or the shortfall stated with the fallback chosen; counter and GC gates green in CI.
- [ ] Red-cell handover e2e green both directions, by mouse and by touch: blank within 100 ms, old PID exited, no canary in heap snapshots, IPC replies or frames.
- [ ] `v4-to-v5` and `drills-v1-to-v2` goldens green; F-company loads, renders and simulates (milestone rule).
- [ ] Scenario indexer v5 and doctrine pack indexer v2: delete and rebuild gives the same rows; side filter test green.
- [ ] Every screen in English and Greek; axe pass clean.
- [ ] READMEs, AGENTS updates, decision records and `docs/demos/m11.md` merged.

**Demo script (`docs/demos/m11.md`).** (1) Open F-platoon, Plan, Enemy mode; apply "Counterattack, section", bind the reserve and draw PL ZINC and the CATK route; mark it most dangerous; see both enemy cards on Courses of action. (2) Add a rule by pickers, reorder it by drag and by long-press, read its Greek sentence. (3) `pnpm tools sim:run --scenario fixtures/scenarios/F-opfor-platoon.scn --pack fixtures/packs/sample --coa coa.1 --coa coa.21 --seed 00000000000000a1 --ticks 3600 --out /tmp/a`, twice; `sim:diff` reports no difference; `sim:dump --log` shows `per/track-new`, `rule/fired` one tick later and `drill/start` one tick after that. (4) In the app, run the same seed in umpire view, open the `rule/fired` row and ask "Why not" for another rule. (5) Switch the scenario to red cell, plan as friendly, end the turn: the screen blanks, the handover page asks for the enemy planner, and the enemy session shows no friendly unit, plan or name; run the turn and hand back.

