# Weather and conditions: design across M3 to M13

Written 24 December 2026. The owner asked for separate weather settings and weather that changes during an operation (24 December 2026), and chose the full scope on the card "Choose how much weather goes into the plans": local fog areas, pasted forecasts and more than one version of the weather among them. Shared decisions section 2 item 18 makes this file binding. Where a milestone plan and this file differ on weather, this file wins; each plan names its own tasks and points here.

Reasons and sources: the owner's proposal document, listed in section 12.

## 1. What it is, and what it is not

A scenario holds a start time and one to four **versions** of the weather. A version is a list of **periods**; the values of a period hold until the next one starts. Screens, routes, products and runs all read this one source.

- **The application never invents weather.** It does not forecast, draws no random weather, and turns no value into another silently. It may suggest (rain suggests wet ground); the planner accepts.
- **Physics is calculated, effects are data.** Contrast over distance, the night light estimate and wind chill come from published formulas. How much a condition slows a unit or limits a sensor is a row in a capability table, a flagged placeholder until the owner supplies it.
- **Not in scope:** forecast grid files (GRIB), a typical-weather archive, soil models that turn rain into mud, fog or smoke that drifts, heat-stress indices, terrain shadow or town light in the night light estimate, effects of wind on fire. An effect on outcomes belongs to the owner's modules (M10), which may read every value below.

## 2. Data

### 2.1 `conditions.json` (bundle v1, M3)

A content-class file, written by the canonical writer. Integers only.

```ts
export const GroundState = z.enum(['dry', 'wet', 'mud', 'snow', 'frozen']);
export const WeatherPeriod = z.strictObject({
  startMin: z.int().min(0).max(20_160),            // UNITS: minutes after startUtcS; the first is 0; strictly ascending
  visibilityM: z.int().min(10).max(100_000),
  visibilityOrMore: z.boolean(),                   // true: "this or more", so it limits nothing (section 4.2)
  precip: z.enum(['none', 'rain', 'snow']), precipLevel: z.enum(['none', 'light', 'moderate', 'heavy']),
  windFromDeg: z.int().min(0).max(359).nullable(), // UNITS: degrees from true north, where it blows from; null = calm or variable
  windMmPerS: z.int().min(0).max(100_000).nullable(), gustMmPerS: z.int().min(0).max(150_000).nullable(),
  tempDeciC: z.int().min(-600).max(600).nullable(),    // UNITS: 0.1 degree Celsius
  humidityPct: z.int().min(0).max(100).nullable(),
  cloudOktas: z.int().min(0).max(8).nullable(),
  ground: GroundState, snowDepthCm: z.int().min(0).max(500),   // depth above 0 only with ground 'snow' or 'frozen'
});
export const WeatherVersion = z.strictObject({ id: Id, name: UserText(60),
  source: UserText(500),                           // where the values come from; a pasted forecast is kept here if it fits
  periods: z.array(WeatherPeriod).min(1).max(64) });
export const ConditionsFile = z.strictObject({
  kind: z.literal('scenario-conditions'), schemaVersion: z.literal(1),
  startUtcS: UtcS, zoneOffsetMin: z.int().min(-720).max(840),
  planning: Id,                                    // the version that screens, routes and products use unless told otherwise
  versions: z.array(WeatherVersion).min(1).max(4),
});
```

- `null` means "not given". It is shown as such, and never becomes a zero or a default. Visibility, precipitation and ground are always given.
- Ids come from the scenario's `nextId`. The last period holds without end. A time before the start reads the first period and is marked.
- A new scenario starts with one version, "Expected", and one period: visibility "10000 m or more", no precipitation, dry ground, the rest not given, with the source "not entered". The panel and every run and product made with it say that no weather was entered.
- `resolveConditions(file, versionId, utcS)` in `domain/src/conditions/` is the only reader. It returns the period, its index and the time of the next change. It is a pure function of time, so it needs no state and no snapshot.
- From M6 the time plan's list of zone offsets is the one that screens use. `v3-to-v4` (M6 T01) fills that list from `zoneOffsetMin`; the field stays in the file as the offset at the start, and a command that changes the first offset writes both.

