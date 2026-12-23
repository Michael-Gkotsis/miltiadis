---
status: accepted
date: 2026-12-09
decision-makers: Michael Gkotsis (owner)
source: DR-12
---
# Use one adjudication interface with three resolvers: manual umpire, stochastic and batch

## Context and Problem Statement
Outcomes of engagements can be decided by a person (an umpire), by a random draw, or by many random draws over many seeds. How are these modes offered without three engines?

## Decision Drivers
- The engine must stay identical across modes.
- The umpire mode must pause on each request.

## Considered Options
- One adjudication interface with three resolvers: manual umpire, stochastic, and batch (stochastic over many seeds).
- Separate engines per mode.

## Decision Outcome
Chosen option: "one interface with three resolvers", because the engine stays identical across modes and the umpire mode pauses on each request.

### Consequences
- Adjudication resolvers follow the Strategy pattern. Every umpire ruling and every random draw is recorded in the log.
- Engagement outcome models are the owner's content; the repository holds the interface, contracts and placeholders only.

### Confirmation
No check exists at M0. From M10: every umpire ruling and every random draw is in the log, with model tests for each effect.

## Pros and Cons of the Options
### One interface, three resolvers
- Good, because the engine stays identical across modes.

### Separate engines per mode
- Bad, because it means three times the testing and drift between the engines.

## More Information
Source: DR-12 of the [design proposal](sources/design-proposal-2026-12-09.md), approved by the owner on 9 December 2026. The source gives no separate decision drivers or consulted and informed parties.
