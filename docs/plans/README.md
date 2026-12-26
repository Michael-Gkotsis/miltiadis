# Technical plans: index

Written 9 and 10 December 2026. One technical plan per milestone, each with the same 14 headings (outcome, architecture, data design, algorithms, performance design, patterns, interfaces, user interface, standards and comments, tests, security, work breakdown, risks, exit checklist).

| File | Milestone | Written by |
|---|---|---|
| `00-shared-decisions.md` | Decisions binding on every plan | main session |
| `M00-foundations.md` | M0 Foundations | Fable |
| `M01-offline-map.md` | M1 Offline map | Fable |
| `M02-terrain-analysis.md` | M2 Terrain analysis | Fable (1 to 8), Opus (9 to 14) |
| `M03-scenario-and-forces.md` | M3 Scenario and forces | Fable |
| `M04-graphics-and-courses-of-action.md` | M4 Tactical graphics and courses of action | Opus |
| `M05-mobility-and-routes.md` | M5 Mobility and routes | Fable (1 to 3), Opus |
| `M06-planning-workflow-and-products.md` | M6 Planning workflow and products | Fable (1 to 2), Opus |
| `M07-rehearsal-mode.md` | M7 Rehearsal mode | Fable (1 to 3), Opus |
| `M08-headless-simulation-core.md` | M8 Headless simulation core | Opus |
| `M09-simulation-in-the-app.md` | M9 Simulation in the app | Opus |
| `M10-adjudication-machinery.md` | M10 Adjudication machinery (software only) | Opus |
| `M11-opposing-force.md` | M11 Opposing force | Opus |
| `M12-replay-and-review.md` | M12 Replay and after-action review | Opus |
| `M13-batch-runs-and-analytics.md` | M13 Batch runs and analytics | Opus |
| `M14-tactics-library-packaging-hardening.md` | M14 Tactics library, packaging, hardening | Opus |
| `M15-map-sheet-import.md` | Map sheet import, built inside M2 (split from M1 on 23 December 2026) | Opus |
| `M16-neighbouring-packs.md` | Neighbouring packs as one map and joined packs, built inside M2 (Stop B of M2, 25 December 2026) | Opus |
| `M17-buildings-in-towns.md` | Buildings in the heights of towns, built inside M2 if its measurement speaks for it (25 December 2026) | Opus |
| [The end of M2](00-shared-decisions.md) (2.23) | After M18, M16, M15 and perhaps M17: one performance pass, later plans brought up to date, one review of everything | |
| `M18-more-source-files.md` | JPEG 2000, laser point clouds and heights from points and contour lines, built inside M2 (25 December 2026) | Opus |
| `map-projects.md`, `map-finish.md` | Saving of map work and the two parts; what moved from M3 to M6 into M2 and M15 (25 December 2026). Binding | Opus |
| `after-M2.md` | What M3 to M14 find after M2: names, packs, window, limits (26 December 2026) | Opus |
| `test-strategy.md` | Lean test strategy: guard tags, test budget, hot-path depth, run tiers (adopted 10 December 2026; overrides STD-TEST and each heading 10 where they differ) | Opus |
| `research/R1` to `R5` | Research the plans cite | Fable |
| `research/R6-corel-libreoffice-map-import.md` | Map import from CorelDRAW, LibreOffice Draw and their exports, with georeferencing (10 December 2026); applied as "Addition A1" in M1 and M4, cross-referenced in M2, M6 and M14, binding part in shared decisions 3.10 | Opus |
| `research/R7-outcome-models.md` | Open outcome-model families for M10 (structure, sources, licences, fit; no parameter values). Owner adopted per-pair attrition rates, outcome tables with modifiers and the suppression counter on 10 December 2026; aggregate Lanchester only as an M13 cross-check. M10 is not yet updated for it (foundation review L1) | Opus |

## How to use them
- Read `00-shared-decisions.md` first, then the plan for the milestone being built.
- Each plan's heading 1 lists every change against the approved build plan; heading 13 lists its open questions for the owner and what it assumed about neighbouring plans.
- Each plan's first work task reconciles those assumptions against the code that exists by then.