### 2.2 `conditions/fog-areas.json` (scenario v4, M6)

```ts
export const FogArea = z.strictObject({ id: Id, name: UserText(60), versionId: Id,
  fromMin: z.int().min(0), toMin: z.int().min(1).nullable(),      // null = to the end; INVARIANT: toMin > fromMin
  ring: z.array(LatLonE8).min(3).max(64),                          // simple polygon, checked with M4's validity code
  topCm: z.int().min(-50_000).max(900_000).nullable(),            // UNITS: height above sea level, as the pack's heights; null = no top
  visibilityM: z.int().min(10).max(100_000) });                    // at most 16 areas in one version
```

Fog areas are conditions, not tactical graphics: they have no symbol code and are not exported with an overlay.

### 2.3 Capability tables

| Table | Milestone | Rows | Meaning |
|---|---|---|---|
| `mobility-surface` | M5 | gains the column `mud` | Speed factor of a surface |
| `mobility-snow` | M5 | `<type>`: `band_edge.1` to `.3` (m), `factor.0` to `factor.3` | Speed factor by snow depth; 0 = this movement type cannot move at all |
| `sensor-weather` | M8 | `<sensorClass>`: `limit_factor` | Sight limit = factor × visibility along the line; 0 = not limited by visibility |
| `weather-effects` | M6 | `<activity>`: for each value `<value>.marginal`, `<value>.unfavourable` (in the unit of the value) and `<value>.direction` (`count`: 0 = lower is worse, 1 = higher is worse) | Limits of the weather effects chart; each column has one dimension, as M3 asks |

All ship as flagged placeholders. M3 adds the dimensions `temperature` (`degC`) and `illuminance` (`lx`) to its unit list before bundle v1 is frozen, so that these tables need no change of format.

## 3. Named assumptions

Each is versioned and shown in the assumptions list.

| Id | Choice | First used |
|---|---|---|
| `COND-STEP-V1` | Values are constant within a period and change at its start. In a run, the first tick at or after the start reads the new period. Fog areas start and end by the same rule | M3 |
| `COND-CONTRAST-V1` | Share of contrast left at distance R with visibility V is 0.05^(R / V) | M5 |
| `COND-MOR-V1` | A reported visibility is used as the meteorological optical range. Forecasts give prevailing visibility, which at night is judged from lights and is usually the larger of the two | M5 |
| `COND-PATH-V1` | Visibility along a sight line through fog areas, section 4.2 | M8 |
| `COND-SIGHT-V1` | A sensor class with a limit factor above 0 sees nothing beyond factor × visibility along the line | M8 |
| `COND-LIGHT-V1` | One light band and one night light estimate for the run area, at the light point, every 60 s of run time | M8 |
| `LIGHT-ULX-V1` | Night light on open ground from sun, moon phase, moon height and starlight, lowered by cloud | M6 |
| `LIGHT-MOVE-V1` | Movement has two light columns: the bands day and civil twilight use `light.day`, nautical twilight and night use `light.night` | M6 |
| `MOVE-COND-V1` | Movement uses the ground state, snow depth and light in force at the start of the tick; load is fixed for the run | M8 |

## 4. Calculations

### 4.1 Contrast

By the definition of meteorological optical range, 5 % of a beam's light is left at V. `contrastPermille = round(1000 × exp(−2.995732 × R / V))` with `fd/exp`, the one float step, as in `ENG-RATE-V1`. Known answers for V = 1200 m: 300 m gives 473, 600 m gives 224, 1200 m gives 50. Where visibility limits nothing (section 4.2) the value is 1000.

### 4.2 Visibility along a sight line (`COND-PATH-V1`)

For a sight line cut into stretches, V = R / Σ(Lᵢ / Vᵢ). Where areas overlap, or an area is clearer than the period, the lowest visibility counts (an area always counts inside an "or more" period). A period with `visibilityOrMore` limits nothing: its stretches add 0 to the sum, and a line whose sum is 0 has the value 0, "not limited", which `cond.sight` and the contrast treat as no limit.

