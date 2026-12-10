# Foundation review, 10 December 2026: what we have and what we lack

Asked by Michael (10 December 2026): after Gate 0, the map fixtures and the R7 outcome-model research, review the whole foundation for the best possible build. Scope: build plan, shared decisions, 15 technical plans, research R1 to R7, map fixtures, design system, mockups, delivery kit (`.claude/`, tasks files, generator), test strategy and STATUS.md.

Method: five independent reviewers (Fable, high effort), one slice each, then a merge and spot checks against the repository and project memory by the thread session. Library versions were checked against the npm registry and release pages on 10 December 2026. Hooks were run in a scratch copy. All 20 mockups and 28 design-system previews were built and audited in Chromium. Nothing in the plans was changed by this review.

Detail files in this folder:
- `part-D-delivery-and-m0.md`: delivery process, kit, CI and M0 readiness (17 items)
- `part-A-m1-m4.md`: map, terrain, scenario and graphics (15 items)
- `part-S-m5-m9.md`: mobility, products, rehearsal and simulation core (11 items)
- `part-L-m10-m14-and-product.md`: adjudication machinery, opposing force, replay, batch, packaging and whole-product needs (20 items)
- `part-U-design-and-ui.md`: design system, mockups and their fit to the plans (13 items)

## 1. Verdict

The foundation is unusually strong for a project with no code yet. The determinism design, the formats, the security of imports, the test discipline and the delivery loop are all build-ready. Every pinned library version equals the current release.

What we lack falls into seven groups. Three of them must be settled before M0 starts, because M0 bakes them in:

1. **Delivery infrastructure is not real yet.** `main` is not protected yet, CI is not designed, and the Stop hook can trap an agent. (Update, 10 December 11:51: Michael made the repository public, which gives free Actions minutes on standard runners and free rulesets, so the plan and budget part of D1 is resolved; see D1 and P1.)
2. **Decisions already taken are not written where agents read.** React Aria, MIL-STD-2525E, the amendment acceptances and R7 live in memory, the design folder or the project folder, not in the plans.
3. **No posture for sensitive data.** Real capability values will sit unencrypted and unmarked in every bundle, run, journal and export.

Four groups land later but need decisions or reserved fields early:

4. **A planner cannot load their own area.** The pack builder is a developer command; Greek data sources and ED50 grid readout are missing.
5. **M10 has not absorbed R7,** and the M8 formats must reserve fields for the rate model before they freeze.
6. **The product around the engine is thin.** No user validation sessions, no user guide plan, no plan exchange between machines, an incomplete order package, one theme.
7. **Schedule and budgets need re-basing.** M1 is about twice an XL; the 500-run batch gate misses on paper; 1 m terrain is not 1 m in large runs.

Count: 76 items across the five parts. After merging duplicates and correcting three items that project memory already settles (section 5): 75 distinct items: 5 Critical, 33 High, 37 Medium or Low. After the repository went public: D1 drops to High (ruleset still to create) and P1 is added, so 4 Critical, 35 High. About half need an owner decision; each has a recommended default.

## 2. What we have (ready to build on)

- **Current, pinned stack.** Electron 45.7.0 (Chromium 156, Node 24.23), Vite 8.4.2, React 19.3.1, TypeScript 7.0.2, Vitest 5.1.2, Playwright 1.65.2, Rust 1.100.1, maplibre-gl 6.21.0, pmtiles 4.5.0, geotiff 3.0.5, pdfjs-dist 6.5.438, proj4 2.23.0, mil-sym-ts-web 2.11.1. All equal the registry's latest today.
- **A determinism design that can be proven.** Integer recorded paths, addressed Threefry draws (all three known answers independently re-computed and matching), total-order comparators, a digest matrix over four runtimes and two systems, `sim:diff` to the first differing tick.
- **Strong verification.** Fast engine against a naive reference engine, cache on equals cache off, snapshot and continue, perception no-leak tests, a step-size study.
- **Formats reconciled once.** Memory layout versions, run formats, snapshot sections and version numbers in build order (plans README points 1 to 10).
- **Geodesy and Greek sheets for import.** Own transverse Mercator, UTM, MGRS; ED50 and TM87 parameters match epsg.io; the ED50-typed-as-WGS 84 trap is designed against.
- **Secure import design.** Sandboxed import window, single-use mounts, pdf.js hardening, a hostile-file corpus, and 35 public fixtures with hashes, licences and control points.
- **An adjudication contract that hosts outcome tables and umpire rulings today,** with honest placeholder handling (banner, `fictional` flag, wording lint).
- **A delivery loop with teeth.** Session routine, start, task and close skills, an independent reviewer that must reproduce evidence, an edit guard that blocks rewording tasks and unevidenced passes, tasks files that regenerate identically from the plans.
- **A lean test strategy** with ceilings, guard tags and tiers, already folded into M0.
- **A coherent, approved look.** 20 screens and 28 components on one token set; zero failing contrast pairs; Greek upper case and Inter's Greek coverage verified.

