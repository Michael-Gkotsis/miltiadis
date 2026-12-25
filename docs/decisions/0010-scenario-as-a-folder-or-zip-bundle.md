---
status: accepted
date: 2026-12-09
decision-makers: Michael Gkotsis (owner)
source: DR-10
---
# Store a scenario as a folder or zip bundle of JSON, GeoJSON and CSV with a schema version and forward migrations

> Being replaced in part by [ADR-0075](0075-one-project-file-for-map-and-tactical-work.md) (25 December 2026): one project file for map and tactical work.

## Context and Problem Statement
A scenario must be saved, reopened, compared and shared, and must survive changes of the tool. Run output must never silently change a past run.

## Decision Drivers
- Files that can be compared line by line.
- Readable and openable in GIS tools.
- Survival across tool changes.

## Considered Options
- A folder, or the same folder zipped with the extension `.tacscn`, of JSON, GeoJSON and CSV, with a schema version in the manifest and forward migrations.
- A single SQLite file.

## Decision Outcome
Chosen option: "a folder or zip bundle of text files", because it is diffable, readable, opens in GIS tools and survives tool changes.

### Consequences
- Every file is text; the manifest carries the schema version, and the loader runs migrations forward from any older version. Run output lives next to the scenario, never inside it.
- SQLite may be adopted for run logs only if they outgrow compressed NDJSON. Amendment PA-4 refines the log with a binary track file (ADR-0020).
- The catalogue database indexes files and never replaces them (ADR-0028).

### Confirmation
No check exists at M0 beyond the schemas of M00-T09 and `docs/formats/`. From M3: build a fictional platoon, save, reopen and diff the files; a schema migration test from a fixture of the previous version.

## Pros and Cons of the Options
### Text bundle
- Good, because it is diffable, readable, opens in GIS tools and survives tool changes.

### Single SQLite file
- Good, because it is better for very large run logs; the source allows it for run logs only if they outgrow compressed NDJSON.

## More Information
Source: DR-10 of the [design proposal](sources/design-proposal-2026-12-09.md), approved by the owner on 9 December 2026. Refined by ADR-0020 (PA-4). The database research (R5, DB-07) later rejected SQLite as the scenario format: it did not give the same bytes for the same content. The source gives no separate decision drivers or consulted and informed parties.
