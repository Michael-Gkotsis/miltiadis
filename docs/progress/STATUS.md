# Delivery status

Read at the start of every session (the SessionStart hook prints it). Update at the end of every task. Keep it under 60 lines: current state only; history is in git and the tasks files.

## Now
- Milestone: none started (M0 next)
- Branch: main
- Last task done: none
- Next task: M00-T01
- Blockers: see "Gate 0" below

## Gate 0: ready to start M0
- [ ] Private GitHub repository `miltiadis` created (decided 10 Dec 2026) and added to the project; `main` takes changes only through pull requests with green CI; agents merge their own PRs once checks pass (owner, 10 Dec 2026)
- [ ] CI service chosen (GitHub Actions on Windows and Linux recommended)
- [x] Application name: Miltiadis (Michael, 10 Dec 2026); icon and identity still open
- [x] Reference machine: Michael's own 4 to 6 core, 8 GB PC; Michael runs the M0 probe on it (10 Dec 2026)
- [x] Supported systems: Windows 10 21H2/22H2 (incl. LTSC 2021) and Windows 11, Ubuntu 22.04 LTS and later, x64 (10 Dec 2026)
- [x] Graphics: integrated graphics assumed; hardware WebGL2 is the floor (10 Dec 2026)
- [ ] Cross-plan reconcile pass done (docs/plans/README.md, 10 points), M8 formats folded in, test strategy changes C1 to C11 folded into the plans and M0 tasks
- [ ] GreekArmy repository or folder shared for standards reconciliation (optional for M0)

## Open owner questions
- (one line each, with a link to the decision card or PR comment)

## Decisions taken during the build
- 10 Dec 2026: lean test strategy adopted (docs/plans/test-strategy.md): test budget and guard tags from M0
- 10 Dec 2026: Gate 0 answers in docs/plans/00-shared-decisions.md 2.9 (machine, graphics, systems, contrast fixes)
- (one line each, with the ADR number)
