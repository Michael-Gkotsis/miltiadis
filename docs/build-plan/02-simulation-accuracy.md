# Simulation accuracy: what can be trusted, and how it is shown

The engine can be made verifiably correct and repeatable, but with placeholder values it cannot be made predictive. This file separates the two, and says how each is tested and shown to the user.

Figures are labelled **[F]** sourced fact, **[A]** my arithmetic, or **[E]** estimate. "Probe" means a throwaway test on synthetic rolling terrain. It shows the method, not a property of real ground.

Scope: engagement outcome models are pluggable modules supplied and validated by the owner's organisation. Section 11 covers only their interface and tests.

## 1. What "accurate" can mean here

Four different activities are often merged under "accuracy". The definitions follow [Sargent](https://www.informs-sim.org/wsc05papers/014.pdf) [F].

| Activity | Question it answers | Who | Possible with placeholders? |
|---|---|---|---|
| Verification | Does the code compute the stated model correctly, every time? | Developers, automated tests | Yes, fully |
| Validation | Does the model match reality well enough for its purpose, in a stated range of use? | Owner's organisation, with its own data | Not for outcome models. Partly for terrain geometry and movement time, against public references |
| Calibration | Which parameter values make outputs match reference data? | Owner | No. A calibrated model still needs separate data to be validated |
| Expert review | Do experts find the behaviour plausible? | Owner's subject-matter experts | Yes, from M9. It is opinion and is recorded as such |

The tool therefore claims three things only. The software is verified. Terrain geometry and movement time are checked against public references. Everything else runs on placeholders. A batch shows which assumptions matter, not what will happen.

## 2. Numerical correctness

**Deterministic math.** DR-3 names five functions; the rule must cover the whole class. Of 37 `Math` functions, 22 are implementation-approximated. `Math.tan(7)` returns three different values in Chrome, Firefox and Safari. V8's `atan` differs between Linux and macOS from V8 15.4 [F: [stdlib survey](https://dev.to/stdlib/whose-maths-is-it-knc)].

- Engines may use only add, subtract, multiply, divide, `sqrt` (exact since ES2025 [F, same source]), `abs`, `floor`, `ceil`, `trunc`, `min`, `max`, `fround` and `imul`. A lint rule bans the rest.
- Other functions come from our own `detmath`, ported from the fdlibm family that the specification recommends [F: [ECMA-262 Math](https://read262.netlify.app/numbers-and-dates/math-object)].
- Each function has at least 10,000 committed test vectors from a high-precision reference. The pass mark is 1 unit in the last place, and identical bits on every runtime.
- Hot loops avoid angles. Sight lines compare slopes; positions are integer millimetres; headings are 16-bit binary angles.

**Fixed time step.** The 1 s default (DR-2) stays, with four rules (amendment PA-5).

1. A module declares each output as a rate, a duration or an instant event. The engine owns the conversion to ticks, so a module cannot depend on tick length by accident.
2. Fast movers are sampled along their path inside a tick. At 15 m/s an entity crosses 15 cells of 1 m per tick, and a 5 m gap lasts 0.33 s [A]. End-of-tick sampling would miss both.
3. Updates have two phases. All decisions read the state at tick t; all effects apply together. Entity order cannot favour a side.
4. Scheduled effects carry integer milliseconds and are ordered by time, then stable id.

A step-size study runs at M8 and M10: the same fixture at 1 s, 0.5 s and 0.25 s. The change in each summary measure is reported with the model version.

**Units.** Types distinguish metres, millimetres, seconds, ticks, and grid, true and magnetic bearings. Capability tables carry a unit column from a fixed list. Values convert once at load, and a row with the wrong dimension is rejected.

**Random streams.** The generator is counter-based: Threefry 2x32 from Random123, whose generators pass BigCrush [F: [Random123](https://github.com/DEShawResearch/random123)]. It uses only 32-bit add, rotate and xor, which are exact in JavaScript and WebAssembly.

- The key is run seed, model id and stable entity id. The counter is tick and draw index.
- Adding an entity does not shift anyone else's draws. Threads cannot disturb a stream. There is no stream state to snapshot.
- Each stochastic event logs its stream, counter, chance and draw.
- Tests: known-answer vectors from the reference code; uniformity checks; independence of draw order.

## 3. Terrain data error and line of sight

A sight line is only as good as the grid under it, and the binary answer hides that.

| Error source | Size | Effect | Handling |
|---|---|---|---|
| Grid resolution | 1 m, 5 m or 30 m cells | Walls, ditches and gullies narrower than a cell vanish | Cell size on every result; linear obstacles as overlays; no silent upsampling |
| Bare earth against surface | A ground observer saw 6.76 % of the area on a lidar surface model, and 11.5 to 36.2 % on models built from maps [F: [PeerJ study](https://peerj.com/articles/4835)] | Bare earth alone overstates visibility. A surface model treats canopy as solid | Two layers, as designed. Vegetation as concealment classes for the detection module. Legend states what is modelled |
| Vertical error | Lidar: 10 cm RMSE at 1 m cells [F: [USGS](https://www.usgs.gov/3d-elevation-program/topographic-data-quality-levels-qls)]. Copernicus 30 m: under 4 m at 90 % [F: [Copernicus DEM](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM)] | Flips sight lines with small clearance. Probe: 0.10 m of noise flipped 173 of 60,000 results [E] | Clearance margin and a "marginal" class, below |
| Observer and target height | Posture, 1.0 to 1.8 m | Probe: lowering the observer from 1.7 to 1.0 m flipped 848 of 60,000 results [E]. Posture can matter more than data error | Heights stored and shown with every result; posture heights from a table |
| Earth curvature and refraction | Drop is d squared / 2R x 6/7, the GDAL default [F: [gdal_viewshed](https://gdal.org/en/stable/programs/gdal_viewshed.html)]: 0.07 m at 1 km, 0.27 m at 2 km, 1.68 m at 5 km, 26.9 m at 20 km [A] | Negligible under 1 km, decisive beyond 5 km | Always applied; coefficient in the assumption set |
| Interpolation | Probe: bilinear against nearest cell flipped 467 of 60,000 results [E] | The choice is a modelling assumption | Bilinear for elevation, nearest for class layers; declared and tested |
| Projection | UTM scale error up to 0.04 %: 8 m in 20 km. Grid convergence about 1.9 degrees, 3 degrees from the central meridian at latitude 39 [A] | Distances are fine; bearings need labels | Bearings labelled grid, true or magnetic. A pack is forced into one zone |
| Datum and currency | Unknown offsets; foliage season; new buildings | Steps at patch seams; stale masking | Builder refuses mixed vertical datums; seam offset reported; acquisition date on the data card |

**Showing the uncertainty** (amendment PA-9). The sight-line kernel already knows the smallest clearance along the ray. Results get three classes: visible, not visible, and marginal. Marginal means the clearance is within twice the layer's stated vertical error. The readout gives the clearance in metres. A viewshed draws the marginal band in its own colour.

A fuller option is a probable viewshed [F: [Fisher](https://cartogis.org/docs/proceedings/archive/auto-carto-10/pdf/simulation-of-the-uncertainty-of-a-viewshed.pdf)]. It repeats the viewshed over simulated error fields and shows how often each cell is seen. It costs one viewshed per repeat, so it is offered on demand.

## 4. Movement time over a cost surface

Movement time is a sum of cell crossing times, and each factor in it sits in a table. Speed is a base speed, times a slope factor, a surface factor by land-cover class, and condition factors for load, light and ground state.

**Checks against public functions.**

- Dismounted: Tobler's hiking function gives 5 km/h on the flat and a 6 km/h peak at a 2.86 degree descent. Off paths it applies a 3/5 factor [F: [Tobler](https://en.wikipedia.org/wiki/Tobler%27s_hiking_function)]. Naismith's rule is the second reference. On a constant slope, the route time must equal the function's closed form within 2.75 %, the lattice bound for 16 neighbours [A].
- Vehicles: the NATO Reference Mobility Model is the public reference for the form of the answer. It gives speed per terrain patch and go or no-go, from soil, slope, obstacles and vehicle data. It is empirical and steady-state [F: [NATO ET-148 report](https://www.mtu.edu/cdt/downloadable-materials/et-148-final-report-to-nato.pdf)]. The tool holds speed tables per terrain class and models no vehicle dynamics. Packs rarely carry soil strength, and the tool says so.

**Honest error.** A study of 7,636 GPS tracks tested Tobler, Naismith and a third function. They erred by 25 to 26 % on 50 m sections and 13.5 to 15.5 % over whole routes [F: [hiking speed study](https://ar5iv.labs.arxiv.org/html/2303.16065)]. Those were recreational walkers, not loaded troops at night. No slope-based estimate for tactical movement can claim better. The interface shows a time range and names the function used.

Later validation is direct: import GPX tracks of real movements (M4) and compare them with the route estimate.

## 5. Detection as geometry and conditions

Detection is split so that everything that is geometry can be verified now, and only the last step waits for the owner.

| Stage | Computes | Owner of the logic | Tested by |
|---|---|---|---|
| 1. Geometry | Range, sight line and clearance, exposed fraction of the target's height, concealment class at the target, observer arc | This project | Analytic terrain: a wall of known height gives an exact exposed fraction; mirrored scenes give mirrored results |
| 2. Conditions | Light band from sun and moon position, weather visibility, sensor type | This project | Sun and moon times against a published almanac; boundary tests at each band edge |
| 3. Detection module | Turns the opportunity record into an outcome, from table rows | Owner; a placeholder lookup table ships | Contract tests, section 11 |

The module sees only the opportunity record and its parameters. Non-visual sources, such as sound, use the same structure with a range-only geometry stage.

## 6. The perceived picture as a data-integrity rule

A side's picture must be a function of that side's own detection and report events, and nothing else.

**Enforced by structure.**

- The perception code has no import path to the entity store. Its reducer accepts events only.
- In a side view, the sim worker sends only that side's tracks and own units. Ground truth never reaches the window.
- Track ageing reads only the last event, the current tick and a table rule.

**Proved by tests.**

1. **Blind change.** Alter any entity while the side has no detection of it, leaving that side's detection events unchanged. The side's picture must be byte-identical.
2. **Divergent truth.** After the last detection, send the real entity down two different paths. The track must age identically in both.
3. **Rebuild from events.** Rebuild the picture from logged detection events alone. It must equal the picture in every snapshot.
4. **View leak.** In a side view, no message to the window and no screen element carries the id of an undetected entity. Run by mouse and by touch.
5. **Scripted enemy.** The blind-change test is repeated on rule decisions at M11.

On one machine, hiding a side's picture is screen discipline, not security.

## 7. Statistical soundness of batch output

A batch estimates the spread of model outcomes under one assumption set, and every figure needs its uncertainty beside it.

- **Run count.** For a share near 50 %, the 95 % half-width is 9.8 points at 100 runs. It is 4.4 at 500 and 2.2 at 2,000 [A]. Two plans at 500 independent runs each differ by 6.2 points before the gap means anything [A].
- **Intervals.** Shares use the Wilson interval, which is safe at small counts and extreme shares [F: [binomial intervals](https://en.wikipedia.org/wiki/Binomial_proportion_confidence_interval)]. Zero in 100 runs still allows 3.7 % [A]. Percentiles use a seeded bootstrap.
- **Convergence.** The running estimate is drawn with its band. A split-half check compares the two halves. Runs stop after a minimum of 100, once the half-width meets the target.
- **Common random numbers.** Plans are compared on the same seeds. Streams are keyed by entity and model, so each entity meets the same draws under both plans, which the method requires [F: [variance reduction](https://en.wikipedia.org/wiki/Variance_reduction)]. The result is a paired difference with its interval.
- **Two kinds of spread.** The approved batch screen redraws placeholder values in every run, which mixes chance with parameter doubt. The plan nests them: P parameter sets by S seeds, reporting both.
- **Censoring.** Runs that never reach the objective are counted, not dropped.
- **Many comparisons.** Four pairings by several measures invite over-reading. Charts show intervals, never a declared winner.
- **Exact merging.** Accumulators are integers merged in a fixed order.

## 8. Sensitivity of results to placeholder values

Sensitivity analysis is the most useful output while values are placeholders: it ranks what to validate first.

1. **One at a time, common seeds.** Each placeholder moves to the low and high end of its range. The result is the tornado chart in the mockup. Ranges come from a table column; the default of plus or minus 25 % is labelled arbitrary.
2. **Morris screening.** It needs r(k + 1) parameter points and reports influence and interaction [F: [Morris method](https://en.wikipedia.org/wiki/Morris_method)]. With k = 38 and r = 10 that is 390 points; at 20 seeds each, 7,800 runs [A]. At the platoon budget of 3.6 s per run, that is 78 minutes on 6 workers [A].
3. **Decision flip.** For the top parameters, search for the value at which the ranking of two plans reverses.

## 9. Verification suite

| Kind | Examples | From |
|---|---|---|
| Analytic cases | Flat plane, cone, ridge, wall; curvature drop; constant-slope route time; MGRS reference set; almanac times | M1, M2, M5 |
| Conservation | Entity count; rounds fired equals stock decrease; no negative stock; movement per tick within maximum speed; every event names its cause | M8, M10 |
| Metamorphic | Rotate or mirror the terrain; renumber entities; raise the observer (the visible set never shrinks); add an obstacle (route cost never falls); change tile size or worker count (identical output) | M2, M5, M8 |
| Property | Snapshot and restore at random ticks; undo and redo; schema round trip | M3, M8 |
| Differential | TypeScript kernel against WebAssembly; two-pass route against full search on small grids; R2 against R3; our viewshed against `gdal_viewshed` on the public pack | M2, M5 |
| Golden logs | One digest per fixture and model version, equal on every runtime. A changed digest needs a written reason | M8 onward |

## 10. A validation path for the owner

1. Replace placeholder rows with sourced values. Status changes only when a source is entered.
2. Supply each outcome model as a module with a test-vector file of inputs and expected outputs.
3. Validate components first: each module against the owner's reference data, to a tolerance the owner sets.
4. Validate terrain locally: check sight lines between surveyed points; compare timed movements with route estimates.
5. Validate scenarios last: replay past exercises with known timelines, and hold expert review sessions on the replay.
6. Record the evidence in a validation log tied to the assumption hash, with the range of use it covers.
7. Any change to a module or value resets its status.

## 11. Outcome models: interface and tests only

This plan defines the slot, not the content. A module declares an id and version, a parameter schema with units, its input record and its output event types. It also declares properties it promises, such as bounds or a direction of monotonicity.

Every module, placeholder or real, must pass the same contract kit.

- Same inputs and draws give the same outputs.
- It reads nothing outside its input record and parameters.
- Outputs stay inside declared bounds; declared properties hold under random inputs.
- Every parameter it reads exists in a table; unused rows are flagged.
- Results respect the step-size rule in section 2.
- Owner-supplied test vectors pass.

## 12. How assumptions are shown

- The assumptions panel lists each model with version and status, placeholder counts per table, the terrain data card, tick length, visibility schedule and seed.
- Every chart, export and print carries the assumption hash, the run count and the banner.
- Runs with different assumption hashes are never merged, and a comparison across them carries a warning.
- Wording is fixed: "model run", never "prediction" or "forecast".
