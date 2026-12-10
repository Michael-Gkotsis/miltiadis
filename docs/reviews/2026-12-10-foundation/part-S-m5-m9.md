# Foundation review, part S: mobility, planning workflow, rehearsal, simulation core (M5 to M9)

Reviewed 10 December 2026. Scope: `docs/plans/M05` to `M09`, `docs/build-plan/02-simulation-accuracy.md` and `03-performance.md`, research R2, R3, R4, and the parts of `00-shared-decisions.md` they rely on. Read by section, not line by line. Labels: [C] checked by me today, [E] my estimate.

Short answers to the five key questions:

- **Determinism:** sound by design on integer paths. Three small holes (S2 across machines, S9, S10). No Critical finding in this slice.
- **Performance budgets:** the typical 1,000-entity and 60x cases have real margin. Dense 10x, 500 runs in 5 minutes, and 20 x 20 km at 1 m inside the simulation are not credible as written (S1, S2, S3).
- **M6 products:** not complete for a real order package, not scaled past platoon, PDF only (S4).
- **Validation beyond determinism:** verification is strong. Face validity, cross-model consistency and editable assumptions are missing (S5, S6).
- **Toolchain and ABI:** versions are current [C] and the attach checks are sound. One ABI number is undecided, and both shared-memory build routes use non-stable Rust features (S7, S11).

## 1. What we have

- **A specific determinism design.** Integer-only recorded paths, an allow-list lint for `Math`, addressed Threefry draws with a duplicate-address guard, total-order comparators, fixed slots for parallel work, a digest over uncompressed bytes (shared 3.2; M8 4.1 to 4.11).
- **Random stream vectors are right [C].** I re-implemented Threefry-4x32-20 independently. All three known answers in M8 4.5 match, and so does the rate threshold 2,714,937,127 in M8 10.1. M8 13.3 still lists the vectors as unverified.
- **A digest matrix that can find faults.** Four runtimes, two systems, two kernel sets, plus `--jitless`, with `sim:verify` and `sim:diff` to name the first differing tick (M8 10.4, 7.4).
- **Strong verification.** Fast engine against a naive reference engine, caches off equals caches on, snapshot and continue, four perception no-leak tests, a schedule fidelity report, a step-size study (M8 10.2, 10.3, 4.12).
- **Current toolchain [C].** Electron 45.7.0 (9 December 2026) ships Chromium 156 and Node 24.23.0. Rust stable is 1.100.1 (27 November 2026). Both match the plans.
- **Sound kernel attach checks.** Magic, layout version, layout hash and ABI version are compared at attach; exports are compared with `abi.json` at build; the kernel hash is in run provenance; a start-up self-test falls back to TypeScript (M0 heading 4; M8 3.2).
- **M5 routing is carefully bounded.** Integer A* with an admissible heuristic, overflow bounds shown, closed forms within 2.75 %, time ranges with a cited error, exposure seconds from exact sight lines (M5 4.4 to 4.9).
- **Typical-case margin.** An estimated 3.2 ms per tick against the 16.7 ms that 60x needs (M8 5.2). Rehearsal scrub about 27 ms against 100 ms (M7 5.2).
- **Run formats reconciled once.** Versions in build order, content-addressed objects, a snapshot section registry, layout tags that generate the snapshot column list (M8 3.6, 3.8, 3.11).
- **View-leak protection by structure.** A separate sim memory, one `WindowChannel` choke point, memory inventory and canary tests (M9 2.3).

## 2. Gaps

### S1. The 500-run batch gate is measured too late and already misses on paper. Impact: High

