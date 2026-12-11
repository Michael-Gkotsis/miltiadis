---
status: accepted
date: 2026-12-09
decision-makers: Michael Gkotsis (owner)
source: PA-10
---
# PA-10: Two review stops inside M6 and inside M8; a thin installer build from M0

## Context and Problem Statement
M6 and M8 are very large, and M14 mixes features with hardening. The build plan review proposed amendment PA-10 ("Two review stops inside M6 and inside M8; a thin installer build from M0") in answer.

## Decision Drivers
- M6 and M8 are very large, and M14 mixes features with hardening.

## Considered Options
- Adopt PA-10. Cost: Two more reviews.
- Decline PA-10. If declined: The plan is unchanged; the reviews are larger.

## Decision Outcome
Chosen option: "adopt PA-10". Accepted, 9 December 2026, owner.

The owner accepted all ten amendments on 9 December 2026; none was declined or changed. The source records no further reason.

### Consequences
The owner accepted PA-10 in both of its parts (M6 and M8 each reviewed in two parts; a thin installer from M0). The M0 plan builds the thin installers (NSIS for Windows x64, AppImage for Linux x64) in M00-T17; the owner's rule of 11 December 2026 adds a Linux build on every CI run.

### Confirmation
No check exists at M0; the review stops are rows of the milestones' tasks files.

## Pros and Cons of the Options
### Adopt PA-10
- Good, because of the evidence above.
- Cost: Two more reviews.

### Decline PA-10
- Bad: The plan is unchanged; the reviews are larger.

## More Information
Where the amendment is written: `docs/build-plan/00-overview.md` section 4 (PA-10); the installer is item 5 of M0 and the two-part reviews are in M6 and M8 of `docs/build-plan/01-milestones.md`.

Source: the [owner decisions on PA-1 to PA-10](sources/amendments-PA-1-to-PA-10.md), recorded 10 December 2026. The amendment text, its reasons and its mockup boards are in the build plan. The source gives no consulted and informed parties.
