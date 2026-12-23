---
status: accepted
date: 2026-12-23
decision-makers: Michael Gkotsis (owner)
source: three decision cards in the project thread, 23 December 2026; questions A1, A4 and A5 of the foundation review of 10 December 2026 (no DR or PA id)
---
# Give map sheet import its own milestone, and let planners build their own packs

## Context and Problem Statement
With the import of CorelDRAW and LibreOffice sheets, M1 was about twice the size of any other milestone and stood in front of M2, which carries the most technical risk. The foundation review also found that only a developer could build a terrain pack, and that coordinates on screen were WGS 84 only, about 190 m off a sheet printed in ED50 with nothing to warn the planner. What belongs in M1?

## Considered Options
- Sheet import: in M1; its own milestone after M1; its own milestone after M2.
- Packs for a new area: a screen in the app; a separate command; developers only.
- Coordinates: WGS 84 only; a setting that adds ED50 and Greek Grid TM87.

## Decision Outcome
The owner chose:

- Sheet import is its own milestone after M2 (`docs/plans/M15-map-sheet-import.md`). M1 keeps its groundwork, M01-T28 and M01-T30.
- A screen in the app, "New pack from files", at M2 (M02-T26). GDAL is not bundled; the user installs it on the machine that prepares maps.
- The coordinate reference setting is added in M1 (M01-T39). WGS 84 MGRS stays the default.

### Consequences
- Good, because the owner sees the map and terrain analysis sooner, and M2's risk is met early.
- Good, because a unit can load its own ground without the source code.
- Bad, because drawn and scanned sheets cannot be used until after M2.
- Bad, because M2 grows by one screen and M1 by one setting.
- The builder of M1 must run outside its container too, with a GDAL that the user installed.

### Confirmation
`python3 tools/delivery/gen_tasks.py --check` holds the tasks files to the plans; M01-X11 covers the setting.
