---
status: accepted
date: 2026-12-25
decision-makers: Michael Gkotsis (owner)
source: owner's card "Build saving for map projects right after M2?" of 25 December 2026, 12:32 UTC (saving inside M2, one project file) and card "Keep the versions of a project outside its file?" of 12:45 UTC; replaces parts of ADR-0010
---
# Save map and tactical work in one project file whose parts have versions of their own

## Context and Problem Statement
ADR-0010 saves a scenario, from M3 on. The owner wants the application to be a complete map tool without the tactical part, so map work needs saving before any scenario exists. How is it saved, so that the same project can later take a tactical plan?

## Considered Options
- (a) One project file; the tactical entries are absent until they are used.
- (b) A map file of its own beside the scenario file.
- (c) Saving waits for the scenario of M3.

## Decision Outcome
Option (a), approved on the card. Its design is `docs/plans/map-projects.md`, sections 2 to 5.

What stays of ADR-0010: canonical text files in a zip, readable and comparable, with forward migrations. What changes: the file is a project, not a scenario; each entry has its own schema version; entries of the map part are outside the content hash; unknown entries are carried unchanged; the ending is `.miltiadis` in place of `.tacscn`.

Versions are kept in the application's folder and not in the file (the second card): a file that is handed over shows no older work, and versions outlive a lost file. They do not travel to another computer.

### Consequences
- Good, because a map project becomes a tactical one without a conversion, and a change of the tactical part leaves map projects readable.
- Good, because M3 receives saving, recovery and undo that are already in use.
- Bad, because M2 closes later.

### Confirmation
The tests of `docs/plans/map-projects.md` section 6.
