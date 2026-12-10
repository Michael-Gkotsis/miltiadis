# Delivery status

Read at the start of every session (the SessionStart hook prints it). Update at the end of every task. Keep it under 60 lines: current state only; history is in git and the tasks files.

## Now
- Milestone: none started (M0 next)
- Branch: main
- Last task done: none
- Next task: M00-T01
- Blockers: none; M0 waits for Michael's go (CI workflow is built in M00-T02)

## Gate 0: ready to start M0
- [ ] Private GitHub repository `miltiadis` created (decided 10 Dec 2026) and added to the project; `main` takes changes only through pull requests with green CI; agents merge their own PRs once checks pass (owner, 10 Dec 2026)
- [x] CI service: GitHub Actions, Windows x64 + ubuntu-22.04 runners (workflow itself is built in M00-T02)
- [x] Application name: Miltiadis (Michael, 10 Dec 2026); icon and identity still open
- [x] Reference machine: Michael's PC (Ryzen 7 3700U, 4C/8T, Radeon Vega 10, Pop!_OS 22.04; budgets at 8 GB); Michael runs the M0 probe on it (10 Dec 2026)
- [x] Supported systems: Windows 10 21H2/22H2 (incl. LTSC 2021) and Windows 11, Ubuntu 22.04 LTS and later, x64 (10 Dec 2026)
- [x] Graphics: integrated graphics assumed; hardware WebGL2 is the floor (10 Dec 2026)
- [x] (10 Dec 2026, PR #5) Cross-plan reconcile pass done (docs/plans/README.md, 10 points), M8 formats folded in, test strategy changes C1 to C11 folded into the plans and M0 tasks
- [ ] GreekArmy repository or folder shared for standards reconciliation (optional for M0)

## Open owner questions
- Raised by the reconcile pass (docs/plans/README.md, plans' heading 13); each is decided at its milestone, none blocks M0:
  - M2: "both kernel sets" exit item vs test strategy C4; M5/M8/M10 run counts above C8's 100 cases
  - M6: terrain worker count on 4 cores (reference tier ~4.2 s vs 5 s package budget)
  - M7: kernel ABI number for `sk_store_checksum`
  - M9: accept the `SimHost` port; M12: `RUNID-V1` vs `BRANCHID-V1` for branches
  - M1-M8: e2e flows above the journey allowance (merge or release reserve)

## Decisions taken during the build
- 10 Dec 2026: lean test strategy adopted (docs/plans/test-strategy.md): test budget and guard tags from M0
- 10 Dec 2026: Gate 0 answers in docs/plans/00-shared-decisions.md 2.9 (machine, graphics, systems, contrast fixes)
- (one line each, with the ADR number)
