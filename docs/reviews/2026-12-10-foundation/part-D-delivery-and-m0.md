# Foundation review, part D: delivery process and readiness to start M0

Reviewed 10 December 2026. Scope: build plan overview and milestones, shared decisions, plans index, test strategy, M0 plan, R1 as it bears on M0, STATUS.md and the 15 tasks files, `.claude/` (settings, hooks, rules, skills, reviewer), `tools/delivery/gen_tasks.py`, `AGENTS.session-routine.md`. Hooks were run against sample inputs in a scratch copy. Versions were checked today against the npm registry, rust-lang.org and nodejs.org.

**Short answers.**
- Versions: current.
- Start M00-T01 tomorrow and finish M0 without guessing: no. T01 needs the npm scope. T02 needs a CI design and a paid GitHub plan. T06 needs the design proposal text. T16 needs the UI library written into a plan. T29 needs a reference-machine procedure.
- PR CI in 10 minutes: reachable at M0 size only as a parallel job graph with caches. Nobody has designed it, and the test budget does not close at its own ceilings (D15).
- Owner input before or during M0: six items (D1, D2, D4, D5, D7, D14).

## 1. What we have

- **Pinned versions are current.** Every pin in the build-plan table equals npm `latest` today: Electron 45.7.0, Vite 8.4.2, electron-vite 6.0.0 (its peer range includes Vite 8), electron-builder 26.18.0, TypeScript 7.0.2, ESLint 10.16.0, React 19.3.1, Vitest 5.1.2, Playwright 1.65.2, Zod 4.6.7, pnpm 12.28.0. typescript-eslint 8.75.0 still needs TypeScript below 6.1, so the two-compiler set-up is right. Rust stable is 1.100.1. Node 24.24.0 and 26.15.0 are both LTS. No wasm-bindgen, by design.
- **The M0 plan is concrete where it counts**: file-level module map, schemas, known-answer vectors, a commands table, budgets with gate kinds, and 20 spikes, each with a pass criterion and a fallback. S-08 is honestly marked as having no acceptable fallback.
- **Tasks files match the plans exactly.** Re-running the generator gives 15 of 15 identical files.
- **The edit guard works for its main cases** (tested). It blocks a reworded task, an exit item set to pass without evidence, and an owner stop closed without `approvedBy`. It asks on `budgets.json`.
- **A complete delivery loop exists**: session routine, start, task and close skills, and a read-only reviewer that must reproduce evidence itself.
- **The test strategy sets ceilings and tiers** and is already folded into M0 tasks T04, T25 and T30.
- **Estimates and unverified facts are labelled** ([E], [U]) and every [U] has a spike.
- **Gate 0 answers are recorded**: reference machine, supported systems, graphics floor.

## 2. Gaps

**D1. Critical. GitHub plan and Actions budget.**
Evidence: STATUS.md Gate 0, first box (unticked); test-strategy section 5 and section 9, last bullet; GitHub plans page; Actions runner pricing page.
Gap: protected branches in private repositories are a GitHub Pro feature, so "main only through pull requests with green CI" cannot be enforced on a free personal account. Free includes 2,000 Actions minutes a month, Pro 3,000. Linux 2-core costs 0.006 USD a minute, Windows 2-core 0.010. One pull-request-tier push uses about 20 to 30 runner minutes across both systems, and the nightly tier (45 minutes of fuzz, Stryker, Windows journeys) about 60 to 90 a day [E]. The allowance runs out in the first weeks of M0. With no spending budget, jobs stop starting, and the skills forbid a merge without green checks.
Fix: the owner moves to Pro or an organisation plan, sets a monthly Actions budget (40 to 60 USD is my estimate), and creates the ruleset with required checks. T02 records minutes used per tier in STATUS.md.
By: before M00-T02. Owner decision: yes.

