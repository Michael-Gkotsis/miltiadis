# M9 Simulation in the app: technical plan

**After M2** (26 December 2026): [`after-M2.md`](after-M2.md) says which names, shapes and limits of M2 differ from the text below, and is right where they do. T00 reads it first.

**Part** (shared decisions 2.20, `map-projects.md`): tactical. Where this plan says scenario bundle or `.scn`, it means the project file.

Written 10 December 2026. This plan follows `00-shared-decisions.md` (binding) and the approved build plan (`build-plan/01-milestones.md`, section M9). It reuses the names, paths, formats and signatures of the finished M0 to M8 plans, above all M7's worker, clock, display buffer and Rehearse page, and M8's kernel, run record and perception stores. It covers software only. The simulation runs placeholder modules flagged as fictional; no outcome model is designed here.

Evidence labels: **[F]** sourced fact, **[P]** probe quoted from R2 to R4 (4-core cloud VM, not the target), **[A]** arithmetic shown here, **[E]** estimate to be confirmed by benchmark, **[U]** unverified. Rule and pattern ids (`STD-…`, `PERF-…`, `SIM-…`, `WASM-…`, `IMP-…`, `DB-…`) point into `research/R1` to `R5`.

Abbreviations: SAB is `SharedArrayBuffer`. SoA is structure of arrays. FSD is Feature-Sliced Design. CDP is the Chrome DevTools Protocol. CLI is the command-line interface. ADR is architecture decision record. UI is user interface. IPC is inter-process communication. p95 is the 95th percentile. "Truth" means the simulation's ground-truth state; "side view" means one side's perceived picture; "window" means the renderer's main JavaScript world and the DOM.

---

## 1. Outcome and scope

### 1.1 Goal

Run, pause, order and view the simulation on the map. At the end of M9 a planner opens a scenario, starts a model run on the Simulate page, watches it in real time at 1x to 60x or turn by turn, pauses, gives orders by right-click or long-press, switches between the ground-truth view and each side's picture, reads the event inspector, and finds the run stored beside the scenario and listed in the catalogue. A run driven through the app has the same SHA-256 run digest as the command-line runner given the same inputs and orders.

M9 also settles M7's risk R3. From M9 the window must not be able to reach ground truth through any memory it holds. Section 2.3 gives the fix: **the simulation gets its own `WebAssembly.Memory`, created inside the sim worker and never posted to the window**; everything the window may read sits in a separate, per-view buffer that the worker fills and clears.

### 1.2 In scope

| Build-plan item | Where it lands |
|---|---|
| WP1 Worker protocol: commands in, events out per frame (`app:shared/worker-client`) | 3.1 to 3.3, 4.2, 4.5, 7.2 |
| WP2 Run lifecycle state machine (`app:entities/run`) | 4.6, 7.4 |
| WP3 Simulate page, event inspector (`app:pages/simulate`, `app:widgets/event-inspector`) | 8 |
| WP4 Order menu by right-click and long-press (`app:features/issue-order`) | 4.2, 8.3 |
| WP5 Side filter inside the worker (`sim`) | 4.3, 4.4 |
| WP6 Speed controller that reports the factor achieved (`app:features/control-time`) | 4.1, 8 |
| Scope: real time with speed control, orders while paused, turn-based mode, time slider, ground-truth and per-side views | 4.1, 4.2, 4.7, 8 |
| Technical choice: the clock slows under load, never skips a tick or changes tick length | 4.1 |
| Data: runs stored beside the scenario | 3.5 |
| Unit test: an order given while paused is logged at that tick | 10.1 U1 |
| Property test: no side-view message carries an undetected entity id | 10.2 P1, P2 |
| Golden: a run driven through the app equals the command-line digest | 10.3 G1, G2 |
| End-to-end: start, pause, order by long-press, resume, switch views | 10.4 E1 |
| Gate: 60 frames per second at 1x and 10x with 1,000 entities; input latency 50 ms at 60x | 5 |
| Verification: switching views never shows unseen units | 4.4, 10.2 P3, 10.4 E3 |
| Risk: main-thread stalls from event floods; events batched per frame | 4.5, 5 |
| Shared decisions 3.4: filtered display buffer built in the worker; catalogue IPC passes the view-leak test (DB-23) | 4.3, 3.8, 10.2 P4 |
| Rule: the aggregate-company fixture loads, renders and simulates | 10.5 |

### 1.3 Out of scope

Engagements, fire, rulings and the umpire panel (M10); the opposing-force rule engine, red-cell handover and the scenario projection per side (M11); scrubbing backward through a finished or running run, bookmarks, branching and the log index (M12); batches (M13); recorded video (M14). Outcome models are the owner's and appear nowhere in this plan.

### 1.4 What M9 receives

| From | What M9 relies on |
|---|---|
| M0 | `createWorkerClient` (the only `new Worker`), `window.bridge` only in `shared/api`, `ipcMain.handle` only in `register.ts`, typed IPC with Zod and sender checks (STD-SEC-06), the performance overlay and frame ring (IMP-18), `budgets.json` and `pnpm bench:gate`, the two Playwright projects, the hardware profile, `HasherFactory` and `createWasmHasherFactory` |
| M1 | Gesture recognizer `shared/lib/gesture/recognizer.ts` (right-click and the context-menu key produce `longPress`), `shared/ui/context-menu`, `map-context-menu.tsx`, pack frame and `gridMmFromGeodetic` |
| M2 | Terrain `WebAssembly.Memory` created by `shared/worker-client/terrain-host.ts`; `TileSource` chain; `DerivedTileStore`; `TerrainPool.setConcurrency`; memory classes (small 736, target 1,472, large 2,496 MiB) |
| M3 | Unit layer (`UnitFrameSource`, `UnitSymbolPath.hitTest`), icon atlas, aggregation by display level, scenario store, catalogue channels, F-platoon, F-company, F-1000-typical, F-1000-dense |
| M5 | `MobilityService.planLeg` for "Move to" paths; cost tiles `cost.<m>`, `cc.<m>` |
| M6 | Formation ids, `dtg.ts` formatters, light data |
| M7 | `TickClock`, schedule, `createKernel`, entity store, `DisplayProjector`, `SlotPublisher`, `readDisplayPair`, `FramePair`, the `sim.ctrl` and `sim.display` formats (M7 3.4), pacing shell, worker protocol and lifecycle words, `sim-client.ts`, `live-display-source.ts`, `LiveUnitFrameSource`, `widgets/time-slider`, the Rehearse page |
| M8 | `createSimulation`, `Simulation.submit/step/finish`, `CommandInput`, `RunSpecV1`, `RunManifestV1`, `RunSummaryV1`, `RunMetaV1`, the run folder and object store, `RunSink`, log record types with the `vis` mask, side pictures and `SideView` (not exported from the package index), side-local track ids `0x8000_0000 | local`, layout v3, walk helpers, `0006_runs` and `run-indexer.ts`, `sim:verify`, `sim:run --commands` |

Task T00 checks each row against merged code; differences are absorbed in the adapters named in section 2.5.

### 1.5 What M9 hands on (to the M10 to M14 writers, who work in parallel)

| To | Part | Contract |
|---|---|---|
| M10 | Run lifecycle state `paused { why: 'ruling' }` and event `rulingRequested` reserved in the table; order catalogue (`OrderKindSpec` registry) for fire orders; UI event descriptor table (`ui-events.ts`) gains rows; ground-truth view is the umpire's view; the right panel slot under the event inspector | Add rows and union members; the reducer's existing transitions and the event record size (32 bytes) do not change |
| M11 | The `SimHost` port (2.4, 7.2), which M11's `UtilitySimHost` implements for red-cell runs in the utility process; `ViewPolicy` (which views may be selected, lock flag); `clearView()` and the view epoch; the leak harness (`e2e/leak/*`: memory inventory, canary scan, window-channel recorder); the order validation by side | M11 adds the handover lock and must extend the canary scan to the scenario store, which at M9 still holds every side's plan (screen discipline, section 13 R8) |
| M12 | Run folders beside the scenario, `session.jsonl`, the catalogue run list, the view buffer format and projectors (a replay worker can publish through `SlotPublisher` unchanged), the event descriptor table and `EventTail` decoder, the leak harness | M12 adds backward scrubbing; M9's slider shows only forward "run to" |
| M13 | Sim memory classes (section 3.4); the rule that an interactive run and a batch do not run at the same time unless memory allows; M8's command script (`atTick`) and run id rule `RUNID-V1` (M8 3.1, 3.2) | Batch workers keep M8's own memory in the utility process |
| M14 | The 30-minute nightly soak loop (PERF-BLD-08) and the `sim-helper` worker entry in the packaged archive | |

### 1.6 Changes against the build plan and earlier plans, and why

Nothing in the build plan's M9 section is dropped.