- **Evidence.** M13 heading 5 computes 413 s against 300 s on three workers ("misses by 38 %") and gates `batch.scaling.efficiency` at 0.80. Every input is a cloud-VM probe with no factor for the 15 W reference chip (M8 5.2; R2 and R4 section 0). The M0 probe measures isolation, buffer ceiling, worker knee, ranged reads and graphics (M0 14, demo step 5): no kernel loop and no sustained run.
- **Gap.** The first real measurement is at M8, after the run formats freeze at Stop A. One planned lever (hash binary records instead of JSON text) changes what a batch digest means. The 0.80 gate compares against one thread running at boost clock. On a 15 W chip, three sustained threads likely lose 25 to 30 % to clock alone [E], so that gate may be unreachable whatever the code does.
- **Fix.** Add to the M0 probe the R2 and R4 probe loops (sight-line walk, A* expansion, Threefry, record encode) and a 5-minute, 3-worker sustained loop on mains power. Publish one derating factor and restate every probe-based figure in M5, M8, M9 and M13. Define efficiency against a sustained single-thread baseline. Decide the batch digest form before M8 Stop A.
- **Land by.** M0 (probe); M8 Stop A (decision). **Owner decision:** yes.

### S2. The simulation's terrain resolution follows memory, and is not 1 m for large areas. Impact: High

- **Evidence.** M8 4, `VIS-LEVEL-V1`: "the finest whose pinned window fits the terrain budget". M8 5.3: 5 x 5 km at 1 m needs 150 MiB; the default budget is 256 MiB; "10 x 10 km runs at level 1 (2 m), 20 x 20 km at level 2". M9 13.1 R1: the small memory class uses 128 MiB and "picks a coarser level". Shared decision 2.7: "full 20 x 20 km at 1 m".
- **Gap.** At the default budget, a run area above about 6.5 km square [E] is simulated at 2 m, and the headline case at 4 m. The rule that sets the run area (`areaMm`, the "operating window") is never defined. No plan says which pyramid plane (mean or maximum) a coarser level reads. The same scenario and seed give different results on machines of different memory class. None of this is an owner question in M8 13.4.
- **Fix.** Define the run-area rule (plan paths, positions, largest sensor range, tile-snapped, adjustable by the planner). Make the level an explicit run input chosen from the area, never from host memory, and show it at run set-up and on every result. State the plane. Add a resolution study beside the step-size study (same fixture at levels 0, 1 and 2; mismatched pair-ticks reported). Put the trade to the owner.
- **Land by.** M8 Stop A. **Owner decision:** yes.

### S3. The dense 10x promise is not gated in the configuration planners run. Impact: High

- **Evidence.** M8 5.1 gates the dense 100 ms tick on the command line with the sim thread plus two helpers. M9 2.2 gives one helper on 4 cores and M9 5.2 estimates 70 to 75 ms. M9 5.1 lists `app.simulate.frame.10x-dense` as "recorded". Thread counts disagree: M0 5.2 gives 1 terrain worker on 4 cores, shared 3.5 says "one or two", M5 change C6 plans two.
- **Gap.** The owner's "10x dense" (decision 2.7) can pass at M8 and still fail in the app, with no gate to show it.
- **Fix.** Put one thread table for the 4-core machine in shared decisions (window, GPU process, sim, helpers, terrain, MapLibre). Gate the achieved factor at 10x dense in the app at M9, or have the owner accept that dense 10x is a headless figure.
- **Land by.** M8 Stop B; M9 exit. **Owner decision:** yes (extends M8 question 1).

### S4. M6 cannot yet produce a complete order package, and stops at platoon. Impact: High

- **Evidence.** M6 3.2: `PRODUCT_FIELD_KEYS` is shown as three examples and never listed, yet M6 9.2 makes any change to it an owner question. `CollectionKey` holds tasks, legs, positions, fire control, task organisation, milestones and analysis items only. M6 1.2 rows 4 and 5: the casualty evacuation and communications plans come from a "doctrine pack template", but scenario v4 (M6 3.1) holds no data for them and no screen collects it (M6 8.1). `ProductRecordV4` has one `order` kind and no template key. M4 heading 1, change 9, moves the matrix "Print" to M6; M6's ten products do not include it. M6 4.10: output is PDF only. Drill echelon ends at platoon (M6 3.2).
- **Gap.** A template cannot list phases, decision points, control measures, routes or attachments. It cannot filter (items of one category, tasks of one unit). There is no store for the planner's text per paragraph. A warning order and a full order cannot coexist. The synchronisation matrix, the decision point list and the course-of-action comparison cannot be printed. Nothing can be exported in an editable form. Company and battalion use is not addressed.
- **Fix.** Before M6 T01 freezes scenario v4: list every field key and collection in the plan. Add phases, decision points, graphics, routes and units as collections, with a filter. Add a keyed "plan sections" store (free text plus small tables) for sustainment and signal, with a panel on the troop-leading screen. Add a template key to the product record. Add `sync-matrix` and `decision-points` products. Add an editable export (plain text or HTML at least; DOCX needs a dependency decision). Ask the owner which products company and battalion staffs need.
- **Land by.** M6 T01 (schemas); M6 RS1. **Owner decision:** yes.

