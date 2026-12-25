---
status: proposed
date: 2026-12-25
decision-makers: the M2 build, for the owner at the close of M2
source: M2 plan section 4.6 (change C6); PA-9; ADR-0025
---
# Call a sight line uncertain when its gap is within twice the error of the heights

## Context and Problem Statement
Heights are wrong by decimetres to metres. A line that clears a ridge by less than that is neither seen nor hidden for certain. When does the application say so?

## Considered Options
- (a) Never; it names the error once.
- (b) Within twice the stated error of the worst source that the line crosses.
- (c) A chance for each cell, from many runs with made-up errors.

## Decision Outcome
Option (b), as assumption `TER-MARGIN-V1`. Every source of a pack and every patch states its vertical error or says that it is not known. The gap is the smallest along the whole line and not the one at the target. A tile knows the rank of its worst source, so a good patch inside a coarse pack is judged by its own error.

A source without a stated error gives no margin. The card then says that the error is not stated.

### Consequences
- Good, because the answer says how far it can be trusted, on the map and in words.
- Good, because it costs nothing while drawing.
- Bad, because it is a rule of thumb and not a chance: errors of neighbouring cells hang together, which it leaves out.
- Bad, because in a viewshed the gap is estimated from the stored height. It is exact as the gap nears 0.

### Confirmation
`viewshed-r3.parity.test.ts`; `terrain-service.test.ts`; the shader reads the classes as `classify.ts` does.
