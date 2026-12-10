---
name: milestone-start
description: Start the next milestone of the tactical planning tool. Use when the owner has approved the previous milestone and says to begin the next one.
---
1. Confirm the previous milestone's file in `docs/progress/milestones/` has `status: "approved"` with `approvedBy` set, that its `Mxx-Close` row is `done` with `approvedBy` naming the owner's approval, and that its PR is merged. If the owner's approval was given (a message or a PR review) but is not yet recorded, record it in step 7's first commit on the new branch. If there is no approval, stop and say what is missing. For M0 there is no previous milestone: check the Gate 0 list in `docs/progress/STATUS.md` instead.
2. Confirm the mockups for this milestone are approved: read the mockup debt table in `docs/design/README.md`. Every row for this milestone must read "approved" or "compose from components". If any row still reads "mockup needed", stop and send the list to the owner; start only when the owner approves those mockups or says to go ahead without them. Where an approved mockup is older than the plan, the plan wins; list such screens for regeneration.
3. Run `python3 tools/delivery/gen_tasks.py --check`. If it fails, stop: the tasks files and the plans disagree.
4. Read `docs/plans/00-shared-decisions.md`, then the whole plan named in the next milestone's tasks file. Read headings 1 and 13 closely: the changes against the build plan, the open questions and the assumptions about neighbouring plans.
5. Reconcile (the plan's first work task): compare every assumption about earlier milestones with the code as it is now. List each mismatch with the file and line. Fix plan-side mismatches in a short `docs/progress/<M>-reconcile.md`; anything that changes scope, a format version, a budget or an interface the owner approved goes to the owner as a decision with a recommendation, before coding starts.
6. Check current documentation for every library version the plan pins; note any that changed since the plan was written.
7. Set the tasks file `status` to `in-progress`, create branch `milestone/m<N>` from `main`, update `docs/progress/STATUS.md` (milestone, branch, open questions, next task), commit and push.
8. Report to the owner: the reconcile list, mockups still needed, decisions needed, and the first three tasks.
