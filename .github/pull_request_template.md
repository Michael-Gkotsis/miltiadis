## Summary

What changed and why. The milestone task (for example M00-T05) and the decision records touched.

## Review checklist

Answer each point, or write "not applicable" and why. The points are in `docs/standards/review-checklist.md`.

- [ ] 1. Task and decision records named above.
- [ ] 2. Tests added at the lowest level that shows the behaviour; each has one guard tag.
- [ ] 3. Goldens unchanged, or the reason for each update.
- [ ] 4. Benchmarks against budget and baseline; no regression above 15 %.
- [ ] 5. Comments, headers, READMEs and `AGENTS.md` are still true; `docs/INDEX.md` is current.
- [ ] 6. Public API report diff reviewed; IPC surface unchanged or justified.
- [ ] 7. New dependency: admission note per `docs/security/supply-chain.md`.
- [ ] 8. Strings in English and Greek; keyboard and touch work; targets at least 44 pixels.
- [ ] 9. No new network access, permission or content in logs.
- [ ] 10. Schema change: version bumped, migration and fixture added.

## Evidence

Commands run and their result lines. Before a merge: the summary lines of `pnpm check:full` and the commit they are of.
