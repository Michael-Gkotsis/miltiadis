# Milestone plans, M0 to M14

Each milestone below is planned against the approved order and uses the same thirteen headings. Proposed amendments (PA-1 to PA-10, see `00-overview.md`) are named where they apply. Work tagged with an amendment id is dropped or replaced if the owner declines it. Where a milestone depends on one, its Risks line says what happens then.

## Rules for every milestone

- One branch `milestone/mN`, one pull request, `pnpm check` green on Windows and Linux, a demo script in `docs/demos/`, then a stop for the owner's review.
- Packages are `domain`, `terrain`, `sim`, `symbology`, `app`, `tools`. "app:features/measure" means the `measure` slice on the features layer of the app.
- End-to-end tests drive the packaged app with Playwright and run twice: once by mouse and keyboard, once by touch (tap, long-press, drag, pinch).
- Every screen ships in English and Greek from M3. Strings are externalised from M0.
- Benchmark gate (PA-1): no budget in `03-performance.md` is exceeded on the reference machine, and nothing regresses by more than 15 % against the last baseline.
- The offline test and the licence report run in every pull request.
- From M3, the aggregate-company fixture must load, render and, from M8, simulate in every milestone that touches units.

## Versions verified on 9 December 2026

Checked against the npm registry and each project's documentation. Pin these at M0.

| Area | Choice and version | Note |
|---|---|---|
| Shell | Electron 45.7.0 (Chromium 156, Node 24) | Standalone Node 24.24 and 26.15 are both LTS and carry older V8 |
| Build | electron-vite 6.0.0, Vite 8.4.2, electron-builder 26.18.0, @electron/fuses 2.1.3 | Provisional until the GreekArmy project is readable; Electron Forge 8.0.1 is the alternative |
| Language | TypeScript 7.0.2 to compile; 6.0.2 for lint | TypeScript 7.0 ships no programmatic API, which typescript-eslint 8.75.0 needs |
| Lint | ESLint 10.16.0, Steiger 0.10.0 with @feature-sliced/steiger-plugin 0.8.2 | Steiger is still beta |
| UI | React 19.3.1, i18next 27.2.11, react-i18next 18.0.3 | |
| Map | MapLibre GL JS 6.21.0, pmtiles 4.5.0 | v6 is ESM-only, needs WebGL2 and `setWorkerUrl()` |
| Symbols | @armyc2.c5isr.renderer/mil-sym-ts-web 2.11.1, Apache-2.0 | The Node build depends on native `canvas`; keep it out of `sim` and `tools` |
| Tests | Vitest 5.1.2, fast-check 4.11.0, Playwright 1.65.2, tinybench 6.2.5 | Playwright's Electron support is experimental and has no touch option |
| Data | Zod 4.6.7, geotiff 3.0.5, proj4 2.23.0, pnpm 12.28.0 | proj4 only in `app` and `tools` |

---

## M0 Foundations

- **Goal.** Every rule in the design is a failing check, and the riskiest platform assumptions are proven.
- **Scope.** In: monorepo, lint rules, empty map window, offline test, licence report, benchmark harness, platform spikes. Out: any feature.
- **Work packages.**
  1. Workspace, TypeScript project references, six packages (all).
  2. ESLint flat config, package-boundary rule, ban list for `Math`, `Date` and `Intl` in `domain`, `terrain`, `sim`; Steiger (`app`).
  3. Electron main and preload: `app://` scheme with isolation headers, content security policy, request blocking, fuses (`app`: app layer).
  4. Empty map page (`app:pages/plan`, `app:widgets/map-canvas`, `app:shared/map-adapter`).
  5. Offline test, licence report, and a thin installer build (`tools`) (PA-10).
  6. Benchmark harness and hardware probe (`tools/bench`).
  7. Spikes as tests: shared memory in renderer and worker; ranged reads through `app://`; worker threads in a utility process; largest buffer; touch injection.
