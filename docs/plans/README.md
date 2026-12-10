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
| `test-strategy.md` | Lean test strategy: guard tags, test budget, hot-path depth, run tiers (adopted 10 December 2026; overrides STD-TEST and each heading 10 where they differ) | Opus |
| `research/R1` to `R5` | Research the plans cite | Fable |
| `research/R6-corel-libreoffice-map-import.md` | Map import from CorelDRAW, LibreOffice Draw and their exports, with georeferencing (10 December 2026); applied as "Addition A1" in M1 and M4, cross-referenced in M2, M6 and M14, binding part in shared decisions 3.10 | Opus |

## How to use them
- Read `00-shared-decisions.md` first, then the plan for the milestone being built.
- Each plan's heading 1 lists every change against the approved build plan; heading 13 lists its open questions for the owner and what it assumed about neighbouring plans.
- Each plan's first work task reconciles those assumptions against the code that exists by then.

## Known points to reconcile between plans
The plans for M9 to M14 were written in parallel, and several earlier ones were finished after their neighbours. No full line-by-line cross-check has been done. These points are known:

1. **Memory layout versions.** M2 defines the shared Wasm memory layout; M7 places the entity store in it; M8 moves to layout v3 (sim reservation 4 to 32 MiB, tile pool offset moved); M9 gives the simulation its own separate memory; M10 names layout v4. The final layout table should be written once, at M8, and the M2 and M7 offsets updated to match.
2. **M8 changes requested by later plans.** M9: command script v2 with `atTick`, run id v2, `MOVE-JOIN-V1`. M12: `GZM-V1` block-wise gzip objects, the scenario bundle stored with the run, summary v2 with key events. M13: reset-for-replication, tick observers, movable sim memory base, run spec v2. M10: snapshot v2, manifest and summary v2. These should be folded into M8 before it is built so that its formats are not revised four times.
3. **Version numbers claimed twice.** Summary v2 and run spec v2 are each defined by more than one of M10, M12, M13; snapshot v2 (M10) and v3 (M11). Assign final numbers in build order.
4. **Decision record numbers** are provisional everywhere after ADR-0031; assign in merge order.
5. **Indexer folder name**: M3 says `main/storage/indexer/`, M1, M2 and M8 say `indexers/`.
6. **Batch gate on 4 cores.** M13 estimates 0.22 ms per tick against the 0.16 ms that three workers need; the 6-core gate should pass. M8's dense 100 ms tick needs two helper threads. Both are flagged for measurement at M8.
7. **Red cell and memory.** M9 keeps the simulation in a renderer-side worker with its own memory; M11 moves red-cell runs to the utility process and replaces the renderer at handover. The M9 host interface must allow both.
8. **M6 500 ms range card gate** is met on the draft tier only; the reference tier takes about 4 s for nine cards (estimate).
9. **Map import (Addition A1).** M1 now owns the `~import/<token>` mount, the atomic store pattern and `geotiff` in the app, moves the PMTiles header and directory code from `tools` to `domain/pmtiles`, gives the transverse Mercator an ellipsoid parameter, and creates M3's `UserText` in `domain/src/schemas/text.ts`; M2's sections 2 and 4.16, M3's schema file and M4's work breakdown (new tasks T25 to T30) still describe the earlier state and are reconciled by each plan's first work task (M2 has only a cross-reference note in section 3.10 so far).
10. **Test strategy.** `test-strategy.md` (adopted 10 December 2026) changes STD-TEST-04, -07, -09 and -10, the build-plan touch rule on pull requests, M0 sections 10.4 and T04, T25 and T30, M2 heading 10 (kernel sets, property run count, the `ts` rerun) and M5 and M8 heading 10 (kernel sets). Its section 6 lists the changes C1 to C11, and its section 7 gives each milestone's allowance.

## Open questions for the owner
Each plan lists its own under heading 13 (about 85 in total). The ones that block the start of M0: application name and identity, the reference machine and who runs the hardware probe on it, supported Windows and Linux versions, the CI service, and whether a discrete GPU is assumed on the 8 GB target.
