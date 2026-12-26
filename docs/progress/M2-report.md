# M2 report: terrain analysis

For the close of M2. The results of the checks are in `milestones/M02.tasks.json`, the differences from the plan in [M2-reconcile.md](M2-reconcile.md), the figures in [terrain-M2.md](../performance/terrain-M2.md) and the demo in [M2-demo.md](../demos/M2-demo.md).

## What the plan had not verified (section 13.2)

| Point | Answer |
|---|---|
| Horn's method as GDAL's default slope operator | It is: `gdaldem slope` uses Horn unless `-alg` says otherwise. Our bands are compared with values worked out separately in Python, not with GDAL |
| The signature of MapLibre's custom layer | Used as MapLibre 6.21 types it (`shared/map-adapter/analysis/`); drawn in `terrain.journey` |
| WebGL uploads from views on shared memory | Refused by WebGL. Rows are copied through a buffer of our own (ADR-0067) |
| A validator that restricts the features of a module | None is pinned, and Node's takes relaxed SIMD. A parser of our own holds the module to the allowed set (`packages/tools/src/kernels/check-module.ts`) |
| How Windows charges a large shared memory | At once, when it is reserved. The memory class is one lower there. Not tried on real Windows |
| `cargo test` natively on Windows | Not run: there is no hosted CI and no Windows here (ADR-0043) |
| `geotiff` 3.0.5 | Not used. GDAL ships in the application and reads every format (Q8) |
| A Zstandard decoder without an allocator | None found. The one looked at needs an allocator, so grid tiles stay DEFLATE (ADR-0059) |
| The time and frame figures of section 5.3 | Taken on the build machine. The reference machine is open |

## What stays open

- The reference machine: every wall-clock budget. `terrain.viewshed.r2-2km` is the one at risk.
- Real Windows: the owner tries the installer.
- Five nights of fuzzing: nothing runs at night without hosted CI. `kernel:fuzz` runs by command.
- Kernel captures written by the application: the setting has no effect yet.
- The questions Q1 to Q6 and Q9 of section 13.4.
- No check finds a style name (`var(--…)`) that is defined nowhere. Two had slipped in by 25 December 2026 and are mended. A check for it is a change to a gate, so the owner decides (section "Ask the owner first" of `AGENTS.md`).
- Map sheets: whether M15-T03 and T09 fall away, since GDAL does their work (`M15-reconcile.md`), is the owner's to say. A PDF made by CorelDRAW itself is untried.
- The list of files that a package may hold names those of the PDF reader now (`packages/tools/src/release/archive.ts`); it follows from the dependency that the owner approved on 25 December 2026.
- The sum of all tests and journeys planned from M0 to M14 is above the caps of the test strategy (1,250 and 40). M2 took 307 and 13 with the owner's cards. Whether the caps rise or later milestones get fewer is the owner's to say.
- Mouse and touch journeys together took 906 s of the 880 s that `tests/budget.json` gives them (26 December 2026, 40 of 40 passed).
- A joined pack does not take along the map sheets of its packs; they are brought in once more.
- What each later plan finds in M2 stands in [after-M2.md](../plans/after-M2.md).
