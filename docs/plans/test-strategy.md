# Test strategy: few tests, each one earning its place

Status: **adopted** by Michael on 10 Dec 2026 (decision card, "Adopt all of it"). Binding on every milestone. Where this file and `research/R1-engineering-standards.md` section 5 (STD-TEST) or a plan's heading 10 disagree, this file wins. The cross-plan reconcile pass (Gate 0) folds changes C1 to C11 (section 6) into the plans and the M0 tasks.

Owner's brief (Michael, 10 Dec 2026): "We don't want an infinite number of tests scaling in number, we want quality. In another project we grew to 5,500 tests and it takes ages to finish. Every single step created must have meaning and be important to the overall quality and hot paths."

Marks: [E] estimate, [C] counted from the plans with a script, [S] from current tool documentation.

---

## 1. The outcome in one paragraph

The whole suite at M14 is capped at **about 1,250 tests**, of which **at most 40 are end-to-end journeys**. A pull request finishes in **10 minutes or less**, a local `pnpm check:changed` in **90 seconds or less**. Test depth goes where a wrong answer is a wrong plan: the eleven hot paths in section 4 get known answers, properties, parity, goldens and mutation testing. Everything else gets a few behaviour tests and is exercised through the journeys. Every test names what it guards; a test that guards nothing does not merge. The cap, the time budgets and the slowest tests are measured in CI, like the performance budgets.

## 2. Why the current plans would grow to thousands

The plans are good on *what* to test. Nothing in them limits *how many*, and five rules multiply the count:

| Driver | Where | Effect [E] |
|---|---|---|
| Coverage floors of 95 % lines and 90 % branches on `domain`, 90/85 on `terrain` and `sim`, 80 % on `app` model code | STD-TEST-09 | The main source of filler. Agents close coverage gaps with one small test per branch. This is how a suite reaches 5,000: 2,000 to 4,000 unplanned tests by M14 |
| Every kernel test runs on both kernel sets (TypeScript and Wasm) | M2, M5, M8 heading 10 | Doubles every kernel unit and property test, although the parity suite already proves the two sets equal |
| Every end-to-end spec runs by mouse and by touch, on Windows and on Linux | Build plan rules; STD-TEST-10 | 4 runs per journey. About 90 journeys are implied by M14, so about 360 packaged-app runs per pull request, roughly 90 minutes of serial time |
| The digest matrix: 4 runtimes x 2 systems x 2 kernel sets, plus `--jitless` | STD-TEST-07; M2, M8 | 17 runs per golden digest, on every pull request, including pull requests that cannot change a digest |
| Spikes kept as permanent tests | M0 10.4 (20 spikes) | Twenty slow platform checks per run, most of which answer a question once |

Plan-named cases today [C]: about 440 table rows in the fifteen test plans, about 900 named cases once a row's sub-cases are counted. With the multipliers, about 2,300 executions per full run; with coverage filler, 4,300 to 6,300 [E]. That is the 5,500 pattern again.

There is also one conflict to settle: STD-TEST-04 runs 100 cases per property on a pull request, while M2 heading 10.2 says about 1,000. This strategy keeps 100 on pull requests and 10,000 nightly.

## 3. Five rules that keep the suite small

### Rule 1: every test names what it guards

Each test carries exactly one guard tag, declared in the Vitest configuration with strict tags on, so an unknown tag fails the run [S: Vitest test tags, 4.1.0 and later]. Playwright journeys carry the same tags in their titles.

| Tag | Guards | Example |
|---|---|---|
| `hot:<id>` | A hot path of section 4 | `hot:los`, `hot:tick` |
| `format` | A file format, schema, migration or wire contract | Scenario v1 to v2 migration |
| `security` | A security or offline control | `app://` path traversal |
| `determinism` | Same inputs give the same bytes | Renumbering gives the same digest |
| `exit:<Mxx-n>` | An exit-checklist item that no other tag covers | M6 order text in both languages |
| `regression:<issue>` | A defect that reached the main branch | Named issue number |
| `journey` | A user workflow, end to end | Plan a platoon attack |

A lint rule fails a test without a tag. The reviewer agent asks one question of each new test: "Which wrong result would reach a planner if this test did not exist?" No answer, no test.

