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
- [ ] Reference machine named and who runs the hardware probe on it
- [ ] Supported Windows and Linux versions
- [ ] Discrete GPU assumed on the 4 to 6 core, 8 GB target, or integrated graphics
- [ ] Cross-plan reconcile pass done (docs/plans/README.md, 10 points), M8 formats folded in, test strategy changes C1 to C11 folded into the plans and M0 tasks
- [ ] GreekArmy repository or folder shared for standards reconciliation (optional for M0)

## Open owner questions
- (one line each, with a link to the decision card or PR comment)

## Decisions taken during the build
- 10 Dec 2026: lean test strategy adopted (docs/plans/test-strategy.md): test budget and guard tags from M0
- (one line each, with the ADR number)