**D2. High. The `ubuntu-22.04` runner is being retired.**
Evidence: shared decisions 2.9; M0 section 1.2 item 15 and T02; actions/runner-images issue 14254.
Gap: the label has been deprecated since 17 September 2026. Jobs fail in brownouts on 23 and 30 March and 6 and 13 April 2027. The label is removed on 17 April 2027. On the plans' own effort figures that falls inside M1 or M2. No Windows image is named at all.
Fix: at T02 run the Linux jobs in an `ubuntu:22.04` container pinned by digest on `ubuntu-24.04`, or use the reference machine (Pop!_OS 22.04) as an on-demand self-hosted runner. Name `windows-2022` (nearest to the Windows 10 floor) for pull requests. Amend decision 2.9.
By: M00-T02. Owner decision: yes.

**D3. High. CI is not designed.**
Evidence: T02 says only "running `pnpm check`"; M0 sections 4.8, 7.9, 10.6, 11.5; test-strategy section 5. No workflow, trigger, cache or schedule is described anywhere.
Gap: the tiers are "every pull request" (10 minutes) and "milestone pull request" (25 minutes). The process has one branch and one pull request per milestone, so the tier for each task push is undefined. No task owns the end-to-end, offline, digest-matrix, nightly or weekly jobs. The `ci-ratio` gate (10 base and head pairs, 5 processes each) and the offline-build job have no tier. Standard private-repository runners have 2 cores. As a single job the Windows path is about 9 to 13 minutes at M0 size [E].
Fix: add a CI design section to the M0 plan before T02. Triggers: a push to `milestone/**` runs the 10-minute tier; a label or manual dispatch runs the full tier at review stops; `main`; schedules. Build once and fan out by artefact. Cache the pnpm store, rustup, the cargo target folder and the Electron binary. Unpacked builds on the 10-minute tier, installers on the full tier. Put `ci-ratio` and the offline build on `main` and nightly. Add an exit item: "10-minute tier p50 at or under 10 minutes over the last 10 runs".
By: M00-T02. Owner decision: no.

**D4. High. Names are needed at T01, yet STATUS.md says nothing blocks M0.**
Evidence: STATUS.md line 23; M0 section 13.3 questions 1, 4 and 6.
Gap: the npm scope `@scope/` is in every package name and import (T01). The installer identity fixes the user-data folder (T17). The database `application_id` "TPC1" is a placeholder (T15). Unsigned installers and the two developer surfaces also wait for a yes.
Fix: the owner confirms defaults now: scope `@miltiadis`, an application id, a database id for Miltiadis, unsigned until M14, both developer surfaces and their shortcuts.
By: before M00-T01. Owner decision: yes.

**D5. High. T06 cannot be written from the repository.**
Evidence: M0 sections 9.5 and 13.3 question 7. The design proposal is in neither the repository nor the project folder.
Gap: ADR-0001 to ADR-0016 need the DR-1 to DR-16 texts. ADR-0017 to ADR-0026 need accept or decline for each amendment, which is recorded nowhere.
Fix: the owner supplies the proposal and one line per amendment. Cheaper option: one "inherited decisions" index for the 26, and full records only for ADR-0027 to ADR-0031 (saves about a day).
By: before M00-T06. Owner decision: yes.

**D6. High. The UI component stack is not in any plan.**
Evidence: `docs/design/README.md` line 15 and `docs/design/design-system/README.md` (React Aria Components, generated tokens, Inter and JetBrains Mono as local WOFF2). No file under `docs/plans/` mentions React Aria. M0 section 8 and T16 list seven base components with no library. The versions table lacks `react-aria-components` (1.23.0 today). S-11 tests the content security policy for MapLibre, React and Zod only. `.claude/rules/renderer-fsd.md` points at `/mnt/project-files/mockups-generator/`, a path outside the repository.
Gap: the agent at T16 would hand-build the components or guess. The 450,000-byte entry-chunk budget predates the library. Tokens have two possible sources (`tokens.py` and the STD-REACT-11 token file).
Fix: add the stack to shared decisions 3.8 and the versions table. T16 builds the seven components on React Aria. Extend S-11 to a React Aria dialog and popover under `style-src 'self'`. Name the `tokens.py` output as the one token source. Point the rule at `docs/design/`.
By: M00-T16. Owner decision: no.

