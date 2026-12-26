---
status: proposed
date: 2026-12-25
decision-makers: the owner for the two formats and the seven requests (card of 25 December 2026, 21:34 UTC); the M2 build for the rest, for the owner at the close of M2
source: docs/progress/M15-reconcile.md; docs/plans/map-projects.md
---
# Keep map sheets beside their pack, and how they are shown in the project

## Context and Problem Statement
A sheet takes from some to several hundred megabytes and is the same for every project on its pack. Its order, strength and whether it hides the map belong to the work of one project. Where does each go?

## Considered Options
- (a) All of it in the project.
- (b) All of it beside the pack.
- (c) The sheet beside the pack, how it is shown in the project.

## Decision Outcome
Option (c).

- **Beside the pack**: `sheets/s0001/` with the record (`sheet.json`, format `map-sheet` version 1), the tiles (`sheet.pmtiles`) and, up to a size, a copy of the file, so that its points can be moved later. The pack itself and its hashes do not change.
- **In the project**: the entry `sheets.json` with each sheet's number, the SHA-256 of its file, its name, strength, order, whether it is shown and whether it hides the map. It is under undo.
- **On another computer** the SHA-256 says which sheet is meant, whatever its number. One that is not there is listed as missing and stays in the project.
- **On the map** sheets lie over all of the pack, below grid, calculations and drawings. A sheet that hides the map also hides the names under it, which stand upright in 3D and could not be covered.
- **Source and marking** of a shown sheet go onto each print, picture and video, and into the bar at the foot.
- **Seven requests** between window and core: choose, look, prepare, build, cancel, change, remove. A file is named by the dialog or by a drop, never by a path from the window.

### Consequences
- Good, because a project stays small and two projects share a sheet.
- Bad, because a project that is sent to someone else needs its sheets sent too. "Embed sheets" of the plan is not built.
- Bad, because removing a sheet takes it from every project on that pack; the window says so.

### Confirmation
`map-sheets.test.ts` brings a project back over a pack that numbers its sheets otherwise; `build-style.test.ts` holds the order; `sheets.test.ts` holds that a build that is stopped leaves nothing.
