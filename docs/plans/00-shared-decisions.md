# Technical plans: shared decisions and conventions

Written 9 December 2026. This file is the common base for the fifteen milestone technical plans (`M00-…` to `M14-…` in this folder). It records the decisions taken after the build plan was approved, settles the points where the research files disagree, and fixes the layout every plan uses. Where this file and a research file differ, this file wins. Where this file and the approved build plan (`/mnt/project-files/build-plan/`) differ, the difference is listed in section 3 as a change for the owner to see.

## 1. Sources

| File | Content | Cite as |
|---|---|---|
| `build-plan/00-overview.md` … `04-sources.md` | The approved build plan, amendments PA-1 to PA-10 | DR-n, PA-n |
| `research/R1-engineering-standards.md` | Comment standard, TypeScript, FSD, patterns, testing, Electron security, process, React | `STD-…` |
| `research/R2-performance-patterns.md` | Flyweight, data layout, shared memory, kernels, rendering, I/O, measuring, batch | `PERF-…` |
| `research/R3-simulation-architecture.md` | Determinism, random streams, kernel, log, modules, perception, rules, statistics, geospatial | `SIM-…` |
| `research/R4-rust-wasm-gpu-improvements.md` | Rust and WebAssembly, optional WebGPU, the improvement list | `WASM-…`, `GPU-…`, `IMP-…` |
| `research/R5-database-design.md` | Catalogue database: engine, schema, indexes, migrations | `DB-…` |
| `research/R6-corel-libreoffice-map-import.md` | Map import from CorelDRAW, LibreOffice Draw and their exports: formats, converters, pdf.js, georeferencing, sheet grids for Greece, security (10 December 2026) | `IMPT-…` |
| `research/R7-outcome-models.md` | Open outcome-model families for M10: structure, sources, licences, fit; no parameter values (10 December 2026, adopted) | R7 A to F |
| `../decisions/sources/design-proposal-2026-12-09.md` | The approved design proposal: questions, DR-1 to DR-16, domain model, scenario format | DR-n |
| `../reviews/2026-12-10-foundation/00-summary.md` | Foundation review before M0: gaps by priority, owner decisions, cuts | D1, A1, S1, L1, U1 … |

## 2. Owner decisions after the build plan (9 December 2026)