**D7. High. Reference-machine runs have no procedure.**
Evidence: M0 T29, exit items X08 and X09, sections 4.8 and 5.5; `milestone-close` steps 2, 5 and 8.
Gap: `ref-machine` gates need `pnpm bench` on the owner's laptop with the full toolchain and Playwright. No task or runbook covers that. What `bench:gate` does off the reference machine is undefined (a budget with no result "fails the gate"). The skill merges the milestone with those items unverifiable, and no path exists for recording results or approval on `main` after the merge. Windows has no reference machine. M0 question 3 (a GPU runner) is still open.
Fix: define two gate modes. Off the machine, counters and ratios gate and `ref-machine` rows read "not evaluated". On the machine, `--ref` gates everything. Write `docs/runbooks/reference-machine.md`. Register the laptop as an on-demand self-hosted runner, so the evidence is a CI run. Make T29 an owner stop. State that Windows timings are reported, not gated, until M14, or name a Windows machine.
By: M00-T25 and T29. Owner decision: yes.

**D8. High. The Stop hook can trap the agent and also misses new code.**
Evidence: `.claude/hooks/stop-check.mjs` lines 12 to 16 and 22 to 26. Both faults reproduced.
Gap: (a) it exits 2 even when `stop_hook_active` is true. With a red tree the agent can never stop to ask the owner, which `milestone-task` step 5 requires. (b) `git status --porcelain` shows a new untracked folder as one line ending in `/`. The extension filter then finds no code and the check is skipped. (c) `check:changed` is named only in the hook and the test strategy, not in the M0 plan or T01.
Fix: exit 0 with a warning when `stop_hook_active` is true. Add `--untracked-files=all`. Add `check:changed` to M0 section 7.9 and T01.
By: before M00-T01. Owner decision: no.

**D9. High. Owner approval is not guarded where it matters.**
Evidence: `M00.tasks.json` has no `owner-review` row. M0 section 12 keeps its T21 checkpoint in prose. `gen_tasks.py` line 20 builds `stops` and never writes it.
Gap: nine milestones (M0 to M4, M7, M9, M11, M12) have no closing stop row, so the hook's `approvedBy` check never fires. Setting the file to `status: approved` passes the hook (tested), and `milestone-start` checks only that field. X08 says "signed by the owner" with no field for it. Re-running the generator overwrites all progress. `needs` is free text ("1 to 7", "All", "M5 merged").
Fix: the generator emits a final `Mxx-Close` owner stop for every milestone, and M0 stops after T21 (if a fallback was taken) and T29. The hook requires `approvedBy` before `approved`. Add a merge mode, and a `--check` mode run in CI.
By: before M0 starts. Owner decision: no.

**D10. Medium. Pins are younger than the plan's own release-age rule.**
Evidence: M0 section 11.3 (`minimumReleaseAge: 10080`). Registry publish dates: Electron 45.7.0 on 9 December, Vite 8.4.2 on 8 December, typescript-eslint 8.75.0 on 7 December, MapLibre 6.21.0 and i18next 27.2.11 on 4 December. pnpm checks after resolving and fails the install, frozen lockfile included.
Fix: a rule in T01 and ADR-0031: pin the newest version at least 7 days old on the day of the task, and record the real pins. No exclusions.
By: M00-T01. Owner decision: no.

**D11. Medium. The edit guard has holes.**
Evidence: `.claude/hooks/guard-edits.mjs`, tested.
Gap: Bash edits bypass it. A `Write` that drops `tasks` or `exit` crashes it with exit 1, which does not block. `tests/budget.json` is not matched (only `budgets.json`). A task can be `done` with empty evidence. Evidence text containing `$'` is wrongly blocked as invalid JSON. Lint config, workflows, `deny.toml`, the licence list and the hooks themselves are unguarded.
Fix: block on any exception. Use a function replacer. Match the test budget. Ask on gate-defining files. Put the real guarantee in CI: compare the tasks-file signature with `main` and with generator output.
By: M00-T02. Owner decision: no.

**D12. Medium. Permission rules are both loose and tight.**
Evidence: `.claude/settings.json`.
Gap: the allow rule `git push origin milestone/*` also matches `milestone/m0:main` and a trailing `--force`. `pnpm --filter *` allows `pnpm --filter x add pkg`, which skips the dependency prompt. `git commit *` allows `--no-verify`. Missing rules will prompt in unattended sessions: `pnpm install`, `pnpm package`, `cargo build`, `cargo vendor`, `gh pr`, `gh run`, and the `gh api` merge that `milestone-close` step 8 orders. A bad commit message found by CI can be fixed only by a force push, which is denied.
Fix: tighten and extend the lists. Rely on the ruleset (D1) for `main`. Run commitlint in a local commit hook installed by the setup script.
By: M00-T01. Owner decision: no.