- **Technical choices.** The versions table above. Touch is injected through the Chrome DevTools Protocol if Playwright offers nothing better.
- **Data and schema.** Benchmark result and hardware profile JSON only.
- **Tests.** Unit: each lint rule has a fixture that must fail. Property: none. Golden: one fixed byte string hashes the same on Node 24, Node 26 and Electron. End-to-end: the window opens with a map canvas and zero non-local requests; a touch drag pans the map.
- **Performance gate.** Records the baseline: cold start, empty-map frame time, buffer ceiling, ranged read speed. Budgets are then confirmed or restated for the owner's machine (PA-1).
- **Verification.** `self.crossOriginIsolated` is true in the window and in a worker (PA-2).
- **Screens.** None; the shell of the Map workspace.
- **Demo and acceptance.** Run `pnpm check`. Disconnect the network and start the app. Run the hardware probe on the target machine and read its report.
- **Risks.** Isolation under a custom scheme is unverified; fallback is a Chromium feature switch. The GreekArmy standards may differ; the build tool is easy to swap now.
- **Exit.** All checks green on both systems; spike report filed; hardware numbers recorded.
- **Size.** M. Little product code, many guard rails and spikes.

## M1 Offline map

- **Goal.** Open a terrain pack with no network, then navigate and measure on it.
- **Scope.** In: pack builder, basemap, hillshade, contours, buildings, tilt and rotate, MGRS grid and readout, distance, bearing, area, range rings, layer toggles. Out: analysis grids, profile, line of sight.
- **Work packages.**
  1. Terrain pack manifest (`domain`).
  2. Builder command line over GDAL: basemap, display elevation and contour PMTiles; one forced UTM zone (`tools`).
  3. PMTiles source reading through `app://` (`app:shared/map-adapter`).
  4. Map style, layers and toggles (`app:widgets/map-canvas`, `app:features/toggle-layers`).
  5. MGRS, UTM and unit helpers (`domain`, `app:shared/lib`).
  6. Measure tools and range rings (`app:features/measure`).
  7. Touch gestures and long-press menu (`app:shared/ui`).
  8. Synthetic 1,000-point render benchmark on both symbol paths (`tools/bench`).
- **Technical choices.** MapLibre 6.21.0; pmtiles 4.5.0 with a custom source. Labels use a bundled font through MapLibre's local-font mode, so Greek needs no glyph server.
- **Data and schema.** Pack manifest v1: id, content hash, UTM zone, extent, layers, resolution, vertical datum, sources, licence.
- **Tests.** Unit: MGRS against a published reference set; distances against geodesic values. Property: coordinate round trips, including the 24 degrees east zone edge that crosses Greece. Golden: rebuilding from the same inputs gives the same content hash; equality across the two systems is reported, not required. End-to-end: open a pack offline, toggle each layer, measure by drag and by taps.
- **Performance gate.** Pan and zoom p95 16.7 ms with all base layers; pack open to first full frame in 2 s. The 1,000-point numbers are recorded, not gated.
- **Verification.** Bearings are labelled grid, true or magnetic. MGRS is truncated, never rounded.
- **Screens.** Map workspace, except profile and sight-line tools; the pack-open step of Import terrain data.
- **Demo and acceptance.** Build the public sample pack, disconnect, open it, read MGRS at a known point, measure a known baseline.
- **Risks.** Ranged reads through a custom scheme; contour tiling pipeline; coarse hillshade at high zoom.
- **Exit.** Reference sets pass; offline test passes with a real pack.
- **Size.** L. A builder plus the first real map features in two input modes.

## M2 Terrain analysis

