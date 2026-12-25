---
status: proposed
date: 2026-12-25
decision-makers: the owner (exact or smaller, 25 December 2026, 14:24 to 14:34 UTC); the rest the M2 build, for the owner at the close of M2
source: owner's words and cards of 25 December 2026; M2 plan, section 1.9, T180
---
# Keep every pixel and the finest worthwhile cells in an exact pack, and leave the smaller pack as it was

## Context and Problem Statement
The owner wants a pack with exactly the quality of the files, and a smaller one as a choice. Pictures were stored with fewer pixels and compressed with loss; heights in another system than the grid were 1.04 m (RMS) off in mountains at 30 m.

## Considered Options
- (a) One kind of pack, always exact.
- (b) A choice when a pack is built: exact or smaller.
- (c) Every pack as before, with the original files beside it.

## Decision Outcome
Option (b). The build configuration has `quality`; without it a pack is smaller and has the same bytes as before, so packs made by `packs/make.sh` and the fixture do not change.

- **Pictures:** the first zoom whose pixel is at most 0.93 of a source pixel, the nearest pixel, WebP without loss. The margin covers a source that is turned by up to 3 degrees against the map. Pictures of more than 8 bits have to be cut to 8 for the screen.
- **Heights on whole cells of the pack's zone** keep their cells, and every height is equal to the file, to whole centimetres.
- **Other heights** are turned by a cubic curve at exact positions, onto cells of at most a fifth of the source's: 30 m heights onto 4 m, 10 m onto 2 m, 5 m onto 1 m. Files with cells of 1 m or less keep their own cell. A pack never gets finer cells than its size has room for.
- **The finest file counts** at each place, for heights and for pictures.

| Source, turned onto the grid | Cells | Difference to the file (RMS) |
| --- | --- | --- |
| 30 m, mountains | 16 m, straight lines (as before) | 1.04 m |
| | 8 m | 0.125 m |
| | 4 m | 0.033 m |
| 1 m laser heights, mountains | 1 m, straight lines (as before) | 0.039 m |
| | 1 m | 0.026 m |
| | 0.5 m | 0.008 m |

### Consequences
- Good, because a sight line on 4 m cells and one on 16 m cells of the same data agree for 99.8 % of 3,887 places, so a smaller pack stays honest.
- Bad, because the grid file is about 8 times larger with 4 m cells than with 16 m, and a viewshed of 15 km took 0.4 to 1.5 s in place of 0.04 to 0.07 s (3 threads, build container; the first picture came within 16 ms). The reference machine is not measured.
- Beyond 8 km a viewshed on 4 m cells uses coarser cells with the highest height in each, as every viewshed does: 9 of 1,910 places counted as hidden that a single line sees, none the other way.
- Heights finer than 0.25 m are still averaged. Finer cells and the kept original files need manifest version 3 (T181).

### Confirmation
`from-files.test.ts`: an exact pack holds all 40,000 colours of a picture and every height of a file on its grid. The table was measured with scripts outside the repository, on public data.