- **The line** runs from eye height to eye height, whichever of the two observes. The terrain walk keeps its own line from eye to target height; the difference matters only near the top of a fog area, and it keeps the value the same in both directions.
- Written in TypeScript in `sim/src/conditions/`. At the start of a run each area is projected to the run grid in decimetres and clipped to the run window (Sutherland-Hodgman). Entities are inside the window, so every coordinate difference is below 2^18 dm (26 km); a larger window is refused with fog areas present.
- Crossings with the ring's edges and the top height are fractions of the line in units of 2^−15 (0.3 m on a 10 km line), `divRound(num × 2^15, den)`. `num` is a cross product below 2^37, so the product stays below 2^52. Crossings are sorted, and each stretch is classed by its middle point.
- With wᵢ the length of a stretch in the same units (they sum to 2^15) and Vᵢ in metres: `S = Σ ceil(wᵢ × 2^20 / Vᵢ)`, `V = min(100 000, divRound(2^35, S))`. With that cap the sight limit test, range in mm × 10^6 against the scaled factor × V × 1000, stays below 2^53 for every factor up to 80; binding refuses a run with a larger one. S is below 2^32 plus the number of stretches. Rounding each term up means that cutting a line into more stretches cannot raise V.
- The line is always walked from the end with the lower stable id, so both directions give the same bytes.
- **Visibility at a point** (rules, readouts): the lowest of the period's value and the values of the areas that hold the point at eye height. Where nothing limits it, rules (M11) read 100 000 m.
- It changes no terrain kernel: fog weakens a line of sight, terrain blocks it.

### 4.3 In the tick (M8)

- `cond.update` takes the place of the row `cond.light`: it moves to the next period when due, refreshes the light, and writes `cond/changed` (`version`, `period`, `cause`: `period`, `fog` or `light`; visible to all sides) when a period starts, a fog area starts or ends, or the light band changes. The night light estimate may move without a record.
- `cond.sight` runs directly after `vis.service`. It copies the visibility matrix to `seen` and clears the pairs that `COND-SIGHT-V1` rules out. Detection and `PERC-REFRESH-V1` read `seen`, so a track held in clear air goes stale when fog closes in. With no limit in force the row passes the matrix on without a copy.
- **When it is evaluated:** every tick, for every bit set in the matrix, from the positions at t, also for pairs that `vis.service` did not check in this tick. The result is a pure function of the matrix, the positions and the time, so it is stored in no snapshot and needs no rebuild rule. `seen` is a 2 MiB scratch array on the heap of the sim thread, one per simulation; the shared memory layout does not change.
- **Cost:** a pair whose line misses the bounding box of every active area costs one comparison. The budget `sim.cond.sight.f1000-dense` is part of the 100 ms tick. If T19 cannot meet it with 16 areas, it stops and asks the owner; it does not lower the check rate silently.
- The detection module may read `weatherVisM` (now along the line), `contrastPermille`, the light band and `lightUlx`.
- **Cost tiles.** Palette indices are assigned from the surface and ground factors alone. Light, load and snow depth scale every pace alike, so they give another `paletteTu` over the same indices and never change a tile. A snow factor of 0 stops the movement type as a whole and needs no tile either. Tiles are keyed by `tileHash`, which leaves `paletteTu` out.
- A new ground state does change tiles: `prepareRunTerrain` derives one set of cost tiles, and of the passability masks that members use (M7), for each distinct ground state in the run before tick 0. The set of the first period uses M5's kinds 5 to 20. Each further set, one movement class in one ground state, takes one of the free kinds 37 to 51 and one more compiled table block in the tables region; a run that needs more than 15 further sets is refused with a message. Guides and members switch sets in the same tick. Memory: 256 KiB per tile; a window of 5 × 5 km at 1 m is 100 tiles, 25 MiB for each movement class and ground state [A]. It is counted on a line of its own and refused with a message when too large. It never lowers the terrain level: weather must not change what the terrain hides.
- **Ground that becomes no-go under a unit.** The unit stops where it is and `move/blocked` is written with the reason `ground` (or `snow`), visible to its own side. `ground` means that the cell was passable in the ground state in force when the unit's order took effect; otherwise the reason is `terrain`. The guide state keeps that ground state (`orderGround`, M8 snapshot section 2), so a restored run gives the same reason. It moves on by itself, with `move/unblocked`, when a later period lets it pass. It is never moved to other ground, and its path is not planned again without an order.