**D13. Medium. Mutation testing has no task.**
Evidence: test-strategy Rule 5, C3 and C11; M0 section 10.1 last paragraph and T30; R1 section 11 lists "Stryker's Vitest runner with Vitest 5" as not verified.
Gap: T30 must deliver a redundancy report from a full Stryker run. No task installs, pins (10.1.1 today) or proves it.
Fix: add it to T25 with a spike and a fallback (Vitest per-test coverage).
By: M00-T25. Owner decision: no.

**D14. Medium. The licence allow-list fails on the plan's own tools.**
Evidence: STD-DEP-04; M0 section 11.5. Registry licences: axe-core MPL-2.0 (required by section 10.5), lightningcss MPL-2.0, caniuse-lite CC-BY-4.0, lru-cache BlueOak-1.0.0, Inter OFL-1.1.
Fix: decide now. The strict list for shipped code, a wider named list for development-only tools, OFL-1.1 for fonts.
By: M00-T27. Owner decision: yes.

**D15. Medium. The test budget does not close at its own ceilings.**
Evidence: test-strategy section 3 (Rule 4) and section 5.
Gap: 40 journeys at 30 s in two shards is 10 minutes of test time alone. 40 goldens at 5 s on two runtimes is 400 s. 150 properties at 2 s is 300 s. Runners have 2 cores.
Fix: `tests/budget.json` also carries total seconds per layer and tier. Plan four shards from M6.
By: M00-T25. Owner decision: no.

**D16. Medium. Agent environment and task routine.**
Evidence: this review container has Node 22.23 and 24.22, pnpm 10.28, Rust 1.97, no Node 26, and a blocked Playwright download host. `milestone-task` steps 7 and 8.
Gap: no setup script exists. The skill marks a task done before the Windows CI result, though M0 section 12 says each task ends green on both systems. Evidence must hold a commit hash that does not exist yet. No task folds in `AGENTS.session-routine.md`.
Fix: one `ci/setup.sh` used by CI and the agent environment (T01). The skill waits for the CI run and records its link. Create the root `AGENTS.md` now.
By: M00-T01. Owner decision: no.

**D17. Low. Stale statements.**
M0 question 3 and the plans README say the CI service is open; STATUS.md says GitHub Actions. The Gate 0 repository box is unticked although six pull requests are merged. The generator lives at `tools/delivery/gen_tasks.py`.

## 3. No-regret improvements

- **Move S-01, S-02 and S-03 into T13 and T16** (no cost). They need only the scheme handler and one worker. The answers that shape M2, M7 and M13 arrive in the second week, not the fifth.
- **Run the reviewer at T12 and T21 as well** (two extra runs). One 30-task pull request is too large for one review pass.
- **Electron upgrade rule** (half a day per milestone). Electron 46 is in beta and support for 45 ends on 27 April 2027. Make the upgrade task T00 of every milestone: release-age gate, canaries, digest matrix, baseline re-recorded.
- **Record two Electron 45 changes in `rules/electron-main.md`** (minutes). Sandboxed preloads no longer have `Buffer`, `events` or `timers`. Files inside the archive open only through `fs`.
- **Measure `protocol.registerSource()` in S-03** (half a day, record only). It is experimental in Electron 45 and serves a custom scheme from disk without a JavaScript handler.
- **A manual Windows debug workflow** (one hour): run one spike and upload its logs. The agent works on Linux, so every Windows fault is otherwise a full CI round trip.

Sources: registry.npmjs.org package metadata; static.rust-lang.org stable channel; nodejs.org release index; github.com/actions/runner-images/issues/14254; docs.github.com (GitHub's plans; Actions runner pricing); electronjs.org/blog/electron-45-0; endoflife.date/electron; pnpm release-age behaviour as described at dev.classmethod.jp (pnpm 11 and `minimumReleaseAge`).
