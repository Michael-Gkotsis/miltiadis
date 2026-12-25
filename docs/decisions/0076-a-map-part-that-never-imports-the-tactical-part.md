---
status: accepted
date: 2026-12-25
decision-makers: Michael Gkotsis (owner)
source: owner's messages of 25 December 2026, 12:29 and 12:30 UTC, and card of 12:32 UTC
---
# Split the application into a map part and a tactical part behind one switch

## Context and Problem Statement
The owner wants "the separation of concerns on that part, so we can actually have two products depending on how we want to use it and who wants to use it", and then: "We can leave it with one switch." How is the code divided so that the map part is a whole product?

## Considered Options
- (a) One application with a switch; the tactical part may import the map part, never the reverse.
- (b) Two installers from the same code.
- (c) A switch that only hides things.

## Decision Outcome
Option (a), by the owner's words. The division, the switch and the one place where the tactical part joins are in `docs/plans/map-projects.md`, section 1.

### Consequences
- Good, because a map user pays no start time or memory for the tactical part, and a map-only installer stays a small step.
- Bad, because a feature that belongs to both has to be built on the map side and extended from the tactical side.

### Confirmation
A lint rule with a failing fixture (M02-T127), and a build of the application without the tactical part that opens a map project (from M3).
