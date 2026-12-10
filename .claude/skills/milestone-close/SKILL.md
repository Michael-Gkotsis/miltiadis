---
name: milestone-close
description: Close a milestone or reach a review stop: verify every exit item with evidence, get an independent review, run the demo, open the PR and stop for the owner.
---
1. Confirm every task before this point is `done` with evidence. If not, finish them first.
2. For each exit item, run its check and record the command and result in `evidence`. Items that need the owner's reference machine are marked UNVERIFIABLE in `notes` with the exact command for the owner to run; they are not set to pass.
3. Start the `milestone-reviewer` agent with the milestone id, plan path and items in scope. Fix every FAIL it reports, then run it again until the verdict is READY FOR OWNER REVIEW.
4. Walk the plan's demo script on the built app and capture screenshots for the PR.
5. Run the full `pnpm check`, `pnpm bench:gate` and both end-to-end projects one final time.
6. Open or update the milestone PR to `main`: summary, exit checklist with evidence, the reviewer's verdict, the demo steps, the restated budgets and the open questions. Do not merge.
7. Set the tasks file `status` to `review` (or the stop's status to `doing`), update `docs/progress/STATUS.md` and push.
8. Tell the owner what to check, in order, and stop. The next milestone starts only after the owner approves; record the approval in `approvedBy` and set `status` to `approved`.
