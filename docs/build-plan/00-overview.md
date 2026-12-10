# Build plan overview and design review

This is the engineering build plan for the offline map-based planning, simulation and after-action review tool. It was written on 9 December 2026 against the approved design proposal. The design is kept. Where a goal needs a change, it is offered as a numbered amendment for the owner to accept or decline.

| File | Content |
|---|---|
| `01-milestones.md` | A plan for each of M0 to M14 |
| `02-simulation-accuracy.md` | What the engine can be trusted for, and how that is tested and shown |
| `03-performance.md` | Budgets, worked arithmetic, architecture, gates |
| `04-sources.md` | Every page used |

## 1. Verdict

The design is sound and buildable in the approved order. Its gaps are about scale and proof. Performance is gated last. Three hard cases have no arithmetic behind them. Some correctness rules are stated but not yet testable.

## 2. What is sound

- **Headless engines behind worker ports (DR-1, DR-5).** The same code runs in the app, in Node and in tests. This is what makes "identical in the app and in Node" checkable.
- **One event log (DR-4, DR-9).** Replay, branching, per-side views, undo and tactic recording are all views of it.
- **Determinism as a tested rule (DR-3).** The evidence supports it. Of 37 `Math` functions, 22 may differ between engines. The command-line Node 24 carries V8 13.6, while Electron 45 carries the newer V8 of Chromium 156.
- **Parameters in tables, versioned models, an assumption hash (DR-11).**
- **Packs built outside the app, and offline enforced by a test (DR-6, DR-16).**
- **Electron (DR-8).** MapLibre GL JS 6 requires WebGL2.
- **Milestone order.** Planners get value before the simulation exists.

## 3. Gaps and risks found

The gaps that need an owner decision appear as amendments in section 4, each with its evidence. Four more are handled inside the approved design:

| Gap | Why it matters | Where handled |
|---|---|---|
| DR-3 names five functions; compressed log bytes are not stable | Hashes could differ for the wrong reason | A full ban list from M0; digest over uncompressed bytes |
| The batch screen mixes chance with parameter doubt and shows no intervals | The spread is over-read | M13 statistics |
| Tooling has moved since the proposal | TypeScript 7.0 has no API for type-aware lint. The mil-sym-ts Node build needs native `canvas`. Playwright's Electron support is experimental, with no touch option | M0 |
| Conventions list degrees as an internal unit; Greece spans UTM zones 34 and 35 | Mixed angle units; a pack split across zones | Binary angles inside engines; one forced zone per pack |

## 4. Proposed amendments

Each is optional. The plan works with all declined, except where the last column names a goal at risk. Probe figures are estimates from a 4-core cloud VM, not measurements on target hardware.

| Id | Change | Why and evidence | Cost | If declined |
|---|---|---|---|---|
| PA-1 | Benchmark harness, budgets and a gate from M0. M14 becomes certification on the owner's hardware | The fixture joins at M3 and the performance pass is in M14, so the top priority is proven last. A miss found then means reworking M2, M3 and M8 | Small at M0; one gate per milestone | Plan works. Late rework risk stays on the top priority |
| PA-2 | Load the app from an isolated `app://` origin and use `SharedArrayBuffer` (adds to DR-8) | Shared memory needs isolation, and `file://` cannot have it. Probe: copying 256 MB took 416 ms, transferring 2.7 ms | M0 spike; all assets same-origin | Terrain memory multiplies by worker count. 20 km at 1 m and 60 frames per second are at risk |
| PA-3 | Tiled, quantised grid store with a pyramid (refines DR-6) | 20 km at 1 m is 400 million cells per layer: 6.8 GB as plain arrays against 1.6 GB | A custom format and builder step in M2; elevation in 1 cm steps | Full-area 1 m is at risk on a 16 GB machine. 5 m is unaffected |
| PA-4 | A binary track file beside the text log; digest over uncompressed bytes (refines DR-4, DR-10) | The log's content for positions is undefined. As events they cost 900 MB per run. Left out, replay must re-simulate, and old runs break when a model changes | One more versioned format at M8, with a dump tool for reading it | Scrub budget and reading old runs after a model change are at risk |
| PA-5 | Time-step policy (refines DR-2): declared rates, sampling inside a tick, two-phase update, a step-size study | DR-2 has no rule for step-size effects or update order. At 15 m/s an entity crosses 15 cells of 1 m per tick | A design constraint on every model; a study at M8 and M10 | Results may depend on tick length and entity numbering. The accuracy goal is at risk |
| PA-6 | The visibility recheck schedule becomes a named, versioned assumption | 1,000 entities give 250,000 opposing pairs per tick. Probe: 0.7 to 2.2 s on one thread | One more visible assumption; a measured loss of fidelity at long range | In dense scenarios, 1,000 entities run at about real time and no faster. Batches at that scale become impractical |
| PA-7 | If the GeoJSON path fails the M3 gate, draw unit symbols in an instanced custom layer (refines DR-7) | The symbol path is unmeasured at 1,000 moving units. MapLibre's guide calls symbol collision costly | One custom layer with its own hit testing and labels. mil-sym-ts still draws the icons | The GeoJSON path must pass alone, or the frame rate goal is at risk |
| PA-8 | Memory arenas ready for WebAssembly, and exact triggers for adopting it (refines DR-14) | A 32-bit WebAssembly memory holds 4 GB; copying into it per call is slow | Allocation discipline from M2 | A later kernel move needs a refactor |
| PA-9 | A "marginal" class on sight lines and viewsheds; changes two approved screen legends | Sight lines are shown as certain. Probe: 0.10 m of noise flipped 173 of 60,000 results | Small; the kernel already has the clearance | Results look more certain than the data allows |
| PA-10 | Two review stops inside M6 and inside M8; a thin installer build from M0 | M6 and M8 are very large, and M14 mixes features with hardening | Two more reviews | Plan unchanged; larger reviews |