1. **Best first version.** The first release aims at the best achievable design, not a minimum. Choices that only improve the outcome are adopted from the start.
2. **Rust and WebAssembly from day one** for the hot kernels where research shows a gain, each with a TypeScript reference used for parity tests and as a fallback (R4 section 2).
3. **CPU is the target.** Every budget is met on the CPU alone. WebGPU is an optional bonus: detected, switched by the user, with automatic fallback and a parity check. It serves display and analysis layers only and never feeds a recorded result (R4 section 11).
4. **A database, designed properly.** One rebuildable SQLite catalogue; files remain the truth (R5).
5. **Flyweight where it is optimal**, structure-of-arrays for hot state (R2 section 1 and 2).
6. **Comments serve human developers and coding agents alike** (R1 section 1).
7. Earlier answers stand: 4 to 6 cores and 8 GB RAM; full 20 x 20 km at 1 m; 60x speed-up typical, 10x dense; 500 runs in 5 minutes; interactive only at 1,000 entities; lidar surface with a separate canopy layer; one CSV per capability table with a named source.
8. **Lean, budgeted tests** (10 December 2026). `test-strategy.md` is binding and overrides STD-TEST and each plan's heading 10 where they differ: about 1,250 tests and 40 journeys at most by M14, a guard tag on every test, a test-budget gate, depth on the hot paths, run tiers and pruning at each milestone close.
9. **Gate 0 answers** (10 December 2026, decision cards and project chat).
   - *Application name:* Miltiadis. The npm scope and the installer identity are set in item 10.
   - *Reference machine:* the owner's own 4 to 6 core, 8 GB PC. The owner runs the M0 hardware probe on it, guided by the agent or through Remote Control; every budget in `budgets.json` is set from that probe, and the machine's CPU, RAM and graphics are recorded in the probe report. Identified on 10 December 2026: AMD Ryzen 7 3700U laptop, integrated Radeon Vega 10, Pop!_OS 22.04 (section 3.5).
   - *Graphics:* assume **integrated graphics**. The floor is hardware WebGL2 on an integrated GPU; the 1,000-entity display target is checked there. A discrete GPU is a bonus, never a requirement.
   - *Operating systems (64-bit only):* Windows 10 version 21H2 (build 19044, also Enterprise LTSC 2021) and 22H2 (build 19045), and Windows 11; Ubuntu 22.04 LTS and later LTS releases. CI runs Windows and Ubuntu 22.04; clean-install VMs are Windows 10 22H2, Windows 11 and Ubuntu 22.04. Electron supports Windows 10 and later, and Linux distributions still supported by Chromium and the vendor. Vendor support ends: Windows 10 Enterprise LTSC 2021 in January 2027 (IoT LTSC 2021 in 2032); Ubuntu 22.04 standard support in April 2027 (Ubuntu Pro to 2032).
   - *Design system contrast:* the three low-contrast pairs are fixed (`line-control` #68788d, new `switch-off` token, `faint` only on grounds where it meets 4.5:1); `docs/design/mockups/contrast-check.js` keeps every screen at zero failing text.

10. **Foundation review decisions** (10 December 2026; the owner chose "apply all with defaults" on the review's card). Source: `docs/reviews/2026-12-10-foundation/00-summary.md` section 4.
   - *Repository and CI hosting (D1, P1).* The repository is **public** (owner, 10 December 2026), which makes standard GitHub-hosted runners and rulesets free. The owner creates a ruleset on `main`: pull request required, required status checks once M00-T02 adds CI, no force push, no deletion. Because everything pushed is published: (a) no real capability values, real unit or equipment data, national or licence-restricted terrain data, or classification markings ever enter the repository; capability CSVs in the repository carry the `fictional` flag and a CI check enforces it (M3); (b) Actions require approval for all outside contributors, no workflow uses `pull_request_target` with a checkout of fork code, workflows default to `permissions: read-all` and widen per job, and pull-request workflows read no secrets; (c) agents merge only their own pull requests.
   - *Names (D4).* npm scope `@miltiadis`; application id `gr.miltiadis.app` (installer identity and user-data folder name `Miltiadis`); SQLite `application_id` 0x4D4C5444 (the bytes "MLTD"). Builds stay unsigned until the signing route of M14 question 1 is set (review L12).
   - *Licences (D14, A10).* Shipped code: the STD-DEP-04 list plus `Zlib`. Development-only tools, never in the installer and checked by the SBOM: MPL-2.0, CC-BY-4.0, BlueOak-1.0.0, Python-2.0 and Unicode-3.0, each named in `packages/tools/src/licences/dev-allow.json` beside the shipped `allow-list.json`. Fonts: OFL-1.1, notices shipped. GPL and MPL test fixtures may live in tests, never in the installer.
   - *Sensitive data (L11).* (a) Full-disk encryption on the host is a precondition of use, stated in the installer, About and the user guide; the app adds no encryption of its own. (b) Each scenario carries a `marking` field in its manifest (M3); it outranks the app-wide banner and appears on every print, report, clip, chart and CSV. (c) An append-only, hash-chained export and import log, on the validation-log pattern (M6). (d) A "release copy" export that replaces capability values with placeholders and drops sources, notes, authors and wall times (M12). (e) An inventory and purge test of residue: journals, import mounts, caches, clipboard, print temporary files (M14).
   - *Themes (U7).* Dark chrome now. A day theme at M3. A dimmed night map style (low-luminance basemap) at M2. At M0 the tokens split into primitive and semantic names, and map, canvas and print colours come from generated `tokens.ts`, so a theme is a data change.
   - *Number format (U9).* Ranges, distances, grid references, mils, bearings and scales never use a group separator, in either language; the decimal mark follows the language (Greek comma, English point). Other counts follow `Intl` for the language. STD-I18N-04 and the design README follow this rule; one formatter test guards it.
   - *CI runners (D2).* Linux jobs run in an `ubuntu:22.04` container pinned by digest on the `ubuntu-24.04` runner (the `ubuntu-22.04` runner image is removed on 17 April 2027); Windows pull-request jobs use `windows-2022`. This amends item 9's "CI runs ... Ubuntu 22.04".
11. **Decided earlier, written here so agents read it** (foundation review section 5).
   - *UI behaviour library:* **React Aria Components** (owner's card, 10 December 2026) with own tokens and CSS Modules in `shared/ui`; every control at least 44 px for mouse and touch. Pinned at M00-T16 (1.23.0 on 10 December 2026, subject to the release-age rule). It needs `usePress`'s injected `<style>` element to pass `style-src 'self'`, proven in spike S-11; tooltips do not show on touch, so no icon-only control relies on a tooltip (section 6.3). Context menus use `MenuTrigger trigger="contextMenu"` (mouse, keyboard and long press). Tree and grid stay on TanStack Virtual with hand-built roles.
   - *Symbol standard:* **MIL-STD-2525E** (owner, design proposal question 2), not APP-6; SIDCs stored whole so a later switch is a data migration. The change level (2525E or 2525E Change 1, library version codes 13 and 15) is fixed at M3 T03 from the library coverage table and stored as `symbolStandard` in the scenario.
   - *Amendments:* PA-1 to PA-10 accepted on 9 December 2026 (`docs/decisions/sources/amendments-PA-1-to-PA-10.md`).

12. **No hosted CI** (23 December 2026; the owner, in the project thread: "remove the CI from github totally, we will produce here the installers and the portables"). Every check and build runs in the agent's session: `pnpm check` for each task, `pnpm check:full` before each merge, and the owner tries the Windows build at each milestone (ADR-0043). This takes precedence over M0 plan section 11.6, over items 9 and 10 and section 6.1 above where they speak of CI, runners or workflows, and over every "CI" in the plans.

13. **M1 scope** (23 December 2026, owner's cards; ADR-0044). Map sheet import part 1 (section 3.10) is a milestone of its own, M15, built between M2 and M3. A screen in the app builds terrain packs from the planner's own files, at M2 (item 14 replaces the user-installed GDAL of that day). A coordinate reference setting (WGS 84, ED50, Greek Grid TM87) is part of M1.

14. **Map packs in the app** (24 December 2026, the owner's card "Build the mapping toolkit into the app?" and message; ADR-0057).
   - *GDAL ships inside the application.* "New pack from files" (M02-T26) uses it and nobody installs anything. M2 begins with a check of its size, licences and security (M02-T27); if anything looks wrong, the owner decides again. The owner's order, given the same day: GDAL built in; if that is not possible, another built-in tool with a similar or better result; only then a tool installed separately. In every case the application builds packs from the planner's own files. This takes precedence over every "GDAL is not bundled" and "the user installs GDAL" in the plans and in ADR-0044 and ADR-0054. LibreOffice, Inkscape and libcdr stay outside.
   - *A zipped pack is opened directly* at M2 (M02-T28): chosen or dropped on the window, with no unzipping by hand.
   - *Neighbouring packs shown together as one map.* The design and its cost are worked out in M2's planning (M02-T29) and shown to the owner; nothing of it is built before the owner decides. *Decided 25 December 2026, 06:18 UTC:* one map with an overview, plus joining packs into one of up to 100 by 100 km; a milestone of its own, `M16-neighbouring-packs.md`, built between M2 and M3. A calculation runs in one pack at a time. *Added 25 December 2026, 14:11 UTC:* an area of any size is cut into such packs automatically and shown as one map; 100 km stays the limit of one pack.
15. **How map tools behave** (24 December 2026, the owner's requests while trying the M1 build; built in M1). They hold for every later tool that draws on the map (M2, M4, M5, M6, M12): section 6.3.
16. **What M1 means for the later milestones** (24 December 2026, the owner's three cards; findings in `docs/reviews/2026-12-24-m1-effects-on-later-plans.md`).
   - *Map drawings are saved with the scenario from M3* (distances, bearings, areas, range rings and texts, with their labels and colours): `drawings.json` of bundle v1. In M4 the planner can turn one into a tactical graphic. Until M3 they end with the session.
   - *Keys.* The later tools take the letters their plans gave them: line of sight `L` (M2), route `R` (M5), bookmark `B` (M12). M1 gives them up before it closes: add leg is `E`, range rings `C`, bearing `N` (the owner, the same day: no key may conflict with a later milestone). On 25 December 2026 the owner approved families of keys and the line of sight on `W` (ADR-0087). All keys: `docs/design/keys.md`.
   - *The chosen coordinate system* (WGS 84, ED50 or Greek Grid; ADR-0053) *is used everywhere a position is read, typed or printed*, in every later milestone, and is named beside it. Files and digests keep WGS 84.
17. **Detail follows the screen** (24 December 2026, the owner's message: "Increase the detail and focus on what is visible and a bit outside"; "we want that to be perfect and not regress the user's experience and to free up resources dynamically").
   - The map is in full detail on the screen and in a margin around it. Elsewhere it is coarser or not loaded, and its memory is given back.
   - One memory limit holds for the map of all open packs together: the 0.4 GB that the 8 GB table of 3.5 gives to MapLibre (M1 plan 5.4 divides it).
   - The planner must not notice it: no blank or blurred ground while the map is moved at a normal pace, held by a measurement.
   - **Nothing that is computed depends on the screen.** Sight lines, viewsheds, routes, products and runs read full-accuracy terrain wherever the map stands (`TER-LEVEL-V1`).
   - Built for one pack at M2 (M02-T30); a requirement on every way to show neighbouring packs (M02-T29).
20. **A map part and a tactical part, one switch, one project file** (25 December 2026, the owner's messages of 12:29 to 12:34 UTC and the card of 12:32 UTC; ADR-0075, ADR-0076). `map-projects.md` is the design and is binding on M2 to M14.
   - The application is a complete map tool by itself. A switch adds what M3 to M14 build, but for the features that the page names as the map part's. The map part never imports the tactical part.
   - All map work is saved from M2 on, in a project. This takes precedence over "Until M3 they end with the session" in item 16 and over the scenario bundle as a file of its own in the M3 plan.
21. **The map part is completed in M2** (25 December 2026, the owner's message of 12:33 UTC and card of 12:45 UTC). `map-finish.md` says what moved from M3 to M6 into M2 and M15, and is binding on them. The later plans build on it and do none of it again. In item 10 the day theme and the marking field are M2's.
22. **The map is flat or in 3D, with the same tools** (25 December 2026, the owner's message: "we should be able to do the same stuff, either 2D, either 3D").
   - Whatever a milestone draws on the map, or lets the planner choose on it, works in both, with the same figures. Its journey or its demo script looks at both.
   - 3D is for the eye: no calculation, digest or file reads the mode or the raised heights. ADR-0073 says how it is drawn.
   - 3D may be slower than the flat map, and is off at every start. The budgets of the flat map do not move for it.
23. **What M2 still takes in, and its end: performance, the plans, one review** (25 December 2026, the owner's messages of 14:30, 14:42 and 19:42 UTC).
   - *Order.* What stood between M2 and M3 happens inside M2: the parts under way; M18 (more source files), M16 (neighbouring packs) and M15 (map sheets; the owner can still leave it for later); M17 (buildings) only if its measurement speaks for it and the owner agrees; then one performance pass over the whole application; then the later plans brought in line with what was built; then one independent review of everything built so far. The owner approves M2 after it, and M3 starts.
   - *Replaces* the order of 14:42 UTC, in which these came after M2's approval, and the lines "built between M2 and M3" and "a branch of its own, then the owner's review" in the plans of M15 to M18: each comes as pull requests into `milestone/m2`, as [M2-branches.md](../progress/M2-branches.md) says.
   - *What the pass covers.* Start, map in 2D and 3D, drawing, terrain tools, saving, studio, print, pack building and memory, on the target machine, against the budgets, the standards and what M3 onwards builds on top. A change it makes loses no quality, no accuracy and nothing that is seen on the screen.
   - *Nothing is left out.* Both the performance pass and the independent review cover every feature of M0 to M2, each on its own and all together, for speed, for coherence, for function and for meaning (the owner, 26 December 2026, 02:20 UTC). They tick off one list, [M2-final-check.md](../progress/M2-final-check.md), which also names what cannot be tested here.
   - *The builds at the end.* After everything, the performance pass included, M2 is handed over as the Windows installer and as the Linux `.deb` (the owner, 26 December 2026, 02:26 UTC).
   - *Until then* the budgets hold as they are, and no part gets slower without a reason that is written down. "We do not compromise the performance for no reason."

## 3. Settled points (binding on every milestone plan)

### 3.1 Architecture
- **Shape.** TypeScript shell and models; Rust leaf kernels plus the per-tick visibility service compiled to one WebAssembly module with a raw interface over shared linear memory. No wasm-bindgen glue, no native Node modules (WASM-30 and R4 section 6). A cargo workspace `crates/` sits beside the pnpm packages; crates are vendored and licence-checked like npm packages.
- **Kernel language table.** As R4 section 2: sight line, viewshed R2 and R3, slope, tile decode and max pyramid at M2; cost tiles, A*, exposure at M5; visibility service and Threefry at M8. Tick orchestration, movement, perception, rules, adjudication plumbing, track coding and statistics stay TypeScript.
- **Start-up self-test.** The app checks the Wasm kernels against known answers and falls back to the TypeScript kernels if the check fails (IMP-01). A run records the kernel hash (IMP-21).
- **Parity.** Rust and TypeScript kernels must agree byte for byte. A permanent parity fuzz job runs in CI (IMP-02). One layout schema generates the TypeScript and Rust offsets (IMP-03).
- **Engines beside FSD.** FSD v2.1 governs only the renderer package `app`. `domain`, `terrain`, `sim`, `symbology` are libraries with ports; `domain` imports nothing from a database, the DOM or Node.

### 3.2 Determinism
- Allow-list lint for `Math`, and the `**` operator is banned in `domain`, `terrain`, `sim` (R3 C1).
- Random streams: **Threefry-4x32-20**, addressed by (seed, purpose, entity; tick, subject, attempt). No call counters. A debug assertion rejects an address used twice in a tick (R3 C2, C4).
- Tick phases: read, intent, resolve, commit; the schedule is a hashed data table (SIM-KRN).
- Renumbering test means slot and insertion-order permutation with ids fixed (R3 C7).
- Relaxed SIMD is banned; kernels are integer-only on recorded paths (WASM section 7).
- **Run digest: SHA-256** over uncompressed canonical bytes, in digest-chained segments. Fast non-cryptographic hashes are for cache keys only. This settles R5 D9.

### 3.3 Run record
- **Log:** canonical, integer-only JSON Lines text, each record classed input, derived or note, in digest-chained segments stored by content so that branches share prefixes (SIM-LOG).
- **Track:** binary file beside the log (PA-4), millimetre deltas with an escape code for large steps (R3 C11), side-local ids in per-side tracks (R3 C12).
- **Snapshots plus deltas** on the R3 cadence; a branch re-simulates at most 64 ticks (IMP-13).
- Each run and batch folder writes a small summary file so the catalogue can be rebuilt without parsing logs (R5 D10).
- Compression: gzip or deflate where a renderer worker must read; Zstandard only in Node-side tools unless the M2 decision (IMP-26) adds a decoder.

### 3.4 Shared memory and display
- Positions are published through **three shared buffers with a sequence check**, never two (R2 13.4, R3 C5).
- A side view reads a **separate filtered display buffer** built inside the worker. Ground truth never reaches a side view's window (R3 C6). Catalogue IPC passes the same view-leak test (R5 D8).
- Unit symbols: one instanced custom layer with origin-relative offsets, CPU projection per tick and interpolation in the vertex shader (R2 13.6). mil-sym-ts draws icons into an atlas through OffscreenCanvas in a worker; atlas keys hold no text (PERF-FLY).
- Each worker instance on a shared Wasm memory has its own stack pointer; kernels have no allocator and no mutable statics (R4 contradiction 4).

### 3.5 Budgets restated for 4 to 6 cores and 8 GB
- Resident memory about 3.3 GB; terrain cache 1.0 to 1.2 GB (estimates until the M0 probe on the owner's machine).
- **Reference machine** (Gate 0, decision 2.9; owner's `lscpu`, `free` and `lspci`, 10 December 2026): AMD Ryzen 7 3700U, 4 physical cores and 8 threads (SMT), a 15 W laptop chip; integrated AMD Radeon Vega 10 (Picasso/Raven 2); about 14 GiB of RAM visible to the operating system; Pop!_OS based on Ubuntu 22.04, x64. It is the 4-core column of every table. Memory budgets stay at the 8 GB target and are not raised because this machine has more. Because a 15 W chip may lower its clock under sustained load, `ref-machine` gates that run for minutes (batch, soak) are measured over their full duration on mains power, never from a short burst.
- Worker plan for 4 cores: one sim, one or two terrain, one symbology, MapLibre's own; never more threads than cores minus one for the interface. **The worker plan counts physical cores, not SMT threads**: the reference machine is a 4-core machine although it reports 8 logical processors.
- Batch gate: 500 runs in 5 minutes leaves 0.20 ms (4 cores) to 0.33 ms (6 cores) per tick with one core free. Team culling, pair reuse and the staggered recheck schedule are required even at platoon size (R2 13.2). The gate is unchanged. The 4-core gate (M13 estimates 0.22 ms per tick against the 0.16 ms that three workers at 0.8 efficiency need) is first measured at M8 on the reference machine; M8's dense 100 ms tick likewise needs two walk helpers there. If either misses after the planned levers, the measured figure goes to the owner as a decision; no plan relaxes the gate on its own.
- The 128 m grid alone does not cull at ranges above 1 km; the visibility service uses two grids plus a team cull (IMP-09).
- Minimum graphics: working hardware WebGL2. Software WebGL is not available in current Chromium.

### 3.6 Database
- One file `catalogue.db`, a rebuildable index over files, plus the few records with no file of their own (settings, recent files, pins, cache accounting). Never under a digest. SQLite is rejected as the scenario file format (R5 section 1).
- Engine: `node:sqlite` built into Electron 45, behind a `SqlDriver` port; fallback better-sqlite3 13.x.
- Owner: one worker thread in the main process holding the single read-write connection in WAL mode. The renderer uses typed IPC checked with Zod. Engines, the batch process and the command-line tools never open it. This settles R5 D12; the security rule STD-SEC-08 is met because the thread exposes no surface to the renderer beyond the typed IPC.
- Raw SQL with typed prepared statements; no ORM. Migrations `0001` to `0009` by milestone as R5 section 11.
- Capability tables: one canonical values CSV and one history CSV per table are the truth; the database indexes them (R5 D5). CSV import accepts semicolons and decimal commas (R5 D11). The assumption hash is computed in `domain` from canonical bytes (R5 D7).
- Greek search: the app folds accents itself and stores a folded sort name (R5 D6).
- Batch results: a fixed-layout integer results file is the truth; only aggregates and histograms go into SQLite (R5 section 8).

### 3.7 Geospatial
- GDAL's PMTiles driver is vector only; raster basemap and elevation tiles need a second tool in the builder (R3 C9).
- MGRS readouts use the point's true zone, not the pack's forced working zone (R3 C10).
- The sight-line sampling rule (bilinear, or interpolation along grid lines) is fixed and versioned at M2 as a named model choice (R2 13.8).

### 3.8 Application
- State: Zustand vanilla stores read with `useSyncExternalStore`; hot state never enters React; React Compiler on (STD-REACT).
- Messages: ICU message format chosen at M0 (STD-I18N).
- Zod runs in `jitless` mode in the renderer because of the content security policy; validate at boundaries, not in hot paths.
- The end-to-end build differs from the release build by one fuse (`nodeCliInspect`), because Playwright needs it (STD-TEST).
- ASAR integrity does not exist on Linux; the `.wasm` file ships inside the archive.
- `codeCache: true` is requested for the `app://` scheme.
- In-app performance overlay and local diagnostics with export exist from M0 (IMP-18, IMP-20). Crash-safe autosave with a journal from M3 (IMP-19).
- GPU layers: probe at M0, first layers at M5 after the CPU path has passed its gates (GPU-01 to GPU-12).
- UI components: React Aria Components for behaviour, own tokens and CSS Modules for the look (section 2 item 11). One token source: `docs/design/tokens/tokens.json` in the Design Tokens Community Group format; `pnpm tools tokens` generates `app/styles/tokens.css` and `shared/ui/tokens.ts`; the design generators read the same file; CI fails on stale output (M00, review U2).
- Fonts: Inter (variable) and JetBrains Mono, bundled as WOFF2 with pinned versions and OFL notices. JetBrains Mono has no Greek Extended glyphs, so Greek text in monospace falls back to Inter by an explicit `font-family` stack; a unit test checks that every character in the locale files has a glyph (M00, review U10). Text in a language other than the interface's carries its own `lang` attribute (Greek upper case drops the tonos only under `lang="el"`).

### 3.9 Changes to the approved build plan that the owner should see
1. M0 grows from M toward L: Rust toolchain, cargo workspace, shared Wasm memory spike, database engine spike, WebGPU probe.
2. The "WebAssembly evaluation" items in M2 and M8 become "Rust kernels with TypeScript references".
3. A database appears (none was in the build plan): migrations at M0, M1, M2, M3, M6, M8, M10, M13, M14.
4. `03-performance.md` budgets are restated for the 8 GB machine (section 3.5 above).
5. Two-buffer position publishing becomes three; the Threefry variant changes to 4x32.
6. Map import from CorelDRAW and LibreOffice Draw is added after the build plan (section 3.10): M1 grows from L to XL (or part 1 becomes a short milestone of its own), and M4 gains about 30 to 40 days.

### 3.10 Map import from CorelDRAW and LibreOffice Draw (10 December 2026)
Owner requirement: import maps and overlays made in CorelDRAW and LibreOffice Draw, and their exports, with georeferencing. Research R6 (`IMPT-…`); design in M1 and M4 under "Addition A1".
- **Inputs.** PDF, PNG, JPEG, TIFF and GeoTIFF are read in the app with nothing else installed. `.cdr` and `.odg` are converted to PDF by a LibreOffice (or Inkscape) **installed by the user**, run by main as an external program; without one, the user exports PDF or TIFF by the guide. No converter and no libcdr is bundled (GDAL is, from M2: section 2 item 14; it reads neither `.cdr` nor `.odg`); libcdr in WebAssembly and a direct `.odg` reader are not built (IMPT-20 to -23, -12).
- **Isolation.** Drawings are parsed only in a short-lived, sandboxed, hidden import window with its own session, in which every request outside `app://bundle/` is cancelled; main only sniffs bytes, mounts the file under a single-use `~import/<token>` and writes outputs atomically. External converters run with no shell, a fresh profile, a reduced environment, a timeout and a minimum version (IMPT-70 to -78).
- **Dependencies.** pdfjs-dist (Apache-2.0) is admitted with its OpenJPEG, JBIG2 and qcms Wasm decoders (BSD-2-Clause, BSD-3-Clause, MIT); its script engine and its optional native canvas module are excluded. No licence outside the STD-DEP-04 allow-list enters; MPL-2.0 code (libcdr, LibreOffice) is never shipped.
- **SVG.** STD-SEC-09's "imported SVG is not rendered" stands: SVG is read by our subset reader on M4's tokenizer and drawn by our own code (M4).
- **Georeferencing** lives in `domain`: models similarity, affine, projective and polynomial order 2 at M1, thin plate spline at M4; least squares by Householder QR with points in id order and normalised coordinates; residuals in millimetres and source pixels, RMSE and leave-one-out. Sheet grids: WGS 84 (geographic, UTM, MGRS), ED50 / UTM 34 and 35 (EPSG:1133), Greek Grid TM87 (EPSG:2100 with EPSG:1272); HATT only through control points. Control points and the fit are stored with the sheet; QGIS `.points` and world files are read and written.
- **Storage.** A map sheet is its own record (`sheets/<sheetId>/sheet.json` and `raster.pmtiles`) beside a pack, like M2's patches, outside the pack content hash and never read for a number. No catalogue migration: sheets are `terrain_layer` rows with `layer_key = 'sheet.<id>'`. Scenarios refer to sheets by id and content hash in an optional `map/overlays.json` and may embed copies (M4 bundle v2).
- **Schedule.** Part 1 (PDF and raster sheets, georeferencing, display) at M1, about 45 to 52 developer-days, taking M1 from L to XL or forming a short milestone of its own (owner's choice); part 2 (SVG, vector to graphics, `.cdr` and `.odg` conversion, tile sets, scenario overlays) at M4, about 30 to 40 developer-days [E].

## 4. Comment and documentation standard in brief

Full rules are STD-CMT in R1. Every plan must show how its code meets them.

- TSDoc (`/** */`) states the contract of every exported symbol: what it promises, units, ranges, errors. `//` explains why a line is the way it is. Rust uses `///` and `//!` to the same rules.
- Fixed, linted tags, each followed by a reason: `INVARIANT:`, `DETERMINISM:`, `PERF:`, `SAFETY:`, `UNITS:`, `THREAD:`. A `PERF:` note names the benchmark that justifies it. A decision record is linked as `DR-n`, `PA-n` or `ADR-nnnn`.
- **Decision record numbers.** ADR-0001 to ADR-0031 are fixed by M0 section 9.5. Every number above ADR-0031 that a plan shows, and any number a plan gives that collides with M0's (M3's 0030 and 0031), is a provisional working number. Final numbers are assigned in merge order: the next free number when the record merges to `main`, and the pull request that merges it updates every `ADR-nnnn` reference to it in code and documents. Plans are not renumbered in advance.
- Every package and every FSD slice has a short `README.md` (purpose, public interface, what it must not import). Every package has an `AGENTS.md` (commands, boundaries, what "done" means, what to ask the owner first) and a `CLAUDE.md` that imports it.
- No commented-out code, no history in comments, no comment that restates the code. Comments are reviewed like code and a stale comment is a defect.
- Each plan lists, for its milestone: the README and AGENTS files it adds, the tags its hot paths need, and the decision records it writes.

## 5. Layout of every milestone plan

Each `Mnn-<name>.md` uses these headings, in this order:

1. **Outcome and scope** (goal, in, out, what changed against the build plan and why)
2. **Architecture** (packages, FSD slices, crates, processes and threads, ports; a module map with file paths; a data-flow description)
3. **Data design** (schemas with Zod sketches, file formats byte by byte where binary, database migration and tables, versioning and migration of files)
4. **Algorithms and kernels** (each with inputs, outputs, units, complexity, the language it is written in, its TypeScript reference, determinism notes)
5. **Performance design** (budget per operation on the 4 to 6 core, 8 GB target; the patterns used with their ids; memory arithmetic; what is measured and how; operation-count gates)
6. **Design patterns used** (pattern, where, why, and where it is deliberately not used)
7. **Interfaces** (public TypeScript signatures, IPC and worker messages, Wasm exports, command-line commands)
8. **User interface** (screens from the approved mock-ups, components, state stores, touch and mouse behaviour, English and Greek, accessibility)
9. **Standards and comments** (the specific rules that bite in this milestone; README, AGENTS and decision records added; example of a well-commented hot path)
10. **Test plan** (unit, property, metamorphic, golden, parity, end-to-end by mouse and by touch, benchmarks; named test cases with expected values where known)
11. **Security and offline** (what this milestone adds to the attack surface or the supply chain, and the check that covers it)
12. **Work breakdown** (ordered tasks, each small enough for one pull-request-sized commit series, with dependencies and the review stops)
13. **Risks, open questions and fallbacks**
14. **Exit checklist** (the exact checks that must be green, and the demo script)

Plans describe software only. Model content for engagement outcomes is supplied by the owner and is outside every plan: plans cover the module slots, contracts, tests, logging and placeholder modules flagged as fictional. Wording follows the project's framing: a planning and analysis tool, not a game.

## 6. Rules added by the foundation review (10 December 2026)

### 6.1 Delivery
- **Release age.** Each dependency is pinned to its newest version that is at least 7 days old on the day of the task that adds it (pnpm `minimumReleaseAge`); the real pins are recorded in the task's evidence and ADR-0031. No exclusions (review D10).
- **CI runs on every branch.** A push to any branch other than `main` runs the 10-minute tier, so agent branches such as `claude/**` get the required checks; the milestone-close skill adds the `ci:full` label before a review stop or milestone merge; nightly schedules run only on `main` (GitHub runs schedules on the default branch), so anything M0 needs before stop A is run by `workflow_dispatch` on the milestone branch (M0 section 11.6).
- **Owner stops are enforced.** Every milestone's tasks file ends with an `Mxx-Close` owner stop; a tasks file reaches `status: approved` only with `approvedBy` set; the generator refuses to overwrite progress and has a `--check` mode that CI runs (review D9).
- **A task is done** when `pnpm check` is green locally and the CI run for its pushed commit is green on both systems; the evidence records the CI run link (review D16).
- **Gate modes.** Off the reference machine, counter and ratio gates apply and `ref-machine` rows read "not evaluated". On the reference machine `pnpm bench --ref` gates everything. Windows timings are reported, not gated, until M14 (review D7; the owner confirms at M0 stop A, after T29).

### 6.2 Kernels and determinism
- **Sort ties.** Every sort key in a Rust or TypeScript kernel is total and ends in a stable id, because `sort_unstable` (the only sort without an allocator) orders equal keys differently from TypeScript's stable sort. One parity case with deliberate ties guards it (review S10).
- **Toolchain upgrades.** Both shared-memory build routes use non-stable Rust target features. A Rust upgrade is refused while neither route builds on both systems; the pinned compiler stays (review S11).

### 6.3 Input and layout
- **Input contract** (review U11). Map regions set `touch-action: none` and handle pan and pinch themselves; page visual zoom is locked; Chromium's own long-press menu and text selection are off outside text fields; bottom drawers move above the on-screen keyboard. Icon-only controls show a visible text label on touch input (tooltips do not appear on touch). Hybrid devices are treated as touch-capable whenever any touch point exists.
- **Tools that draw on the map** (section 2 item 15).
  - Nothing stands over the ground being drawn on: readouts, hints and buttons of a tool stand at an edge of the map.
  - Every action of a tool is on a key and in the menu at the pointer (right click, long press), so nobody has to reach for a button. The actions on what is being drawn come first in that menu.
  - Each click or tap adds a point; `Enter`, a double click or double tap, or "Done" ends; `Backspace` or `Ctrl+Z` takes the last point back; `Esc` cancels.
  - The middle button, held and dragged, moves the map in every tool; so does a drag while `Space` is held (ADR-0087).
  - What a panel lists is lit up on the map while it is pointed at, and is edited from the panel.
  - An icon button has a tooltip with its use and its key.
  - Every key of the product, planned ones too, is in `docs/design/keys.md`; a plan adds a new key there first, and no key does two things on one screen. The studio has plain letters of its own (ADR-0087).
  - Single letters can be switched off in the list of keys, and every key on a letter changed (M02-T170; before: M03-T19), because they answer wherever the focus is (WCAG 2.1.4).
  - A key is a row of `packages/app/src/renderer/shared/lib/keys/shortcuts.ts`, with words in a group of the shortcut list (`?`; `F1` is the guide, M02-T171). No component listens for a letter of its own. A list, grid or panel that uses keys while it has focus keeps them from the map (`TAKEN` in that file, or `preventDefault`).
- **Minimum window** 1280 by 720 CSS pixels (a 1080p laptop at 150 % scaling); nothing clips at that size in either language (review U4; owner decision 10 pending with the top-bar mockup).

### 6.4 Test fixtures (review A12)
- Small fixtures (under 1 MB each) are committed from their **source bytes**, never from the project-folder copies, whose image and SVG files carry an added C2PA manifest. Each is listed in `fixtures.lock.json` (path, bytes, SHA-256, URL, licence, tier).
- Large fixtures are not committed: `pnpm fixtures:fetch` downloads them by URL and hash into a cache, and only the nightly, milestone and benchmark tiers use them, so pull-request CI stays offline and inside 10 minutes.
- Two C2PA-stamped copies are kept on purpose as "foreign metadata" cases.
