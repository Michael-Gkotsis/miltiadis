---
status: proposed
date: 2026-12-24
decision-makers: Michael Gkotsis (owner)
source: M1 plan sections 1.5 (changes 5 and 8), 4.5 to 4.7 and 9.3; SIM-GEO-01 to -03 (no DR or PA id)
---
# Show geodesic distances and three kinds of bearing, with the magnetic model in domain

## Context and Problem Statement
A grid distance differs from the distance on the ground (up to 0.11 % in a forced zone), and a bearing means nothing without the north it counts from. What does the measuring tool show?

## Considered Options
- Distance on the ellipsoid; distance on the grid.
- One bearing type; three types, one for each north.
- The magnetic model in `domain`; in `tools` or `app`.

## Decision Outcome
Chosen option: "distance on the ellipsoid, three bearing types, the model in `domain`".

- Distance is Vincenty's geodesic on WGS 84. The grid distance stands beside it when the two differ by 0.5 m or more.
- `GridBearing`, `TrueBearing` and `MagneticBearing` are separate types over binary angles of 2^32 a turn. True = grid + convergence; magnetic = true - declination; convergence and declination are positive east.
- The grid bearing is `atan2` of the two ends in the grid of the start point, not true minus convergence, which differs by the arc-to-chord correction.
- Area is the shoelace sum in a local transverse Mercator of scale 1.
- The declination is from the World Magnetic Model 2025; `domain` reads no clock, so the caller passes the date.

### Consequences
- Good, because a bearing cannot be used as the wrong kind without the compiler refusing it, and every one on screen names its north.
- Bad, because the model expires at the end of 2029; a date outside 2025.0 to 2030.0 is flagged as out of date.
- The area method's relative error passes 1e-6 beyond about 24 km of width.

### Confirmation
Reference tests of `domain` against GeographicLib and PROJ (within 0.01 mm up to 200 km), type tests of the three brands, and all 100 rows of the published WMM2025 test table. The table was copied from public copies because its publisher could not be reached from the build machine.