## 3. Gaps by priority

Ids point into the part files. "Owner" marks items that need Michael's decision; each has a recommended default in its part file and in section 4.

### Tier 1: before M0 starts

| Id | Impact | Gap | Fix | Owner |
|---|---|---|---|---|
| D1 | High (was Critical) | `main` is unprotected (API, 11:52). The repository is now public (Michael, 10 December 2026), so rulesets and standard Actions runners are free; the plan and minutes problem is gone. | Create a ruleset on `main`: pull request required, required status checks once T02 adds CI, no force push, no deletion. Michael's action (agents cannot write rulesets here). | Yes (one action) |
| P1 | High (new) | A public repository publishes everything pushed: plans, issues, commit author emails, and anything an agent commits by mistake. It also accepts pull requests from forks, which run Actions. | (a) A standing rule and a CI check: no real capability values, real unit data, national terrain data or markings ever enter the repository; capability CSVs in the repo must carry the `fictional` flag. (b) Actions: require approval for all outside contributors, never `pull_request_target` with checkout of fork code, no secrets in PR workflows, `permissions: read-all` by default. (c) Agents merge only their own PRs. (d) Owner choice: keep a no-reply commit email for future commits. | Yes (a, d) |
| D8 | High | The Stop hook exits 2 even when `stop_hook_active` is true, so with a red tree an agent can never stop to ask the owner. It also skips code in new untracked folders. Both reproduced. | Exit 0 with a warning on the second pass; use `--untracked-files=all`; name `check:changed` in M0 T01. | No |
| D9 | High | Nine milestones (M0 included) have no closing owner-stop row, so `approvedBy` is never enforced; setting `status: approved` passes the guard. Re-running the generator wipes progress. | Generator emits an `Mxx-Close` owner stop for every milestone; the hook requires `approvedBy`; add merge and `--check` modes. | No |
| D4 | High | T01 needs the npm scope, installer identity and database `application_id`, yet STATUS says nothing blocks M0. | Confirm `@miltiadis`, an app id, a database id, unsigned until signing is set up. | Yes |
| D6 / U1 | High | React Aria Components (Michael's card, 10 December) is written only in `docs/design`. No plan, versions table, licence list or CSP spike names it; M1, M3, M4 hand-build ARIA. `usePress` injects a `<style>` element that `style-src 'self'` blocks. | Record it in shared decisions 3.8 and the versions table (1.23.0 today); extend spike S-11 to a React Aria dialog and popover under the CSP; T16 builds on it; use `MenuTrigger trigger="contextMenu"` instead of the custom long press. | No (already decided) |
| D5 | High | T06 must write ADR-0001 to 0031 from the design proposal and amendments, which are not in the repository. | Export the approved design proposal into `docs/decisions/sources/`; record PA-1 to PA-10 as accepted (Michael, 9 December 2026). | No (already decided) |
| L11 | Critical | No data-handling posture: only an 80-character app banner; real capability values with sources would sit unencrypted in bundles, run stores, journals, the catalogue and exports. No export log, no sanitised export. | One decision record: (a) host full-disk encryption is a precondition, shown in About; (b) a marking field per scenario that outranks the app banner on every output; (c) an append-only export and import log; (d) a "release copy" export with placeholders; (e) a residue purge test. Marking field at M3, log at M6, release copy at M12. | Yes |
| D14 / A10 | Medium | The licence allow-list rejects tools the plans require (axe-core and lightningcss MPL-2.0, caniuse-lite CC-BY-4.0, Inter OFL-1.1, `pako` Zlib under `geotiff`). | Strict list for shipped code plus Zlib; a wider named list for development-only tools; OFL-1.1 for fonts. | Yes |
| U7 | High | One dark theme with a light map; no day, night or low-light use is decided. Retrofitting themes over 84 tokens is costly. | Decide now. Default: dark now, a day theme at M3, a dimmed night map style at M2; split primitive and semantic tokens at M0 whatever the choice. | Yes |
| U9 | Medium (safety) | Number format has three conflicting rules; "1,200 m" on a mockup reads as 1.2 m to a Greek planner. | One rule: ranges, grids, mils and scales never use a group separator; decimal mark by language. Into STD-I18N-04 and the mockups. | Yes |
| — | Medium | R7 is not in the repository; the project-folder R6 (with fixture evidence) is newer than the repository copy. | Synced in this pull request. | Done |

### Tier 2: inside M0

| Id | Impact | Gap | Fix | Owner |
|---|---|---|---|---|
| D2 | High | The `ubuntu-22.04` runner is deprecated; brownouts from 23 March 2027, removed 17 April 2027 (inside M1 or M2). No Windows image is named. | Linux jobs in an `ubuntu:22.04` container pinned by digest on `ubuntu-24.04`; `windows-2022` for PRs. Amend shared decision 2.9. | Yes (amends 2.9) |
| D3 | High | CI is not designed: no triggers, caches, job graph or tier for task pushes to `milestone/**`; nightly and offline jobs have no owner. The 10-minute tier only fits as a cached parallel graph. | A CI design section in M0 before T02; exit item "10-minute tier p50 within 10 minutes over the last 10 runs". | No |
| D7 | High | Reference-machine gates have no runbook; behaviour off that machine is undefined; Windows has no reference machine. | Two gate modes (counters off-machine, full with `--ref`); `docs/runbooks/reference-machine.md`; T29 becomes an owner stop; Windows timings reported, not gated, until M14. | Yes |
| S1 | High | The 500-run batch gate misses on the plans' own arithmetic (413 s against 300 s), is first measured at M8 after formats freeze, and every estimate comes from cloud VMs with no derating for a 15 W chip. | Add the kernel probe loops and a 5-minute, 3-worker sustained run to the M0 hardware probe; publish one derating factor and restate M5, M8, M9, M13 figures. | Yes (at M8 Stop A) |
| U2 | High | No single token source or build path: `tokens.py` is Python, mockups hold 781 literal colours, nothing feeds MapLibre styles, canvas charts or print. | One committed `tokens.json` (Design Tokens format); a generator writes `tokens.css` and typed `tokens.ts`; `tokens.py` loads it; CI fails on stale output. | No |
| U3 / U4 | High | No milestone owns the top bar; ten mockup tabs do not match nine routed pages; six screens are unreachable. With Greek labels 2 to 4 tabs clip at 1280 to 1440 px; the fit check arrives only at M14. | A navigation map in shared decisions with a revised top-bar mockup; minimum window 1280 by 720; Greek build of the mockups; move the clipped-text walker to M3. | Yes (mockup) |
| U6 / U5 | High | No empty, loading, error or disabled state in any screen; about 25 promised surfaces have no mockup (georeference workspace, Settings, open and save, red cell handover, branch dialog, tactic record and apply); the component set lacks progress, tooltip, select, tree, toast, tabs. | A "mockup debt" table with the milestone each is due; "mockups for this milestone approved" as a milestone-start check; one states board per screen family. | Yes, per screen |
| D10–D13, D15, D16, U8, U10, U11, S10, S11 | Medium | Pins younger than the 7-day release-age rule; edit-guard holes; loose and missing permission rules; Stryker has no task; the test budget does not close at its ceilings; no setup script; mockups break 44 px in 19 places; fonts not bundled (JetBrains Mono has no Greek Extended); no system touch contract; no Rust sort-tie rule. | See part files; each is under a day. | No |

### Tier 3: before a named later milestone

| Id | Impact | By | Gap | Fix | Owner |
|---|---|---|---|---|---|
| A1 | Critical | Decide before M1 T10; deliver M2 | A planner cannot build a pack for their own area: the builder needs a checkout, pnpm, a container and GDAL; in-app import is one pre-warped elevation file. | Ship the builder as an installed command with documented GDAL, or an in-app "New pack from files" over a user-installed GDAL; acceptance item "build a pack for a new area on a machine with no repository". | Yes |
| A5 / A14 | High | Before M1 | M1 with the map-import addition is about 75 to 88 days, twice an XL, in front of M2's critical-path risk; part of it is over-engineered (bit-identical fits in 120 orders, app-versus-tools hash parity, a second import path). | Keep about 10 days of shared plumbing in M1; run the rest of part 1 after M2; drop the parity path (saves 8 to 10 days); define S, M, L, XL in days. | Yes |
| A2 / A3 / A4 | High | M1 to M2 | No named terrain sources or licences (Hellenic Cadastre lidar, EEA-10, land cover, canopy recipe); GLO-30 (a surface model) placed as bare earth; mixing a national EPSG:2100 patch with a global base is refused; readout and grid are WGS 84 only, about 190 m off an ED50 sheet with no warning. | `docs/data/sources.md` with recipes and `surfaceKind`; vertical datum key list with a rule table; one `coordinateReference` setting for readout, go-to, overlay and prints, datum always printed. | Yes (data access, scope) |
| A7 | Medium | M3 T03 | The scenario freezes SIDC version digits. MIL-STD-2525E is decided (not APP-6); the library offers 2525E and 2525E Change 1. | Record the choice in shared decisions; store `symbolStandard` in the scenario; generate the M4 coverage table from the library's own list (A9). | Small (2525E or 2525E Ch1) |
| A6 | High | M4 start | Map import part 2 has a table and six task rows, no design, tests, budgets or exit items. | Write its subsections under M4's headings before M4 starts. | No |
| S4 | High | M6 T01 | M6 cannot produce a full order package: field keys never listed, no store for casualty evacuation or signal plans, one `order` kind (no warning order), no sync-matrix print, PDF only, platoon only. | List every field key; add phases, decision points, graphics, routes as collections; a plan-sections store; template key; sync-matrix and decision-point products; an editable export; ask which company and battalion products are needed. | Yes |
| S5 | High | M5 list, M8 table | "Every model assumption is visible and editable" is not met: about 20 named engine assumptions are code constants; M5 to M9 cite a panel built only at M10. | A read-only assumptions list at M5; numeric assumptions move to an editable `engine-parameters` table inside the assumption hash. | Yes |
| S2 / S3 | High | M8 Stop A, M9 exit | Simulation terrain level follows host memory: 10 km square runs at 2 m, 20 km at 4 m, against "20 x 20 km at 1 m"; results differ by memory class. Dense 10x is gated only headless with two helpers. | Make the level an explicit run input chosen from the run area, shown on every result; add a resolution study; one thread table for 4 cores; gate dense 10x in the app or accept it as headless. | Yes |
| L1–L5 | Critical / High | Decide before M8 Stop A; build at M10 | M10 has no mention of R7; no trigger can host a sustained per-pair rate process; exposure is one tick only; parameters cannot be tables keyed by runtime class; per-pair requests break the tick and batch budgets. | Add R7 tasks to M10 (slot list, table templates, three structural placeholder modules); reserve at M8 the pair engagement state, accumulated exposure and table-parameter shape; compact per-slot records by default. Software machinery only; values stay Michael's. | Yes (selection rule) |
| S6 / L13 | High | M8, M9, M6/M10/M12 | No face-validity step, credibility record or track comparison, though the accuracy plan promises them; no session with representative users anywhere. | Simulated arrival against the route estimate gated at M8; three scripted sessions with a platoon leader or staff officer after M6, M10 and M12, findings in `docs/validation/`. | Yes (who, tolerance) |
| L12 / L17 | High | Decide M0; first signed installer M1 | "Built offline" and "time-stamped signature" conflict; certificates now last at most 460 days; air-gapped Windows lacks current roots; hardening is stacked in M14. | Offline build plus a networked sign-and-timestamp step; clean install on a never-online VM from M1; SBOM and signing at every milestone close. | Yes |
| L14 / L15 / L16 | High | From M1, M3, M10 | User guide is one unsized M14 task; no exchange of plans between machines (fork rule, hand-off package, applying one capability set to many scenarios); the owner cannot see which table cells a module needs. | A guide chapter per milestone from the demo script, bundled behind Help; parent-hash lineage at M3, hand-off export at M6; blank capability templates and completeness per module at M10. | L15 scope |
| S7 | Medium | M7 start | M7 to M9 seam rework: sim memory created in terrain memory then moved; M8's schedule omits M7's `move.resolve`; ABI number at M7 open. | One reconcile pass before M7; separate sim memory from M7; any `abi.json` change raises the ABI. | ABI rule |
| A11 / A12 | Medium | Rule at M0, files by M1 T38 | No CorelDRAW-made export or Greek sheet in the fixtures; no rule for how fixtures enter git given C2PA byte changes and 39 MB. | Commit the 29 small files (0.8 MB) from source bytes, never the C2PA copies; fetch the six large files by URL and hash outside PR CI; GPL or MPL fixtures in tests only. Someone with CorelDRAW exports the synthetic sheet. | Item 5, CorelDRAW access |

### Cuts that free time (no loss to the result)

| Id | Cut | Saves |
|---|---|---|
| A14 | App-versus-tools hash parity and the second sheet-import path in M1 | 8 to 10 days |
| L9 | First release ships rendered VP9 WebM only; defer live capture, narration, AV1 and H.264 | 6 to 10 days |
| S8 | Move the M5 WebGPU display path after M9 (it cannot run on the reference machine: WebGPU is off by default on Linux AMD); drop the cost-field cache with no consumer | about 9 days |
| L7 | Keep area op codes reserved, defer the area kernel until a slot needs it | several days |

The freed 25 to 30 days roughly pay for the new work in A1, L11, L13, L14 and S4.

## 4. Owner decisions, consolidated, with recommended defaults

Before M0 (blocking):
1. GitHub (D1, P1): done by making the repository public. Still to do: a ruleset on `main` (Michael's action), and the public-repository rules in P1 (no real data in the repo, fork PR approval, read-only workflow permissions).
2. Names (D4): npm scope `@miltiadis`, application id `gr.miltiadis.app` or similar, database id `MLTD`; unsigned builds until the signing route is set (item 7).
3. Licence lists (D14, A10): strict list for shipped code plus Zlib; named development-only list; OFL-1.1 for fonts.
4. Sensitive-data posture (L11): full-disk encryption as a host precondition; per-scenario marking that outranks the app banner; export log; release-copy export.
5. Themes (U7): dark now, day theme at M3, night map style at M2; token split at M0.
6. Number format (U9): no group separator on technical quantities; decimal mark by language.
7. Linux runner (D2): container on `ubuntu-24.04`; `windows-2022` for PRs.

Inside M0:
8. Reference-machine procedure (D7): laptop as an on-demand self-hosted runner; T29 an owner stop; Windows timings reported until M14.
9. Signing route (L12): offline build, networked signing step; choose a public certificate or the organisation's own PKI by M1.
10. Minimum window and top bar (U3, U4): 1280 by 720; revised top-bar mockup for approval.

Before later milestones: pack building for planners (A1, before M1 T10); M1 split (A5); data sources and access (A2); coordinate reference setting (A4); symbol version (A7); order package and echelons (S4); editable assumptions (S5); terrain level rule and dense 10x (S2, S3, before M8 Stop A); R7 selection rule (L2, before M8 Stop A); validation sessions and reviewers (S6, L13); exchange scope (L15); video scope (L9).

## 5. Corrections from project memory

Three reviewer items are already settled by Michael's earlier decisions; this summary rates them accordingly:
- **React Aria (U1, D6):** chosen on a card on 10 December 2026 (base: React Aria Components with own tokens and CSS Modules). The gap is that no plan records it, not that it is undecided.
- **Symbol standard (A7):** MIL-STD-2525E, not APP-6, decided in the design thread. Only the change level (2525E or 2525E Change 1) remains.
- **Amendments for ADR-0017 to 0026 (D5):** all ten (PA-1 to PA-10) accepted on 9 December 2026. The design proposal exists as a published document and only needs exporting into the repository.

Version note: the U part quotes react-aria-components 1.20.0 from its release notes page; the npm registry shows 1.23.0 today (checked by the thread session).

## 6. Recommended next step

One pre-M0 pull request with every item that needs no owner decision (D3, D5, D6/U1, D8, D9, D10 to D13, D15, D16, D17, S10, S11, U2 design section, U8 checks, U10, U11, U13, the fixture rule A12 items 1 to 4), plus the owner decisions above written in as shared decisions once Michael accepts or changes the defaults. Estimated one to two days of documentation and kit work. Then M0 starts on Michael's go.
