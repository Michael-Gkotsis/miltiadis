---
status: accepted
date: 2026-12-09
decision-makers: Michael Gkotsis (owner)
source: PA-7
---
# PA-7: If the GeoJSON path fails the M3 gate, draw unit symbols in an instanced custom layer (refines DR-7)

## Context and Problem Statement
The symbol path is unmeasured at 1,000 moving units. MapLibre's guide calls symbol collision costly. The build plan review proposed amendment PA-7 ("If the GeoJSON path fails the M3 gate, draw unit symbols in an instanced custom layer (refines DR-7)") in answer.

## Decision Drivers
- The symbol path is unmeasured at 1,000 moving units. MapLibre's guide calls symbol collision costly.

## Considered Options
- Adopt PA-7. Cost: One custom layer with its own hit testing and labels. mil-sym-ts still draws the icons.
- Decline PA-7. If declined: The GeoJSON path must pass alone, or the frame rate goal is at risk.

## Decision Outcome
Chosen option: "adopt PA-7". Accepted, 9 December 2026, owner.

The owner accepted all ten amendments on 9 December 2026; none was declined or changed. The source records no further reason.

### Consequences
Refines ADR-0007. Shared decisions 3.4 later set one instanced custom layer as the symbol path.

### Confirmation
The M3 performance gate is 1,000 moving symbols at a p95 of 16.7 ms (`docs/build-plan/01-milestones.md`); both paths are benchmarked at M1.

## Pros and Cons of the Options
### Adopt PA-7
- Good, because of the evidence above.
- Cost: One custom layer with its own hit testing and labels. mil-sym-ts still draws the icons.

### Decline PA-7
- Bad: The GeoJSON path must pass alone, or the frame rate goal is at risk.

## More Information
Where the amendment is written: `docs/build-plan/00-overview.md` section 4 (PA-7); `docs/build-plan/03-performance.md` section 2.3 (path A and path B).

Source: the [owner decisions on PA-1 to PA-10](sources/amendments-PA-1-to-PA-10.md), recorded 10 December 2026. The amendment text, its reasons and its mockup boards are in the build plan. The source gives no consulted and informed parties.
