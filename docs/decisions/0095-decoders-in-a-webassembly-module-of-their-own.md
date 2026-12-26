---
status: proposed
date: 2026-12-25
decision-makers: the owner (both crates, card of 25 December 2026, 22:09 UTC); the rest the M2 build, for the owner at the close of M2
source: M18 plan, T01 to T04; spike of 25 December 2026
---
# Decode JPEG 2000 and LAZ in a WebAssembly module of their own, tile by tile

## Context and Problem Statement
Satellite pictures and many national photos are JPEG 2000, and laser points are LAZ. The GDAL that ships reads neither: OpenJPEG had open findings when it was built, and PDAL is large. The crates `hayro-jpeg2000` and `laz` are written in Rust. Their files come from strangers, and one picture of 100 km by 100 km has 120 million pixels.

## Considered Options
- (a) A program of its own for each system, started as GDAL is. The M18 plan named this one.
- (b) A WebAssembly module inside the process that builds packs, with a private memory and a limit.
- (c) OpenJPEG inside the GDAL that ships.

## Decision Outcome
Option (b), which departs from the plan. A program would run with all rights of the planner; the module has no file, no network and no clock, only the bytes it is handed. One file serves Windows and Linux, so nothing else has to be built, signed or trusted.

- `decoders/` is a cargo workspace beside the kernels, because it is the opposite of them: third-party crates, an allocator, floating numbers. It takes no part in a calculation that has to repeat.
- The memory ends at 2 GB. Each file gets a module of its own; one that broke is not used again.
- TypeScript finds the tiles (`packages/packs/src/jpeg2000/`) and hands each over as a small picture of its own. Only the tiles in the area of a pack are unpacked.
- A picture becomes a file of plain pixels and a virtual raster that names it. All that follows is as for any other picture.
- Its position comes from the TIFF tags inside (GeoJP2), else from the GML (GMLJP2), else from a world file. Without a system the planner is asked, as for other files.
- A picture of one band is a picture, not heights: satellites deliver their bands so.
- Refused: a tile of more than 150 million values (about 50 million pixels in colour, or a picture that has no tiles), colours in a table, and brightness with differences.

### Consequences
- Good, because the pixels are exact: two whole Sentinel-2 pictures, 482,241,600 values, none different from OpenJPEG.
- Good, because 220 MB of memory are enough for such a picture.
- Bad, because it takes about 0.3 s for each tile of 1024 by 1024 pixels, and the plain pixels need 3 bytes each on the disk while a pack is built, 360 MB for a whole Sentinel-2 picture.
- Bad, because the code of two small projects ships. Their versions are exact, their sources are in `vendor/cargo`, and their licence texts in the notices.

### Confirmation
`packed-pictures.test.ts`: every pixel, the position, the part that a pack needs, and 300 damaged files. Outside the repository: 27,393 files with random damage, none of which broke or held up the builder; the slowest took 0.16 s.
