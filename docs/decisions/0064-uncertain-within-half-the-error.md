---
status: proposed
date: 2026-12-25
decision-makers: the M2 build, for the owner at the close of M2
source: M2 plan section 4.6 (change C6); PA-9; ADR-0025; owner's card, 25 December 2026
---
# Call a sight line uncertain when its gap is within half the error of the heights

## Context and Problem Statement
Heights are wrong by decimetres to metres. A line that clears a ridge by less than that is neither seen nor hidden for certain. When does the application say so?

## Considered Options
- (a) Never; it names the error once.
- (b) Within twice the stated error of the worst source that the line crosses.
- (c) Within half of it.
- (d) A chance for each cell, from many runs with made-up errors.

## Decision Outcome
This record supersedes the factor in [ADR-0025](0025-pa-9-marginal-class-on-sight-lines-and-viewsheds.md); its three classes stay.

Option (c), as assumption `TER-MARGIN-V2`. Option (b) was built first (`TER-MARGIN-V1`). On a real pack of 30 m data (stated error 2.4 m) it left 0 to 5 % of the cells visible and 25 to 69 % uncertain, and the owner doubted the whole picture.

The stated error is that of a height on its own. A gap depends on differences between heights near each other, and those are far better: for Copernicus GLO-30 we took 2 m (90 %) between two points. The rule was measured with simulated errors: 2.27 m that change slowly (some 300 m) and 0.86 m from cell to cell, 40 runs at each of six places, 9,000 targets each within 5 km, by a calculation of its own that shares no code with the kernels:

| Margin | Visible | of these, right | Uncertain | Dead ground, right |
|---|---|---|---|---|
| twice the error | 0 to 5 % | 93 to 100 % | 25 to 69 % | 100 % |
| the error | 7 to 46 % | 92 to 99 % | 13 to 39 % | 99 to 100 % |
| half the error | 14 to 56 % | 80 to 98 % | 5 to 14 % | 98 to 99 % |
| none | 16 to 61 % | 74 to 95 % | 0 % | 94 to 98 % |

The same calculation, without errors, agreed with the kernels for 97 to 99 % of the targets. Of the cells that the application calls visible or dead ground, under 1 % came out the other way.

Then with real errors: Copernicus GLO-30 against the lidar heights of the USGS 3D Elevation Program (1/3 arc second) in two hilly, mostly open areas, 16 km wide (46.75 N 117.45 W and 35.35 N 119.75 W), 16 eyes in each, targets of 1 m and 2 m within 5 km. The satellite heights were off by 1.6 to 1.7 m (standard deviation), and by 1.1 m between neighbours:

| Margin | "Visible" was right | "Dead ground" was right | Of "uncertain" was seen |
|---|---|---|---|
| twice the error | 98 to 100 %, but under 1 % of the cells | 100 % | 44 to 63 % |
| the error | 96 to 99 % | 100 % | 48 to 64 % |
| half the error | 94 to 97 % | 99.9 % | 36 to 49 % |
| none | 88 to 89 % | 99.3 to 99.8 % | |

At half the error "uncertain" is what the word says: nearly as often seen as not.

Every source of a pack and every patch states its vertical error or says that it is not known. The gap is the smallest along the whole line and not the one at the target. A tile knows the rank of its worst source, so a good patch inside a coarse pack is judged by its own error.

A source without a stated error gives no margin. The card then says that the error is not stated.

### Consequences
- Good, because the answer says how far it can be trusted, on the map and in words.
- Good, because it costs nothing while drawing.
- Bad, because "visible" is less sure on flat ground than in hills (80 % against 90 % and more).
- Bad, because the lidar comparison covers open country; woods and towns, where satellite heights hold part of the canopy and the roofs, are not measured.
- Bad, because it is a rule of thumb and not a chance: errors of neighbouring cells hang together, which it leaves out.
- Bad, because in a viewshed the gap is estimated from the stored height. It is exact as the gap nears 0.

### Confirmation
`viewshed-r3.parity.test.ts`; `terrain-service.test.ts`; the shader reads the classes as `classify.ts` does. No stored layer changes, since the margin is applied while drawing, so `terrainModelVersion` stays 1.