- **Goal.** Correct, fast terrain kernels on a tiled grid store.
- **Scope.** In: analysis grid store, elevation profile, point line of sight with heights, viewshed with dead ground, slope layer, GeoTIFF patch import, first WebAssembly evaluation. Out: mobility, routes, exposure from several observers.
- **Work packages.**
  1. Grid store: 512-cell tiles, quantised layers, pyramid; builder step (`tools`, `terrain`) (PA-3).
  2. Tile cache on shared arenas (`terrain`) (PA-8).
  3. Deterministic math with test vectors (`domain`).
  4. Sampler and profile (`terrain`).
  5. Sight-line kernel returning visible, clearance and first block (`terrain`).
  6. Viewshed: R2 by sectors for interaction, R3 as reference (`terrain`).
  7. Slope (`terrain`).
  8. Terrain worker pool and client (`app:shared/worker-client`).
  9. Tools and overlays (`app:features/line-of-sight`, `app:features/viewshed`, `app:features/elevation-profile`).
  10. GeoTIFF patch import, UTM only (`app:features/import-terrain`).
- **Technical choices.** Curvature and refraction on by default, coefficient 6/7 as in GDAL. Bilinear elevation sampling. geotiff 3.0.5.
- **Data and schema.** Grid store v1. Manifest v2 adds vertical error and acquisition date per layer. A patch overrides the base inside its footprint.
- **Tests.** Unit: flat plane, cone, ridge and wall with known answers; curvature drop to 1 mm. Property: raising the observer never shrinks the visible set; rotating the terrain rotates the result; tile size does not change output. Golden: viewshed hash equal on every runtime. End-to-end: place an observer by click and by tap; drag the target and watch the profile.
- **Performance gate.** Point sight line 0.1 ms; viewshed 100 ms at 800 m and 400 ms at 2 km; profile drag inside one frame. WebAssembly is prototyped only if a tuned kernel misses by 20 %.
- **Verification.** R2 against R3 agreement rate reported. Marginal class shown (PA-9). No-data cells are flagged, not guessed.
- **Screens.** Terrain analysis and routes (viewshed, slope, dead ground); Map workspace (profile, sight line); Import terrain data.
- **Demo and acceptance.** Check a sight line across a known ridge. Read the viewshed timing report. Import a patch and see results change inside it.
- **Risks.** Seams between a 1 m patch and the 30 m base; R2 artefacts at long range. If PA-3 is declined, flat float arrays serve up to about 5 m cells over 20 km, and full-area 1 m is at risk.
- **Exit.** Analytic cases pass; budgets met or the WebAssembly decision recorded.
- **Size.** XL. A storage format, four kernels, a worker pool and an evaluation.

## M3 Scenario and forces

- **Goal.** Build, save and reopen a force, with every model number in a visible table.
- **Scope.** In: scenario bundle and migrations, undo and redo, order of battle editor, templates, capability tables, symbols with aggregation by zoom, drag to place, Greek. Out: graphics, tasks.
- **Work packages.**
  1. Scenario, unit, entity, template and capability schemas; migrations (`domain`).
  2. Folder and zip storage through the preload bridge (`app:shared/api`).
  3. Command store with undo and redo (`app:entities/scenario`).
  4. Icon rendering and atlas in a worker (`symbology`).
  5. Order of battle panel and editor (`app:widgets/order-of-battle-panel`, `app:entities/unit`, `app:entities/entity`).
  6. Capability tables with CSV import and export (`app:features/edit-capability-table`).
  7. Unit layer: aggregation by echelon and zoom, hit testing, drag (`app:widgets/map-canvas`).
  8. Translations and export banner setting (`app:shared/i18n`, `app:shared/config`).
  9. 1,000-entity and aggregate-company fixtures; symbol path decision.
