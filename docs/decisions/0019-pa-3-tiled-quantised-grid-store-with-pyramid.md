---
status: accepted
date: 2026-12-09
decision-makers: Michael Gkotsis (owner)
source: PA-3
---
# PA-3: Tiled, quantised grid store with a pyramid (refines DR-6)

## Context and Problem Statement
20 km at 1 m is 400 million cells per layer: 6.8 GB as plain arrays against 1.6 GB. The build plan review proposed amendment PA-3 ("Tiled, quantised grid store with a pyramid (refines DR-6)") in answer.

## Decision Drivers
- 20 km at 1 m is 400 million cells per layer: 6.8 GB as plain arrays against 1.6 GB.

## Considered Options
- Adopt PA-3. Cost: A custom format and builder step in M2; elevation in 1 cm steps.
- Decline PA-3. If declined: Full-area 1 m is at risk on a 16 GB machine. 5 m is unaffected.

## Decision Outcome
Chosen option: "adopt PA-3". Accepted, 9 December 2026, owner.

The owner accepted all ten amendments on 9 December 2026; none was declined or changed. The source records no further reason.

### Consequences
Refines ADR-0006. The store is built in M2.

### Confirmation
No check exists at M0.

## Pros and Cons of the Options
### Adopt PA-3
- Good, because of the evidence above.
- Cost: A custom format and builder step in M2; elevation in 1 cm steps.

### Decline PA-3
- Bad: Full-area 1 m is at risk on a 16 GB machine. 5 m is unaffected.

## More Information
Where the amendment is written: `docs/build-plan/00-overview.md` section 4 (PA-3); `docs/build-plan/03-performance.md` section 2.1; the grid store is work package 1 of M2 in `docs/build-plan/01-milestones.md`.

Source: the [owner decisions on PA-1 to PA-10](sources/amendments-PA-1-to-PA-10.md), recorded 10 December 2026. The amendment text, its reasons and its mockup boards are in the build plan. The source gives no consulted and informed parties.
