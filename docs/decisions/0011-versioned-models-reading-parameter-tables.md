---
status: accepted
date: 2026-12-09
decision-makers: Michael Gkotsis (owner)
source: DR-11
---
# Make every model a named, versioned module that reads its parameters from tables

## Context and Problem Statement
A simulated outcome is always a model run under a named, hashed set of assumptions, never a forecast. Every number a model uses must be visible, editable and auditable, and two runs must be comparable only when their assumptions match.

## Decision Drivers
- Assumptions must be visible and editable.
- Runs must be comparable only when their assumptions match.
- Only fictional placeholders ship.

## Considered Options
- Every model is a named, versioned module reading parameters from tables; every run records model versions and a hash of its assumption set.
- Constants in code.

## Decision Outcome
Chosen option: "named, versioned models reading capability tables", because it makes assumptions visible and editable, and makes two runs comparable only when their assumptions match.

### Consequences
- A capability table holds rows of parameter, value, unit, source, status (placeholder or validated) and note. Every model reads its numbers from there, never from code.
- Engagement outcome models and real capability values belong to the owner; the repository carries interfaces, contracts and placeholders only.
- Amendment PA-6 makes the visibility recheck schedule a named, versioned assumption (ADR-0022). The assumption hash is computed in `domain` from canonical bytes (shared decisions 3.6).

### Confirmation
No check exists at M0. From M3: capability CSVs carry the `fictional` flag and a CI check enforces it. From M8: per-model tests against hand-computed values.

## Pros and Cons of the Options
### Versioned models and tables
- Good, because assumptions are visible, editable and auditable.

### Constants in code
- Bad, because they are invisible to the user and impossible to audit.

## More Information
Source: DR-11 of the [design proposal](sources/design-proposal-2026-12-09.md), approved by the owner on 9 December 2026. The source gives no separate decision drivers or consulted and informed parties.