### Rule 2: test each rule once, at the lowest layer that can see it

A calculation is tested in the engine, never again in a component or a journey. A journey checks that the parts are wired together and that a planner can finish the task by mouse and by touch; it does not re-check numbers. A component test exists only for a widget with its own logic (a drag handle, a time scrubber), never for layout or markup.

### Rule 3: one law beats many examples

- **Known answers live in data, not in test count.** A kernel's vectors file (`*.kcap`, `sha256.json`) is read by one test that checks every row with soft assertions and names each failing row. Adding a row is free and adds no test.
- **A property replaces a family of examples.** "Adding an obstacle never lowers route cost" replaces twenty hand-built obstacle cases.
- **Parity is one test per kernel, not a second copy of the suite.** The parity test runs the property generators through both kernel sets and compares bytes. Every other kernel test runs on the Wasm set only, the one that ships. The TypeScript set is covered by parity and by the start-up self-test.
- **One contract suite per port, generated.** It runs against every adapter. The IPC walker is one test over every channel, not one test per channel.
- **One lint test per rule**, with its failing and passing fixtures inside it.

### Rule 4: the suite has a budget, gated like performance

A `tests/budget.json` file sets ceilings, and `pnpm tools test-budget` checks them in CI (it reads `vitest list --json` and the Playwright list).

| Layer | Ceiling at M14 | Per-test time |
|---|---|---|
| Unit and known-answer | 800 | 50 ms; slower needs the `slow` tag and a reason |
| Property, metamorphic, model-based | 150 | 2 s at 100 runs |
| Contract (generated per port, IPC walker) | 40 | 1 s |
| Golden and digest | 40 goldens | 5 s per runtime |
| Component (browser mode) | 60 | 500 ms |
| Lint rules | 60 | 200 ms |
| End-to-end journeys | 40 | 30 s per run |
| Platform canaries (former spikes) | 8 | 60 s |
| Reserve, released by Michael only | 50 | |
| **Total** | **about 1,250** | |

Wall-time budgets: `pnpm check:changed` 90 s on the target machine; pull request 10 min wall time; main branch and milestone pull request 25 min; nightly not limited, but reported.

Going over a ceiling fails CI. The fix is to merge, replace with a property, or delete; raising a ceiling is Michael's decision, like any budget change.

### Rule 5: tests are pruned, not only added

At every milestone close, the reviewer agent gets a **redundancy report** and acts on it:

- **Tests that can't fail and duplicate tests.** Stryker, run with per-test coverage, records which tests cover each mutant. A test that covers no mutant cannot fail; two tests that cover the same mutants are duplicates [S: Stryker mutant states; the "redundant tests" method]. Each one is merged or deleted, or the reviewer writes down why it stays (public API checks that Stryker cannot mutate, for example).
- **The 20 slowest tests** and anything over its per-test time.
- **Flake log.** A test that flaked twice in a milestone is fixed or deleted. It is not kept on retries.
- **Coverage drop.** A drop in coverage on a hot path is a finding; a high number elsewhere is not a goal.

The report goes into the milestone's tasks file as evidence, and the net test count per layer goes into STATUS.md.

## 4. Hot paths: where the depth goes

These are the parts where a wrong sign is a wrong plan, or where speed is a budget. Each gets the full set: known-answer vectors, one to three laws as properties, parity (where there is a kernel), a golden digest, and mutation testing with a score of at least 80 %.