- **Technical choices.** mil-sym-ts-web in a worker. Zod for schemas. Ids come from a counter in the scenario, never from a clock or random source.
- **Data and schema.** Scenario v1. Capability rows: parameter, value, unit, source, status, range, note, history. The assumption hash is defined here.
- **Tests.** Unit: schema round trip; migration from a v0 fixture. Property: any command sequence followed by its undos restores the same bytes; a row with a wrong unit is rejected. Golden: saved files are byte-stable, so they diff cleanly. End-to-end: build a platoon from a template, re-parent by drag and by long-press drag, save, reopen, switch to Greek.
- **Performance gate.** 1,000 moving symbols at p95 16.7 ms. If the GeoJSON path fails, adopt the instanced layer (PA-7).
- **Verification.** "Validated" needs a source. The placeholder count on screen equals the count in the files.
- **Screens.** Order of battle editor; Capability data tables; declutter control on the Map workspace.
- **Demo and acceptance.** Build the fictional platoon, save, reopen, and diff the files.
- **Risks.** The symbol library is about 10 MB unpacked and must stay off the main thread. Greek doctrinal terms need the owner's glossary. If PA-7 is declined, the GeoJSON path stays and must pass this gate on its own.
- **Exit.** Gate met; migration test passes.
- **Size.** L. Schemas, storage, an editor, symbols and a second language arrive together.

## M4 Tactical graphics and courses of action

- **Goal.** Draw a plan: control measures, phases, timed tasks and alternatives.
- **Scope.** In: draw and edit graphics, phases, tasks, synchronisation matrix, decision points, branches, several courses of action, GeoJSON, KML and GPX exchange. Out: enemy templates, batch figures on the comparison cards.
- **Work packages.**
  1. Graphic, task, phase, course of action and decision point schemas (`domain`).
  2. Multipoint rendering to GeoJSON in a worker, cached by code, geometry and zoom band (`symbology`).
  3. Drawing and vertex editing with 44-pixel touch handles (`app:features/draw-graphic`).
  4. Synchronisation matrix, virtualised (`app:widgets/synchronisation-matrix`).
  5. Courses of action side by side (`app:entities/course-of-action`, `app:features/compare-courses-of-action`).
  6. Import and export adapters (`app:shared/api`).
- **Technical choices.** Decision point triggers are structured data, not scripts. KML and GPX libraries are chosen and version-checked here.
- **Data and schema.** Scenario v2 adds graphics, tasks, phases and courses of action, with a migration.
- **Tests.** Unit: a render test per graphic type; export then import returns equal data. Property: random edit sequences never produce invalid geometry. Golden: a scripted planning session replays to identical files. End-to-end: draw a phase line and an objective, drag a vertex, fill a three-phase matrix.
- **Performance gate.** Vertex drag redraw p95 16.7 ms with 200 graphics; 200 multipoint graphics re-rendered in 300 ms off the main thread.
- **Verification.** Graphics are stored in WGS 84 and analysed in UTM; the round trip stays within 1 cm.
- **Screens.** Plan: graphics, phases, sync matrix; Courses of action side by side (friendly cards).
- **Demo and acceptance.** Export the plan and open it in QGIS.
- **Risks.** Gaps in mil-sym-ts coverage of 2525E multipoint graphics; a coverage table is the first task.
- **Exit.** Every listed graphic type renders and round-trips.
- **Size.** L. Many graphic types, each with drawing, editing and exchange.

## M5 Mobility and routes

- **Goal.** Show where movement is possible and exposed, and plan routes with honest time ranges.
- **Scope.** In: cover, concealment and mobility layers per movement type; obstacle overlay, avenues of approach, key terrain; routes with time; a least-exposure variant; exposure from several observers. Out: simulated movement.
- **Work packages.**
  1. Movement tables and cost lookup by land cover, slope band and ground state (`domain`, `terrain`).
  2. Public reference functions for slope and speed, selectable and cited (`terrain`).
  3. Two-pass A* with 16 neighbours and direction-aware slope (`terrain`).
  4. Exposure count from N observers, one viewshed per worker (`terrain`).
  5. Route tool and obstacle overlay (`app:features/plan-route`, `app:features/draw-graphic`).
