---
status: accepted
date: 2026-12-09
decision-makers: Michael Gkotsis (owner)
source: DR-2
---
# Simulate on a fixed time step with a per-tick queue for scheduled effects

## Context and Problem Statement
The simulation needs a clock model. Replay, scrubbing, turn-based running and batch runs must all agree on when things happen, and effects such as the arrival of indirect fire must be scheduled in the future.

## Decision Drivers
- Replay, scrubbing, turn-based mode and batch must align on whole ticks.
- The engine must be simple to test.

## Considered Options
- A fixed time step (default 1 s tick) with a per-tick queue for scheduled effects.
- A pure discrete-event scheduler.

## Decision Outcome
Chosen option: "a fixed time step (default 1 s tick) with a per-tick queue for scheduled effects", because replay, scrubbing, turn-based mode and batch all align on whole ticks, and it is simple to test.

### Consequences
- Time is an integer tick count (see ADR-0003).
- The decision has no rule for step-size effects or update order. Amendment PA-5 adds one: declared rates, sampling inside a tick, a two-phase update and a step-size study (ADR-0021).

### Confirmation
No check exists at M0, because `sim` has no tick yet. From M8: the golden event-log tests and the step-size study of ADR-0021, and the `domain`, `terrain` and `sim` lint block, which bans `Date` and timers.

## Pros and Cons of the Options
### Fixed time step
- Good, because replay, scrubbing, turn-based mode and batch align on whole ticks.
- Good, because it is simple to test.

### Pure discrete-event scheduler
- Good, because it is faster for sparse action.
- Bad, because it is harder to scrub and to mix with real-time running.

## More Information
Source: DR-2 of the [design proposal](sources/design-proposal-2026-12-09.md), approved by the owner on 9 December 2026. Refined by ADR-0021 (PA-5). The source gives no separate decision drivers or consulted and informed parties.
