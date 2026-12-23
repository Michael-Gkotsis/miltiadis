---
status: accepted
date: 2026-12-11
decision-makers: Michael Gkotsis (owner)
source: shared decisions 2.6 and 4 (plan; no DR or PA id)
---
# Write comments in two channels with a fixed tag vocabulary; keep agent instructions in `AGENTS.md`, imported by `CLAUDE.md`

## Context and Problem Statement
Comments and documents are read by human developers and by coding agents alike, and an agent treats a comment as an instruction, so a wrong comment is worse than none. The owner decided on 9 December 2026 that comments serve both readers. What are the rules, and how are they kept true?

## Decision Drivers
- A comment must add information and stay true; a stale comment is a defect.
- Rules that a tool can check must be lint rules, not reminders.
- Agent instructions must exist in one place per package and work offline.

## Considered Options
- Two channels (`/** */` TSDoc for the contract, `//` for the maintainer), a fixed tag vocabulary, a module header, decision links, and `AGENTS.md` with a one-line `CLAUDE.md` that imports it, all checked by tools.
- Free-form comments and documents kept by review alone.

## Decision Outcome
Chosen option: "two channels, a fixed tag vocabulary and tool-checked documents", because anything a linter can check is a lint rule, so that review is about design and not about style. The full rules are STD-CMT-01 to STD-CMT-21, restated in `docs/standards/comments.md`.

### Consequences
- TSDoc states the contract of every exported symbol (what, units, ranges, errors); `//` explains why. Rust uses `///` and `//!` to the same rules.
- Tags, each followed by a reason: `INVARIANT:`, `DETERMINISM:`, `PERF:` (with the benchmark id), `SAFETY:`, `SECURITY:`, `THREAD:`, `UNITS:`, `ASSUMPTION(<id>):`, `TODO(#<issue>):`, and `GENERATED:` as the first line of a generated file. A new tag needs a decision record and the owner's agreement; it is added to `tags.json` and to the standard in one change.
- Every file in `domain`, `terrain`, `sim` and `symbology`, every slice `index.ts` and every worker, preload and main entry starts with a module header ("Owns", "Does not own", "Runs in").
- Code links to a decision as `@see ADR-nnnn` or `// ADR-nnnn`; the link must resolve to `docs/decisions/nnnn-*.md`. An accepted record is not edited; it is superseded.
- Every package, and `crates/`, has `README.md` (at most 60 lines), `AGENTS.md` (commands, boundaries, done means, what to ask the owner first) and `CLAUDE.md`, whose only content is `@AGENTS.md`. The nearest `AGENTS.md` applies. `docs/INDEX.md` is generated.
- No history in comments, no commented-out code, no comment that restates the code; comments state facts and never give orders to a tool.

### Confirmation
Present, in `pnpm check` (M00-T05): `local/comment-tags`, `local/module-header`, `local/tsdoc-syntax` and the JSDoc rules with fixtures that must fail (`pnpm tools lint-fixtures`), and `pnpm tools docs:check` (README, `AGENTS.md` and `CLAUDE.md` shape, decision links, dead links, a current `docs/INDEX.md`, Rust comment tags). A `PERF:` tag is refused until `budgets.json` exists (M00-T25). Two rules the plan lists are not installed: the commented-out-code rule (STD-CMT-10) and the comment-form rule (STD-CMT-01); review covers them.

## Pros and Cons of the Options
### Two channels, tags and checks
- Good, because contracts can be extracted by tools and tags can be searched by humans and agents.
- Bad, because every new tag needs a record and the owner's agreement.

### Free-form comments
- Bad, because stale or wrong comments mislead agents as well as people, and nothing would catch them.

## More Information
Sources: shared decisions 2.6 and 4 (`docs/plans/00-shared-decisions.md`); research R1 (`docs/plans/research/R1-engineering-standards.md`, STD-CMT-01 to STD-CMT-21); M0 plan sections 9.2 and 9.3; `docs/standards/comments.md`. The MADR 4.0.0 record format itself is STD-REPO-03. Consulted and informed parties are not stated in the sources.