| # | Change | Why | Source |
|---|---|---|---|
| 1 | **The simulation runs in its own `WebAssembly.Memory`**, created by the sim worker, never posted to the window. The terrain memory keeps terrain only; M7's store at `0x01C0_0000` in the terrain memory moves into the sim memory, and that reservation is asserted zero from M9 | Settles M7 R3. The window holds the terrain memory (M2: it creates it, submits jobs and uploads rasters from views on it), so any truth inside it is readable by the window. Departs from WASM-12 "one memory per process"; the price is one copy of the run's terrain window at run start (section 4.8) | Shared 3.4; SIM-PER-03; R3 C6; ADR in 9.2 |
| 2 | **The display moves out of the sim memory into a per-view buffer** (`viewBuf`, a plain SAB from the sim worker) with M7's `sim.ctrl` and `sim.display` formats, plus a selection card and an event ring. M8's layout v5 keeps `sim.ctrl` and `sim.display` inside the sim reservation for headless hosts (M8 3.8, the final layout table); those two regions stay in the layout but are never written by the app, so the layout hash and M8's goldens do not change | The window may map only what a view may show; one buffer, cleared on every view switch, is the whole channel | R3 SIM-KRN-04, SIM-PER-03; M7 change 3 |
| 3 | Walk helpers become dedicated `sim-helper` workers attached to the sim memory, not terrain workers | Terrain workers hold the terrain memory only; helpers must hold the sim memory | M8 4.8.4 |
| 4 | M7's promised command ring is built as a renderer-written ring in a second SAB (`cmdBuf`); transport (play, pause, speed, view) stays on messages | Orders are drained before every tick without an event-loop yield, which bounds latency at 60x; transport is rare and already handled by M7's yield rule | PERF-MEM-04; M7 1.5 |
| 5 | Events reach the window through a single-writer ring in `viewBuf`, drained once per frame, not through messages | Zero messages per tick; batching per frame by construction; drop rules by class | PERF-MEM-04, -07; R2 M9 row |
| 6 | Engine additions `MOVE-JOIN-V1` (a mid-run path joins from the guide's current point) and the formation-only `order/follow-path` without `path`: **built at M8** (M8 4.7, reconcile pass 10 December 2026), so they are in `engine.named` from M8's first golden; M9 issues them from the order menu | Mid-run "Move to" and "Change formation" need defined semantics; folding them into M8 avoids regenerating M8's goldens | M8 4.7; STD-TEST-06 |
| 7 | The CLI command script with `{ atTick, cmd }` lines is **M8's command script v1** (M8 3.2); M9 adds `tools sim:commands-from-run`, which extracts it from a run's input records | A UI order at tick T must replay with issue tick T; the app-equals-CLI golden needs it | M8 3.2, 7.4 |
| 8 | The run id rule with a random part for interactive, branch and scripted CLI runs is **M8's `RUNID-V1`** (M8 3.1); M9 uses it | The manifest does not include commands, so two interactive runs with the same inputs and different orders would share a folder | M8 3.1 |
| 9 | The inspector shows detections (hits), not every draw; misses stay in the log | Dense first ticks produce tens of thousands of `det/draw` lines (M8 R4); the inspector is for people | 4.5; owner question 6 |
| 10 | The time slider in a live run shows elapsed time and sets a forward "run to" target; looking back starts at M12 | Looking back needs the replay reader over the track (M12); restoring live state would discard the future | Build plan M12 |
| 11 | Added budgets: view switch, order acknowledgement, run start, worker overhead per tick, messages per second, React commits; a 30-minute nightly soak from M9 | PA-1; PERF-BLD-08 | Section 5 |
| 12 | No database migration. `0006_runs` already has `mode`, `status`, `origin`; M9 adds handlers and the side filter (DB-23) | R5 section 11, M9 row "none" | DB-58 |
| 13 | The order menu lists only orders the engine supports at M9 (move, follow route, formation, posture, halt, resume, end run); the mock-up's fire and drill items arrive with M10 and M11 through the order catalogue | No engagement exists at M9 | Mock-up "Simulation: real time" |
| 14 | **New `SimHost` port** (2.4, 7.2; reconcile pass, 10 December 2026): window code talks to the run only through `SimHost`; M9 ships `WorkerSimHost`, M11 adds `UtilitySimHost` for red-cell runs. A new agreed interface, so it is an owner question (13.3 question 7) | Not in the build plan; lets M11 move red-cell runs without changing window code | README point 7 |

Effect on size: the build plan sizes M9 as L. Items 1 to 3 add about 10 % [E]; the milestone stays L.

---

## 2. Architecture

### 2.1 Packages, crates and slices

| Unit | Role in M9 | New or changed |
|---|---|---|
| `domain` | View buffer layout descriptor and reader (`view-regions.layout.ts`), command ring codec, UI event descriptor table, `SessionLineV1` (the command script schema and the run id rule are M8's) | Changed |
| `terrain` | `PeerMemoryTileSource`: a `TileSource` link that copies a resident tile from another memory | Changed (one file) |
| `sim` | Truth and side projectors, view switch, UI event mapper, command ring reader as a `CommandSource`, the app pacing loop (speed controller), window channel guard, sim memory factory, helper host (`MOVE-JOIN-V1` is M8's) | Changed |
| `crates/*` | None. The kernels are unchanged; they are instantiated on a second memory | Unchanged |
| `app` main process | `main/run/run-session.ts` (registry, current view per window), `main/run/fs-run-sink.ts` (factored from M8's utility runner), sink port, catalogue run handlers with the view filter | Changed |
| `app` workers | `workers/sim.worker.ts` (extended), `workers/sim-helper.worker.ts` (new) | Changed |
| `app` renderer (FSD) | `shared/worker-client` (sim client, rings, view source), `entities/run` (lifecycle reducer and session store), `features/issue-order`, `features/control-time`, `features/switch-view`, `widgets/event-inspector`, `widgets/time-slider` (extended), `widgets/map-canvas` (track styling, order ghosts), `pages/simulate` | Changed |
| `tools` | `sim:commands-from-run` (writes M8's command script v1); leak and frame benchmarks | Changed |

FSD placement: the lifecycle reducer is an entity because the Simulate page, the Review page (M12) and the umpire flow (M10) all read it (STD-FSD-05). `features/control-time` was promised by M7 for the second consumer, which is this page. Features do not import features (STD-FSD-06): the page composes them.

### 2.2 Processes and threads

| Thread | 4 cores | 6 cores | Holds | Work during a run |
|---|---|---|---|---|
| Renderer main (window) | 1 | 1 | Terrain memory, `viewBuf`, `cmdBuf` | Frame bus, unit layer, inspector, React at human rate |
| GPU process | about 1 | about 1 | | Compositing (not ours) |
| MapLibre worker | 1 | 1 | | Tile parsing while panning |
| Sim worker | 1 | 1 | **Sim memory**, terrain memory (read and pin only), `viewBuf`, `cmdBuf`, sink port | Pacing, ticks, projection, events, hashing |
| Sim helpers | 1 | 2 | Sim memory | `sk_vis_walk` ranges (M8 4.8.4) |
| Terrain workers | 1 (lowered by `setConcurrency`) | 2 | Terrain memory | Route planning for "Move to"; idle otherwise |
| Symbology worker | on demand | on demand | | Atlas warm-up at run start, then idle |
| Main process: sink and database threads | | | | Gzip, SHA-256 check, file writes; run indexer |

Helpers: `clamp(physicalCores − 3, 0, 2)`. Helper count changes no byte (M8 4.8.4), so the rule is a performance knob only. Active compute threads during a dense run are the sim worker and its helpers; the window and the GPU process keep a core each on 4 cores (PERF-MEM-08 rule 2).

### 2.3 Memory ownership: the fix for M7 R3

**Problem.** The window creates the terrain memory (M2 `terrain-host.ts`), submits jobs through its job board, reads done-masks and uploads viewshed rasters from views on it (M2 7.5). M7 and M8 placed the entity store, pair tables and display regions in the same memory. Any code in the window could therefore read ground truth, which breaks shared decision 3.4 and would fail M11's test "the previous side's picture is absent from memory the renderer can reach".

**Options.**

| Option | Cost | Verdict |
|---|---|---|
| A. Window stops holding the terrain memory; rasters and done-masks are copied into window-owned buffers | Copies of up to 64 MB per viewshed (M2 3.6), job submission rerouted through a worker, changes to M2, M5 and M6 display paths | Rejected: large churn in finished plans and a per-result copy on interactive paths |
| B. **Separate sim memory**, created inside the sim worker; the window gets only `viewBuf` | One copy of the run's terrain window at run start (about 30 ms for 150 MiB [E]); about 200 MiB more resident during a run (section 5.3); a second kernel instance per sim thread | **Chosen** |
| C. One memory, a lint rule that the window never builds views over the sim regions | None | Rejected: the window can still read the memory; R3 C6 and DB-23 ask for structure, not discipline, wherever structure is cheap |

**Decision (ADR "Sim memory separate from the terrain memory").**

1. The sim worker creates `simMemory = new WebAssembly.Memory({ initial: P, maximum: P, shared: true })` with P pages from the class table in 3.4. It is never passed to `postMessage` towards the window, never stored in a module the window imports, and never wrapped in a view that crosses to the window.
2. The sim memory uses M8's layout unchanged (v5 at M9, v6 from M10; M8 3.8), so the same generated offsets, kernels and snapshots work in the app, the CLI and the utility process (which already had their own memory). Only the sim worker and its helpers instantiate the kernel module on it, each helper with its own stack block (WASM-13).
3. Terrain for the run is copied into the sim memory's tile pool from the terrain memory where resident, else read from the pack (section 4.8). The sim worker writes nothing into the terrain memory except pin counts during that copy.
4. The window holds exactly three shared objects: the terrain memory, `viewBuf` (built in the worker, holds only what the current view may show) and `cmdBuf` (orders the window wrote). The terrain memory's old sim reservation (`0x01C0_0000`, 32 MiB from layout v5) is never written after M9; checked builds assert it is zero at every run start and end.
5. Everything that leaves the sim worker for the window passes one function, `WindowChannel.post` (section 7.3), which refuses any payload holding a `WebAssembly.Memory`, a SAB other than `viewBuf`, or a view over one (SIM-PER-03, one choke point).
6. Helpers are created by the window through `createWorkerClient` (M0's single door) but receive the sim memory from the sim worker over a `MessagePort` the window transferred and never reads. A helper posts nothing to the window except `ready` and fault codes.

**Proof.** Section 10.2 P1, P2 and section 10.4 E3 and E4: a memory inventory of the window (no object with the sim memory's size or type), a canary scan of every byte the window can reach, and a blind-change test on the bytes of the window channel. The inventory is decisive because the sim memory's page count is chosen so it never equals the terrain memory's (3.4).

### 2.4 Ports (STD-PAT-06, -15)

| Port | Purpose | App adapter (sim worker) | Node and test adapter |
|---|---|---|---|
| `CommandSource` (M8) | Commands due before the next tick | `RingCommandSource` over `cmdBuf` | M8 script reader (command script v1); arrays |
| `RunSink` (M8) | Objects, chain lines, run files, back-pressure | `PortRunSink` over the sink `MessagePort` to main | M8 fs sink; in-memory |
| `ViewSink` | Receive committed state and records for one view | `ViewPublisher` (projector + `SlotPublisher` + event mapper) over `viewBuf` | Recording sink (captures every byte for P2) |
| `WallClockPort`, `SleepPort` (M7) | Pacing only | `performance.timeOrigin + performance.now()`; `Atomics.wait` on `WAKE` | Fake clock |
| `TerrainImport` | Fill the sim memory's pool for the run window | `PeerMemoryTileSource` then the M2 file chain | File chain only |
| `HelperPool` (M8 `VisHelperPool`) | Walk helpers | `sim-helper` workers over ports | `worker_threads`; none |
| `SimHost` (window side, 7.2) | Where the run executes: commands in, events and view frames out; the window's `SimClient` is built on it | `WorkerSimHost`: the renderer-side sim worker of this plan, with `viewBuf` and `cmdBuf` as SABs | `UtilitySimHost` (M11 red cell): the run in the Electron utility process, reached over a `MessagePort` that main transfers; in-memory (tests) |

The kernel still reads no clock (SIM-KRN-11). `postMessage` is banned in `sim/src/worker/**` outside `window-channel.ts` and `helper-host.ts` (lint, section 9.1).

**Two hosts, one window contract.** Window code (`SimClient`, `ViewSource`, `CommandRingWriter`, the run reducer) depends only on `SimHost` and never on where the simulation runs. M9 builds `WorkerSimHost`. M11 adds `UtilitySimHost` for red-cell runs, in which main replaces the renderer at every handover (M11 2.2 and 7.4): a SharedArrayBuffer cannot cross processes, so that adapter copies each transferred side frame into a window-owned buffer in the `viewBuf` layout and sends `CommandRingWriter.push` records as port messages in the same encoding as the ring. The memory rule of 2.3 holds for both: the window never holds a simulation memory, and in the utility-process host it holds no simulation object at all.

### 2.5 Module map

```
packages/domain/src/
  layout/view-regions.layout.ts       viewBuf: ctrl (512 B), display (M7 format), selection, event ring
  layout/view-regions.gen.ts          GENERATED offsets and VIEW_LAYOUT_HASH
  layout/command-ring.layout.ts       cmdBuf header; .gen.ts generated
  display/view-buffer.ts              ViewBufferView, attachViewBuffer (extends M7 DisplayBufferView)
  ring/command-codec.ts               encodeCommand / decodeCommand (binary, bounds-checked)
  ring/event-ring.ts                  EventRingWriter / EventRingReader (PERF-MEM-04)
  run/ui-events.ts                    UI event descriptor table (PERF-FLY-04)
  run/command-script.ts               + canonical writer for sim:commands-from-run (CommandScriptLineV1 is M8's)
  run/session-line.ts                 SessionLineV1 (session.jsonl)
packages/terrain/src/
  cache/peer-memory-source.ts         PeerMemoryTileSource
packages/sim/src/
  app/sim-memory.ts                   createSimMemory(class) -> SimMemory (not exported to app/renderer)
  app/pacing-loop.ts                  run pacing and speed controller (extends M7 pacing-shell)
  app/ring-command-source.ts          RingCommandSource implements CommandSource
  app/view-publisher.ts               ViewPublisher implements ViewSink
  app/event-mapper.ts                 log arena -> UI event records, vis filter, redaction
  app/selection-card.ts               selection region writer per view
  display/truth-projector.ts          TruthProjector implements DisplayProjector
  display/side-projector.ts           SideProjector implements DisplayProjector (reads SideView)
  display/view-switch.ts              clearView(); epoch rule
  worker/window-channel.ts            WindowChannel.post, assertWindowSafe
  worker/helper-host.ts               helper attach over MessagePort
  worker/run-host.ts                  run session in the worker: start, transport, view, finish
packages/app/src/
  main/run/run-session.ts             RunSessionRegistry: sinkId, runId, webContents, view
  main/run/fs-run-sink.ts             factored from main/utility/sim-runner.ts
  main/run/sink-port.ts               MessageChannelMain, Zod checks, credits, SHA-256 recheck
  main/ipc/handlers/run.ts            run:open-sink, run:close; catalogue:runs (view-filtered)
  ipc-contract/run.ts                 Zod schemas of the run channels
  preload/run-port.ts                 forwards the sink port to the page (contextBridge door only)
  workers/sim.worker.ts               + run host, sim memory, helper ports
  workers/sim-helper.worker.ts        attaches to the sim memory; runs sk_vis_walk ranges
  renderer/shared/worker-client/sim-client.ts       + run API, cmdBuf, helper creation
  renderer/shared/worker-client/view-source.ts      replaces live-display-source.ts; FramePair, events, selection
  renderer/shared/worker-client/command-ring.ts     CommandRingWriter (window side)
  renderer/entities/run/model/{run-machine.ts, run-store.ts, transitions.table.ts}
  renderer/features/issue-order/{ui,model}          order menu, order catalogue, ghosts
  renderer/features/control-time/{ui,model}         speed, mode, turn, achieved factor readout
  renderer/features/switch-view/{ui,model}          view selector, ViewPolicy
  renderer/widgets/event-inspector/{ui,model}       EventTail, virtual list, filters
  renderer/widgets/time-slider/                     + live-run mode (forward "run to")
  renderer/widgets/map-canvas/unit-layer/           + track styling, age labels
  renderer/pages/simulate/{ui,model,index.ts}
packages/tools/src/cli/sim-commands-from-run.ts
e2e/leak/{inventory.ts, canary-scan.ts, window-recorder.ts}
fixtures/scenarios/F-canary.scn                     canary entities for the leak tests
fixtures/commands/m9-app-session.jsonl              command script v1 (M8 3.2) for golden G1
```

### 2.6 Data flow

**Start.** The page requires a saved scenario (runs are stored beside it). It builds a `RunSpecV1` (course of action per side, seed, tick length, end tick, visibility schedule, `record: 'full'`) and calls `run:open-sink`; main resolves `<dir>/<name>.runs/`, creates the run folder sink and a `MessageChannelMain`, and sends one port to the page. The page transfers the port, the scenario files and the spec to the sim worker in `run-start`. The worker compiles the run (M8 `compileRun`), imports the terrain window into the sim memory (4.8), attaches helpers, creates the simulation, writes `run.json` through the sink, publishes tick 0 in the current view and answers `run-ready`.

**Tick.** The pacing loop (4.1) drains `cmdBuf` into `Simulation.submit`, steps when a tick is due, and after each step the `ViewPublisher` projects the current view into the next display slot, maps the tick's log records into UI events for that view, and refreshes the selection card. Closed segments go to main through the sink port; main checks, gzips and writes them.

**Frame.** One frame-bus callback in the window reads the newest display pair, projects and uploads once per new tick, drains up to 512 events into the inspector tail, and updates readouts at 10 Hz. React renders at human rate only (PERF-UI-01).

**Order.** A right-click or long-press opens the order menu; the chosen order is encoded into `cmdBuf` and `WAKE` is notified. The worker drains it before the next tick (or at once while paused), assigns the issue tick, writes `cmd/issued` and returns a `cmd/ack` event. The window draws a ghost at once and makes it solid on the acknowledgement.

**View switch.** The window sends `set-view`; between ticks the worker zeroes all slots, the event ring and the selection card, bumps the view epoch, swaps the projector, publishes the current tick in the new view and notifies main through the sink port, so catalogue handlers filter by main's own record (DB-23).

**Finish.** At the end tick, or on "End run" (`run/stop` command), the worker closes the last segment, writes `summary.json` and `meta.json`, and main indexes the run (`run.status` from `running` to `complete`). Closing the window mid-run issues `run/stop`; if the worker cannot finish within 2 s, main writes no summary and the indexer records `incomplete` from the chain (M8 3.7).

---

## 3. Data design

All binary layouts are little-endian (M0 `assertLittleEndian()`), generated from layout descriptors with one hash checked at attach on both sides (IMP-03, PERF-MEM-01). Every shared word is read and written through `Atomics`.

### 3.1 View buffer `viewBuf` (one SAB, created by the sim worker, 771,136 bytes)

| Region | Offset | Size | Writer | Content |
|---|---|---|---|---|
| `view.ctrl` | 0 | 512 B (128 `Int32` words) | Mostly worker | Words 0 to 63 exactly as M7 `sim.ctrl` (words 48 to 63 are `OPS[16..31]` per M8); words 64 to 127 below |
| `view.display` | 512 | 246,016 B | Worker | M7 `sim.display` format: 64-byte header, three slots of 81,984 bytes |
| `view.selection` | 246,528 | 256 B | Worker | Selection card (below) |
| `view.events` | 246,784 | 64 B header + 16,384 × 32 B | Worker writes, window drains | Event ring (3.3) |

[A: 512 + 246,016 = 246,528; + 256 = 246,784; + 64 + 524,288 = 771,136.] Header word 1 of each region holds `VIEW_LAYOUT_HASH`; a mismatch refuses attach. Capacity stays 4,096 rows.

**Control words added by M9** (`view.ctrl`):

| Word | Name | Writer | Meaning |
|---|---|---|---|
| 7 | `STATE` (M7) | worker | M7 values; adds 8 `finishing`. `SESSION_KIND` tells rehearsal from run |
| 11 | `SPEED_REQ_Q8` (M7) | worker | Requested factor × 256; 0 means "Max" (unpaced) |
| 32 to 63 | `OPS[0..31]` (M7, M8) | worker | Truth-derived counters: **written as zero in side views** |
| 64 | `VIEW_ID` | worker | 0 ground truth; 1 + s for side s; 255 none |
| 65 | `VIEW_EPOCH` | worker | Incremented after every clear (4.4) |
| 66 | `SESSION_KIND` | worker | 0 none, 1 rehearsal, 2 run |
| 67 | `RUN_MODE` | worker | 0 real time, 1 turn-based |
| 68 | `STOP_AT` | worker | Tick at which the loop pauses; −1 none |
| 69 | `PAUSE_REASON` | worker | 0 none, 1 user, 2 turn end, 3 run-to reached, 4 end tick, 5 error, 6 closing; 7 reserved for M10 rulings |
| 70 | `LIMIT_FLAGS` | worker | Bit 0 computation, bit 1 sink back-pressure, bit 2 event ring full, bit 3 fewer helpers than planned |
| 71, 72 | `TICK_US_LAST`, `TICK_US_EWMA` | worker | Tick cost; moving average with weight 1/8 |
| 73 | `SINK_INFLIGHT_KIB` | worker | Bytes posted to main and not yet credited |
| 74 | `EVENTS_DROPPED` | worker | Tail-class events dropped, cumulative |
| 75 | `CMD_ACKED` | worker | Highest `sourceSeq` acknowledged |
| 76 | `SEGMENTS_CLOSED` | worker | |
| 77 | `RUN_FLAGS` | worker | Bit 0 placeholder modules present, bit 1 checked build, bit 2 TypeScript kernel set |
| 78 | `TURN_TICKS` | worker | Turn length in ticks |
| 80, 81 | `SELECT_ID`, `SELECT_GEN` | window | Display id selected (0 none) and a generation; the worker answers in `view.selection` |
| 82 to 127 | reserved | | 0 |

`TICK_HIST` (words 16 to 31) stays in side views: tick duration is a timing side channel, accepted on one machine (R3 SIM-PER-03 pitfall) and listed in 13.1.

**Display slots in a side view.** M7's slot format is unchanged; meanings per view:

| Column | Ground-truth view | Side view s |
|---|---|---|
| `id` | Stable id | Own entities: stable id; tracks: `0x8000_0000 | localTrackId` (M8, R3 C12). Ascending, so own rows precede tracks |
| `x`, `y` | True position | Own: true; track: last known position from the side picture |
| `heading` | True | Own: true; track: 0 with flag `NO_HEADING` |
| `symbol` | Index into the view's symbol table | Own type, or the track symbol of the observed side |
| `unit` | Display unit index | Own: unit index; track: age in ticks, saturating at 65,535 |
| `flags` | M7 bits 0 to 3 | Plus bit 4 `TRACK`, bit 5 `STALE`, bit 6 `LOST`, bit 7 `NO_HEADING` |
| `side` | True side | Own side, or the observed side when side s observes exactly one side, else 3 unknown (display rule `VIEW-AFFIL-V1`, not in any digest) |

Slot header bytes 40 to 51 (reserved in M7) become `viewEpoch u32`, `ownCount u32`, `trackCount u32`; the reader rejects a slot whose epoch differs from `VIEW_EPOCH`.

**Selection card** (`view.selection`, 64 words, seqlock: word 0 odd while the worker writes). Words: 0 `gen`; 1 display id; 2 kind (0 none, 1 own entity, 2 own unit, 3 track, 4 entity in ground truth); 3 tick; 4, 5 `x`, `y`; 6 heading; 7 unit; 8 `moveState`; 9 posture; 10 `orderSeq` of the active order; 11 `pathRef`; 12 `blockedMs`; 13 age in ticks (tracks); 14 last seen tick (tracks); 15 flags; 16 to 63 reserved for M10 (strength, suppression and the like). The worker fills it from the same projector as the slots, so a side view can select only what it shows.

### 3.2 Command ring `cmdBuf` (one SAB, created by the window, 262,208 bytes)

Header, 16 `Int32` words: 0 magic `0x444D4353` ("SCMD"); 1 layout hash; 2 `HEAD` (worker, word index); 3 `TAIL` (window); 4 `CAP_WORDS` = 65,536; 5 `NEXT_SOURCE_SEQ` (window, `Atomics.add`); 6 `FULL_REFUSALS` (window); 7 to 15 reserved. Data: 65,536 words at byte 64 [A: 64 + 262,144 = 262,208].

Record, `8 + 2n` words, never split across the wrap (a pad record fills the tail first):

| Word | Field | Range and units |
|---|---|---|
| 0 | `kind | nWords << 8` | kind 1 follow-path, 2 halt, 3 resume, 4 set-posture, 5 run-stop, 15 pad; `nWords` ≤ 8,200 |
| 1 | `sourceSeq` | u32, from `NEXT_SOURCE_SEQ`, strictly increasing within a run |
| 2 | `unitId` | Scenario unit id; 0 for run-stop |
| 3 | `side` | 0 to 3: the side the order is given for |
| 4 | `notBeforeMs` | Run milliseconds; 0 = as soon as possible |
| 5 | `formationId` | 0 = keep |
| 6 | `posture` | −1 keep, 0 to 3 |
| 7 | `n` | Path vertices, 0 to 4,096 |
| 8 … | `x0, y0, …` | `i32` mm in the grid frame (M1) |

The worker decodes with bounds checks (`decodeCommand`, section 7.3) and turns a record into M8's `CommandInput` with `source: 'ui'`. Validation at this boundary replaces Zod (STD-TS-17): kind, sizes, ids, side, area. One `Int32Array` is allocated per path, once per order (STD-PAT-02 allows one small allocation per user action).

### 3.3 Event ring and the UI event table

Ring header, 16 words: 0 magic `0x54564553` ("SEVT"); 1 layout hash; 2 `HEAD` (window); 3 `TAIL` (worker); 4 `CAP` = 16,384; 5 `DROPPED`; 6 `EPOCH` (view epoch of the contents); 7 `HINT_SEQ` (worker increments when it posts a drain hint, 4.5); 8 to 15 reserved.

Record, 8 words (32 bytes): w0 `uiType` (bits 0 to 11) and class (bits 12 and 13: 0 tail, 1 must); w1 log `seq`, or `0xFFFF_FFFF` for UI-only records; w2 tick; w3 `subMs`; w4 to w7 fields f0 to f3. Strings never cross; the window resolves ids to names and messages at draw time through the descriptor table (PERF-FLY-04, STD-I18N-05).

`domain/src/run/ui-events.ts` (excerpt; one row per mapped type; a generator test checks every M8 log type is mapped or listed as "log only"):

| uiType | From | Class | Shown in | f0 to f3, ground truth | f0 to f3, side view |
|---|---|---|---|---|---|
| 1 `run/state` | UI-only | must | all | state, reason, tick, speedQ8 | same |
| 2 `cmd/ack` | UI-only (drain) | must | issuer's side and truth | sourceSeq, issuedTick, expectedEffectiveTick, code | same |
| 3 `view/switched` | UI-only | must | all | viewId, epoch | same |
| 10 `run/start` | `run/start` | must | all | entity count | **own** entity count |
| 11 `run/end` | `run/end` | must | all | code, lastTick | same |
| 20 `cmd/issued` | `cmd/issued` | tail | `vis` | sourceSeq, unit, kind, issuedTick | same |
| 21 `cmd/effective` | `cmd/effective` | tail | `vis` | cmd seq, unit | same |
| 22, 23 `cmd/completed`, `cmd/refused` | same | tail | `vis` | cmd seq, unit, code | same |
| 30, 31 `move/leg-start`, `move/arrived` | same | tail | `vis` | unit, leg, plannedMs, actualMs | same |
| 32 to 34 `move/blocked`, `unblocked`, `left-area` | same | tail | `vis` | entity, cellX, cellY | same |
| 40 `det/hit` | `det/draw` with `hit = 1` | tail | truth only (`vis` 0) | observer, target, visMs, module index | not shown |
| 50 `per/track-new` | same | tail | `vis` | side, track, x, y | same |
| 51 `per/track-drop` | same | tail | `vis` | side, track, code | same |
| 52 `per/assoc` | same | tail | truth only | side, track, entity | not shown |

Rules: a record enters a side view only if bit s of its `vis` is set and the descriptor has a side mapping; side mappings may only copy fields that are own-side ids, local track ids or values the side already holds. `det/draw` misses are log only (change 9).

### 3.4 Sim memory

M8's layout (v5 at M9, v6 from M10; M8 3.8, the final layout table) unchanged; M2's control header fields `tilePoolOffset`, `tilePoolBlocks`, `workHeapOffset`, `workHeapPages` describe the sizes per memory. The class follows the terrain memory class chosen at start (M2 5.2):

| Class | Fixed (v5, v6) | Tile pool | Work heap | Marker page | Total | Pages |
|---|---|---|---|---|---|---|
| small | 60 MiB | 128 MiB | 32 MiB | 64 KiB | 220 MiB + 64 KiB | 3,521 |
| target | 60 MiB | 256 MiB | 64 MiB | 64 KiB | 380 MiB + 64 KiB | 6,081 |
| large | 60 MiB | 384 MiB | 64 MiB | 64 KiB | 508 MiB + 64 KiB | 8,129 |

[A: target 380 × 16 + 1 = 6,081 pages = 398,524,416 bytes.] The marker page makes the page count 1 modulo 16; every terrain memory class is a whole number of MiB (0 modulo 16), so the two can never be confused in the inventory test (10.4 E4). The pool budget equals M8's `terrainBudgetMiB` default (256), so `VIS-LEVEL-V1` picks the same level in the app and in the CLI for the same spec; the spec records the value, so it is an input, not a host property.

### 3.5 Runs beside the scenario

```
<dir>/<name>.scn/ or <name>.scnz     scenario bundle (M3), never modified by a run
<dir>/<name>.runs/                    created on the first run of that scenario
  objects/<aa>/<sha256>.{log,trk,snp,bind}.gz|json   M8 object store (GZM-V1 members), shared by every run of the scenario
  objects/<aa>/<contentHash>.scn.zip                 M8: the bundle as run; main writes it from the saved bundle before tick 0
  runs/<runId>/run.json, chain.jsonl, summary.json, meta.json   M8
  runs/<runId>/session.jsonl          M9: transport and view changes; advisory, under no digest
```

An unsaved or built-in scenario cannot start a run: the page asks the planner to save first. Runs compile from the saved bundle bytes, so the manifest's `scenario.contentHash` names exactly what was simulated; unsaved edits block the start with "Save to run the current version" (an unsaved map drawing does not: it is outside the content hash, M3 section 3.2). The catalogue links runs to the scenario by `inputs.scenario.uid`, not by folder name.

**Run id** (M8 3.1, `RUNID-V1`, folded into M8 from this plan's former "run id v2"): app runs take its random form, `runId = hex(manifestDigest)[0..16] ‖ hex(r)` with r from `crypto.getRandomValues`; the rule covers `origin` `app` and `branch` and CLI runs given `--commands`. The run id is in no digest.

**`session.jsonl`** (canonical lines, appended by main): `{"kind":"pause","tick":120,"value":1,"wallMs":…}` with kind one of `start`, `play`, `pause`, `speed`, `mode`, `turn`, `run-to`, `view`, `end`. It lets Review (M12) show where the planner paused or switched views; it carries view ids, so M12 reads it under its own view filter. `RunMetaV1` gets `origin: 'app'` and `mode` = the mode at start.

### 3.6 Command script (M8's v1)

The schema, `CommandScriptLineV1 { v: 1, atTick, cmd }`, and its ordering rule are M8's (M8 3.2; folded there from this plan's former "command script v2", so there is one version). M9 adds only the extractor: `tools sim:commands-from-run <runDir>` writes one line per `cmd/issued` input record with `source: 'ui'` (`atTick` = `issuedTick`); plan commands are not extracted because the compiler issues them again.

### 3.7 Sink port messages (sim worker and main process)

| Direction | Message | Rule |
|---|---|---|
| worker → main | `{ op: 1, ext: 'log'|'trk'|'snp'|'bind', digestHex, bytes }` | `bytes` transferred; at most 64 MiB; main recomputes SHA-256 of the uncompressed bytes and fails the run with `sink.digest-mismatch` if it differs |
| worker → main | `{ op: 2, line }` chain line; `{ op: 3, name, bytes }` run file; `{ op: 4, line }` session line | `name` from the M8 list only |
| worker → main | `{ op: 5, viewId, epoch }` view changed; `{ op: 6, status }` finished | Main updates `RunSessionRegistry` |
| main → worker | `{ op: 101, bytes }` credit; `{ op: 102, code }` fault; `{ op: 103 }` closed | In-flight cap 16 MiB (PERF-IO-05) |

Main gzips each object at level 1 as `GZM-V1` members (M8 3.1) on the libuv pool, writes a temporary file and renames it, appends the chain line and calls `fsync` at segment close (M8 3.1, 3.4). Every message is checked by a Zod schema in main (STD-SEC-06); the port is the only channel and carries no path.

### 3.8 Database

No migration (R5 section 11). Handlers in `main/ipc/handlers/run.ts`:

```sql
-- catalogue:runs (M9). :scenario_pk comes from the scenario handle; :truth from RunSessionRegistry, never from the request.
SELECT r.item_pk, r.seed_hex, r.origin, r.mode, r.status, r.n_ticks, r.started_at_ms, r.wall_ms,
       r.placeholder, r.manifest_digest, r.run_digest,
       CASE WHEN :truth = 1 THEN r.n_entities END AS n_entities
FROM run AS r
WHERE r.scenario_item_pk = :scenario_pk AND r.started_at_ms < :cursor
ORDER BY r.started_at_ms DESC
LIMIT :limit;                                   -- index run_scenario (M8)
```

The run indexer (M8) inserts the row with `status = 'running'` when `run.json` and `meta.json` exist, and updates it from `summary.json`. In a side view the handler also drops per-type record counts from any summary it returns (DB-23 extended to counts, which reveal unseen activity).

### 3.9 Versions

| Thing | Version | Rule |
|---|---|---|
| `viewBuf` layout | `VIEW_LAYOUT_HASH` | New descriptor; attach refuses a mismatch |
| `cmdBuf` layout | its hash | Same |
| Sim memory layout | v5 (M8 3.8; v6 from M10) | Unchanged; `sim.ctrl` and `sim.display` inside it are unused in the app |
| UI event table | 1 | Rows are additive; a meaning change is a new `uiType` |
| Command script | 1 (M8) | Unchanged |
| `session.jsonl` | 1 | Advisory |
| Engine | `simVersion` | Unchanged: `MOVE-JOIN-V1` is in `engine.named` from M8 |

---

## 4. Algorithms and kernels

No new Rust kernel. Everything below is TypeScript in the sim worker or the window; the M8 kernels run unchanged on the sim memory.

| Algorithm | Thread | Inputs → outputs | Cost | Determinism |
|---|---|---|---|---|
| 4.1 Pacing and speed control | sim worker | wall clock, requested speed → `step()` calls, achieved factor | O(1) per wake | Touches no recorded byte |
| 4.2 Command drain | sim worker | ring records → `CommandInput`, acks | O(words) | Issue tick assigned by the worker only |
| 4.3 Projectors | sim worker | store or `SideView` → display slot | O(rows) | Display only, outside every digest |
| 4.4 View switch | sim worker, window | view id → cleared buffer, new epoch | O(buffer) | Display only |
| 4.5 Event mapping | sim worker | tick's record arena → UI records | O(records) | Reads the arena after encoding |
| 4.6 Lifecycle reducer | window | state, event → state, effects | O(1) | Never invents a tick |
| 4.7 Turns | sim worker | turn length → stop tick | O(1) | Display and pacing only |
| 4.8 Terrain import | sim worker | page table → tiles in the sim pool | O(tiles) | Tile bytes are the same from either source |
| 4.10 `MOVE-JOIN-V1` (M8's) | sim (engine) | guide point, path → joined path | O(1) | Integer, logged through `cmd/*` records |

### 4.1 Pacing loop and speed controller (`sim/src/app/pacing-loop.ts`)

The loop extends M7's pacing shell (SIM-KRN-11, PERF-MEM-11). Units: wall time in microseconds as integers from `WallClockPort`; `tickWallUs = tickMs × 256,000 / speedQ8`, or 0 for Max.

```
loop while the session is a run:
  drainCommands()                                  // 4.2; also while paused
  if STATE ≠ playing: wait on WAKE (≤ 50 ms); service messages; continue
  if CUR_TICK = STOP_AT: pause(reason); continue     // turn end or run-to (4.7)
  if sink in flight > 16 MiB: LIMIT |= sink; yield to the event loop for credits; continue
  if must-class event space = 0: LIMIT |= events; post drain hint; wait on WAKE; continue
  now := wall()
  if Max or now ≥ due:
     step(); viewSink.emit(); stepped += tickMs
     due := Max ? now : due + tickWallUs
     if now − due > 250,000 µs: DROPPED_MS += (now − due) / 1000; due := now; LIMIT |= compute
     after 4 ticks or 8 ms in this wake: yield if MSG_POSTED changed, or at least every 50 ms
  else Atomics.wait(ctrl, WAKE, seen, min(due − now, 50,000) / 1000)
```

**Achieved factor.** Every 250 ms the loop writes `SPEED_ACH_Q8 = 256 × (sim ms stepped in the last 1,000 ms of wall time) / 1,000`, from a ring of four 250 ms buckets, and clears the `compute` flag if no backlog was carried in that window. The clock slows under load (ticks are late), never skips a tick, and never changes `tickMs`: the build plan's rule. The readout shows the requested factor, the achieved factor and the first set limit flag ("60× requested · 41× achieved · limited by computation").

**Max.** Unpaced: the loop steps back to back, yields every 8 ms and publishes every tick; the window shows the newest pair. Typical F-1000 runs reach about 270x [A: 1,000 ms / 3.7 ms per tick, section 5.2].

**Hidden window.** Pacing uses `Atomics.wait`, not timers or animation frames, so a hidden window does not slow the run (PERF-MEM-11 test, 10.4 E6). Only the event drain needs the window; the drain hint (4.5) covers it.

### 4.2 Command drain and the issue tick (`sim/src/app/ring-command-source.ts`)

1. While `HEAD ≠ TAIL`: decode the record at `HEAD` (pad records skip to 0), validate, advance `HEAD`.
2. Validation, each failure answered by a `cmd/ack` with a code and no log record (malformed UI input is not a simulation event): `cmd.bad-kind`, `cmd.too-long` (more than 4,096 vertices), `cmd.unknown-unit`, `cmd.wrong-side` (the side is not the unit's side, or in a side view not the view's side), `cmd.outside-area` (a vertex outside the run area), `cmd.not-active` (no run).
3. Valid: `sim.submit(cmd)` with `source: 'ui'` and the ring's `sourceSeq`. M8 assigns `issuedTick` = the first tick not yet started. Between ticks that is `CUR_TICK`: the state shown is tick t, and the next `step()` runs the read phase of tick t, whose `cmd.accept` writes `cmd/issued` with tick t.
4. Write a must-class `cmd/ack { sourceSeq, issuedTick, expectedEffectiveTick, 0 }` with `expectedEffectiveTick = max(issuedTick + max(1, ceil(delayMs / tickMs)), ceil(notBeforeMs / tickMs))`, the same exported function `effectiveTickOf` that M8's delay queue uses, over the bound `command-delay` value.

Drain points: before every `step()`, and on every wake while paused (the window notifies `WAKE` after each push). **Worked example [A]:** paused at tick 37, tick 1,000 ms, placeholder delay 45,000 ms for a squad: ack `issuedTick` 37, `expectedEffectiveTick` 82; on resume the log holds `cmd/issued` at tick 37 and `cmd/effective` at tick 82. This is unit test U1.

Commands within one tick are ordered by (side, source, `sourceSeq`) in the engine (M8 4.3), never by ring arrival.

### 4.3 Truth and side projectors (`sim/src/display/`)

Both implement M7's `DisplayProjector.project(store, slot)`; the side projector reads a `SideView` instead of the store.

- **`TruthProjector`** (view 0): every present entity in ascending stable id (M7's plan projector logic); `symbol` from the truth symbol table.
- **`SideProjector(s)`** (view 1 + s): first the side's own entities from `SideView.own` (ascending stable id), then its tracks from `SideView.tracks` (ascending local id). Age class is computed at read time from `t − lastTick` and the bound `perception-ageing` rows (SIM-PER-05): fresh, `STALE`, or `LOST`; a dropped track is absent. Position is the last known position. `SideProjector` may import only `perception/side-view.ts` and `display/*`; the M8 lint rule `local/perception-boundary` is extended to it.

`rowSetVersion` increments when the id column differs from the previous publish of the same view (a 4 KB compare at 1,000 rows). Cost about 15 ns per row, 15 µs at 1,000 rows [E].

### 4.4 View switch (`sim/src/display/view-switch.ts`)

Requirement: switching views never shows unseen units, and the swap happens within one tick, blanking the old contents (R3 SIM-PER-03 pitfall).

Worker, between ticks only (a `set-view` message is handled at the yield point, never inside `step()`):

1. Check `ViewPolicy`: the view exists (side 0 to 3 with a plan) and is allowed (M11 may lock it).
2. `clearView()`: zero all three slots and the display header's `LATEST`; zero the selection card; zero every event record and set the ring's `TAIL` to the current `HEAD`; in a side view, zero `OPS` words.
3. Swap the projector; store `VIEW_ID`; store `VIEW_EPOCH = e + 1` and the ring `EPOCH = e + 1`.
4. Publish the current tick in the new view with `DISCONTINUITY` and slot `viewEpoch = e + 1`; write `view/switched`; post `{ op: 5 }` to main; acknowledge.

Window, when the frame bus sees a new `VIEW_EPOCH`: zero its `FramePair`, instance buffer, CPU hit index, `EventTail` and selection, discard ring records up to `TAIL`, and accept only slots whose `viewEpoch` equals the new epoch. A slot or ring record from the old view can therefore never be drawn: the worker has zeroed it, and the window rejects it by epoch. Cost: zeroing 771 KB is about 0.1 ms [E].

### 4.5 Event mapping and back-pressure (`sim/src/app/event-mapper.ts`)

After M8's encoder has assigned `seq` to the tick's records, the mapper walks the record arena in log order, looks up each type's descriptor (3.3), applies the view's inclusion rule and side mapping, and writes 32-byte records into the ring. It allocates nothing.

- **Tail class** is written only while at least 256 slots are free; otherwise it is dropped and `DROPPED` grows. Nothing is lost: the log keeps every record. The inspector shows "n events not shown here; the run log holds all of them".
- **Must class** (acks, run state, view switch, run start and end) is never dropped. If the ring is full, the loop does not start the next tick (`LIMIT` bit 2), posts one `drain-hint` message, and waits on `WAKE`; the window notifies `WAKE` after every drain.
- **Drain** (window): in the frame bus, at most 512 records or 0.5 ms per frame; and on each `drain-hint` message, which also works when animation frames stop in a hidden window.

Volume [E]: F-1000-typical produces under 50 mapped records per tick; at 60x that is 3,000 per second, about 50 per frame. The ring holds 16,384 records, about 5 s at that rate without any drain.

### 4.6 Run lifecycle reducer (`entities/run/model/run-machine.ts`, SIM-WFL-01 to -04)

Hand-written reducer (SIM-WFL-02): about ten states, no hierarchy.

```ts
export type RunState =
  | { s: 'idle' }
  | { s: 'preparing'; runId: string }
  | { s: 'ready'; tick: number }
  | { s: 'running'; tick: number; speedQ8: number; mode: 'realtime' | 'turn'; stopAt: number | null }
  | { s: 'pausing'; tick: number }
  | { s: 'paused'; tick: number; why: 'user' | 'turn' | 'run-to' | 'end-tick' | 'error' | 'ruling' }   // 'ruling': M10
  | { s: 'resuming'; tick: number }
  | { s: 'finishing'; tick: number }
  | { s: 'finished'; tick: number; runDigest: string | null; status: 'complete' | 'incomplete' | 'failed' }
  | { s: 'failed'; code: string };
```

| From | Event | To | Effects (data) |
|---|---|---|---|
| idle | `start(spec)` | preparing | `ipc run:open-sink`, then `post run-start` |
| preparing | `ready(t)` from worker | ready | |
| ready, paused | `play` | resuming | `post play` |
| resuming | `running(t)` | running | |
| running | `pause` | pausing | `post pause` |
| pausing, running | `paused(t, why)` | paused | (t comes only from the worker, SIM-WFL-03) |
| running | `runTo(T)`, `nextTurn` | running | `post run-to` with the stop tick |
| ready, running, paused | `end` | finishing | push `run-stop` to `cmdBuf` |
| any active | `finished(d, st)` | finished | `ipc catalogue refresh` |
| any | `failed(code)` | failed | |
| any other pair | — | unchanged | `refused` diagnostic |

`setSpeed`, `setMode`, `setTurn` change the context of `running`, `ready` and `paused` and post the message; orders are allowed in ready, running, pausing, resuming and paused. The table is also exported as data (`transitions.table.ts`) for tests and the documentation (SIM-WFL-04).

### 4.7 Turn-based mode

Turn lengths 10 s, 30 s, 1, 2 or 5 minutes, held in `TURN_TICKS`. Boundaries are the multiples of `TURN_TICKS` from tick 0. "Next turn" sets `STOP_AT` to the next boundary and plays at the selected speed (default Max). At the boundary the worker pauses with reason 2 and publishes with `HOLD`; orders given then carry that tick. Switching to turn mode while running sets `STOP_AT` to the next boundary. "Run to" on the slider sets `STOP_AT` to the chosen tick in either mode. Neither mode nor stop is recorded in the log; `session.jsonl` keeps them.

### 4.8 Terrain import into the sim memory (`terrain/src/cache/peer-memory-source.ts`)

The sim worker builds a `TerrainService` over the sim memory with an inline pool on its own thread, whose `TileSource` chain is `PeerMemoryTileSource(terrainMemory)` → grid-store file → patch store → virtual → constant (M2 2.4), and calls M8's `prepareRunTerrain` before tick 0.

`PeerMemoryTileSource.load(page, slotOff)`: read the peer page-table word; if resident, pin it with M2's protocol (add to `pins`, re-read the word, undo and retry if it changed), copy the half-block or block into the sim slot with one `Uint8Array.set`, unpin, return `'loaded'`; if constant, return `'constant'`; else `'absent'`, and the file link reads it through the same ranged `app://` reads the terrain workers use. Derived pages (slope band, `cost.<m>`, `cc.<m>`) are copied only if the peer's `stamp` equals the stamp the sim side computes from the same input CRCs and table version; otherwise the sim builds them with its own kernel instance (`DerivedTileStore.ensure`, M5 parity).

Determinism: a tile's bytes are a pure function of the pack, patches and tables whichever link supplied them (M2 decode into place; M5 kernels parity-tested), so the source cannot change a digest. Test: the same run with the peer link disabled has the same run digest (10.3 G3). Cost [E]: 150 MiB for a 5 × 5 km window at 1 m (M8 5.3) copies in 20 to 40 ms; the cold path is recorded. The only bytes the sim worker writes into the terrain memory are those pin counts, held for about 0.1 ms per tile.

### 4.9 Why the app digest equals the CLI digest

Recorded bytes are a function of the manifest inputs and the input records (M8, SIM-LOG-01). The app differs from the CLI only in adapters: `RingCommandSource` against the script reader (both call `submit`), `PortRunSink` against the fs sink (neither writes records), `ViewSink` (reads committed state and the encoded arena only), pacing (calls `step()` with no argument), and the hasher (M0 known-answer suite). Hence a run's digest equals `sim:verify` of its folder, and equals `sim:run --commands` with the script `sim:commands-from-run` extracts (G1, G2). Speed, pauses, turns, view switches and selection touch no recorded byte (P5).

### 4.10 `MOVE-JOIN-V1` (built at M8)

Defined and built in M8 section 4.7 (`sim/src/movement/join.ts`), together with the formation-only follow-path; folded there at the reconcile pass (10 December 2026) so M8's goldens already include it. M9's "Move to" and "Change formation" orders issue `order/follow-path` with and without a path; the refusal codes `order.join-blocked` and `order.no-active-path` appear in the order acknowledgement.

---

## 5. Performance design

### 5.1 Budgets (entries in `budgets.json`, M0 format, `since: "M9"`)

| Id | Fixture and measure | Stat | Budget | Basis |
|---|---|---|---|---|
| `app.simulate.frame.1x`, `.10x` | F-1000-typical, 60 s, once in ground truth and once in a side view | p95 / p99 | 16.7 / 33 ms | Build plan gate |
| `app.simulate.frame.10x-dense` | F-1000-dense at 10x | p95, achieved factor | recorded | Build plan names typical scale; dense is reported |
| `app.simulate.input.60x` | F-1000-typical at 60x; scripted taps, right-clicks, long-presses, keys, map drags | p95 | 50 ms | Build plan gate |
| `app.simulate.order-ack.60x` | End of gesture to solid order symbol | p95 | 100 ms | Estimate 40 ms |
| `app.simulate.view-switch` | Click to first frame drawn in the new view | p95 | 100 ms | Estimate 30 ms |
| `app.simulate.run-start` | F-1000-typical, warm terrain memory, Start to `ready` | max | 3 s | M8 start 1.5 s plus import [E] |
| `sim.app.overhead` | Worker work per tick beyond M8's `step()` | p95 | 0.5 ms | Estimate 0.1 ms |
| `sim.app.speed.60x` | F-1000-typical at 60x | achieved | ≥ 59x | Clock slows only under real load |
| `app.simulate.messages` | 60x run | per second | < 10 | PERF-MEM-07 |
| `app.simulate.react-commits` | 60x run, inspector following | per second | ≤ 5; none driven by ticks | PERF-UI-01 |
| `sim.app.gc` | 1,000 steady ticks in the Electron sim worker | count | 0 | IMP-10 |
| `soak.m9.rss-slope` | Nightly 30-minute loop: open, run at 60x, switch views, order, end | slope | < 5 MB per hour | PERF-BLD-08 |
| `sim.app.ops.*` | F-platoon scripted session, 900 ticks | value | exact | PERF-MSR-03 |

### 5.2 Frame and tick scheduling on 4 cores

Rules that make the gate reachable:

1. No message per tick. The window polls `viewBuf` once per animation frame (PERF-MEM-05, -07); commands and events go through rings.
2. At most one display copy, projection and upload per frame, whatever the tick rate; at 60x or Max the window takes the newest pair (PERF-MEM-11).
3. Event drain is time-boxed in the frame (512 records or 0.5 ms).
4. React at human rate: the run store and the inspector notify at most 4 times a second while running; the clock, slider thumb and achieved factor are written by the frame bus through refs at 10 Hz (PERF-UI-01, -03; STD-REACT-06).
5. The sim worker sleeps in `Atomics.wait`, never spins, and yields after 4 ticks or 8 ms.
6. Threads: helpers `clamp(physicalCores − 3, 0, 2)`; terrain pool concurrency 1 during a run; the icon atlas is warmed at run start for every type in the run plus the track symbols, so the symbology worker is idle while it plays.
7. The map repaints only while symbols interpolate; when paused or ended (`HOLD`), nothing redraws (PERF-REN-12).
8. Main process: gzip and writes on the libuv pool; the database thread indexes only at start and finish.

**Window frame [E unless marked].** MapLibre draw 5 to 8 ms (M1 5.2); unit layer 0.3 ms; per new tick a 40 KB pair copy (0.02 ms), projection and aggregation 0.2 ms, one 32 KB upload; event drain at most 0.5 ms; readouts 0.05 ms; an inspector commit about 2 to 4 ms at most four times a second. Worst frame about 13 ms against 16.7 ms [A: 8 + 0.3 + 0.25 + 0.5 + 4].

**Sim worker.** F-1000-typical tick 3.2 ms (M8 5.2) plus overhead about 0.1 ms (projection 0.015 ms, mapping up to 0.05 ms, selection and ring words) = 3.3 to 3.7 ms. Share of one core [A]: 1x 0.4 %, 10x 3.7 %, 60x 22 %; Max about 270x. F-1000-dense: 130 ms on one thread, 50 to 55 ms with two helpers (M8); with the single helper of a 4-core machine about 70 to 75 ms [E], so 10x holds with about 25 % margin, and the window and GPU keep their own cores. If it misses, the clock slows and says so.

**Input latency at 60x [A on E].** An input waits at most one frame (16.7 ms), its handler runs under 1 ms (pointer handlers only record, PERF-UI-07), the menu's React commit takes about 4 ms, and paint follows on the next frame: at most about 38 ms, about 25 ms at p95. **Order acknowledgement:** the push notifies `WAKE`; the worker drains before its next tick (at most one 3.7 ms tick of delay), acknowledges in under 0.05 ms, and the window draws it within two frames: at most about 40 ms. **View switch:** handled at the next yield (at most 8 ms), clear 0.1 ms, next frame: about 30 ms.

### 5.3 Memory [A unless marked]

| Item | Holder | Size |
|---|---|---|
| Sim memory | Sim worker, helpers | 380 MiB + 64 KiB virtual (target class); resident about 200 MiB typical [E]: fixed regions in use about 30 MiB, pinned window 150 MiB (5 × 5 km at 1 m), pair tables up to 24 MiB |
| `viewBuf`, `cmdBuf` | Shared | 771,136 B and 262,208 B |
| `EventTail` | Window | 65,536 × 32 B = 2 MiB |
| Sim worker heap | Sim worker | about 20 MB (M8 5.3) |
| Helper isolates | Helpers | 1 to 2 × tens of MB [E] |

R2's 8 GB table reserves 0.5 GB for the batch process while it runs. An interactive run uses that line instead: M9 refuses to start a batch while a run is active and the reverse (handed to M13), so the 3.3 GB total holds. The terrain memory's pool keeps its own copy of the window, which is the deliberate cost of option B.

### 5.4 Counters and measurement

Worker counters (M8's `OPS` slots, plus M9's kept in the worker heap and shown in the overlay through the `diagnostics` reply, in the ground-truth view only): publishes, events mapped, events dropped, commands drained, commands refused, view switches, sink bytes, sink stalls. Window counters in the overlay (IMP-18): `display.retries`, `events.drained`, `messages.fromSim`, `react.commits`. Exact counter goldens run on the F-platoon scripted session in every pull request.

Measurement: the packaged app under Playwright on the reference machine. Frames from `requestAnimationFrame` deltas, p95 over 60 s (PERF-MSR-04). Input latency from Event Timing `event` entries (`pointerdown`, `click`, `keydown`: start to next paint) plus a mark at long-press recognition and a mark in the first frame after the menu commits (PERF-UI-07); long animation frames are observed where available [U]. React commits from the profiler build used by the end-to-end benchmark. Worker collections from `--trace-gc` passed through `js-flags` in the benchmark build [U]. Order acknowledgement from a mark at the ring push to a mark at the first frame drawing the solid symbol.

---

## 6. Design patterns used

| Pattern | Where | Why | Deliberately not used |
|---|---|---|---|
| **Flyweight** (STD-PAT-01; PERF-FLY-01, -04) | `symbol` index into a per-view symbol table (one entry per type, one per observed side for tracks); UI event descriptors resolved at draw time; M8 `sim.types` unchanged | One atlas entry per type; 32-byte events with no strings | Selection card and per-row flags are extrinsic; a per-track symbol would leak nothing but costs atlas slots for no gain |
| **Strategy** (STD-PAT-03) | `DisplayProjector`: `TruthProjector`, `SideProjector` | One seam per view; swapped between ticks | No per-row dispatch |
| **Ports and adapters** (STD-PAT-06, -15) | `CommandSource`, `RunSink`, `ViewSink`, `TerrainImport` | The same engine in the app, the CLI and tests (4.9) | No service locator |
| **Command** (STD-PAT-02) | Ring records → `CommandInput` | Logged, replayable, validated at the boundary | Transport and view are control messages, not commands: they change no recorded byte |
| **State** (STD-PAT-04) | Run lifecycle reducer; worker `STATE` word | Illegal events are refused; model-based tests | No XState (SIM-WFL-02) |
| **Single-writer rings** (PERF-MEM-04) | `cmdBuf` (window writes), event ring (worker writes) | Zero messages and allocation per tick; latency bounded | No multi-writer ring |
| **Triple buffer with sequence check** | Display slots (M7) | No tearing at 60x | |
| **Choke point** (SIM-PER-03) | `WindowChannel.post`, `ViewPublisher` | One place to filter and to test | No direct `postMessage` |
| **Chain of responsibility** | M2 `TileSource` chain with `PeerMemoryTileSource` first | Copy if resident, else read | |
| **Observer** (STD-PAT-05) | Run store subscriptions (throttled) | Panels stay decoupled | Per-tick data is polled, never pushed |
| **Memento** | Not added | M8 snapshots cover restore; look-back is M12 | |

---

## 7. Interfaces

### 7.1 Sim worker protocol (`sim/src/worker/protocol.ts`; extends M7 7.7 and M8 7.3; Zod for `init` and `run-start` only, STD-TS-17)

| Direction | Message | Reply or effect |
|---|---|---|
| window → worker | `init { terrainMemory, module, kernelSet, memoryClass, cmdBuf }` | `ready { view: SharedArrayBuffer, viewLayoutHash, engineVersion }`. The sim memory is created here and never returned |
| window → worker | `attach-helper { port: MessagePort }` (zero to two) | Worker posts `{ module, simMemory, index }` on the port; `helper-ready { index }` |
| window → worker | `run-start { requestId, spec: RunSpecV1, files: RawBundle, packId, sinkPort: MessagePort, policy: ViewPolicy, view: number }` | `run-ready { requestId, tick: 0, endTick, summary: RunStartSummary }` or `failed { requestId, code }` |
| window → worker | `play { speedQ8 }`, `pause`, `set-speed { speedQ8 }`, `set-mode { mode, turnTicks }`, `run-to { tick }`, `set-view { view }` | State words change; must-class events confirm |
| worker → window | `drain-hint { hintSeq }` | Window drains the event ring and notifies `WAKE` |
| window → worker | `order-preview { unitId, kind }` | `order-preview-result { delayMs, placeholder, expectedEffectiveTick }` |
| window → worker | `run-close`, `dispose` | Run finished or incomplete; `disposed` |

M7's rehearsal messages stay; rehearsal now also runs on the sim memory. Every request bumps `MSG_POSTED` and `WAKE` (M7).

### 7.2 Window side (`app/src/renderer/shared/worker-client/`)

```ts
// sim-client.ts
export interface SimClient {
  readonly view: ViewBufferView;                         // the only sim-made shared object the window holds
  startRun(spec: RunSpecV1, o: { scenario: ScenarioHandle; view: ViewId; policy: ViewPolicy; signal?: AbortSignal }): Promise<Result<RunStartSummary, RunStartError>>;
  play(speedQ8: number): void; pause(): void; setSpeed(speedQ8: number): void;
  setMode(mode: 'realtime' | 'turn', turnTicks: number): void; runTo(tick: number): void;
  setView(view: ViewId): void; select(displayId: number): void; closeRun(): Promise<void>;
  readonly orders: CommandRingWriter;
}
// command-ring.ts
export interface CommandRingWriter {
  /** Encodes and publishes one order; returns its sourceSeq, or 'full' (no partial write). THREAD: window only. */
  push(o: OrderDraft): number | 'full';
}
export type OrderDraft =
  | { kind: 'follow-path'; unitId: number; side: number; path: Int32Array | null; formationId: number; notBeforeMs: number }
  | { kind: 'halt' | 'resume'; unitId: number; side: number }
  | { kind: 'set-posture'; unitId: number; side: number; posture: 0 | 1 | 2 | 3 }
  | { kind: 'run-stop' };
// view-source.ts: replaces M7 live-display-source.ts; implements M3 UnitFrameSource through LiveUnitFrameSource
export interface ViewSource {
  /** Once per frame: pair copy, epoch check, bounded event drain. THREAD: window frame bus only. */
  pull(budget: { maxEvents: number; maxMs: number }): ViewPull;
  readonly tail: EventTail; readonly selection: SelectionCard;
}
export type ViewId = Brand<number, 'ViewId'>;            // 0 ground truth, 1 + side
export interface ViewPolicy { readonly allowed: readonly ViewId[]; readonly locked: boolean }   // M11 sets locked
// sim-host.ts: the port behind SimClient (section 2.4); WorkerSimHost here, UtilitySimHost in M11
export interface SimHost {
  /** The view the window reads: the worker's viewBuf SAB, or a window-owned copy fed by side frames. */
  readonly view: ViewBufferView;
  readonly orders: CommandRingWriter;
  /** Lifecycle and control messages of 7.1; the utility host forwards only those main allows for the port's side. */
  send(msg: WindowToSim): void;
  onMessage(handler: (msg: SimToWindow) => void): () => void;
  close(): Promise<void>;
}
export function createSimClient(host: SimHost): SimClient;
```

### 7.3 Sim side (`@miltiadis/sim/worker`; nothing here is exported from `@miltiadis/sim`'s index)

```ts
export interface SimMemory { readonly memory: WebAssembly.Memory; readonly pages: number; readonly cls: MemoryClass }
/** THREAD: sim worker or Node. Never call from app/src/renderer (lint: local/no-sim-memory-in-window). */
export function createSimMemory(cls: MemoryClass): SimMemory;
export function viewProjector(sim: SimulationInternals, view: ViewId): DisplayProjector;
export function clearView(v: ViewBufferView, nextEpoch: number): void;
export class ViewPublisher implements ViewSink {
  constructor(v: ViewBufferView, mapper: EventMapper, pace: () => PaceInfo);
  setView(p: DisplayProjector, epoch: number): void;
  emit(tick: number, store: EntityStore, arena: RecordArena): void;   // slot, events, selection
}
export class RingCommandSource implements CommandSource {
  constructor(ring: Int32Array, bounds: RunBounds, units: UnitIndex);
  drain(sim: Simulation, view: ViewId, acks: EventRingWriter): number;   // returns commands accepted
}
export interface WindowChannel {
  /** The only postMessage to the window. Throws InvariantError('window.unsafe-payload') on a Memory,
   *  a SAB other than viewBuf, or a view over one. */
  post(msg: WindowSafe<SimToWindow>, transfer?: Transferable[]): void;
}
export function effectiveTickOf(issuedTick: number, delayMs: number, notBeforeMs: number, tickMs: number): number;
// domain
export function decodeCommand(ring: Int32Array, at: number, bounds: RunBounds): Result<DecodedCommand, CommandRefusal>;
export function attachViewBuffer(sab: SharedArrayBuffer): Result<ViewBufferView, AttachError>;
// runId(manifestDigest, random64) is M8's (RUNID-V1, M8 3.1)
```

### 7.4 Run entity (`app/src/renderer/entities/run/`)

```ts
export function transition(st: RunState, ev: RunEvent): { state: RunState; effects: readonly RunEffect[] };
export const RUN_TRANSITIONS: readonly { from: RunState['s']; event: RunEvent['e']; to: RunState['s'] }[];
export const runStore: StoreApi<RunSession>;   // Zustand vanilla: state, spec, mode, view, speed, achieved; ≤ 4 notifications/s
```

### 7.5 IPC channels (`app/src/ipc-contract/run.ts`; Zod both sides, sender check, STD-SEC-06)

| Channel | Request | Response |
|---|---|---|
| `run:open-sink` | `{ scenario: ScenarioHandle, runId, manifestDigest, mode }` | `{ sinkId }`; the port arrives as `run:sink-port { sinkId }` through the preload and `window.postMessage` |
| `run:close` | `{ sinkId }` | none |
| `catalogue:runs` | `{ scenario: ScenarioHandle, cursor, limit ≤ 50 }` | `RunRowV1[]`, filtered by main's own view record (3.8) |
| `run:indexed` (event) | | `{ itemPk, status }` |

### 7.6 Commands

- `pnpm tools sim:commands-from-run <runDir> [--out file.jsonl]`: writes the command script (M8 v1) of a run's UI orders. Exit 0, or 2 if the run folder fails `sim:verify`'s object checks.
- `pnpm tools sim:run … --commands <file>` reads M8's command script (M8 3.2; 3.6 here).

---

## 8. User interface

### 8.1 Screen (approved mock-up "Simulation: real time", `mockups-generator/s_sim.py`; turn-based mode is the same screen)

| Region | Content | Slice |
|---|---|---|
| Run bar | Plan versus enemy plan; Real time / Turn-based; seed with lock; model version and placeholder count; fixed banner "Model output, not a prediction" | `pages/simulate/ui/RunBar`, `features/control-time` |
| Map | Unit layer from `LiveUnitFrameSource`; tracks with age labels ("suspected · 2:40 ago"); order ghosts and order paths; view selector "Ground truth · Blue picture · Red picture" top left; paused banner "Paused · give orders, they start when you resume (Space)" | `widgets/map-canvas`, `features/switch-view` |
| Order menu | Right-click or long-press on an own unit: Move to…, Follow route ›, Change formation ›, Change posture ›, Halt, Resume; footer "Takes effect after a command delay of about 45 s (placeholder)" from `order-preview` | `features/issue-order` |
| Right panel | Selected unit (order, movement state, posture, last seen for a track); event inspector with filters and "follow" | `widgets/event-inspector`, `pages/simulate/ui/SelectionCard` |
| Bottom bar | Play or pause, Next turn, speed (1, 2, 5, 10, 30, 60, Max), "60× requested · 41× achieved", clock, time slider in live-run mode | `widgets/time-slider`, `features/control-time` |
| Runs list | Earlier runs of this scenario from `catalogue:runs` | `pages/simulate/ui/RunsDrawer` |

"Move to…" asks for a destination tap, plans the path with `MobilityService.planLeg` from the unit's displayed guide position (fastest variant), shows it, and sends it on confirm. Units of another side are not offered orders in a side view; in ground truth any unit can be ordered for its own side.

### 8.2 State

Tier 1, run state: shared memory, never in React. Tier 2, readouts: frame bus through refs at 10 Hz. Tier 3, document state: `runStore` (lifecycle, mode, speed, view), `EventTail` filters, the order draft (PERF-UI-01). The inspector's `EventTail` is a typed-array ring in the window; the TanStack Virtual list decodes visible rows on demand (PERF-UI-05) and notifies React at most 4 times a second in follow mode.

### 8.3 Mouse, touch and keyboard

| Action | Mouse and keyboard | Touch |
|---|---|---|
| Play, pause | Button; Space | Tap (44 px) |
| Order menu | Right-click a unit, or the context-menu key on the focused unit | Long-press 500 ms (M1 recognizer) |
| Move to destination | Click the map; Escape cancels | Tap; a 44 px confirm button |
| Switch view | Selector buttons; Alt+1 to Alt+4 | Tap |
| Speed | Selector; `,` slower and `.` faster (`+` and `−` zoom the map; `docs/design/keys.md`) | Tap |
| Next turn, run to | Button; Enter in turn mode, when nothing is being drawn; drag the slider thumb forward | Tap; drag forward |
| Select | Click a symbol | Tap |
| Inspector | Arrow keys, Home and End, `Shift+J` toggles follow (`F` shows the whole map) | Swipe scroll; follow toggle |

Nothing is hover-only. A drag on the map never issues an order.

### 8.4 Languages and accessibility

Strings are ICU messages in `shared/i18n/locales/{en,el}/simulate.json`; the event inspector formats each `uiType` with its message key and integer fields (STD-I18N-05); Greek fits the 320-pixel panel (checked by the M3 fit test). The view selector is a radio group; the active view is announced through a live region ("Blue picture shown"); the paused banner is `role="status"`. Track ageing uses dimming plus a word ("stale", "lost"), not colour alone. The menu follows the ARIA menu pattern with arrow keys (STD-A11Y-03).

---

## 9. Standards and comments

### 9.1 Rules that bite at M9

| Rule | Enforcement |
|---|---|
| The window never holds the sim memory (shared 3.4) | Lint `local/no-sim-memory-in-window`: `app/src/renderer/**` may not import `createSimMemory`, `SimMemory` or the store offsets; runtime guard in `WindowChannel`; test E4 |
| One choke point (SIM-PER-03) | `postMessage` banned in `sim/src/worker/**` except `window-channel.ts` and `helper-host.ts`; `SideProjector` imports only `SideView` and `display/*` |
| Engines never format text (STD-I18N-05) | UI events carry integers; the window formats |
| High-rate data bypasses React (STD-REACT-06) | React Profiler gate (5.1) |
| Typed IPC and minimal preload (STD-SEC-06, -07) | The sink port forwarder is the only addition to the preload |
| Tags | `THREAD:` on every shared region and ring end; `INVARIANT:` on ring bounds and epochs; `DETERMINISM:` where a value must not reach the log (speed, view, wall time); `PERF:` naming its budget id; `UNITS:` on ticks, ms, mm |

### 9.2 Files added

- **README.md**: `sim/src/app` (the app host: what may differ from the CLI and why it cannot change a digest), `sim/src/display` (projectors and the view rule), `domain/src/ring`, `app/src/main/run`, and each new slice (`entities/run`, `features/issue-order`, `features/control-time`, `features/switch-view`, `widgets/event-inspector`, `pages/simulate`).
- **AGENTS.md** updates: `packages/sim/AGENTS.md` ("done" includes the leak suite E3, E4, P1, P2 and G1; ask the owner before adding anything to a window-bound message or a ring record); `packages/app/AGENTS.md` (never pass the sim memory or a view over it to the window; run the leak suite after touching `shared/worker-client`).
- **Docs**: `docs/formats/view-buffer.md`, `command-ring.md`, `ui-events.md`; `docs/assumptions/sim.md` (+ `VIEW-AFFIL-V1`; `MOVE-JOIN-V1` and the command script page come from M8); `docs/demos/m9.md`.
- **Decision records**: sim memory separate from the terrain memory (section 2.3); per-view buffer cleared on every switch; command ring for orders and messages for transport; events by ring with two drop classes (the run id rule, command script and `MOVE-JOIN-V1` are recorded at M8).

### 9.3 Example of a well-commented hot path (`packages/sim/src/worker/window-channel.ts`)

```ts
/**
 * The only door from the sim worker to the window (SIM-PER-03, one choke point).
 *
 * Contract: a message posted here may carry plain data, transferred ArrayBuffers and the view buffer;
 * nothing else that is shared. Posting a `WebAssembly.Memory`, any other SharedArrayBuffer, or a
 * typed array whose buffer is one of them throws, because structured clone would share that memory
 * with the window and hand it ground truth (ADR "Sim memory separate from the terrain memory").
 *
 * THREAD: sim worker only. The window holds viewBuf; the sim memory never leaves this worker.
 */
export function createWindowChannel(viewBuf: SharedArrayBuffer, post: (m: unknown, t: Transferable[]) => void): WindowChannel {
  return {
    post(msg, transfer = []) {
      // PERF: walks the payload once; window messages are control-plane only (under 10 per second at 60x,
      //   budget `app.simulate.messages`), so the walk costs microseconds and never runs per tick.
      assertWindowSafe(msg, viewBuf, 0);
      post(msg, transfer);
    },
  };
}

/**
 * Throws InvariantError('window.unsafe-payload') if `v` holds shared memory other than `allowed`.
 * INVARIANT: depth ≤ 8; protocol messages are flat records (section 7.1), so deeper nesting is a bug.
 */
export function assertWindowSafe(v: unknown, allowed: SharedArrayBuffer, depth: number): void {
  if (v === null || typeof v !== 'object') return;
  if (depth > 8) throw new InvariantError('window.unsafe-payload', { reason: 'depth' });
  if (v instanceof WebAssembly.Memory) throw new InvariantError('window.unsafe-payload', { reason: 'memory' });
  if (v instanceof SharedArrayBuffer) {
    if (v !== allowed) throw new InvariantError('window.unsafe-payload', { reason: 'sab' });
    return;
  }
  if (ArrayBuffer.isView(v)) {
    // A view over a SAB shares the whole SAB, not just the viewed range.
    if (v.buffer instanceof SharedArrayBuffer && v.buffer !== allowed)
      throw new InvariantError('window.unsafe-payload', { reason: 'view' });
    return;
  }
  // DETERMINISM: not on any recorded path; Object.values order does not matter for a yes/no check.
  for (const x of Array.isArray(v) ? v : Object.values(v)) assertWindowSafe(x, allowed, depth + 1);
}
```

The guard is also unit-tested with a deliberately leaky message for each reason (10.1 U6).

---

## 10. Test plan

**Test allowance** (`test-strategy.md` section 7): up to 50 new tests across all layers, of which up to 3 end-to-end journeys. `test-strategy.md` is binding and overrides this heading where they differ (shared decision 8): one guard tag per test; kernel tests on the Wasm set only, with one parity test per kernel over the property generators; 100 runs per property on pull requests and 10,000 nightly; the full digest matrix on pull requests that touch engine paths and on `main`, two runtimes on other pull requests; journeys by mouse on every pull request, by touch on a pull request only when they use a gesture, and every journey by touch on `main` and the milestone pull request. The end-to-end flows in this heading are written as at most 3 journeys; more needs reserve released by the owner, or redundant tests removed first.

Fixtures: F-platoon, F-company, F-1000-typical, F-1000-dense (M3, M8), and **F-canary**: F-platoon plus four opposing entities that side 0 never detects (outside every sensor range, held by `order/halt`), with stable ids `0x7E57_0001` to `0x7E57_0004` and positions chosen as distinctive 32-bit millimetre values inside the pack.

### 10.1 Unit tests with expected values

| Id | Case | Expected |
|---|---|---|
| U1 | Pause at tick 37 (1,000 ms ticks), push Halt for a squad with placeholder delay 45,000 ms | Ack `issuedTick` 37, `expectedEffectiveTick` 82; after resume the log has `cmd/issued` at tick 37 and `cmd/effective` at 82 |
| U2 | `effectiveTickOf(10, 2500, 0, 1000)`; `(10, 0, 0, 1000)`; `(10, 0, 30000, 1000)` | 13; 11; 30 |
| U3 | Command codec: 0, 1 and 4,096 vertices; record at the wrap point | Round trip equal; pad record written; 4,097 vertices refused `cmd.too-long` |
| U4 | Speed controller with a fake clock, tick cost 30 ms, 60x requested | Achieved 33x ± 1 [A: 1,000 / 30], so `SPEED_ACH_Q8` ≈ 8,533; compute flag set; tick count equals sim time / tick length, none skipped |
| U5 | `MOVE-JOIN-V1` (M8's) through the app order path: g = (0, 0), v0 = (3,000, 4,000) mm; g within one cell of v0 | Prepend, join 5,000 mm; replace v0 |
| U6 | `assertWindowSafe` on a Memory, a foreign SAB, an `Int32Array` over the sim memory, the view buffer | Three throws naming the reason; the view buffer passes |
| U7 | Run id of an app run (M8 `RUNID-V1`, random form) | 32 hex; first 16 equal the manifest digest's |
| U8 | Event mapper: `run/start` with 50 entities in side view 0 owning 34 | Side record f0 = 34; truth record f0 = 50 |

### 10.2 Property and model-based tests (fast-check; fixed seed in pull requests, fresh nightly)

- **P1 No side-view message carries an undetected entity id.** Generated scenarios (at most 50 entities, 200 ticks) and random control sequences (views, speeds, turns, selections, orders). A recording `ViewSink` and a tapped `WindowChannel` capture every byte bound for the window. In view s, every id field holds an own stable id or a value of at least `0x8000_0000`; no row lies within 1 mm of an undetected entity's true position (the generator keeps entities 2 m apart); no event's fields name a non-own stable id.
- **P2 Blind change on the window channel** (SIM-PER-04). Two runs that differ only in entities side s never detects (`fc.pre` on equal detection streams for s): every byte of every side-s publish, event record, selection card and window message is identical.
- **P3 View switch.** After the acknowledgement of a switch to epoch e, every slot, ring record and selection word readable by the window is zero or carries epoch e.
- **P4 Catalogue leak (DB-23).** In a side view, `catalogue:runs` answers carry no `n_entities`, no record counts and no entity id; the handler ignores any view field in the request.
- **P5 Digest independence.** Random speeds, pauses, turn lengths, run-to targets and view switches give the CLI digest.
- **P6 Flood.** A 16,384-slot ring with no drain: tail records drop with an exact count, every must record arrives, the digest is unchanged.
- **P7 Lifecycle.** Shortest paths to every state and transition, and `fc.commands` sequences with a fake worker that delays and reorders acknowledgements: the state never shows `paused` at a tick the worker did not report (SIM-WFL-03, -04).

### 10.3 Golden and parity

- **G1** Scripted app session on F-platoon (seed `00000000000000a1`, 900 ticks, turn stops at 120 and 300; Halt at 120; Move to a fixed grid point at 300; then Max with a view switch every 50 ticks): run digest equals the committed golden produced by `sim:run --commands fixtures/commands/m9-app-session.jsonl`. The test first checks that the app planned the same path as the fixture.
- **G2** A free 60x session: the run folder passes `sim:verify`, and `sim:run` with the script from `sim:commands-from-run` gives the same digest.
- **G3** Terrain import with the peer link disabled gives the same digest.
- The M8 digest matrix runs with M8's goldens (which include `MOVE-JOIN-V1` since M8), both kernel sets.

### 10.4 End-to-end (packaged app; mouse project and touch project)

- **E1** Start, pause, order by long-press (touch) or right-click (mouse), resume, switch views; the order is in the log at the paused tick (build-plan test).
- **E2** Turn mode: Next turn stops at the boundary; Run to stops at the dragged tick.
- **E3 Canary scan.** F-canary in the Blue picture: every byte of every shared object the window holds, every recorded window message, every IPC answer, the DOM text and the accessibility tree contain none of the canary ids or positions. Positive control: the same scan in ground truth finds them.
- **E4 Memory inventory.** Through CDP `Runtime.queryObjects` on `SharedArrayBuffer.prototype` and `WebAssembly.Memory.prototype` in the window and in every worker the window created except the sim worker and its helpers: exactly the terrain memory, `viewBuf` and `cmdBuf`; no object whose page count is 1 modulo 16; the terrain memory's old sim reservation is all zero. Fallback if CDP sessions are unavailable in Electron [U]: an e2e-build ledger in `createWorkerClient` that records every shared object received.
- **E5** The finished run appears in the runs list with status `complete`; a closed window mid-run gives `incomplete`.
- **E6** Hide the window for 10 s at 10x: the tick advances by 100 ± 2 (PERF-MEM-11).

### 10.5 Benchmarks and milestone rule

Every budget in 5.1 on the reference machine; `ci-ratio` entries with the 15 % rule. F-company loads, renders and simulates 900 ticks in the app with the CLI digest.

---

## 11. Security and offline

| Addition | Risk | Check |
|---|---|---|
| Sink `MessagePort` from main through the preload to the sim worker | Forged objects or names | Zod per message in main; SHA-256 recomputed; names are hex; the run folder comes from the scenario handle in main, never from a path (STD-SEC-07, -09) |
| Two SABs and a second Wasm memory | Truth reachable by the window | Section 2.3; guard U6; E3, E4 |
| Command ring | Malformed records | Bounds-checked decoder, size caps, refusals by code |
| New IPC channels | Spoofed view | Main's own view record (DB-23); sender check |

No new dependency, network use or file type outside the run folder. The offline zero-request test and the licence report run unchanged.

---

## 12. Work breakdown

| Task | Content | Depends on |
|---|---|---|
| T00 | Check 1.4 against merged code; record differences | — |
| T01 | Sim memory factory, classes, kernel and helper attach; rehearsal moved onto it; zero assertion on the old reservation | T00 |
| T02 | `PeerMemoryTileSource`, run terrain import, G3 | T01 |
| T03 | `SimHost` port and `WorkerSimHost` (7.2); view buffer descriptor, reader, `clearView`, epochs; `WindowChannel` and lint rules | T00 |
| T04 | Projectors, `ViewPublisher`, selection card; P1, P3 | T01, T03 |
| T05 | Event ring, UI event table, mapper, drain hint; P6 | T03 |
| T06 | Command ring, codec, `RingCommandSource`, acks; U1 to U3 | T03 |
| T07 | Pacing loop and speed controller; P5 | T04 to T06 |
| T08 | "Move to" and "Change formation" orders over M8's `MOVE-JOIN-V1` and formation-only follow-path (no golden regeneration) | T00 |
| T09 | Main: run session, fs sink, sink port, catalogue handlers; P4 | T00 |
| T10 | `sim:commands-from-run` over M8's command script and run id rule; G1, G2 | T06, T08, T09 |
| **Checkpoint** | Leak suite P1 to P4 and the digest goldens green before interface work | T01 to T10 |
| T11 | Run lifecycle reducer and store; P7 | T07 |
| T12 | `features/control-time`, `switch-view`, `issue-order` | T11 |
| T13 | `widgets/event-inspector`, time-slider live mode, track styling | T05, T11 |
| T14 | Simulate page, runs drawer, English and Greek | T12, T13 |
| T15 | End-to-end E1 to E6 in both projects; leak harness | T14 |
| T16 | Benchmarks, counters, soak job | T14 |
| T17 | Documents, decision records, demo | all |

One owner review stop at the end (size L; PA-10 does not apply).

---

## 13. Risks, open questions and fallbacks

### 13.1 Risks

| Id | Risk | Likelihood, impact | Fallback |
|---|---|---|---|
| R1 | About 200 MiB more resident during a run strains the small class | Medium, medium | Small class pool 128 MiB; `VIS-LEVEL-V1` picks a coarser level and says so |
| R2 | Dense 10x on 4 cores with one helper misses | Medium, low | The clock slows and reports it (allowed); the M8 R1 levers |
| R3 | Main-thread stalls from inspector commits | Low, medium | Throttle to 2 Hz; smaller overscan |
| R4 | CDP inventory unavailable in Electron Playwright [U] | Medium, low | Ledger fallback (E4) plus the canary scan |
| R5 | Sink credits delayed while the worker waits | Low, low | Yield at least every 50 ms; 16 MiB cap |
| R6 | Golden churn from `MOVE-JOIN-V1` | Retired: built at M8, so M8's goldens include it (reconcile pass, 10 December 2026) | None needed |
| R7 | Planners expect to scrub back during a run | Medium, low | Clear text on the slider; M12 |
| R8 | The window's scenario store still holds every side's plan | Certain at M9 | Screen discipline as the accuracy file allows; handed to M11 for red-cell mode |
| R9 | Timing side channel (tick cost, achieved factor) in side views | Certain, low | Accepted on one machine (R3); listed in the assumptions panel |

### 13.2 Not verified

`Runtime.queryObjects` in Electron 45 worker targets; the copy rate of 150 MiB between two shared memories; Event Timing coverage of long-press; `--trace-gc` through `js-flags` in a packaged worker; whether `backgroundThrottling` affects `Atomics.wait` pacing.

### 13.3 Open questions for the owner

1. Accept the separate sim memory and its memory cost (section 2.3)?
2. Should the order menu show the fire and drill items disabled until M10 and M11, or hide them (this plan hides them)?
3. Speed list 1, 2, 5, 10, 30, 60 and Max: keep Max?
4. Default run length: last plan leg plus 30 minutes, tick 1 s?
5. Should the inspector show detection misses on request, or never (this plan: never; they stay in the log)?
6. Before M11, should a setting lock the window to one side's picture?
7. Accept the `SimHost` port (2.4, 7.2) as the interface M11's utility-process host implements (added by the reconcile pass, 10 December 2026)?

---

## 14. Exit checklist

- [ ] `pnpm check` green on Windows and Linux, with the new lint rules and their failing fixtures.
- [ ] Leak suite green: P1 to P4, U6, E3 and E4, in both input projects.
- [ ] G1, G2, G3 and the M8 digest matrix green on both kernel sets.
- [ ] U1 to U8, P5 to P7, E1, E2, E5, E6 green.
- [ ] Gates of 5.1 met on the reference machine (frames at 1x and 10x, input latency at 60x), counters exact, no regression above 15 %; F-company simulates.
- [ ] Offline test, licence report, documents, decision records and `docs/demos/m9.md` merged.

**Demo script.** Open the fictional platoon scenario, Simulate, seed `…a1`. Play at 10x in ground truth; switch to Blue picture: enemy units vanish, tracks appear when detected and age to "stale". Pause; long-press 2nd Squad, choose Halt; note the footer's delay. Resume; the inspector shows the order acknowledged at the paused tick and taking effect later. Set 60x and read the achieved factor. End the run; open the runs list; run `pnpm tools sim:commands-from-run` and `sim:run --commands` on the folder and show the same digest.

