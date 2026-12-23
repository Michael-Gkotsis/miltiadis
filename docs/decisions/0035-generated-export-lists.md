---
status: proposed
date: 2026-12-23
decision-makers: Michael Gkotsis (owner)
source: M0 plan 9.6 and 10.4 (spike S-16); STD-CMT-18 (no DR or PA id)
---
# List the exports of each engine package with our own generator, not API Extractor

## Context and Problem Statement
A change of a package's public interface must show in review (STD-CMT-18). The plan named API Extractor, if spike S-16 showed it running on the TypeScript 6 package, and a generated export list otherwise. API Extractor has not been admitted: no version of it is pinned or checked, and it did not run.

## Decision Drivers
- A public change is a visible diff, and a stale list fails `pnpm check`.
- The same bytes on Windows and Linux.
- No new dependency.

## Considered Options
- Admit API Extractor.
- `pnpm tools api-report`, over the TypeScript 6 alias that lint already uses (the spike's fallback).

## Decision Outcome
Chosen option: "`pnpm tools api-report`". For every code entry of the `exports` map of `domain`, `terrain`, `sim` and `symbology` it writes the exported names and their declarations, without comments, to `etc/<package>.api.md`. The preload bridge keeps its own list, written by a test.

### Consequences
- Good, because it is one small file and `--check` runs in the static group of `pnpm check`.
- Bad, because it does less than API Extractor. A type that a declaration names but the package does not export is not listed, so a change inside it does not show. There is no warning for such a type, and there are no release tags.
- A re-export from another workspace package is refused until the generator learns it.

### Confirmation
`pnpm tools api-report --check`, after `tsc --build`, in `pnpm check`.

## Pros and Cons of the Options
### API Extractor
- Good, because it reports forgotten exports and is the usual tool.
- Bad, because it is a new dependency that needs its admission check, and it needs the TypeScript 6 API beside a TypeScript 7 build.

## More Information
Task M00-T29. A successor record replaces this one if API Extractor is admitted.