## Known points to reconcile between plans
The plans for M9 to M14 were written in parallel, and several earlier ones were finished after their neighbours. No full line-by-line cross-check has been done. These points are known:

1. **Memory layout versions.** Reconciled 10 Dec 2026: the version history (v1 M0, v2 M2, v3 M5, v4 M7, v5 M8, v6 M10; M13's batch arrangement of v6 with its own hash) and the final layout table are in M8 section 3.8; M2, M5, M7, M9, M10 and M13 cite it.
2. **M8 changes requested by later plans.** Reconciled 10 Dec 2026: the command script with `atTick`, `RUNID-V1`, `MOVE-JOIN-V1`, `GZM-V1`, the stored scenario bundle, the key-event, lineage and index fields, binding overrides, `batchRef`, `resetForReplication`, tick observers, `simBase` and the snapshot section registry are M8's formats (M8 sections 3.1, 3.2, 3.6, 3.7, 4.7, 7.1); M9, M12 and M13 now use them and keep only their own behaviour. M10's adjudication content stays in M10 as the v2 formats.
3. **Version numbers claimed twice.** Reconciled 10 Dec 2026: final numbers in build order are in M8 section 3.11 (run spec, manifest and summary v1 M8, v2 M10; `SNP1` v1 M8, v2 M10, v3 M11; command script v1 M8). M12 and M13 add no run-format version.
4. **Decision record numbers** are provisional everywhere after ADR-0031; assign in merge order.
   **Reconciled 10 Dec 2026:** the rule is in shared decisions section 4 (numbers above ADR-0031, and M3's colliding 0030 and 0031, are working numbers assigned in merge order); M3 and M4 mark theirs as working numbers; nothing renumbered.
5. **Exact packs (25 December 2026, M2 section 1.9).** Packs have finer cells than the figures of these plans assume, and the finest cell differs from pack to pack. The first task of each plan checks its own figures against an exact pack of 100 km: M5 the land-cover summary of a whole pack and the level at which a search starts (its figures are for 20 km); M6 and M7 the cell that a product states; M8 and M13 the level that `VIS-LEVEL-V1` picks, which can differ between an exact and a smaller pack of one area. Such packs have different content hashes, so a scenario or a run names one of them, and opening it on the other names the answers that changed.
6. **Indexer folder name**: M3 says `main/storage/indexer/`, M1, M2 and M8 say `indexers/`.
   **Reconciled 10 Dec 2026:** `main/storage/indexers/` everywhere (M2, M3, M4, M6, M11, M14 aligned; M11's doctrine indexer file name matches M6).
6. **Batch gate on 4 cores.** M13 estimates 0.22 ms per tick against the 0.16 ms that three workers need; the 6-core gate should pass. M8's dense 100 ms tick needs two helper threads. Both are flagged for measurement at M8.
   **Reconciled 10 Dec 2026:** reference machine (Ryzen 7 3700U, 4 cores and 8 threads, Vega 10, Pop!_OS 22.04) recorded in shared decisions 2.9 and 3.5 and M0 3.1 and 5.2; worker counts use physical cores; gates unchanged, measured at M8 on that machine, a miss goes to the owner (M8, M13).
7. **Red cell and memory.** M9 keeps the simulation in a renderer-side worker with its own memory; M11 moves red-cell runs to the utility process and replaces the renderer at handover. The M9 host interface must allow both.
   **Reconciled 10 Dec 2026:** M9 2.4 and 7.2 define the `SimHost` port with `WorkerSimHost` (M9) and `UtilitySimHost` (M11); M11 2.3 and 13.2 say the same.
8. **M6 500 ms range card gate** is met on the draft tier only; the reference tier takes about 4 s for nine cards (estimate).
   **Reconciled 10 Dec 2026:** M6 5.1 gates the draft tier and adds a reported reference-tier measure; whether the gate may be read as draft-only stays owner question M6 13.3 item 1, so no gate is weakened.
9. **Map import (Addition A1).** M1 now owns the `~import/<token>` mount, the atomic store pattern and `geotiff` in the app, moves the PMTiles header and directory code from `tools` to `domain/pmtiles`, gives the transverse Mercator an ellipsoid parameter, and creates M3's `UserText` in `domain/src/schemas/text.ts`; M2's sections 2 and 4.16, M3's schema file and M4's work breakdown (new tasks T25 to T30) still describe the earlier state and are reconciled by each plan's first work task (M2 has only a cross-reference note in section 3.10 so far).
   **Reconciled 10 Dec 2026:** M2 2.2, 2.5, 3.10, 4.16 and 11 use M1's mount, store pattern and `geotiff`; M3 imports `UserText` from `schemas/text.ts`; M4 section 12 lists T25 to T30.
10. **Test strategy.** `test-strategy.md` (adopted 10 December 2026) changes STD-TEST-04, -07, -09 and -10, the build-plan touch rule on pull requests, M0 sections 10.4 and T04, T25 and T30, M2 heading 10 (kernel sets, property run count, the `ts` rerun) and M5 and M8 heading 10 (kernel sets). Its section 6 lists the changes C1 to C11, and its section 7 gives each milestone's allowance.
   **Reconciled 10 Dec 2026:** C1 to C11 folded into M0, M2, M3, M4, M5 and M8, the STD-TEST note in R1, every plan's heading 10 allowance line, the M0 tasks file and the milestone-close skill and reviewer; open points remain on journey counts per plan and run counts outside C8.

11. **M1 as it was built** (checked 24 December 2026). What the changes and the polish of M1 and the pack decisions of ADR-0057 mean for M2 to M15 is in `../reviews/2026-12-24-m1-effects-on-later-plans.md`. Decided points are folded into the plans. The owner decided on drawings, keys and the coordinate system the same day (shared decisions 2.16). Two wait for the start of M2: the conversion of elevation files (Q8) and the test allowance of M2 and M15 (Q9).

## Open questions for the owner
Each plan lists its own under heading 13 (about 85 in total). The ones that block the start of M0: application name and identity, the reference machine and who runs the hardware probe on it, supported Windows and Linux versions, the CI service, and whether a discrete GPU is assumed on the 8 GB target. **Answered at Gate 0 (10 December 2026, shared decisions 2.9 and 3.5):** the application name (Miltiadis); the reference machine (the owner's AMD Ryzen 7 3700U laptop, probe run by the owner with the agent's guidance or through Remote Control); supported systems (Windows 10 21H2 and 22H2 including LTSC 2021, Windows 11, Ubuntu 22.04 LTS and later, x64 only); and graphics (integrated assumed, hardware WebGL2 the floor). **Answered by the foundation review (10 December 2026, shared decisions 2.10):** npm scope `@miltiadis`, application id `gr.miltiadis.app`, CI on GitHub Actions in the public repository (Linux in an `ubuntu:22.04` container on `ubuntu-24.04`, Windows on `windows-2022`). **Still open:** whether a GPU runner is possible.

**Raised by the reconcile pass of 10 December 2026 (points 1 to 3):**
- **Branch run id.** M8's `RUNID-V1` (folded from M9) gives branches a random suffix; M12 3.6 defines a deterministic `BRANCHID-V1` with its own test vector, and says it yields to an M9 rule if one exists. Retire `BRANCHID-V1` (and move its vector to a `RUNID-V1` branch case), or keep it for branches and narrow `RUNID-V1` to `app` and scripted CLI runs? Both texts are left as written until the owner decides.
- **`SimHost` port (point 7).** M9 now defines a `SimHost` port (M9 2.4, 7.2, task T03) that M11's utility-process host implements: a new agreed interface for the owner to accept (M9 13.3 question 7).
- **Kernel ABI at M7.** M7 adds the export `sk_store_checksum` to `abi.json` but states no ABI version; M5 is ABI 4 and M8 is ABI 5 (each one higher since M2 took 3 for T63). Does M7 raise the ABI to 5 (then M8 is 6 and M10 is 7), or does it ride on ABI 4?