| Id | Hot path | Milestone | Laws that carry most of the weight |
|---|---|---|---|
| `hot:detmath` | Exact maths, Threefry RNG, hashing | M0, M8 | Known-answer vectors; identical bytes on every runtime |
| `hot:tiles` | Tile store: reader, inflate, CRC, pin and evict | M1, M2 | Corrupt input gives a typed error and no stray write; one load per tile under three workers |
| `hot:geo` | MGRS and geodesy | M1 | Round trip, including the 24 degrees east zone edge |
| `hot:los` | Line of sight and viewshed (R2, R3, point kernel) | M2 | Higher observer never sees less; eight symmetries exact; tile boundaries do not change output |
| `hot:route` | Mobility cost and routing | M5 | No route through impassable cells; an obstacle never lowers cost; closed forms within 2.75 % |
| `hot:tick` | Simulation tick: wheel, movement, visibility scheduling | M8 | Fast engine equals the reference engine; renumbering gives the same digest; snapshot then continue equals the whole run |
| `hot:adjudicate` | Adjudication machinery (contracts only, not outcome content) | M10 | A manual ruling equal to the drawn one gives the same later state; stocks never go negative |
| `hot:view` | Side-view filter | M8, M9, M11 | No side view carries an undetected entity |
| `hot:formats` | Scenario, log, track and replay formats; migrations | M3 to M12 | Round trip is byte-stable; migrated equals fresh; the log chain breaks exactly at a flipped byte |
| `hot:replay` | Replay and branches | M12 | Replay state equals simulation state at every tick; random scrub order equals a linear pass |
| `hot:batch` | Batch runner and statistics | M13 | 1, 2 and N workers give the same results |

Outside the hot paths (shell, panels, products, library), the default is: behaviour tests only where there is real logic, plus the journeys. No coverage floor drives tests there.

## 5. Where each test runs

Most of the time saving comes from running the expensive parts only where they can find something.

| Tier | When | What runs | Budget |
|---|---|---|---|
| Local | `pnpm check:changed` (Stop hook) | Static checks; unit, property (100 runs, fixed seed) and contract tests of the changed packages and their dependants (`vitest --changed`) | 90 s |
| Pull request | Every pull request | Linux and Windows in parallel. Both: static, all unit, property and contract tests. Linux: component tests; every journey by mouse in two shards; journeys tagged `touch` by touch; release smoke and fuse check; offline test. Windows: three smoke journeys. Goldens on Node 24 and the Electron utility process | 10 min |
| Pull request touching engines | A path filter on `domain`, `terrain`, `sim`, `crates`, format schemas, the toolchain files or the lockfile | Adds the full digest matrix (17 runs per golden) as a required check. A difference blocks the merge, as STD-TEST-07 says | +5 min |
| Main branch and milestone pull request | Push to `main`; the milestone pull request | Everything: full digest matrix, every journey by mouse and by touch on both systems, platform canaries | 25 min |
| Nightly | Once a day | Fresh property seeds at 10,000 runs; kernel fuzz (45 min); Stryker incremental; full journeys on Windows | Reported |
| Weekly and milestone close | Weekly, and before every review stop | Full Stryker on hot paths, the redundancy report, the 20 slowest tests | Reported |

A digest cannot change in a pull request that touches none of the engine paths, so skipping the matrix there loses nothing; `main` runs it again on every push.

A journey is tagged `touch` when it uses a gesture: drag, long press, pinch or a touch-only menu. Mouse and touch share one input abstraction, and the pointer layer has its own component tests for tap, long press, drag and pinch. So a journey that only presses buttons proves nothing more by touch. The build plan's rule that every journey runs by touch still holds on `main` and on each milestone pull request.

## 6. Changes to the plans

| # | Change | Replaces |
|---|---|---|
| C1 | Guard tags with strict tags, and the lint rule (Rule 1) | New lint rule in M0 T04 |
| C2 | Test budget file and `test-budget` gate (Rule 4) | New gate in M0 T25 beside `budgets.json` |
| C3 | Coverage: hot paths gate on mutation score (80 % target, fail under 70 %, already in STD-TEST-08) and on coverage of changed lines; the package line floors become a report with a safety floor of 80 % lines on `domain`, `terrain` and `sim` | STD-TEST-09's 95/90 and 90/85 floors |
| C4 | Kernel tests on the Wasm set only; one parity test per kernel over the property generators | "Every kernel test runs on both kernel sets" (M2, M5, M8) |
| C5 | Touch on pull requests only for journeys that use gestures; every journey by touch on `main` and milestone pull requests | "Every end-to-end test runs by mouse and by touch" on every pull request (build plan, STD-TEST-10) |
| C6 | Full digest matrix on engine-path pull requests and `main`; two runtimes on other pull requests | Full matrix on every pull request (STD-TEST-07) |
| C7 | Spikes: after M0, S-01, S-02, S-04, S-08, S-11, S-12, S-17 and S-18 become **platform canaries** (nightly, and on any Electron, Node or Rust upgrade). The rest are answered once, recorded in a decision record, and deleted | `pnpm test:spikes` kept as permanent tests (M0 10.4) |
| C8 | Property runs: 100 on pull requests, 10,000 nightly, everywhere | M2's "about 1,000 cases each" |
| C9 | The M2 "kernel set `ts`" end-to-end rerun becomes one journey on the TypeScript set | Every M2 flow repeated on `ts` |
| C10 | End-to-end journeys: at most 40 by M14, allotted per milestone (section 7) | No limit |
| C11 | Milestone close adds the redundancy report, slowest-test list and net count per layer to the evidence | `milestone-close` skill and reviewer checklist |

