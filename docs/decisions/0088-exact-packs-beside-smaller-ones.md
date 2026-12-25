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
Option (b). The build configuration has `quality`; without it a pack is smaller. A smaller pack without a picture, or with one plain picture of 8 bits, has the same bytes as before, so the fixture and the packs of `packs/make.sh` do not change and the version of the builder stays. Pictures of more than 8 bits, several pictures, pictures with transparency, and fine heights averaged together with coarser ones do change: they came out wrong or were refused.

- **Pictures:** the first zoom that skips no pixel of any picture, the nearest pixel, WebP without loss. A picture turned by t against the map needs pixels of at most 1 / (cos t + sin t) of its own: 0.98 for one that lies straight, 0.69 at 45 degrees, both with 2 % for rounding. Pictures of more than 8 bits have to be cut to 8 for the screen.
- **On the map** a photo lies over land cover, water, shading and buildings, so the map goes on where the photo ends. Contours are off while it is shown and can be laid over it; roads become thinner.
- **Heights on whole cells of the pack's zone** keep their cells, and every height is equal to the file, to whole centimetres.
- **Other heights** are turned by a cubic curve at exact positions, onto cells of at most a fifth of the source's: 30 m heights onto 4 m, 10 m onto 2 m, 5 m onto 1 m. Files with cells of 1 m or less keep their own cell. A pack never gets finer cells than its size has room for.
- **The finest file counts** at each place, for heights and for pictures.
- **The difference is measured in every build**, at every cell of each file with heights, with the height that the pack gives there, and stands in the manifest and the data card. Heights with trees and buildings are compared as the pack holds them: in steps of 25 cm, up to 63.5 m above the ground. Where a finer file lies on top, or touches the cell, nothing is compared.
- **The original files** can be kept in the pack byte for byte, so nothing is ever lost and a smaller pack can be made out of an exact one. They are outside the content hash. A file that only names other files, as a virtual raster does, is not kept, and the window says so.
- **The curve is not limited** to the heights around it. Beside a sheer step it swings past the edge by up to 7 % of the step, which looks like a small wave. Limited to the highest and lowest cell around, the heights of three real files came up to 46 % further from the file (RMS), because the limit cuts ridges and pits.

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
- A picture of floating numbers whose gaps are "not a number" is black there unless the file names that as its value for gaps.
- Heights finer than 0.125 m are still averaged, and pictures finer than about 7 mm still lose pixels: the ladder of cells and the zooms end there.

### Confirmation
`from-files.test.ts`: an exact pack holds all 10,000 colours of a picture and every height of a file on its grid. A 16-bit picture keeps its colours and gaps. Heights of 20 m around a survey of 10 cm were 3.1 m (RMS) off an even slope when averaged, and equal to it with the curve. The table was measured with scripts outside the repository, on public data.
