---
status: accepted
date: 2026-12-09
decision-makers: Michael Gkotsis (owner)
source: PA-1
---
# PA-1: Benchmark harness, budgets and a gate from M0; M14 becomes certification on the owner's hardware

## Context and Problem Statement
The fixture joins at M3 and the performance pass is in M14, so the top priority is proven last. A miss found then means reworking M2, M3 and M8. The build plan review proposed amendment PA-1 ("Benchmark harness, budgets and a gate from M0; M14 becomes certification on the owner's hardware") in answer.

## Decision Drivers
- The fixture joins at M3 and the performance pass is in M14, so the top priority is proven last. A miss found then means reworking M2, M3 and M8.

## Considered Options
- Adopt PA-1. Cost: Small at M0; one gate per milestone.
- Decline PA-1. If declined: The plan works. Late rework risk stays on the top priority.

## Decision Outcome
Chosen option: "adopt PA-1". Accepted, 9 December 2026, owner.

The owner accepted all ten amendments on 9 December 2026; none was declined or changed. The source records no further reason.

### Consequences
Under the M0 plan the harness, `budgets.json` and the gate modes are built in M00-T25 (shared decisions 6.1). No benchmark may regress by more than 15 %.

### Confirmation
Planned: `pnpm bench` and `pnpm bench:gate` (M00-T25). They do not exist yet.

## Pros and Cons of the Options
### Adopt PA-1
- Good, because of the evidence above.
- Cost: Small at M0; one gate per milestone.

### Decline PA-1
- Bad: The plan works. Late rework risk stays on the top priority.

## More Information
Where the amendment is written: `docs/build-plan/00-overview.md` section 4 (PA-1); `docs/build-plan/03-performance.md` section 6 (benchmark harness and gates); the gate is the first exit line of each milestone in `docs/build-plan/01-milestones.md`.

Source: the [owner decisions on PA-1 to PA-10](sources/amendments-PA-1-to-PA-10.md), recorded 10 December 2026. The amendment text, its reasons and its mockup boards are in the build plan. The source gives no consulted and informed parties.