- **Technical choices.** Cost tiles are derived and cached, never stored in the pack.
- **Data and schema.** Scenario v3: routes with per-leg time range and exposure seconds.
- **Tests.** Unit: uniform-cost and constant-slope routes against closed forms within 2.75 %. Property: no route crosses an impassable cell; adding an obstacle never lowers cost; two-pass cost stays near full search on small grids. Golden: route hash equal on every runtime. End-to-end: plan a route, drag a waypoint, read the new time.
- **Performance gate.** 2 km route in 200 ms; 20 km in 2 s; three-observer exposure at 800 m in 300 ms.
- **Verification.** The least-exposure route scores lower exposure than the fastest on the test ridge. Times show a range and the function used.
- **Screens.** Terrain analysis and routes, completed.
- **Demo and acceptance.** Compare fastest and least-exposed routes on the sample area.
- **Risks.** Two-pass search can miss a narrow gap; the corridor widens on failure.
- **Exit.** Gates met; reference checks pass.
- **Size.** L. One search algorithm and three layers, on kernels that already exist.

## M6 Platoon planning workflow and products

- **Goal.** Take a fictional mission from receipt to a printed order package.
- **Scope.** In: guided troop leading steps with the one-third, two-thirds time plan; mission analysis linked to the map; task organisation; movement legs; fire control elements. Products: range cards, sector sketches, fire plan, casualty evacuation and communications plans, order export, printable overlay. Also battle drill templates. Out: animation, simulation.
- **Work packages.**
  1. Workflow, movement leg, position and battle drill schemas; doctrine pack format (`domain`).
  2. Workflow state machine (`app:entities/workflow`).
  3. Troop leading, task organisation and fire control screens (`app:pages/plan`, `app:widgets/tlp-steps`, `app:widgets/task-organisation`, `app:widgets/fire-control`).
  4. Time plan and light data (`domain`).
  5. Range card and sector sketch generator over the M2 kernel (`terrain`, `app:features/generate-product`).
  6. Print pipeline with banner (`app:shared/print`).
  7. Order template in English and Greek.
- **Technical choices.** PDF through Electron's own print-to-PDF. Sketches are SVG.
- **Data and schema.** Scenario v4. Each product stores a hash of its inputs, so stale products are flagged.
- **Tests.** Unit: time plan cases across midnight; sketch dead space equals the M2 viewshed cell for cell. Property: the state machine never reaches an undefined state. Golden: order text in both languages; the banner appears on every PDF page. End-to-end: complete the steps and print the package.
- **Performance gate.** Nine range cards in 500 ms; full package in 5 s.
- **Verification.** Products name their data: cell size, heights, placeholder status.
- **Screens.** Troop leading procedures; Task organisation and movement; Fire control; Generated products.
- **Demo and acceptance.** Produce and print the package for the fictional mission.
- **Risks.** Breadth: ten products. Each is a fixed template; none is free-form.
- **Exit.** Package prints on both systems.
- **Size.** XL. The widest interface surface and ten generated products (see PA-10).

## M7 Rehearsal mode

- **Goal.** Animate the plan on the terrain, with no adjudication.
- **Scope.** In: animation by the synchronisation matrix, formations, movement techniques, time slider. Out: detection, fire.
- **Work packages.**
  1. Tick clock, entity arrays and plan playback (`sim`).
  2. Formation offsets as doctrine data (`domain`).
  3. Shared position buffer and interpolated drawing (`app:shared/worker-client`, `app:widgets/map-canvas`).
  4. Rehearse page and first time slider (`app:pages/rehearse`, `app:widgets/time-slider`).