### S5. "Every model assumption is visible and editable" is not met for the engine's named assumptions. Impact: High

- **Evidence.** Project instructions: "every model assumption is visible and editable". M5 4.1 and M8 4 define about 20 named assumptions as code constants (`MOB-SNAP-V1` 8 cells, `VIS-SCHED-V1` bands, `VIS-SUBTICK-V1` two cells, a 500 m team cap, `COND-LIGHT-V1` 60 s, `PERC-REFRESH-V1`). The run spec accepts only two schedule names (M8 3.2). The M10 panel (M10 8.3) lists modules, placeholder counts, tick, schedule and seed, not the named list. M5 3.1, M5 3.2 and M9 13.1 R9 say "the assumptions panel" shows things, but the panel is built at M10.
- **Gap.** Named assumptions reach the user only as ids in a manifest and as Markdown in the repository. None can be edited. M5 to M9 reference a panel that does not exist yet.
- **Fix.** Build a minimal read-only assumptions list at M5 (id, version, value, plain text in both languages). Split the named assumptions. Numbers move to an `engine-parameters` capability table: editable, inside the assumption hash, and reachable by M13's binding overrides for sensitivity runs. Structural choices stay read-only and show their alternative where one exists.
- **Land by.** M5 (list); M8 (table). **Owner decision:** yes (which are editable).

### S6. Validation beyond verification has no owner in the plans. Impact: High

- **Evidence.** Accuracy file section 1: expert review "from M9". Sections 4 and 10 (step 4): compare timed GPX tracks with route estimates. R3 SIM-VV-02: a credibility record. A search of M0 to M14 finds no expert-review step, no credibility record and no track comparison [C]. The M10 validation log (M10 3.9) has kinds `vectors_passed`, `validated` and `revoked` only. M5 4.4, M7 4.2 and M8 4.7 compute movement time in three different ways; the only cross-check is flat ground (M8 4.7).
- **Gap.** No face-validity protocol, record or exit item. No test that a simulated arrival agrees with the route estimate the planner was shown, on sloped or mixed ground. No tool for the promised track comparison.
- **Fix.** M8: report simulated arrival against the M5 nominal time on F-ridge and T-synth routes, and gate the difference (propose 3 %). M9 exit: an owner expert-review session with a checklist, stored as an `expert_review` entry (opinion) in the validation log. M5 or M12: `route compare-track` over M4's timed GPX tracks. M13: the per-run credibility record.
- **Land by.** M8, M9, M13. **Owner decision:** yes (who reviews, and the tolerance).

### S7. The M7 to M8 to M9 seam has known rework and unreconciled contracts. Impact: Medium

- **Evidence.** M7 1.6 change 3 puts the entity store in the terrain memory. M8 3.8 grows that reservation to 32 MiB and moves the tile pool. M9 2.3 and T01 then move the simulation to its own memory and assert the reservation zero. M7 13.1 R3 already predicts this. M8 says it did not read M7 headings 4 to 14 (M8 13.2). M8 4.1 has no `move.resolve` row, although M7 4.6 puts the passability and squeeze rules there. M8 needs an `effect` flag on a validator that M7 7.2 marks stable. M7 4.4 builds a passability mask over the plan's corridors; M9 orders new paths mid-run, and no plan says what the mask does outside those corridors. The kernel ABI number at M7 is open (plans README). M5 and M8 have no T00 reconcile task, although M4 risk 9 relies on one.
- **Fix.** One reconcile pass before M7 T01. Create the separate sim memory at M7. Complete the M8 schedule table. Take simulated passability from the pinned cost tiles. Rule that any `abi.json` change raises the ABI (M7 = 4, M8 = 5, M10 = 6). Add T00 to the M05 and M08 tasks files.
- **Land by.** M7 start. **Owner decision:** the ABI rule and the sim memory (already M9 question 1).

