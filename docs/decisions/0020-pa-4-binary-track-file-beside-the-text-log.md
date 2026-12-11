---
status: accepted
date: 2026-12-09
decision-makers: Michael Gkotsis (owner)
source: PA-4
---
# PA-4: A binary track file beside the text log; digest over uncompressed bytes (refines DR-4, DR-10)

## Context and Problem Statement
The log's content for positions is undefined. As events they cost 900 MB per run. Left out, replay must re-simulate, and old runs break when a model changes. The build plan review proposed amendment PA-4 ("A binary track file beside the text log; digest over uncompressed bytes (refines DR-4, DR-10)") in answer.

## Decision Drivers
- The log's content for positions is undefined. As events they cost 900 MB per run. Left out, replay must re-simulate, and old runs break when a model changes.

## Considered Options
- Adopt PA-4. Cost: One more versioned format at M8, with a dump tool for reading it.
- Decline PA-4. If declined: The scrub budget and reading old runs after a model change are at risk.

## Decision Outcome
Chosen option: "adopt PA-4". Accepted, 9 December 2026, owner.

The owner accepted all ten amendments on 9 December 2026; none was declined or changed. The source records no further reason.

### Consequences
Refines ADR-0004 and ADR-0010. The run digest is SHA-256 over uncompressed canonical bytes (shared decisions 3.2 and 3.3).

### Confirmation
No check exists at M0; the digest matrix starts at M7.

## Pros and Cons of the Options
### Adopt PA-4
- Good, because of the evidence above.
- Cost: One more versioned format at M8, with a dump tool for reading it.

### Decline PA-4
- Bad: The scrub budget and reading old runs after a model change are at risk.

## More Information
Where the amendment is written: `docs/build-plan/00-overview.md` section 4 (PA-4); `docs/build-plan/03-performance.md` section 2.4; the run formats are work package 1 of M8 in `docs/build-plan/01-milestones.md`.

Source: the [owner decisions on PA-1 to PA-10](sources/amendments-PA-1-to-PA-10.md), recorded 10 December 2026. The amendment text, its reasons and its mockup boards are in the build plan. The source gives no consulted and informed parties.
