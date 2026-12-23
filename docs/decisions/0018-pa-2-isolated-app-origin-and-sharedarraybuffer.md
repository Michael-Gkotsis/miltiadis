---
status: accepted
date: 2026-12-09
decision-makers: Michael Gkotsis (owner)
source: PA-2
---
# PA-2: Load the app from an isolated `app://` origin and use `SharedArrayBuffer` (adds to DR-8)

## Context and Problem Statement
Shared memory needs cross-origin isolation, and `file://` cannot have it. Probe: copying 256 MB took 416 ms, transferring 2.7 ms. The build plan review proposed amendment PA-2 ("Load the app from an isolated `app://` origin and use `SharedArrayBuffer` (adds to DR-8)") in answer.

## Decision Drivers
- Shared memory needs cross-origin isolation, and `file://` cannot have it. Probe: copying 256 MB took 416 ms, transferring 2.7 ms.

## Considered Options
- Adopt PA-2. Cost: An M0 spike; all assets same-origin.
- Decline PA-2. If declined: Terrain memory multiplies by worker count. 20 km at 1 m and 60 frames per second are at risk.

## Decision Outcome
Chosen option: "adopt PA-2". Accepted, 9 December 2026, owner.

The owner accepted all ten amendments on 9 December 2026; none was declined or changed. The source records no further reason.

### Consequences
Adds to ADR-0008. The M0 plan keeps a single origin, `app://bundle`, so that every asset is same-origin (ADR-0030).

### Confirmation
The build plan's M0 verification: `self.crossOriginIsolated` is true in the window and in a worker (spike S-01, M00-T13). It does not exist yet.

## Pros and Cons of the Options
### Adopt PA-2
- Good, because of the evidence above.
- Cost: An M0 spike; all assets same-origin.

### Decline PA-2
- Bad: Terrain memory multiplies by worker count. 20 km at 1 m and 60 frames per second are at risk.

## More Information
Where the amendment is written: `docs/build-plan/00-overview.md` section 4 (PA-2); `docs/build-plan/03-performance.md` section 3 (the isolation headers).

Source: the [owner decisions on PA-1 to PA-10](sources/amendments-PA-1-to-PA-10.md), recorded 10 December 2026. The amendment text, its reasons and its mockup boards are in the build plan. The source gives no consulted and informed parties.
