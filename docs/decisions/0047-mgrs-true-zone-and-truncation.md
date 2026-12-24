---
status: accepted
date: 2026-12-24
decision-makers: Michael Gkotsis (owner)
source: M1 plan sections 4.3, 9.3 and 13.3 (question 2); build plan verification; shared decisions 3.7 (no DR or PA id)
---
# Read MGRS references in the point's true zone, truncated from the unrounded coordinate

## Context and Problem Statement
A terrain pack works in one forced UTM zone, and reference tools differ in the last metre. Which zone does a reference use, how are its digits cut, and which tool is the oracle?

## Considered Options
- Zone: the true zone of the point; the forced zone of the pack.
- Digits: truncate the unrounded coordinate; round to the millimetre first, as GEOTRANS does, then truncate.
- Oracle: GeographicLib; a library built on GEOTRANS.

## Decision Outcome
Chosen options: "true zone", "truncate the unrounded coordinate" and "GeographicLib", because a reference must name the cell that contains the point, in the zone that every other system uses (shared decisions 3.7). The owner was told on 23 December 2026 that the build plan's rule is kept unless they say otherwise (question 2).

The pack's forced zone is an internal working grid only.

### Consequences
- Good, because a pack forced into zone 34 shows `35S` references east of 24° E.
- Bad, because a system built on GEOTRANS names the next metre for a point less than 0.5 mm below it.

### Confirmation
The reference tests of `domain` against GeographicLib 2.7: all 21,674 references are equal. The GEOTRANS-based library differs in 168 rows, each explained by its rounding. Changing the rule, or a reference file, is the owner's decision (`packages/domain/AGENTS.md`).
