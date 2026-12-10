---
name: milestone-task
description: Do the next task of the active milestone end to end, from reading its plan section to a pushed commit with evidence. Use for each work-breakdown task.
---
1. Pick the first task in the active tasks file whose `needs` (task ids) are all `done` or `skipped` and whose status is not done. Read its `needsNote` too, if it has one: it holds conditions the ids could not express. Set it to `doing`.
2. Read the plan sections the task names, the path-scoped rules for the files you will touch, and the existing code around them. Check current library docs before using an API you have not used in this repo.
3. Write the test first at the lowest level that can show the behaviour (unit, property, golden, parity, end to end by mouse and touch). Watch it fail for the right reason.
4. Implement. Keep the change inside the task; note anything else you find in the tasks file `notes`, do not fix it in passing.
5. Run `pnpm check`. For performance-relevant work also `pnpm bench` and `pnpm bench:gate`. Fix until green. Never skip, weaken or delete a test, a lint rule, a gate or a budget to get green; if one is wrong, stop and ask the owner.
6. Update comments, module headers, READMEs and AGENTS.md files the change made untrue.
7. Commit with a Conventional Commit message naming the task id, and push the milestone branch. Never use `--no-verify`. Work that is not pushed is not done.
8. Wait for the CI run of that pushed commit (`gh run list --branch milestone/m<N> --commit <hash>`, then `gh run watch <id>`). It must be green on Windows and Linux. If it is red, fix it and go back to step 5. Before M00-T02 there is no CI: write "no CI yet (before M00-T02)" instead of a link.
9. Record evidence in the task: the commands run and their result lines, the commit hash and the CI run link. Then set status `done` (the edit hook refuses `done` with empty evidence). Update `docs/progress/STATUS.md` (last task, next task, blockers). Commit these two files as `chore(progress): <task id> done` and push.
10. If the next row is an owner stop (`kind: owner-review`), run the `milestone-close` skill's review steps for the items in scope and stop for the owner. A conditional stop (`condition`) whose condition is not met is set to `skipped` with the evidence that shows it; an optional stop is skipped only when the owner says so, recorded in `approvedBy`.
