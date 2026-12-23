---
status: accepted
date: 2026-12-09
decision-makers: Michael Gkotsis (owner)
source: DR-4
---
# Store runs as an event log of commands and events, with state snapshots every N ticks

## Context and Problem Statement
Replay, fog-of-war views, after-action review, branching and statistics must all be possible for a run. They should not each need their own record of what happened.

## Decision Drivers
- Replay, review, branching and statistics should be queries over one record.
- A branch must be a clean copy of a past run up to a chosen tick.

## Considered Options
- Event sourcing: the log holds commands (inputs) and events (outputs); state snapshots every N ticks.
- Recording the full state each frame.

## Decision Outcome
Chosen option: "event sourcing", because replay, fog-of-war views, after-action review, branching and statistics are all queries over one log.

### Consequences
- Runs are immutable and only ever branched; a branch is a new run that copies the parent's log up to a chosen tick.
- Every event names the model and version that produced it, and stochastic events record the probability and the draw.
- Amendment PA-4 refines the decision with a binary track file beside the text log and a digest over uncompressed bytes (ADR-0020).

### Confirmation
No check exists at M0. From M8 and M12: golden-log tests, and the check that a branched run shares the parent's log up to the branch tick, byte for byte.

## Pros and Cons of the Options
### Event sourcing
- Good, because all the listed features read one log.

### Recording full state each frame
- Bad, because it is large and still cannot branch cleanly.

## More Information
Source: DR-4 of the [design proposal](sources/design-proposal-2026-12-09.md), approved by the owner on 9 December 2026. Refined by ADR-0020 (PA-4); the log format is settled in shared decisions 3.3. The source gives no separate decision drivers or consulted and informed parties.
