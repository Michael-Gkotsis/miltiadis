---
status: accepted
date: 2026-12-24
decision-makers: Michael Gkotsis (owner)
source: task M01-T10; ADR-0044 decided that GDAL is not bundled (no DR or PA id)
---
# Build our packs with a GDAL pinned by a lock file, and accept any GDAL 3.8 or newer from a planner

## Context and Problem Statement
The plan pinned GDAL as a container image. The builder must also run outside it, with a GDAL that the planner installed (ADR-0044). Which GDAL do our builds use, and which does the builder accept?

## Considered Options
- A container image pinned by digest.
- A set of conda-forge packages pinned by URL and SHA-256 in a lock file.
- Whatever GDAL the machine has.

## Decision Outcome
Accepted by the owner on 24 December 2026 (card "Accept the six map rules as built?"):

- Our builds, and the tests that run GDAL, use the set of `ci/gdal.lock` (GDAL 3.13.4, PROJ 9.9.1; Linux x86_64), installed by `bash ci/gdal.sh install`.
- The builder accepts any GDAL 3.8 or newer, taken from `--gdal-bin`, `MILTIADIS_GDAL_BIN` or `PATH`; imagery and the filling of holes need 3.11.
- GDAL is never shipped with the application.
- GDAL is started only through the runner, one program at a time, with no shell, a fixed environment and no network.

### Consequences
- Good, because a rebuild of our packs uses the same libraries, on a machine without containers.
- Bad, because conda-forge packages carry no signature; the hashes pin what was checked.
- Bad, because packs built with another GDAL may differ; the manifest records the versions.
- The open findings of the audit of the pinned set are in `docs/security/audit-2026-12-11.md` (addendum M01-T10).

### Confirmation
`ci/gdal.sh` verifies every hash; `probeGdal` refuses an older GDAL (`pack.gdal-too-old`). The command on a planner's machine has not been tried on Windows.
