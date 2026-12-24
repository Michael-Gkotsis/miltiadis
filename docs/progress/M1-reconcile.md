# M1 reconcile: the plan against the code after M0

Written 23 December 2026 on `milestone/m1` at 003f31e. Each row is a place where `docs/plans/M01-offline-map.md` assumes something that the code or a later decision changed. The right-hand column is what M1 builds.

## Decisions of the owner (23 December 2026, ADR-0044)

| Plan | Now |
|---|---|
| Addition A1 part 1 in M1 (question A1-7) | Its own milestone after M2, `M15-map-sheet-import.md`; M1 keeps T28 and T30 |
| Packs are built from a checkout only (review A1) | "New pack from files" in the app at M2 (M02-T26), with a GDAL the user installs. M1's builder must run with such a GDAL too, not only in a container |
| Readouts in WGS 84 only (review A4) | T39 adds ED50 MGRS and Greek Grid TM87 |
| Questions 1 to 6 of section 13.3 | The plan's proposals, told to the owner as defaults on 23 December 2026. Questions 7 and 8 stay open and block nothing |

## The plan against the code

| Plan | Code or decision | What M1 does |
|---|---|---|
| "CI", "on both systems", nightly runs | No hosted CI (ADR-0043) | Reads as `pnpm check` and `pnpm check:full` on Linux; Windows is the owner's try-out of the build |
| Section 9.4 and 10: `fast-check` arbitraries, `fc.commands` | No property library is installed; M0 uses `seededInts` (`packages/domain/src/testing/seeded-ints.ts`) | Properties and model tests use `seededInts`; no new dependency |
| Section 10.3: 10,000 float inputs per function in ten or more vector files | A one-ULP mark needs correctly rounded values; 10,000 rows of 16 bytes are 160 kB a function | T01 settles the row count and records it |
| `~pack/<mountId>/` as a mounted root | `MOUNT_NAME` in `packages/app/src/main/protocol/roots.ts` allows one segment and no `/` | T12 adds the second segment for packs only |
| Section 4.10: a pack request with no range, or several, answers 416 | `parseRange` answers `full` for both (`packages/app/src/main/protocol/range.ts`) | T12 decides in `pack-range.ts`; `parseRange` stays |
| Section 7.2 calls `onViewSettled`, extends `mount`, `onFrame`, `onFirstFrame` | `MapAdapter` already has `onMoveEnd`, `setLabel` and `panBy` with a duration | `onMoveEnd` is given the view state instead of adding a second listener for the same event |
| Section 8: rotate and tilt | M0 turned both off in `map-adapter/index.ts` | T21 turns them on |
| Open question 5: Noto Sans for labels | Inter is bundled and covers Greek (shared decisions 3.8) | Map labels use Inter; no font is added |
| Context menu built by hand; custom long press | React Aria `MenuTrigger trigger="contextMenu"` (shared decisions 2.11) | T17 uses it for controls; the map's own recognizer still tells drags from long presses |
| Section 8 shows "1 000 m" | No group separator on distances (shared decisions 2.10) | `1000 m` |
| `tests/budget.json` names M0 | M1 starts at 103 tests and 3 journeys | The milestone row moves to M1 with the allowance of test-strategy section 7 (110 tests, 4 journeys) |
| `ci/pack-builder.image` pins GDAL by a container digest | The session cannot download layers from the GitHub container registry | T10 chooses the pin; the candidate is GDAL from conda-forge by exact build and SHA-256, which needs no container |

## Library versions (npm registry, 23 December 2026)

| Package | Plan | Newest | Used |
|---|---|---|---|
| maplibre-gl | 6.21.0 | 6.23.1, 2 days old | 6.21.0 stays; 6.23 is looked at again before M1 closes |
| pmtiles | 4.5.0 | 4.5.0 (10 August 2026) | 4.5.0; one dependency, `fflate` |
| proj4 | 2.23.0 | 2.23.0 (12 November 2026) | 2.23.0, in `tools` only |
| geotiff | 3.0.5 | 3.0.5 (11 March 2026) | In `tools` only at M1 (T11) |

A package is checked in full, as `docs/security/supply-chain.md` asks, by the task that adds it.

## Taken over from M0

One instance at a time; a message after a serious background error (mockup first); recovery of `library_root`, `recent_file` and `pin`, and a backup before migration 0002 (with T15); `schemaVersion` in the diagnostics record; the laptop's benchmark run (M00-X09); the recheck of Electron 45.8.2 and Node 26.15.1 on 25 December.

## Differences found by the review (24 December 2026)

- Plan 10.2 asks that GEOTRANS differ in under 0.2 % of the MGRS file and that the test print the count. The file holds 1,674 edges on purpose, where the two programs differ most, so the whole is 0.8 %. The test asserts both counts: 19 of 20,000 random points (0.1 %) and 149 edges.