### S8. M5 carries work with no user on the reference machine or in later plans. Impact: Medium

- **Evidence.** M5 T17: GPU display path, 6 days. R4 GPU-01: WebGPU is off by default on Linux with AMD graphics, which is the reference machine. M5 4.12 rejects software adapters, yet M5 14 requires "GPU self-test passes on the CI software adapter". Cost fields (M5 4.10, "first consumer M8") appear in no plan from M8 to M13 [C]. M5 T10 builds a second open list before the first is measured.
- **Gap.** About 9 of 48 days [E] go to paths that cannot be measured on the reference machine or have no consumer.
- **Fix.** Move T17 to after M9. Drop the cost-field cache until a consumer is planned. Build the bucket queue only if the 2 km gate misses.
- **Land by.** M5 start. **Owner decision:** yes (shared decision 3.8 placed the GPU layers at M5).

### S9. Floating point is on recorded paths in more places than M8 states. Impact: Medium

- **Evidence.** M8 4: "The one float function, `fd/exp`". But `COND-LIGHT-V1` calls `lightBandAt`, which uses float sine and cosine and ten bisection steps (M6 4.4). The band is a module input (M8 4.9). The placeholder module reads only range and clearance, so no M8 golden can detect a light-band difference between runtimes.
- **Fix.** Replace the exponential with a generated integer table, as M5 3.2 does for slope tables. Add a golden run that spans a twilight boundary and records the band. Correct the statement.
- **Land by.** M8. **Owner decision:** no.

### S10. No rule on sort ties in Rust kernels. Impact: Low

- **Evidence.** `.claude/rules/rust-kernels.md` bans allocators and hash maps and says nothing on sorting. Without an allocator only `sort_unstable` is available. It orders equal keys differently from the stable TypeScript sort.
- **Fix.** Add the rule: every sort key is total and ends in a stable id. Add one parity case with deliberate ties.
- **Land by.** M0. **Owner decision:** no.

### S11. Both shared-memory build routes use non-stable Rust features. Impact: Low (a spike is already planned)

- **Evidence.** R4 WASM-05 route A needs `+atomics`, accepted with an "unstable" warning. Route B is `wasm32-wasip1-threads`; its page today says "This target is not a stable target" and that the Rust project runs no tests for it [C].
- **Fix.** Keep the M0 spike on both systems. Add a written rule: a toolchain upgrade is refused while neither route builds, and the pinned compiler stays.
- **Land by.** M0. **Owner decision:** no.

## 3. No-regret improvements

| # | Improvement | Cost |
|---|---|---|
| N1 | Probe loops and a 5-minute sustained run in the M0 hardware probe; one derating factor for every estimate (S1) | 0.5 day |
| N2 | Mark the three Threefry vectors and the rate threshold as independently confirmed; keep the re-read step | None |
| N3 | Integer exponential table and a twilight-crossing golden (S9) | 0.5 day |
| N4 | Separate sim memory from M7, not M9 (S7) | Saves 1 to 2 days at M9 [E] |
| N5 | A committed `abi.lock` (ABI number to `abi.json` hash) checked in CI, so an export change cannot skip the number | 2 hours |
| N6 | Resolution study built on the step-size study tool (S2) | 1 day |
| N7 | Simulated arrival against route estimate, reported at M8 (S6) | 0.5 day |
| N8 | Synchronisation matrix as an M6 product over M4's matrix model (S4) | 1 to 2 days |
| N9 | Rust sort rule and tie case (S10) | 1 hour |
| N10 | T00 reconcile tasks in the M05 and M08 tasks files; day estimates in the M6 to M9 work breakdowns, as M5 has | 2 hours |

Sources checked online: [Electron releases](https://releases.electronjs.org/), [Rust releases](https://blog.rust-lang.org/releases/), [wasm32-unknown-unknown](https://doc.rust-lang.org/stable/rustc/platform-support/wasm32-unknown-unknown.html), [wasm32-wasip1-threads](https://doc.rust-lang.org/rustc/platform-support/wasm32-wasip1-threads.html).
