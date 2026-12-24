---
status: accepted
date: 2026-12-24
decision-makers: Michael Gkotsis (owner)
source: tasks M01-T28 and M01-T39; ADR-0044 decided the setting itself (no DR or PA id)
---
# Convert ED50 and TM87 by three translations, and read, write and measure in the chosen system

## Context and Problem Statement
ADR-0044 added the coordinate reference setting: WGS 84 MGRS, ED50 MGRS or Greek Grid TM87. Its building left rules that the owner had not seen decided.

## Considered Options
- Datum: three geocentric translations from the EPSG registry; a grid-based or seven-parameter transformation. For ED50 in Greece: EPSG:1133 or EPSG:1140.
- Typed degrees: always WGS 84; in the datum of the chosen system.
- Grid bearing and grid distance: of the chosen system; always of UTM on WGS 84.

## Decision Outcome
Accepted by the owner on 24 December 2026 (card "Accept the six map rules as built?"):

- ED50 by EPSG:1133 (-87, -98, -121 m; stated accuracy 10 m) and GGRS87 by EPSG:1272 (-199.87, 74.79, 246.62 m; 1 m), without a height. EPSG:1140, for Greece alone, rests on 2 stations and states 44 m, so it is not used.
- ED50 is used from 34 to 72 N and 10 W to 32 E, TM87 from 34 to 42 N and 19 to 29.9 E; outside, the application says so.
- Latitude and longitude typed into go-to are WGS 84 whatever the system, because phones and GPS units give WGS 84. A text that names another datum is refused.
- The grid bearing and the grid distance follow the chosen system and name it. Near 24 E, 38 N grid north of TM87 is 1.84° (33 mils) west of that of zone 34.
- TM87 easting and northing are rounded to the nearest metre, while MGRS truncates: TM87 names a point, an MGRS reference names the cell that holds it (ADR-0047).
- The 100 km square letters of ED50 are those of WGS 84 (NGA.STND.0037, appendix C). **They were not compared with a printed Greek sheet.**

### Consequences
- Good, because every reference on screen and on the clipboard can be read back.
- Bad, because an ED50 position may be 10 m off, and nothing here measured it.

### Confirmation
469 committed rows computed with PROJ, matched within 0.01 mm (`packages/domain/src/geo/`); the `positions` journey.

## More Information
`packages/domain/src/geo/README.md`. Still open: nobody has compared a point of a printed ED50 sheet with the application. The owner accepted the decision knowing this.