- **Technical choices.** Playback uses the real sim clock and store, so M8 starts on proven parts.
- **Data and schema.** Formation templates. No run is saved.
- **Tests.** Unit: arrival times match the matrix within one tick. Property: no entity enters an impassable cell. Golden: the first position-stream digest across runtimes. End-to-end: run, pause and scrub by drag in both modes.
- **Performance gate.** 1,000 entities animating at p95 16.7 ms; scrub in 100 ms.
- **Verification.** A leg planned faster than its route estimate raises a conflict; it is never silently sped up.
- **Screens.** Rehearsal: digital sand table.
- **Demo and acceptance.** Watch the fictional plan and check timings against the matrix.
- **Risks.** Low. It retires the shared-buffer risk before M8.
- **Exit.** Gate met.
- **Size.** M. A thin screen over parts that M8 needs anyway.

## M8 Headless simulation core

- **Goal.** A deterministic engine, run from the command line, whose log is the single record.
- **Scope.** In: kernel, random streams, movement, detection geometry and module slot, perceived picture, command delays, log, track, snapshots, runner, second WebAssembly evaluation. Out: engagements, interface.
- **Work packages.**
  1. Run manifest, log, track and snapshot formats (`domain`) (PA-4).
  2. Kernel: two-phase tick, command queue, scheduled effects (`sim`) (PA-5).
  3. Counter-based random streams (`sim`).
  4. Model interface, registry, parameter binding (`sim`).
  5. Movement over the cost surface (`sim`).
  6. Visibility service: culling, reuse, schedule (`sim`, `terrain`) (PA-6).
  7. Detection module slot with a placeholder table (`sim`).
  8. Per-side perception and track ageing (`sim`).
  9. Command delay queue (`sim`).
  10. Run digest and command-line runner (`tools`).
- **Technical choices.** Positions as integer millimetres. Movement advances along the leg.
- **Data and schema.** `run.json` adds engine version, tick length and visibility schedule. The digest covers uncompressed bytes.
- **Tests.** Unit: each model against hand-computed values. Property: snapshot and restore at random ticks; entity renumbering; blind-change perception test. Golden: digest equal on Node 24, Node 26, Electron worker and utility process, Windows and Linux. End-to-end: none; the runner is exercised from the command line.
- **Performance gate.** Tick at 1,000 entities: 5 ms typical, 100 ms dense. Platoon run of 9,000 ticks in 3.6 s.
- **Verification.** Step-size study at 1, 0.5 and 0.25 s.
- **Screens.** None.
- **Demo and acceptance.** Run one seed twice and compare digests; run it in the app shell and compare again.
- **Risks.** Dense visibility cost is the highest performance risk in the plan. If PA-4, PA-5 or PA-6 is declined, the risk moves to replay speed, step-size independence, or the dense tick budget, in that order.
- **Exit.** Digest matrix green; gates met or the shortfall stated.
- **Size.** XL. Kernel, four models, perception, three file formats and the digest matrix (see PA-10).

## M9 Simulation in the app

- **Goal.** Run, pause, order and view the simulation on the map.
- **Scope.** In: real time with speed control, orders while paused, turn-based mode, time slider, ground-truth and per-side views. Out: engagements, umpire.
- **Work packages.**
  1. Worker protocol: commands in, events out per frame (`app:shared/worker-client`).
  2. Run lifecycle state machine (`app:entities/run`).
  3. Simulate page, event inspector (`app:pages/simulate`, `app:widgets/event-inspector`).
  4. Order menu by right-click and long-press (`app:features/issue-order`).
  5. Side filter inside the worker (`sim`).
  6. Speed controller that reports the factor achieved (`app:features/control-time`).
- **Technical choices.** The clock slows under load. It never skips a tick or changes tick length.
- **Data and schema.** Runs are stored beside the scenario.
- **Tests.** Unit: an order given while paused is logged at that tick. Property: no side-view message carries an undetected entity id. Golden: a run driven through the app equals the command-line digest. End-to-end: start, pause, order by long-press, resume, switch views.
- **Performance gate.** 60 frames per second at 1x and 10x with 1,000 entities; input latency 50 ms at 60x.
- **Verification.** Switching views never shows unseen units.
- **Screens.** Simulation: real time, with its turn-based mode.
- **Demo and acceptance.** Give an order while paused and find it in the log.
- **Risks.** Main-thread stalls from event floods; events are batched per frame.
- **Exit.** Gates met.
- **Size.** L. Mostly interface work over a finished engine.