Nothing here removes a security check, an offline check, a determinism check or a performance budget. The offline zero-request test and the fuse check still run on every pull request.

## 7. Allowance per milestone

A milestone may add up to its allowance of new tests (all layers) and journeys. Unused allowance does not carry over. A milestone that needs more takes it from the reserve with Michael's approval, or first removes tests found redundant.

| Milestone | New tests | Journeys | Weight |
|---|---|---|---|
| M0 Foundations | 120 | 3 | Security, IPC, hashing, lint rules |
| M1 Offline map | 110 | 4 | `hot:tiles`, `hot:geo`, imports |
| M2 Terrain analysis | 120 | 4 | `hot:los` |
| M3 Scenario and forces | 80 | 3 | `hot:formats`, undo and redo model test |
| M4 Graphics and courses of action | 70 | 3 | Geometry validity |
| M5 Mobility and routes | 70 | 2 | `hot:route` |
| M6 Planning workflow and products | 60 | 3 | State machine, order text |
| M7 Rehearsal | 50 | 2 | Timing against the matrix |
| M8 Headless simulation | 120 | 0 | `hot:tick`, `hot:detmath`, `hot:view` |
| M9 Simulation in the app | 50 | 3 | App run equals command-line digest |
| M10 Adjudication machinery | 80 | 2 | `hot:adjudicate` contract kit |
| M11 Opposing force | 60 | 3 | Rule decisions, view handover |
| M12 Replay and review | 60 | 3 | `hot:replay` |
| M13 Batch and analytics | 60 | 2 | `hot:batch` |
| M14 Library, packaging, hardening | 40 | 3 | Install offline, apply a tactic |
| **Total** | **1,150** + 100 reserve | **40** | |

## 8. What a good test looks like here

- Its name is a sentence about behaviour (STD-TEST-03) and its tag says what it guards.
- It would fail for a bug a planner would notice. Not for a renamed variable, a moved button or a library upgrade that changes nothing a planner sees.
- It uses an injected clock, a seed and code-built fictional fixtures; no sleeps, no network, no real time (STD-TEST-11, -12).
- It states where its expected value comes from: a published reference, a hand calculation or an independent script.

Not written, ever: tests of constants, getters or framework behaviour; tests that re-implement the code; markup snapshots; one test per enum value where a table or a property fits; a second test of the same rule at a higher layer; mock-only tests that check the mock was called.

## 9. Checks against current tools

- Vitest test tags (`test.tags` in the configuration, `--tags-filter`, strict by default) exist from Vitest 4.1.0, so they are available in the Vitest 5 line the plans pin [S]. A tag can also set `timeout` and `retry`.
- `vitest --changed` runs the tests related to changed files; M0 T01's `check:changed` uses it.
- Playwright has `--only-changed` and tag filtering with `--grep`, which the pull request tier uses for the `touch` journeys [S].
- Stryker's report records, per mutant, the tests that cover it, which is what the redundancy report needs [S].
- GitHub merge queues are not available on a personal private repository, so the plan uses path-filtered required checks plus a full run on every push to `main` instead. To confirm at M0 T02.

Sources: [Vitest test tags](https://vitest.dev/guide/test-tags), [Vitest CLI](https://vitest.dev/guide/cli.html), [Playwright command line](https://playwright.dev/docs/test-cli), [Stryker mutant states and metrics](https://stryker-mutator.io/docs/mutation-testing-elements/mutant-states-and-metrics/), [Automatically detecting redundant tests](https://lakitna.medium.com/automatically-detecting-redundant-tests-be9151fdd855).
