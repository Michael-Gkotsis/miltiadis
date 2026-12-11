# Review checklist

The ten points of STD-REPO-05. They are the pull-request template (`.github/pull_request_template.md`) and the questions of the independent reviewer. A point that does not apply is answered "not applicable" with a reason.

1. What changed and why: the milestone task, and the decision records touched.
2. Tests added at the lowest level that can show the behaviour. For an engine change, the property or the metamorphic relation is named. Each new test carries one guard tag and answers: which wrong result would reach a planner without it?
3. Goldens unchanged, or the reason for each update (`pnpm golden:update`).
4. Benchmarks: figures against the budget and the baseline; no regression above 15 %.
5. Comments, module headers, READMEs and `AGENTS.md` are still true after the change (STD-CMT-11), and `docs/INDEX.md` is current.
6. The public API report diff is reviewed, and the IPC surface is unchanged or justified.
7. A new dependency has its admission note (`docs/security/supply-chain.md`): release age, checks, the result.
8. Strings are in English and Greek; the keyboard and touch paths work; touch targets are at least 44 pixels.
9. No new network access, no new permission, and no content in logs.
10. A schema change bumps the version and adds a migration and a fixture.