## M10 Engagements and adjudication

- **Goal.** Deliver the adjudication machinery and the module slots; the model content is the owner's.
- **Scope.** In: adjudication interface; manual and stochastic resolvers; a module slot for each effect in the approved list, with placeholder modules; scheduled effects; umpire screen. Every ruling and draw is logged. Out: model forms and real values.
- **Work packages.**
  1. Request, ruling and outcome schemas; module contract kit (`domain`, `sim`).
  2. Placeholder modules, each flagged as fictional (`sim`).
  3. Stochastic and manual resolvers (`sim`).
  4. Stock and state bookkeeping (`sim`).
  5. Umpire panel listing the inputs a module declares (`app:widgets/umpire-panel`, `app:features/rule-on-request`).
  6. Runner for owner-supplied test vectors (`tools`).
- **Technical choices.** One interface, as DR-12 states.
- **Data and schema.** Overrides record author and reason.
- **Tests.** Unit: contract kit per module. Property: a manual ruling equal to the stochastic one gives identical later state; stocks never go negative. Golden: extended digests. End-to-end: accept and override a ruling; find both in the log.
- **Performance gate.** Tick with modules at 1,000 entities: 8 ms typical.
- **Verification.** Second step-size study. The assumptions panel lists module id, version and status.
- **Screens.** Simulation: manual umpire, turn based.
- **Demo and acceptance.** Every ruling and draw appears in the log.
- **Risks.** Pressure to treat placeholder output as meaningful; banners and wording are fixed.
- **Exit.** Contract kit green for every module.
- **Size.** L. Software side only; the model content is excluded.

## M11 Enemy

- **Goal.** An opposing side that is either scripted or run by a second planner.
- **Scope.** In: doctrine templates, most likely and most dangerous courses of action, reactive rules, red cell handover. Out: networking.
- **Work packages.**
  1. Rule schema over perceived picture and own state (`domain`).
  2. Rule engine at a fixed point in the tick (`sim`).
  3. Fictional template library (`domain`).
  4. Enemy planning screen and rule editor (`app:pages/plan`, `app:features/edit-enemy-rules`).
  5. Red cell handover with a blank screen between sides (`app:features/hand-over-side`).
- **Technical choices.** Rules are data. Equal priorities resolve by stable id.
- **Data and schema.** Scenario v5: opposing force mode, templates, rules.
- **Tests.** Unit: each condition and action. Property: blind-change test on rule decisions. Golden: scripted reaction reproducible by seed. End-to-end: build an enemy plan from a template; after handover the previous side's picture is absent from the screen.
- **Performance gate.** 200 rules over 100 units in 0.5 ms per tick.
- **Verification.** A scripted enemy reacts to contact with the drill its template names.
- **Screens.** Enemy courses of action; enemy cards on Courses of action.
- **Demo and acceptance.** Run the same seed twice and see the same reaction.
- **Risks.** Rule interactions; the inspector shows which rule fired and why.
- **Exit.** Reproducibility test green.
- **Size.** L. A rule engine, a template library and the handover flow.

## M12 Replay and after-action review

- **Goal.** Review any run instantly and branch from any moment.
- **Scope.** In: scrubber, filters, bookmarks, annotations, plan against outcome, key-event flags, report and clip export, branching. Out: batch statistics.
- **Work packages.**
  1. Replay reader over track and log index (`sim`).
  2. Key-event queries (`sim`).
  3. Review page, scrubber, bookmarks (`app:pages/review`, `app:features/scrub-timeline`).
  4. Plan overlay (`app:widgets/map-canvas`).
  5. Branching from a snapshot (`sim`).
  6. Report and clip export with banner (`app:features/export-review`).
