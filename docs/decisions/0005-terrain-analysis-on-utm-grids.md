---
status: accepted
date: 2026-12-09
decision-makers: Michael Gkotsis (owner)
source: DR-5
---
# Analyse terrain on grids in the scenario's UTM zone, in metres; display Web Mercator

## Context and Problem Statement
Distances, slopes and line of sight need a coordinate system with equal scale in metres. The map displays Web Mercator, whose scale changes with latitude and zoom.

## Decision Drivers
- Analysis needs a metric, equal-scale grid independent of map zoom.
- Analysis must run headless and deterministically.

## Considered Options
- Grids in the scenario's UTM zone, in metres, with the map displaying Web Mercator.
- Analysis on map tiles or in GPU shaders.

## Decision Outcome
Chosen option: "grids in the scenario's UTM zone", because distances, slopes and line of sight need a metric, equal-scale grid independent of map zoom.

### Consequences
- `terrain` holds raster grids in UTM metres as typed arrays.
- Later decisions add rules: one forced zone per pack (Greece spans UTM zones 34 and 35), and MGRS readouts use the point's true zone, not the pack's working zone (shared decisions 3.7).
- GPU analysis is allowed only for display layers and never feeds a recorded result (ADR-0027).

### Confirmation
No check exists at M0. From M1 and M2: MGRS conversions against a published reference set; line of sight and viewshed tests on synthetic terrain with known answers (flat plane, cone, ridge).

## Pros and Cons of the Options
### UTM metre grids
- Good, because resolution does not depend on zoom, and the analysis can run headless and deterministically.

### Map tiles or GPU shaders
- Bad, because resolution depends on zoom, and the analysis cannot run headless or deterministically.

## More Information
Source: DR-5 of the [design proposal](sources/design-proposal-2026-12-09.md), approved by the owner on 9 December 2026. Question 3 of the proposal chose MGRS for display and entry, with UTM metres internally. The source gives no separate decision drivers or consulted and informed parties.
