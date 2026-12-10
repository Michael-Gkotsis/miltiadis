---
name: milestone-close
description: Close a milestone or reach a review stop: verify every exit item with evidence, get an independent review, run the demo, open and merge the PR once checks pass, then stop for the owner's approval.
---
1. Confirm every task before this point is `done` with evidence. If not, finish them first.
2. For each exit item, run its check and record the command and result in `evidence`. Items that need the owner's reference machine are marked UNVERIFIABLE in `notes` with the exact command for the owner to run; they are not set to pass. Then produce the test evidence of `docs/plans/test-strategy.md` Rule 5 (change C11) and record it in the tasks file `evidence`: the redundancy report (from the full Stryker run with per-test coverage: tests that cover no mutant, and tests that cover the same mutants), the 20 slowest tests with anything over its per-test time, the flake log, and the net test count per layer against the milestone's allowance (section 7) and the ceilings in `tests/budget.json`. The net count per layer also goes into `docs/progress/STATUS.md`.
3. Start the `milestone-reviewer` agent with the milestone id, plan path, items in scope and the test evidence of step 2. Fix every FAIL it reports, then run it again until the verdict is READY FOR OWNER REVIEW.
4. Walk the plan's demo script on the built app and capture screenshots for the PR.
5. Run the full `pnpm check`, `pnpm bench:gate` and both end-to-end projects one final time.
6. Open or update the milestone PR to `main`: summary, exit checklist with evidence, the reviewer's verdict, the demo steps, the restated budgets and the open questions.
7. Set the tasks file `status` to `review` (or the stop's status to `doing`), update `docs/progress/STATUS.md` and push, so the status lands with the merge.
8. Merge it yourself once CI is green on Windows and Linux and the reviewer's last verdict is READY FOR OWNER REVIEW: `gh api -X PUT repos/Michael-Gkotsis/miltiadis/pulls/<n>/merge -f merge_method=merge` (a merge commit keeps the task commits). Never merge with a red or pending check, and never bypass a check to get there.
9. Tell the owner what was merged and what to check, in order, and stop. The next milestone (or the work after a review stop) starts only after the owner approves; record the approval in `approvedBy` and set `status` to `approved`. If the owner finds a problem, fix it in a new PR; revert the merge only if the owner asks.