- **Technical choices.** Scrubbing reads the track; only branching re-simulates. The clip codec is checked for offline availability here.
- **Data and schema.** `notes.json`; a log index file.
- **Tests.** Unit: replay state equals sim state at every tick. Property: random scrub order gives the same frames as a linear pass. Golden: a branch shares the parent's log byte for byte to the branch tick. End-to-end: scrub, bookmark, switch to one side's view, export.
- **Performance gate.** Scrub to any tick in 50 ms; open a run in 1 s.
- **Verification.** Per-side replay passes the view-leak test.
- **Screens.** Replay and after-action review.
- **Demo and acceptance.** Branch a run and compare the shared part.
- **Risks.** A branch needs the parent's model versions; the screen says so when they differ.
- **Exit.** Gates met.
- **Size.** L. Reader, branching and two export paths.

## M13 Batch runs and analytics

- **Goal.** Run many seeds and show the spread with its uncertainty.
- **Scope.** In: batches in the app and from the command line, run statistics, heatmaps, distributions, comparison matrix, sensitivity. Out: any claim of prediction.
- **Work packages.**
  1. Batch specification: pairing, runs, seeds, parameter design, stop rule (`domain`).
  2. Runner shared by the command line and a utility process (`tools`, `sim`).
  3. Statistics: intervals, bootstrap, convergence, paired differences (`sim`).
  4. Sensitivity designs (`sim`).
  5. Analyse pages and charts (`app:pages/analyse`, `app:widgets/batch-setup`, `app:features/compare-courses-of-action`).
- **Technical choices.** Summaries only are kept; any run is regenerated from its seed.
- **Data and schema.** Batch manifest and summary files.
- **Tests.** Unit: statistics against textbook cases. Property: results identical for 1, 2 and N workers. Golden: batch digest equal in the app and in Node. End-to-end: run 20 seeds, open the median run, view sensitivity.
- **Performance gate.** Platoon fixture: 500 runs in 5 min on 6 workers; scaling at least 0.8 per added worker.
- **Verification.** Every chart shows run count, interval and assumption hash.
- **Screens.** Monte Carlo batch; Run statistics; Compare courses of action; sensitivity panel on Capability data tables; result matrix on Courses of action.
- **Demo and acceptance.** Run the same batch in the app and in Node and compare digests.
- **Risks.** Batch time at 1,000 entities; owner's target unknown.
- **Exit.** Identity test green.
- **Size.** L. The runner is small; the statistics and five screens are not.

## M14 Tactics library, packaging and hardening

- **Goal.** Reuse tactics across terrain and ship installers.
- **Scope.** In: record, version, tag, search and re-apply tactics; video capture; installers; translation workflow; final performance certification. Out: networking.
- **Work packages.**
  1. Tactic schema with anchors (`domain`).
  2. Recorder and apply-to-map with re-validation (`app:features/record-tactic`).
  3. Library page and search (`app:pages/tactics-library`).
  4. Live and rendered video (`app:features/capture-video`).
  5. Installers for Windows and Linux (`tools`).
  6. Translation checks and pseudo-locale (`app:shared/i18n`).
  7. Certification run and 8-hour soak (`tools/bench`).
- **Technical choices.** Rendered video reuses the M12 clip export.
- **Data and schema.** Tactic v1, linked to runs.
- **Tests.** Unit: anchor transform. Property: recording then applying on the same anchors reproduces the commands. Golden: none new. End-to-end: install on a clean offline machine; apply a tactic recorded on another area.
- **Performance gate.** Every budget re-measured on the owner's hardware.
- **Verification.** No missing translation keys.
- **Screens.** Tactics library and battle drills.
- **Demo and acceptance.** Install offline, apply a tactic, read the certification report.
- **Risks.** With PA-1 accepted, no performance surprise is left for this stage.
- **Exit.** Installers pass on both systems.
- **Size.** L. Three unrelated strands: library, packaging, certification.