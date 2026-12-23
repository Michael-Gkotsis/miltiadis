---
status: accepted
date: 2026-12-09
decision-makers: Michael Gkotsis (owner)
source: PA-5
---
# PA-5: Time-step policy: declared rates, sampling inside a tick, two-phase update, a step-size study (refines DR-2)

## Context and Problem Statement
DR-2 has no rule for step-size effects or update order. At 15 m/s an entity crosses 15 cells of 1 m per tick. The build plan review proposed amendment PA-5 ("Time-step policy: declared rates, sampling inside a tick, two-phase update, a step-size study (refines DR-2)") in answer.

## Decision Drivers
- DR-2 has no rule for step-size effects or update order. At 15 m/s an entity crosses 15 cells of 1 m per tick.

## Considered Options
- Adopt PA-5. Cost: A design constraint on every model; a study at M8 and M10.
- Decline PA-5. If declined: Results may depend on tick length and entity numbering. The accuracy goal is at risk.

## Decision Outcome
Chosen option: "adopt PA-5". Accepted, 9 December 2026, owner.

The owner accepted all ten amendments on 9 December 2026; none was declined or changed. The source records no further reason.

### Consequences
Refines ADR-0002. See also the tick phases of shared decisions 3.2.

### Confirmation
No check exists at M0; the step-size study runs at M8 and M10.

## Pros and Cons of the Options
### Adopt PA-5
- Good, because of the evidence above.
- Cost: A design constraint on every model; a study at M8 and M10.

### Decline PA-5
- Bad: Results may depend on tick length and entity numbering. The accuracy goal is at risk.

## More Information
Where the amendment is written: `docs/build-plan/00-overview.md` section 4 (PA-5); `docs/build-plan/02-simulation-accuracy.md` section 2 (the fixed time step and its four rules).

Source: the [owner decisions on PA-1 to PA-10](sources/amendments-PA-1-to-PA-10.md), recorded 10 December 2026. The amendment text, its reasons and its mockup boards are in the build plan. The source gives no consulted and informed parties.
