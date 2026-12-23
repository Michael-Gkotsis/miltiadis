---
status: accepted
date: 2026-12-09
decision-makers: Michael Gkotsis (owner)
source: PA-8
---
# PA-8: Memory arenas ready for WebAssembly, and exact triggers for adopting it (refines DR-14)

## Context and Problem Statement
A 32-bit WebAssembly memory holds 4 GB; copying into it per call is slow. The build plan review proposed amendment PA-8 ("Memory arenas ready for WebAssembly, and exact triggers for adopting it (refines DR-14)") in answer.

## Decision Drivers
- A 32-bit WebAssembly memory holds 4 GB; copying into it per call is slow.

## Considered Options
- Adopt PA-8. Cost: Allocation discipline from M2.
- Decline PA-8. If declined: A later kernel move needs a refactor.

## Decision Outcome
Chosen option: "adopt PA-8". Accepted, 9 December 2026, owner.

The owner accepted all ten amendments on 9 December 2026; none was declined or changed. The source records no further reason.

### Consequences
Refines ADR-0014. The owner's later decision to use Rust kernels from day one is ADR-0027, which also settles the shared-memory design.

### Confirmation
No check exists at M0; the shared-memory spikes are S-07 and S-08 (M00-T11, M00-T12, M00-T21).

## Pros and Cons of the Options
### Adopt PA-8
- Good, because of the evidence above.
- Cost: Allocation discipline from M2.

### Decline PA-8
- Bad: A later kernel move needs a refactor.

## More Information
Where the amendment is written: `docs/build-plan/00-overview.md` section 4 (PA-8); `docs/build-plan/03-performance.md` sections 3 and 4.

Source: the [owner decisions on PA-1 to PA-10](sources/amendments-PA-1-to-PA-10.md), recorded 10 December 2026. The amendment text, its reasons and its mockup boards are in the build plan. The source gives no consulted and informed parties.
