---
status: proposed
date: 2026-12-25
decision-makers: the M2 build, for the owner at the close of M2
source: M2 plan section 3.1, 3.2 and 3.4 (changes C3 to C5); ADR-0019; shared decisions 2.7
---
# Store the heights that calculations read in tiles of whole centimetres

## Context and Problem Statement
The display tiles of a pack are simplified for drawing (ADR-0050), so no calculation may read them. Packs reach 100 by 100 km, cells go down to 25 cm, and coarse data often surrounds a fine part. Which file do calculations read?

## Considered Options
- (a) One raster in 32-bit floats at one cell size.
- (b) Tiles of 16-bit whole numbers with one step for the whole pack, and floats where the relief is too great.
- (c) Tiles of 16-bit whole numbers, each with its own base and step, on a ladder of cell sizes; levels may be missing.

## Decision Outcome
Option (c), the grid file `.tgs`: one file for each of heights, surface, canopy and land cover, in tiles of 512 by 512 cells.

- A height is a base plus 1 cm steps, or 2, 4, 8 or 16 cm where one tile holds more relief. No float is stored or hashed.
- Cells are 0.25 m to 64 m, each size twice the one before. Data is stored at the level it has; a finer tile is made when it is asked for and adds no detail (`TER-LEVEL-V1`).
- Heights also have a plane with the highest value of each cell for the coarser levels, so that a coarse answer hides rather than shows too much.
- Payloads are DEFLATE after a predictor (ADR-0059). The content hash covers the decoded cells and not the compression.

### Consequences
- Good, because every machine reads the same whole numbers.
- Good, because a pack with coarse data stays small, and a patch may cover any part of it.
- Bad, because packs made before M2 have no such files. They open as maps, and the analysis tools say that the pack has to be made again.
- Bad, because heights are rounded to a centimetre, and more in steep tiles of coarse levels. The error of the data is far larger.

### Confirmation
[Format page](../formats/grid-store-v1.md); `packages/terrain/src/gridstore/grid-file.test.ts` (hostile files), `quantise.test.ts`; the fixture pack is built twice with the same hashes (`fixture-pack.golden.test.ts`).
