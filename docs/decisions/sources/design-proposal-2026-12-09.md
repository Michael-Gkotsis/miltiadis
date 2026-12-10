<!-- Exported 10 December 2026 from the published design proposal (https://claude.ai/artifact/DAf6WKPgcdC8MzXZ2cvwbT, revision 22) so that M0 task T06 can write ADR-0001 to ADR-0016 from it. The owner approved its recommendations on 9 December 2026; later decisions in docs/plans/00-shared-decisions.md win where they differ (for example DR-14 is replaced by Rust kernels from day one, and one-way TypeScript workers by R4). Two embedded diagrams are not reproduced. -->

# Tactical planning tool: design proposal

2026-12-09 · Michael Gkotsis

## Summary

The proposal is a TypeScript monorepo with a headless, deterministic simulation core and a terrain analysis core that share one domain model, fronted by a MapLibre map application packaged for offline desktop use. Everything the user does or the simulation produces is an event in a log, so replay, branching, fog of war and statistics are views over the same data rather than separate features.

What needs your approval: the answers to the questions below, the architecture decisions (especially the desktop shell, the analysis coordinate system and the deterministic math rule), the scenario file format, and the milestone order. No code is written until you approve.

The proposal holds to your two rules throughout. A simulated outcome is always labelled as a model run under a named, hashed set of assumptions, never as a forecast. Every number the models use lives in an editable table with a source and a validated or placeholder flag, and only fictional placeholders ship.

## Questions that change the design

Each question lists the default I will use if you have no preference, so you can answer only the ones where the default is wrong.

1. **Doctrine baseline.** Which doctrine family should the troop leading procedures, order format, graphics names and battle drills follow: US Army (ATP 3-21.8), NATO (AJP and APP series), or a national one? Default: a neutral, NATO-flavoured vocabulary held in editable doctrine packs, with US ATP terms as the first pack because your wording matches it.

2. **Symbol standard.** APP-6(D), APP-6(E) or MIL-STD-2525E? This decides the symbol library (see DR-6). Decided: MIL-STD-2525E, with symbol codes stored as SIDCs so a later switch to APP-6 is a data migration.

3. **Grid and datum.** MGRS on WGS 84 only, or also a national grid? Default: MGRS for display and entry, UTM metres internally.

4. **Deployment and operating system.** Offline desktop app on which OS (Windows, Linux, both)? Are installs restricted on the target machines, which would favour a plain browser pointed at a local server? Default: desktop app built with Electron for Windows and Linux.

5. **Device and input.** Laptop with mouse and keyboard, or tablet with touch, or both? Touch changes direct manipulation (no right-click, larger targets). Decided: laptop and tablet equally. Every action works by mouse and by touch (long-press for the order menu, no reliance on hover), and end-to-end tests run both input modes.

6. **Scale and hardware.** What N entities, at what frame rate, on what hardware (integrated or discrete GPU, RAM)? How many Monte Carlo runs do you expect per batch, in what wall time? Decided: 1,000 entities at interactive frame rates on a machine with a discrete GPU. A performance benchmark fixture with 1,000 entities joins the test suite at M3, and the WebAssembly option in DR-14 is evaluated at M2 and M8 rather than deferred.

7. **Terrain data you will bring.** Typical training area size, and the format and resolution of the elevation you will import? Do you have a bare-earth model (DTM) and a surface model (DSM, with trees and buildings) separately? Default: up to 20 x 20 km areas, GeoTIFF at 1 to 5 m, DTM and DSM handled as separate layers.

8. **Smallest simulated actor.** Should the simulation track each soldier, or the fire team and crew-served weapon as the smallest actor? Per-soldier costs roughly 4 times the entities and matters for casualty handling and range cards. Default: per-soldier and per-vehicle entities at platoon level, aggregate units at company and above.

9. **Opposing force control****.** During course of action analysis, does a red cell (a second planner controlling the opposing force) work on the same machine, with each side's picture hidden in turn, or on a second machine exchanging order files? Decided: a selectable opposing force mode per scenario, either a red cell on the same machine with each side's picture hidden in turn, or a scripted enemy following its doctrinal template and reactive rules. The order-file format stays as the seam for networking.

10. **Languages and markings.** Which UI languages (any right-to-left)? Must exports and prints carry configurable classification or handling banners even for fictional training data? Decided: English and Greek from M3, every string externalised, and a configurable banner on every export and print.

## Architecture

The system is six packages with a one-way dependency rule: the domain model at the bottom, two headless engines (terrain analysis and simulation) above it, and the map application on top. The engines never import the UI or the map library, so the same code runs in a browser worker, in Node for batch runs, and in tests.

_[Embedded diagram: see the published proposal]_

Arrows point from a package to what it depends on. The sim package is highlighted because determinism is the hardest rule to keep; terrain and sim reach the app only through worker message ports.

- **domain**: types, schemas, migrations, units of measure, capability tables. No dependencies beyond a schema library.

- **terrain**: raster grids in UTM metres, line of sight, viewshed, slope, mobility cost surfaces, route search. Typed arrays only.

- **sim**: deterministic fixed-step engine, models, perception, adjudication interface, event log, statistics. Depends on domain and terrain.

- **symbology**: wraps the symbol and tactical graphics renderer and turns domain objects into GeoJSON and images for the map.

- **app**: the MapLibre map, panels, editors, replay, workflow, organised by Feature-Sliced Design (see Coding standards). Talks to sim and terrain through worker message ports only.

- **tools**: the terrain pack builder and the batch runner, both command-line, both offline.

### Decision records

| # | Decision | Why | Rejected alternative |
|---|---|---|---|
| DR-1 | TypeScript monorepo (pnpm workspaces), package boundaries enforced by a lint rule | Keeps rendering out of the sim and lets each package be tested alone | One app package: the sim would slowly pick up DOM and map dependencies |
| DR-2 | Fixed time step simulation (default 1 s tick) with a per-tick queue for scheduled effects such as indirect fire arrival | Replay, scrubbing, turn-based mode and batch all align on whole ticks; simple to test | Pure discrete-event scheduler: faster for sparse action, but harder to scrub and to mix with real-time play |
| DR-3 | Determinism rules: integer tick clock, seeded counter-based random streams per entity and per model, no `Date`, no `Math.random`, and our own implementations of `sin`, `cos`, `atan2`, `exp`, `log` | The ECMAScript spec lets engines approximate transcendental `Math` functions, so results can differ between Node and browser versions; basic arithmetic is exact IEEE 754 | Trusting `Math.*`: identical seeds could diverge after an Electron or Node upgrade. Golden-log tests run in both Node and Chromium to catch drift |
| DR-4 | Event sourcing: the log holds commands (inputs) and events (outputs); state snapshots every N ticks | Replay, fog-of-war views, after-action review, branching and statistics are all queries over one log | Recording full state each frame: large and still cannot branch cleanly |
| DR-5 | Terrain analysis on grids in the scenario's UTM zone, in metres; the map displays Web Mercator | Distances, slopes and line of sight need a metric, equal-scale grid independent of map zoom | Analysis on map tiles or in GPU shaders: zoom-dependent resolution, and not runnable headless or deterministically |
| DR-6 | Terrain packs built offline by a command-line builder (GDAL) into: vector basemap PMTiles, display elevation PMTiles, and analysis grids (bare earth, surface, land cover, obstacles) in UTM | Heavy reprojection and tiling stay out of the app; the app only reads packs, so it stays small and offline | GDAL inside the app: large native dependency. In-app import still supports a GeoTIFF already in UTM for quick high-resolution patches |
| DR-7 | mil-sym-ts for unit symbols and multipoint tactical graphics, emitting GeoJSON that MapLibre draws | It covers MIL-STD-2525D and E and APP-6(D), with partial APP-6(E), and renders multipoint graphics to GeoJSON | milsymbol (your default): MIT and good for single-point icons, but it lists no APP-6(E) and does no multipoint graphics. Kept as a fallback for icons only. mil-sym-ts licence to be confirmed before vendoring |
| DR-8 | Electron as the desktop shell, with every non-local request blocked at the session level and a strict content security policy | Same Chromium WebGL2 on every OS; MapLibre v6 requires WebGL2. Target the current supported line (Electron 45 with Chromium 156 and Node 24 as of December 2026) and upgrade within the three supported majors; no Windows 7 constraint | Tauri 2: much smaller installers, but on Linux its WebKitGTK view can fall back to slow WebGL silently. A plain local web server stays as the development mode and as a fallback for machines that forbid installs |
| DR-9 | React with Feature-Sliced Design inside the app package, and a document store where every edit is a command object | Commands give undo and redo, feed the tactics recorder (capability 10), and become the order log in simulation | Ad hoc state mutation: undo and recording would each need their own tracking |
| DR-10 | Scenario as a folder or zip bundle of JSON, GeoJSON and CSV, with a schema version and forward migrations | Diffable, readable, opens in GIS tools, survives tool changes | A single SQLite file: better for very large run logs, and may be adopted for run logs only if they outgrow compressed NDJSON |
| DR-11 | Every model is a named, versioned module reading parameters from tables; every run records model versions and a hash of its assumption set | Makes assumptions visible and editable, and makes two runs comparable only when their assumptions match | Constants in code: invisible to the user and impossible to audit |
| DR-12 | One adjudication interface with three resolvers: manual umpire, stochastic, and batch (stochastic over many seeds) | The engine stays identical across modes; the umpire mode pauses on each request | Separate engines per mode: three times the testing and drift between them |
| DR-13 | Unit hierarchy where any unit is simulated either as entities (soldiers, vehicles) or as an aggregate | Platoon runs at entity level; company and battalion run aggregate below a chosen level, without a rewrite | Entity-only model: does not scale to battalion runs in batch |
| DR-14 | Workers in TypeScript with typed arrays first; move a hot kernel (viewshed, route search) to WebAssembly only if profiling shows the need | Avoids a second toolchain until it pays off | WebAssembly from day one: more build complexity before any measurement |
| DR-15 | No three.js. The tilted view uses MapLibre terrain, hillshade and building extrusion | Meets the relief-viewing need with one engine | A separate 3D engine. Revisit only for an eye-level observer view if MapLibre's maximum pitch proves too low for briefings |
| DR-16 | Offline and supply-chain enforcement: dependencies vendored, licence report generated on every build, an end-to-end test that fails on any network request | Turns the no-network rule into a test, not a promise | Manual review of dependencies |

### Your defaults that are outdated or that I would change

- **MapLibre GL JS is now on major version 6** (6.6.0 as of August 2026). Version 6 is ESM-only, requires WebGL2 and throws without it, and needs `setWorkerUrl()` when bundled ([migration guide](https://maplibre.org/maplibre-gl-js/docs/guides/v5-to-v6-migration-guide/), [August 2026 newsletter](https://maplibre.org/news/2026-09-02-maplibre-newsletter-august-2026/)). The default still stands; we pin v6.

- **milsymbol** lists APP-6 B and D and 2525 C and D, but not APP-6(E), and has no multipoint graphics ([npm](https://npmjs.com/package/milsymbol)). The answer to the tactical graphics question is **mil-sym-ts** ([README](https://unpkg.com/@armyc2.c5isr.renderer/mil-sym-ts@2.9.1/README.md)), which also replaces milsymbol for icons.

- **Desktop packaging**: if "offline desktop app" was leaning to Tauri, the WebGL risk on Linux is documented by Tauri itself ([Linux graphics issues](https://v2.tauri.app/develop/debug/linux-graphics/)). Electron is the safer choice for a map-heavy app.

- **PMTiles** stays: one file per layer, read with range requests from local disk, and the `pmtiles extract` command cuts a training area from a planet build ([CLI docs](https://docs.protomaps.com/pmtiles/cli)).

- **Global 30 m elevation**: Copernicus GLO-30 is a surface model that includes trees and buildings, so it overstates masking for a dismounted observer. Line of sight therefore takes two layers, bare earth for the ground and a surface or obstruction layer for what blocks the view, and the data-sources document records which is which.

- **Contours**: generated in the terrain pack builder as vector tiles rather than at runtime, so they match the analysis grid exactly. The runtime plugin maplibre-contour remains an option for user-imported elevation.

## Domain model

The model separates three things that are easy to blur: the **scenario** (what the planner authors), the **run** (what the simulation produced from one scenario, seed and set of assumptions), and the **perceived picture** (what one side believed at a given tick). Scenarios are edited; runs are immutable and only ever branched.

_[Embedded diagram: see the published proposal]_

The event log is the single source for everything on the right: replay and review read it with or without fog of war, and a branch is a new run that copies the parent's log up to a chosen tick.

### Entities

| Entity | Holds | Key relationships |
|---|---|---|
| Scenario | Name, version, schema version, area, start time, notes | Owns sides, conditions, catalog references, courses of action, workflow record |
| TerrainPack | Id, content hash, UTM zone, extent, layers (bare earth, surface, land cover, roads, water, buildings, obstacles), sources | Referenced by hash from a scenario; user overlays are added on top |
| Conditions | Timeline of weather, visibility, ground state; illumination computed from date, time and position | Read by movement and detection models |
| Side | Affiliation (friendly, enemy, neutral, unknown), name, doctrine pack | Owns a unit tree and courses of action; has one perceived picture per run |
| Unit | Echelon, symbol code (SIDC), template reference, resolution (entities or aggregate), posture, holdings | Tree of units; leaf units own entities; assigned tasks |
| Entity | A soldier, vehicle or crew-served weapon: role, position, load, health, suppression, morale, ammunition | Belongs to one unit; carries equipment |
| Equipment types | Weapon, sensor, vehicle, ammunition and supply types | Each points at rows in capability tables |
| CapabilityTable | Rows of parameter, value, unit, source, status (placeholder or validated), note | Every model reads its numbers from here, never from code |
| UnitTemplate | Reusable task organisation, from fire team up | Instantiated into units |
| CourseOfAction | One side's plan: graphics, phases, tasks, decision points, branches, fire plan, positions | Several per side, compared side by side; enemy has most likely and most dangerous |
| Graphic | Control measure with symbol code, geometry (GeoJSON), attributes, phase applicability | Referenced by tasks, triggers, sectors and products |
| Task | Unit, verb, target graphic or point, start rule (time, trigger, or after another task), movement legs | Belongs to a phase; drives orders in simulation |
| MovementLeg | Route, formation, movement technique, speed limit, rally points, danger-area crossings | Belongs to a task |
| DecisionPoint | Trigger condition (event, position, time, perceived enemy), branch to switch to | Belongs to a course of action |
| Position | Fighting position with sectors of fire, final protective line, target reference points | Generates range cards and sector sketches through line of sight |
| WorkflowRecord | Troop leading steps, mission analysis entries (each linked to map features), time plan, generated products | One per scenario per side |
| BattleDrill | Template of tasks relative to the unit and the contact direction | Inserted into plans or triggered as reactive behaviour |
| Run | Scenario hash, chosen course of action per side, seed, mode, model versions, assumption hash, parent run and branch tick | Owns an event log, snapshots, bookmarks and annotations |
| PerceivedTrack | Per side and run: believed identity, echelon, position and uncertainty, last seen tick, source | Built only from detection events; never from ground truth |
| Tactic | Name, version, tags, anchor points, command sequence relative to the anchors, optional video captures | Linked to the runs it was used in, for statistics |
| Comparison | User criteria and weights, the courses of action and runs compared | Reads run statistics |

### Scenario file format

A scenario is a folder, or the same folder zipped with the extension `.tacscn`. Every file is text, so two versions can be compared line by line. The manifest carries the schema version, and the loader runs migrations forward from any older version. Run output lives next to the scenario, never inside it, so an edited scenario cannot silently change a past run.

```text
example.tacscn/
  manifest.json            schema version, id, title, scenario version, terrain pack hash, content hashes
  conditions.json          start time, weather and visibility timeline, ground state
  sides/
    blue/
      orbat.json           unit tree, entities, holdings
      coa/
        coa-1/
          plan.json        phases, tasks, decision points, branches, fire plan
          graphics.geojson control measures (properties carry symbol code and attributes)
      workflow.json        troop leading steps, mission analysis, time plan
    red/ ...
  catalog/
    capabilities.csv       parameter, value, unit, source, status, note
    equipment.json         weapon, sensor, vehicle, ammunition types
    templates.json         unit templates
  overlays/                user-imported GeoJSON, KML, GeoTIFF
runs/
  <run-id>/
    run.json               scenario hash, seed, mode, model versions, assumption hash, parent run
    log.ndjson.gz          one command or event per line, in tick order
    snapshots/             state every N ticks, for scrubbing and branching
    notes.json             bookmarks and annotations
```

One event in the log, as an example of the shape (values are placeholders):

```json
{"t": 1834, "seq": 12, "type": "detection", "side": "blue", "observer": "b-1-2-AR", "target": "r-2-1", "range_m": 412, "by": "visual", "p": 0.31, "roll": 0.22, "model": "detect.visual@1"}
```

Every event names the model and version that produced it, and stochastic events record the probability and the draw, so the after-action review can show why something happened, not only that it did.

Geospatial import and export covers GeoJSON, KML/KMZ, GPX and GeoTIFF in M4. Symbol codes are stored as SIDC strings, so a change of symbol standard is a data migration rather than a model change.

## Milestone plan

Fifteen milestones, ordered so that planners get value before the simulation exists: map and terrain first, then forces and planning, then the simulation, then review and analytics. Each milestone ends with passing tests, a short demo script in `docs/demos/`, and a stop for your review. All demos use a fictional scenario on public terrain.

| # | Milestone | What you can run | How you check it |
|---|---|---|---|
| M0 | Foundations | `pnpm check` (lint, types, tests, licence report); the desktop shell opens an empty map window | The end-to-end test fails if any network request is made; the licence list is generated from vendored dependencies |
| M1 | Offline map | Terrain pack builder on a public sample area; map with basemap, hillshade, contours, buildings, tilt and rotate, MGRS grid and readout, distance, bearing, area, range rings, layer toggles | Disconnect the network and open the pack; MGRS conversions match a published reference set in tests; measured distances agree with geodesic values |
| M2 | Terrain analysis | Elevation profile, point-to-point line of sight with observer and target heights, viewshed with dead ground, slope layer, import of a higher-resolution GeoTIFF patch | Tests on synthetic terrain with known answers (flat plane, cone, ridge); viewshed timing recorded against your hardware target |
| M3 | Scenario and forces | Order of battle editor, unit templates, capability tables with source and placeholder flags, symbols with echelon aggregation on zoom, drag to place, undo and redo, save and reopen | Build a fictional platoon from a template, save, reopen, and diff the files; schema migration test from a fixture of the previous version |
| M4 | Tactical graphics and courses of action | Draw and edit control measures, phases, timed tasks, synchronisation matrix, decision points, branch plans, several courses of action side by side; GeoJSON, KML, GPX import and export | Exported graphics open correctly in QGIS; every graphic type in the list has a render test |
| M5 | Mobility and routes | Cover, concealment and mobility layers per movement type; obstacle overlay with corridors, avenues of approach and key terrain; route planning with time estimates and a least-exposure variant | Routes never cross impassable cells in tests; the least-exposure route scores lower exposure than the fastest route on a test ridge |
| M6 | Platoon planning workflow and products | Guided troop leading procedures with the one-third, two-thirds time plan; mission analysis linked to the map; task organisation to fire team and weapon; movement legs; offence and defence elements; range cards, sector sketches, fire plan, casualty evacuation and communications plan, five-paragraph order export, printable overlay; battle drill templates | Produce a complete order package for a fictional mission and print it to PDF; generated sector sketches match line of sight from M2 |
| M7 | Rehearsal mode | Animate the plan on the terrain as a digital sand table, with formations and movement techniques, no adjudication | The animation follows tasks and timings from the synchronisation matrix |
| M8 | Headless simulation core | Command-line runner: movement by terrain, slope, formation and load; detection and per-side perceived picture; command delays; event log and snapshots | Two runs with the same seed give the same log hash in Node and in Chromium; per-model tests against hand-computed values |
| M9 | Simulation in the app | Real time with pause and speed control, orders while paused, turn-based mode, persistent time slider, ground truth and per-side views | Orders given while paused appear in the log at the right tick; switching views never shows unseen enemy units |
| M10 | Engagements and adjudication | Direct fire, suppression, morale, ammunition, indirect fire with delay, obstacle effects, casualty handling; manual umpire and automated stochastic modes | Every umpire ruling and every random draw is in the log; model tests for each effect |
| M11 | Enemy | Enemy doctrine templates, most likely and most dangerous courses of action, scripted and reactive behaviours, red cell control of the opposing force | A scripted enemy reacts to contact with the drill its template names, reproducibly by seed |
| M12 | Replay and after-action review | Scrubber, filters, bookmarks, annotations, plan overlaid on what happened, automatic key-event flags, report and clip export, branch from any moment | A branched run shares the parent's log up to the branch tick, byte for byte |
| M13 | Batch runs and analytics | Monte Carlo batches in a worker pool and from the command line; per-run statistics, heatmaps, outcome distributions, weighted comparison matrix, sensitivity to placeholder parameters | Batch results identical whether run in the app or in Node; batch timing recorded against your target |
| M14 | Tactics library, packaging and hardening | Record, version, tag, search and re-apply tactics on new terrain; capture a tactic as recorded steps, as video, or both; installers; translation workflow; performance pass | Install on a clean offline machine; a tactic recorded on one area applies on another; frame rate at N entities measured |

Company and battalion scale is not a separate milestone. It is protected by tests from M3 onward: a fixture with an aggregate company must load, render and simulate at every milestone that touches units.

**Tactic capture.** A tactic can be captured as recorded steps, as video, or both, chosen when recording starts.

- **Recorded steps** are the command sequence stored relative to anchor points. They can be re-applied on other terrain, edited step by step, and replayed.

- **Live video** captures the map window as you work, with an optional voice-over, using Chromium's built-in screen capture inside Electron. Nothing leaves the machine.

- **Rendered video** exports clean frames from the recorded steps or a replay at a chosen resolution and speed. It is reproducible from the same data and suits briefings.

Videos are saved with the tactic and linked to its version. Rendered video reuses the clip export from M12, so it costs little extra in M14.

## Repository layout and documentation

CLAUDE.md stays under about 60 lines: the commands, the conventions, and the map below. Domain knowledge lives in `docs/` and is read only when a task needs it.

```text
CLAUDE.md                  commands, conventions, repo map, pointers into docs/
packages/
  domain/                  types, schemas, migrations, capability tables
  terrain/                 grids, line of sight, viewshed, mobility, routes
  sim/                     engine, models, perception, adjudication, statistics
  symbology/               symbol and tactical graphics adapter
  app/                     map application and desktop shell
  tools/                   terrain pack builder, batch runner
fixtures/                  fictional scenarios and small public terrain samples
vendor/                    vendored dependencies and LICENSES.md
docs/
  glossary.md              terms and abbreviations, one line each
  doctrine/                troop leading procedures, order format, graphics, drills (fictional, public sources only)
  models/                  one spec per model: inputs, equations, parameters, tests, assumptions
  data-sources.md          each dataset, its licence, resolution, and whether it is bare earth or surface
  decisions/               the decision records above, one file each
  demos/                   the run-and-check script for each milestone
```

Conventions CLAUDE.md will state: metres, seconds and degrees in SI everywhere inside the engines; ticks as integers; no `Math.random`, `Date` or transcendental `Math.*` in `sim` or `terrain`; every user-facing string through the translation layer; every model parameter from a capability table; every library checked against its current documentation before first use, with the version recorded in the decision record.

## Coding standards

The code follows strict, tool-enforced standards so that review is about design, not style. Anything a linter can check is a lint rule, not a reminder. These standards will also be aligned with the GreekArmy project (React wrapped in Electron) once I can read it.

### Language and tooling

- TypeScript in strict mode plus `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` and `noImplicitOverride`; no `any`, no non-null assertions outside tests.

- ESLint flat config with typescript-eslint's type-checked rules, Prettier for formatting, and a package-boundary rule so engines cannot import the app.

- Steiger with the Feature-Sliced Design plugin checks the app's folder structure, public APIs and cross-imports ([Steiger](https://github.com/feature-sliced/steiger)); it is in beta, so the exact rules and version are pinned in M0.

- Vitest for unit and model tests, property-based tests for terrain algorithms, Playwright driving the packaged Electron app for end-to-end tests, golden event-log tests for determinism.

- Conventional Commits, one branch and pull request per milestone, every pull request green on `pnpm check`.

### Feature-Sliced Design in the app

The app package uses the six standard layers. A layer may import only from layers below it, slices on the same layer never import each other, and every slice exposes a public `index.ts`; segments inside a slice are `ui`, `model`, `api`, `lib` and `config`. The headless engines stay separate workspace packages, which the app reaches through `shared/api` adapters.

| Layer | Slices in this app |
|---|---|
| app | Providers, routing, Electron preload bridge, store setup, translations |
| pages | Plan, rehearse, simulate, review, analyse, tactics library, settings |
| widgets | Map canvas, order of battle panel, synchronisation matrix, time slider, assumptions panel, event inspector |
| features | Draw graphic, measure, line of sight, plan route, issue order, edit capability table, scrub timeline, compare courses of action, record tactic |
| entities | Unit, entity, graphic, course of action, scenario, terrain pack, run, perceived track, tactic |
| shared | UI kit, map adapter, worker client, symbology adapter, MGRS and units helpers, i18n, config |

### Design patterns, where each earns its place

| Pattern | Used for |
|---|---|
| Command | Every edit and every order: undo and redo, tactic recording, and the simulation's order log |
| Event sourcing | Runs: the log is the truth; state, replay and statistics derive from it |
| Strategy | Adjudication resolvers, movement, detection and engagement models, route cost functions |
| Ports and adapters | Engines behind interfaces; MapLibre, mil-sym-ts, file storage and the Electron bridge as adapters, which are also the seams for future networking and live feeds |
| Repository | Scenario and run storage, so local files can later be swapped for a server |
| State machine | Troop leading workflow steps and the run lifecycle (idle, running, paused, turn, awaiting umpire) |
| Factory | Instantiating units from templates and battle drills from their templates |
| Observer | Sim events to the UI over the worker port, throttled per frame |

### Electron security baseline

Context isolation and the sandbox on, Node integration off, a typed preload bridge exposing only named functions, a strict content security policy, Electron fuses set for production, and every outbound request refused in the session. The main process is split by the same rule as the app: small modules with a public API each.

After you approve, M0 starts with the repository, the empty desktop shell and the offline network test, and I stop there for your review.
