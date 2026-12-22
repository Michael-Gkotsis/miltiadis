# Delivery status

Read at the start of every session (the SessionStart hook prints it). Update at the end of every task. Keep it under 60 lines: current state only; history is in git and the tasks files.

## Now
- Milestone: M0 Foundations, in progress (Michael's go, 11 Dec 2026)
- Branch: milestone/m0
- Last task done: M00-T13 (Electron shell, app://bundle, lock-down; S-01 and S-03 pass; Linux build artifact on every CI run)
- Next task: M00-T14. Resumed by Michael 22 Dec 2026; work moves to a new thread (Opus 5.6 orchestrating, Sonnet 5.6 for most tasks)
- 22 Dec 2026: age and safety recheck on resume done (c8bb20d): all pins >= 7 days, no advisories; pnpm 12.28.0, typescript-eslint 8.75.0, vite 8.4.2 moved to the plan's versions. Owner questions: Node 24.23.0 -> 24.24.0 (security release, 16 CVEs, 4 High); Electron 45.6.1 -> 45.8.2 on 25 Dec (Chromium security fixes) or 45.7.0 now
- 15 Dec 2026: 7-day recheck of the cargo-deny exception crates done, all clean; exception closed
- Blockers: none
- Models (Michael, 11 Dec 2026): Sonnet 5.5 at high effort writes most tasks; Opus 5.5 at high effort takes the Rust/Wasm kernels, simulation core, determinism and any task Sonnet fails twice; independent reviews on Fable. Each task's notes record the model used.

## Gate 0: ready to start M0
- [x] Private GitHub repository `miltiadis` created and added to the project (10 Dec 2026)
- [x] Repository made public for free CI and rulesets (Michael, 10 Dec 2026); no real data ever enters it (foundation review P1)
- [x] `main` protected by a ruleset: pull request required, force push and deletion blocked (Michael, 10 Dec 2026); required status checks are added once M00-T02 creates CI; agents merge their own PRs once checks pass
- [x] CI service: GitHub Actions (free on the public repository); Linux jobs in an `ubuntu:22.04` container on `ubuntu-24.04`, Windows on `windows-2022` (shared decisions 2.10; workflow built in M00-T02)
- [x] Application name and identity: Miltiadis, npm scope `@miltiadis`, app id `gr.miltiadis.app`, database id "MLTD" (shared decisions 2.10); icon still open
- [x] Reference machine: Michael's PC (Ryzen 7 3700U, 4C/8T, Radeon Vega 10, Pop!_OS 22.04; budgets at 8 GB); Michael runs the M0 probe on it (10 Dec 2026)
- [x] Supported systems: Windows 10 21H2/22H2 (incl. LTSC 2021) and Windows 11, Ubuntu 22.04 LTS and later, x64 (10 Dec 2026)
- [x] Graphics: integrated graphics assumed; hardware WebGL2 is the floor (10 Dec 2026)
- [x] (10 Dec 2026, PR #5) Cross-plan reconcile pass done (docs/plans/README.md, 10 points), M8 formats folded in, test strategy changes C1 to C11 folded into the plans and M0 tasks
- [ ] GreekArmy repository or folder shared for standards reconciliation (optional for M0)

## Open owner questions
- Foundation review (10 Dec 2026, `docs/reviews/2026-12-10-foundation/00-summary.md`): the 7 pre-M0 decisions are taken (shared decisions 2.10); later items are listed in its section 4 and decided at their milestone. M0 asks at stop A: reference-machine route and Windows gating (M0 question 9)
- Raised by the reconcile pass (docs/plans/README.md, plans' heading 13); each is decided at its milestone, none blocks M0:
  - M2: "both kernel sets" exit item vs test strategy C4; M5/M8/M10 run counts above C8's 100 cases
  - M6: terrain worker count on 4 cores (reference tier ~4.2 s vs 5 s package budget)
  - M7: kernel ABI number for `sk_store_checksum`
  - M9: accept the `SimHost` port; M12: `RUNID-V1` vs `BRANCHID-V1` for branches
  - M1-M8: e2e flows above the journey allowance (merge or release reserve)

## Decisions taken during the build
- 10 Dec 2026: lean test strategy adopted (docs/plans/test-strategy.md): test budget and guard tags from M0
- 10 Dec 2026: M0 end-to-end = 3 journeys (startup, map-input, diagnostics), the 5 earlier specs merged with every assertion kept (Michael's card; M0 plan 10.5)
- 10 Dec 2026: Gate 0 answers in docs/plans/00-shared-decisions.md 2.9 (machine, graphics, systems, contrast fixes)
- 10 Dec 2026: foundation review applied ("apply all with defaults"): shared decisions 2.10, 2.11 and section 6; M0 plan amended (CI design 11.6, names, React Aria, tokens T31, fonts, probe loops, stop A); kit fixed (Stop hook, edit guard, permissions, `Mxx-Close` owner stops, root AGENTS.md)
- 11 Dec 2026 (Michael): CI produces a Linux build on every run (app from T13, installer from T17), not only on the full tier
- 11 Dec 2026 (Michael): every dependency, action, crate, image and tool is checked for compromise before use (docs/security/supply-chain.md); results go in the task evidence
- 11 Dec 2026 (Michael, card): the ChainDrop incident entry blocks the exact compromised @cacheable versions, not the whole scope
- 11 Dec 2026 (Michael, card): T10 split. The cargo workspace lands now; cargo-deny 0.22.3 and cargo-about 0.9.3 are added about 16 Dec, when serde_json 1.0.157 and serde 1.0.230 are 7 days old (their locked sets carry serde_json 1.0.154 with RUSTSEC-2026-0649/0650/0659 and a yanked serde 1.0.229)
- 11 Dec 2026 (Michael, card): cargo deny runs on Linux only (ring and windows_* ship prebuilt objects linked on Windows)
- (one line each, with the ADR number)