## 5. Cross-cutting tracks

| Track | Rule | Starts | Checked by |
|---|---|---|---|
| Performance | A budget per metric; a gate per milestone | M0 | `tools/bench`, reference machine |
| Determinism | Ban list, integer state, counter-based random streams | M0 lint; first digest at M7 | Digest matrix: Node 24, Node 26, Electron, both systems |
| Verification | Analytic, conservation, metamorphic and golden tests | M1 | `02-simulation-accuracy.md`, section 9 |
| Languages | Strings externalised at M0; Greek at M3; engines never call locale functions | M0 | Missing-key check; pseudo-locale at M14 |
| Touch | Every end-to-end test runs by mouse and by touch; 44-pixel targets; nothing hover-only | M0 | Two Playwright projects |
| Offline and supply chain | Vendored dependencies, licence report, zero-request test, fuses | M0 | Every pull request |
| Documentation | A decision record per DR and amendment; a demo script per milestone; a data card per pack | M0 | Review checklist |

## 6. Dependency order and critical path

Work is one milestone at a time, so the approved order is the schedule. The dependencies below show what each milestone truly needs.

| Milestone | Needs |
|---|---|
| M1, M3 | M0 |
| M2 | M1 (pack) |
| M4 | M3 |
| M5 | M2, M3 |
| M6 | M2, M4, M5 |
| M7 | M4, M5, and movement legs from M6 |
| M8 | M2, M3, M4, M5, and the clock and store from M7 |
| M9, M10 | M8, then M9 |
| M11 | M10, and battle drill templates from M6 |
| M12 | M9; key-event flags need M10 |
| M13 | M10 and M11 (an unattended batch needs a scripted enemy) |
| M14 | M12 (clip export), M13 (statistics) |

The critical path for the two top goals is M0, M2, M3, M7, M8, M13. Each retires one risk: platform, terrain kernels, symbol drawing, shared buffers, tick cost, batch throughput. M4, M6, M11, M12 and M14 carry little performance risk.

## 7. Open questions for the owner

1. **Target machine: cores, RAM, GPU, operating system versions?** Default: 8 cores, 16 GB, a discrete GPU. The M0 hardware probe restates every budget.
2. **Batch size and acceptable wall time?** Default: 500 runs of a platoon scenario in 5 minutes, with a stop rule on interval width.
3. **Must batches run at 1,000 individual entities, or is that scale interactive only?** Default: interactive only at 1,000. Batches run at platoon to company size, with aggregates above (DR-13).
4. **Is a full 20 x 20 km area at 1 m a real case?** Or are 1 m patches inside coarser data the norm? Default: both work, and tuning targets patches up to 5 x 5 km.
5. **What speed-up is needed in real-time mode?** Default: 60 times in typical scenarios, 10 times in dense ones.
6. **When can the GreekArmy project be read?** Default: the standards in the proposal, with electron-vite and electron-builder, reconciled when access arrives.
7. **In what form will real values, model forms and validation data arrive?** And who may mark a value validated? Default: one CSV per table, one module and test-vector file per model, and a named source for every status change.
8. **What surface and vegetation data will packs carry?** Default: a surface model blocks sight lines, and land cover gives concealment classes. The pack records its acquisition date.