### 4.4 Night light and wind chill (M6)

`lightUlxAt(utcS, point, cloudOktas)` returns microlux as an integer (an overcast night without a moon is near 100, which millilux would round to 0; by day it is capped at 2 × 10^11, so it is never kept in a 32-bit field), with `det-math` only. The task picks the published constants for moon phase, moon height and cloud, records them with their source, and checks them against a published table. Cloud not given counts as clear and the readout says so. Wind chill uses the 2001 North American formula inside its valid range and is not shown outside it; the formula is checked against its publisher when the task is done, because the proposal could not.

## 5. Routes and movement legs

- M5: `mobility.json` keeps `load` and `light`; ground state and snow depth come from the period. The stored `light` counts for routes whose `weather` is null and for all routes in M5. From M6 a route with a `weather` time takes the light of that time, and so do legs and runs (`LIGHT-MOVE-V1`). `RouteV3` gains `weather: { versionId, atMin }`, a time and not a period, so moving a period leaves no broken reference; null is minute 0 of the planning version. `resolveConditions` turns it into values.
- Layers without a route (mobility layer, cost fields, idle work, visibility limit on a viewshed) use the time chosen in the conditions control of the terrain panel, minute 0 at first. The control names the period it shows and no longer sets a ground state of its own. `inputsHash` covers the resolved values that movement reads, not the ids: a changed temperature leaves a route up to date, a changed ground state does not.
- M6: a movement leg reads the period and the light at its start time. When these differ from what its route was computed with, the route is out of date for that leg: the leg shows no time and offers to compute the route for its start time. A route that several legs share is copied first when their conditions differ, so that one leg never puts another out of date. The stored result always belongs to the route's own `weather`. A leg that is still under way when movement values change is marked, and its time range is not claimed for the later part.
- Deleting a period or version that a route, fog area or batch names is refused with the list of what uses it.

## 6. Weather effects chart (M6)

For each period and activity the chart shows favourable, marginal or unfavourable, by word, shape and colour, and names the value that decided it. A value that was not given shows "not known", never favourable. The rows are the `weather-effects` table; the planner can add activities. The chart is a planning aid with placeholder limits, and no run reads it.

## 7. Pasted forecast (M6)

`domain/src/conditions/taf.ts` reads the text of a TAF or a METAR: at most 4,096 characters, a hand-written tokenizer, no dependency, no regular expression that can backtrack without bound.

- Read: validity, wind (`KT`, `MPS`), visibility in metres, `CAVOK`, weather groups, cloud, temperature, and the change groups `FM`, `BECMG`, `TEMPO`, `PROB30`, `PROB40`. `9999` and `CAVOK` become 10000 m with `visibilityOrMore`.
- `FM` starts a period. During a `BECMG` window each value is the worse of the two for observation. `TEMPO` and `PROB` never enter "Expected"; they are offered as a second version, "Worst case".
- Every group that is not understood is listed; nothing is dropped silently. The planner sees the periods beside the text, adds the ground state, and confirms. One undo step.
- The dialog says that a forecast describes one airfield, and names it.
- The text gives only the day of the month: the month comes from the scenario's start and is shown for confirmation.

## 8. Screens

