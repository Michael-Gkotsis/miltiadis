---
status: accepted
date: 2026-12-09
decision-makers: Michael Gkotsis (owner)
source: DR-7
---
# Use mil-sym-ts for unit symbols and multipoint tactical graphics, emitting GeoJSON for MapLibre

## Context and Problem Statement
The tool needs unit symbols and multipoint tactical graphics in a military symbol standard. The owner chose MIL-STD-2525E (proposal question 2), with symbol codes stored as SIDCs so that a later switch to APP-6 is a data migration. Which library draws them?

## Decision Drivers
- Coverage of MIL-STD-2525D and E and APP-6(D), with partial APP-6(E).
- Rendering of multipoint graphics to GeoJSON.

## Considered Options
- mil-sym-ts, emitting GeoJSON that MapLibre draws.
- milsymbol (the owner's earlier default).

## Decision Outcome
Chosen option: "mil-sym-ts", because it covers MIL-STD-2525D and E and APP-6(D), with partial APP-6(E), and renders multipoint graphics to GeoJSON.

### Consequences
- `symbology` wraps the symbol library and turns domain objects into GeoJSON and images for the map. The library is imported only there, from M3.
- milsymbol stays a fallback for icons only.
- The mil-sym-ts licence is to be confirmed before vendoring.
- Amendment PA-7 adds a fallback for the symbol path: an instanced custom layer if the GeoJSON path fails the M3 gate; mil-sym-ts still draws the icons (ADR-0023).

### Confirmation
The single-door lint rule and package boundaries keep the library inside `symbology` once it is added (M3); a render test for every graphic type (M4); the 1,000-symbol frame-time gate at M3 (ADR-0023). No library is installed at M0.

## Pros and Cons of the Options
### mil-sym-ts
- Good, because it covers the standards above and renders multipoint graphics to GeoJSON.
- Bad, because its licence is still to be confirmed.

### milsymbol
- Good, because it is MIT-licensed and good for single-point icons.
- Bad, because it lists no APP-6(E) and does no multipoint graphics.

## More Information
Source: DR-7 of the [design proposal](sources/design-proposal-2026-12-09.md), approved by the owner on 9 December 2026. Refined by ADR-0023 (PA-7). Shared decisions 2.11 fix the symbol standard as MIL-STD-2525E, with the 2525E change fixed at M3. The source gives no separate decision drivers or consulted and informed parties.
