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
- The questions Q1 to Q3, Q5, Q6 and Q9 of section 13.4.
- No check finds a style name (`var(--…)`) that is defined nowhere. Two had slipped in by 25 December 2026 and are mended. A check for it is a change to a gate, so the owner decides (section "Ask the owner first" of `AGENTS.md`).
- Map sheets: whether M15-T03 and T09 fall away, since GDAL does their work (`M15-reconcile.md`), is the owner's to say. A PDF made by CorelDRAW itself is untried.
- The list of files that a package may hold names those of the PDF reader now (`packages/tools/src/release/archive.ts`); it follows from the dependency that the owner approved on 25 December 2026.
- The sum of all tests and journeys planned from M0 to M14 is above the caps of the test strategy (1,250 and 40). M2 took 307 and 13 with the owner's cards. Whether the caps rise or later milestones get fewer is the owner's to say.
- Mouse and touch journeys together took 906 s of the 880 s that `tests/budget.json` gives them (26 December 2026, 40 of 40 passed).
- Mutation testing takes 27 minutes now, more than the header of `ci/full-check.sh` says of any part but one. The header is part of a gate, so it changes with the owner's yes.
- A joined pack does not take along the map sheets of its packs; they are brought in once more.
- What each later plan finds in M2 stands in [after-M2.md](../plans/after-M2.md).

### For the owner to decide

- 2,000 files in one pack where the plan said 10,000 (T184). The coordinator chose it on 26 December 2026, on the owner's words "If that is what it takes, i am note sure", as long as no quality is lost; it is not an explicit yes, and easy to change later. More files go into a second pack, which the map shows beside the first.
- The model assumption `TER-EXPOSURE-V1` (ADR-0081) and the decision records that still say "proposed".
- What could make the map in 3D lighter on a weak computer, with its price in the look: section "Slower than it needs to be" of [ground-3d-M2.md](../performance/ground-3d-M2.md). Pictures come first.
- The limits of the map sheet benchmark (180 s, 60 s, 1,024 MiB) are those of the M1 plan, section 5.6.
- Names of permissive licences that joined the list with GDAL: Qhull, Info-ZIP, libtiff, ZPL-2.1, MIT of argparse, the ISC-like one of LRUCache11.
- Reading long sheets of source notices: over some 1,600 letters they are printed very small.

### Known limits

- Place search looks in the open pack only. Building counts of a joined pack are sums.
- A video over more than 12 packs draws the 12 nearest. In a library of more than 12 packs, old ones can take the places of new ones when the map is far out.
- A drawing across the 180th meridian goes the long way round. Printing works north of the equator only, and prints the map flat.
- Buildings over 63.5 m are cut at that height in a pack; the window says so.
- The steepest part of a line is the steepest stretch of about 100 m.
- "Length in seconds" in the studio goes back without a word when it is shorter than the last step.
- After "Bring in drawings" the map does not go to them. After a reload without drawings the whole pack is shown, not the last view.
- A print of several packs names only the open pack under "Map".
- With a French keyboard, Ctrl+Q closes the application until the measuring tools are loaded.

### Tried by nobody yet

Real Windows: the recycle bin, the print dialog, videos and touch. A real printer. Packs on removable and shared drives.
