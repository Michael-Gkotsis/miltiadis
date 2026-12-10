---
name: milestone-start
description: Start the next milestone of the tactical planning tool. Use when the owner has approved the previous milestone and says to begin the next one.
---
1. Confirm the previous milestone's file in `docs/progress/milestones/` has `status: "approved"` and its PR is merged. If not, stop and say what is missing.
2. Read `docs/plans/00-shared-decisions.md`, then the whole plan named in the next milestone's tasks file. Read headings 1 and 13 closely: the changes against the build plan, the open questions and the assumptions about neighbouring plans.
3. Reconcile (the plan's first work task): compare every assumption about earlier milestones with the code as it is now. List each mismatch with the file and line. Fix plan-side mismatches in a short `docs/progress/<M>-reconcile.md`; anything that changes scope, a format version, a budget or an interface the owner approved goes to the owner as a decision with a recommendation, before coding starts.
4. Check current documentation for every library version the plan pins; note any that changed since the plan was written.
5. Set the tasks file `status` to `in-progress`, create branch `milestone/m<N>` from `main`, update `docs/progress/STATUS.md` (milestone, branch, open questions, next task), commit and push.
6. Report to the owner: the reconcile list, decisions needed, and the first three tasks.
