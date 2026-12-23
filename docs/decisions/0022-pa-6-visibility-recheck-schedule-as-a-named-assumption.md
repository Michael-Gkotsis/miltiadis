---
status: accepted
date: 2026-12-09
decision-makers: Michael Gkotsis (owner)
source: PA-6
---
# PA-6: The visibility recheck schedule becomes a named, versioned assumption

## Context and Problem Statement
1,000 entities give 250,000 opposing pairs per tick. Probe: 0.7 to 2.2 s on one thread. The build plan review proposed amendment PA-6 ("The visibility recheck schedule becomes a named, versioned assumption") in answer.

## Decision Drivers
- 1,000 entities give 250,000 opposing pairs per tick. Probe: 0.7 to 2.2 s on one thread.

## Considered Options
- Adopt PA-6. Cost: One more visible assumption; a measured loss of fidelity at long range.
- Decline PA-6. If declined: In dense scenarios, 1,000 entities run at about real time and no faster. Batches at that scale become impractical.

## Decision Outcome
Chosen option: "adopt PA-6". Accepted, 9 December 2026, owner.

The owner accepted all ten amendments on 9 December 2026; none was declined or changed. The source records no further reason.

### Consequences
It follows the pattern of ADR-0011: a named, versioned assumption that every run records. The visibility service is built in M8.

### Confirmation
No check exists at M0; the dense-tick budget is measured from M8.

## Pros and Cons of the Options
### Adopt PA-6
- Good, because of the evidence above.
- Cost: One more visible assumption; a measured loss of fidelity at long range.

### Decline PA-6
- Bad: In dense scenarios, 1,000 entities run at about real time and no faster. Batches at that scale become impractical.

## More Information
Where the amendment is written: `docs/build-plan/00-overview.md` section 4 (PA-6); `docs/build-plan/03-performance.md` section 2.2 (the declared schedule).

Source: the [owner decisions on PA-1 to PA-10](sources/amendments-PA-1-to-PA-10.md), recorded 10 December 2026. The amendment text, its reasons and its mockup boards are in the build plan. The source gives no consulted and informed parties.
