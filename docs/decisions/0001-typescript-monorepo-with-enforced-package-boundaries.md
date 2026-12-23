---
status: accepted
date: 2026-12-09
decision-makers: Michael Gkotsis (owner)
source: DR-1
---
# Use a TypeScript monorepo with pnpm workspaces and lint-enforced package boundaries

## Context and Problem Statement
The system is six packages with a one-way dependency rule: the domain model at the bottom, two headless engines (terrain analysis and simulation) above it, and the map application on top. The engines must never import the user interface or the map library, so that the same code runs in a browser worker, in Node for batch runs, and in tests. How is the code organised so that this rule holds over years of change?

## Decision Drivers
- Rendering must stay out of the simulation.
- Each package must be testable alone.

## Considered Options
- A TypeScript monorepo (pnpm workspaces) with package boundaries enforced by a lint rule.
- One app package.

## Decision Outcome
Chosen option: "a TypeScript monorepo (pnpm workspaces) with package boundaries enforced by a lint rule", because it keeps rendering out of the simulation and lets each package be tested alone.

### Consequences
- The packages are `domain`, `terrain`, `sim`, `symbology`, `app` and `tools`, under the `@miltiadis` scope. The import direction is `domain <- terrain <- sim`, `domain <- symbology`, all four `<- app`, all but `app <- tools`.
- A cargo workspace `crates/` sits beside the pnpm packages for the Rust kernels (ADR-0027).
- A package boundary is a lint rule, so a violation fails `pnpm check` and not only a review.

### Confirmation
The `local/package-boundaries` ESLint rule (M00-T04), with fixtures that must fail, run by `pnpm tools lint-fixtures` inside `pnpm check`; `tsc --build` over the project references.

## Pros and Cons of the Options
### Monorepo with enforced boundaries
- Good, because rendering stays out of the simulation and each package is tested alone.
- The source names no cost.

### One app package
- Bad, because the simulation would slowly pick up DOM and map dependencies.

## More Information
Source: DR-1 of the [design proposal](sources/design-proposal-2026-12-09.md), which the owner approved on 9 December 2026. The source gives no separate decision drivers or consulted and informed parties; the drivers above are the reason it states.
