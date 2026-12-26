---
status: proposed
date: 2026-12-26
decision-makers: the M2 build, for the owner at the close of M2; the look is approved (owner's card, 25 December 2026, 21:34 UTC)
source: docs/design/neighbouring-packs.md; docs/plans/M16-neighbouring-packs.md
---
# Join packs by copying heights where the grids agree, and state the error where they do not

## Context and Problem Statement
A plan near a border needs one pack over ground that two packs hold. The new pack must not be less true than its parts without saying so. From what is it made?

## Considered Options
- (a) Always from the packs, resampled.
- (b) From the kept original files when every part has them; else copied cell by cell where zone, cells and lines agree; else resampled.
- (c) Only from the original files.

## Decision Outcome
Option (b).

- Packs that all kept their files are built again from those: the best that can be had.
- Cells of one grid are copied without a change of any height. The cuts of a split area lie on such lines.
- Everything else is resampled once into the zone of the new pack. The heights are then held against those of the parts, and the window says how far they are apart.
- Where parts overlap, finer heights count, then the pack that counts first on the map, which is the later one. Added heights are taken in. Ground that no part has stays blank and is shown before building.
- Estimated buildings and woods (ADR-0094) stay estimates, as heights above the ground of the new pack. What a survey measured everywhere comes first, then the packs whose survey left gaps that estimates fill, where the highest of them counts, then the packs with estimates alone. Heights of packs with estimates count above their own ground, so that two grounds that lie apart give no obstacle, in calculations and in 3D. Where a survey has heights no block is drawn in 3D, because its houses raise the ground there. The heights of a pack count as fine as the files they came from, not as the smaller cells that a house needs.
- The pack names its parts (`joinedFrom`): the owner's choice of 25 December 2026, 22:42 UTC.

### Consequences
- Good, because a calculation in a joined pack equals, byte for byte, that in a pack built over the same ground at once, when the grids agree.
- Bad, because a pack from two zones carries a second error of resampling.
- Bad, because whoever is given a pack can read the names of its parts.

### Confirmation
`join-packs.parity.test.ts`: every height of a joined pack, at every level, is that of a pack built over the same ground at once; packs of two zones are made again from their kept files, and without those their joined heights lie within the larger error that is stated.
