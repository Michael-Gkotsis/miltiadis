## Session routine (append to the root AGENTS.md from the M0 plan, section 9.3)
- Start: read `docs/progress/STATUS.md` and the active `docs/progress/milestones/Mxx.tasks.json`; run `pnpm check`. If it is red, fixing it comes first.
- Work one task at a time in plan order (`milestone-task` skill). A task is done when `pnpm check` is green, evidence is recorded in the tasks file, and the commit is pushed.
- In tasks files change only status, passes, evidence, approvedBy and notes. Scope changes are owner decisions.
- Review stops and milestone ends use the `milestone-close` skill and an independent `milestone-reviewer` run. Then stop for the owner.
- Plans: `docs/plans/00-shared-decisions.md` (binding) and `docs/plans/Mxx-*.md`. Where the plan and the code disagree, report it; do not pick silently.