- **Conditions panel** (approved mockup `s_main.py`; the version with periods, `s_weather.py`, needs the owner's approval before T27 starts): the values now, the list of periods, the version, ready-made starting points, and the effects read from the tables with their placeholder mark. "More values" opens gusts, snow depth and the mark "or more" of the visibility.
- **Visibility limit** (M5 on sight-line layers, M6 on range cards): a labelled line at the period's visibility, with the ground beyond it dimmed. Display only; the raster is not recomputed.
- **During a run** (M9): current weather beside the clock, period changes on the time bar. Replay (M12) shows the same from the record.
- Wind is shown in the unit the planner chooses (km/h, m/s, knots). Directions are named "from" and "true". Every control has mouse, touch and keyboard use and is in English and Greek.

## 9. Runs, records and batches

- `RunSpecV1` names a version: `conditions: { weatherVersionId }`, null for the planning version. The manifest inputs hold the resolved version whole, with its fog areas, so a run says what it used without the scenario.
- Nothing changes the weather of a run under way. A branch (M12) keeps its parent's weather; other weather is another run.
- M10 offers the values as providers: `cond.weather-vis`, `cond.contrast`, `cond.light`, `cond.light-ulx`, `cond.precip`, `cond.precip-level`, `cond.wind-speed`, `cond.wind-from`, `cond.temperature`, `cond.humidity`, `cond.ground`. A module that declares a value which the scenario does not give is refused at the start of the run, by name.
- M11 offers facts for rules: visibility at the unit, light band, precipitation, ground state. Weather is the same knowledge for both sides, so these leak nothing.
- M13 takes 1 to 4 versions per batch. Every point of the design is repeated for every version, as a further factor of the point number (M13 section 4.2); run seeds depend on the replication alone, so all versions share them. Each figure names its version. Pooling, paired differences and the stop rule stay inside one version: no figure is averaged over versions, since nobody has said how likely each is.

## 10. Tests

Inside each milestone's existing allowance; a milestone that cannot fit them says so at its start.

| Guards | Test | Milestone |
|---|---|---|
| `format` | `conditions.json` round trip; bad order, bad depth and a foreign version id refused | M3 |
| `hot:route` | Mud slower than dry in the fixture table gives no faster route anywhere; a changed temperature keeps `inputsHash` | M5 |
| `format` | A file of TAF and METAR examples with their periods, one row each; random text never throws and never hangs | M6 |
| `exit` | Night light against a published table | M6 |
| `hot:tick` | Contrast and path visibility known answers; A to B equals B to A; adding a fog area never raises visibility by more than one crossing step; "or more" limits nothing; the cost of `cond.sight` with 16 areas | M8 |
| `hot:tick` | A unit on ground that turns no-go stops with a record and moves on when it can; light and load change no tile byte | M5, M8 |
| `determinism` | A run over three periods with one fog area joins the digest matrix; a restore after a change gives the same digest | M8 |
| `hot:tick` | A track held in the open goes stale when fog closes in; a class with factor 0 keeps it | M8 |
| `hot:batch` | A point of a two-version batch equals the single run of that version | M13 |

## 11. Work by milestone

| Milestone | Work |
|---|---|
| M3 | T26 file, schema, units, commands; T27 panel |
| M5 | T1 tables with `mud` and snow depth, tile hash; T2 the route's weather time; T19 ground state from the period, visibility limit |
| M6 | T01 file format of fog areas, zone offsets; T22 light with cloud, wind chill, legs; T23 effects chart, weather in the order, range cards; T24 pasted forecast; T25 drawing fog areas |
| M8 | T18 periods in the run; T19 sight limit and fog areas |
| M9 | T18 choice of the version at the start of a run, weather beside the clock |
| M10 | T03 providers |
| M11 | T02, T04 facts |
| M12 | T09 weather in replay |
| M13 | T01, T05, T11 versions in batches |

M4 and M7 have no weather work of their own: M7's rehearsal follows the times of the planned legs.

## 12. Sources

The proposal given to the owner, with every link: https://claude.ai/artifact/JNtVaFSXnXxr3sXimyhCuR. Main ones: the WMO guide's chapter on visibility (optical range, contrast), US Army FM 34-81-1 (effects of weather on operations), the abstract of the Integrated Weather Effects Decision Aid (three-class chart), PMC8526603 (measured night light), ARL-TR-524 (cloud in a night light model), the Met Office's guide to TAF.
