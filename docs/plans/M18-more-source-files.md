# More kinds of source files for packs: technical plan

**When.** Built inside M2 since 25 December 2026, 19:42 UTC ([shared decisions](00-shared-decisions.md) 2.23), beside [M16](M16-neighbouring-packs.md) and before [M17](M17-buildings-in-towns.md), which can use the buildings in point clouds. It carries the number 18 because the numbers M3 to M15 are cited throughout the plans.

**Why it exists.** On 25 December 2026, 14:30 UTC, the owner decided that JPEG 2000 and laser point clouds come right after M2, and that M2 itself makes packs without loss from the files it takes (M2 plan, section 1.9). What was tried and measured is in [the review](../reviews/2026-12-25-pack-quality-and-formats.md), rows F3 to F5.

## 1. Outcome and scope

"New pack from files" also takes JPEG 2000 pictures (`.jp2`), laser point clouds (`.las`, `.laz`), heights as scattered points, and contour lines with spot heights. What M2 promises holds for them too: "Exact" keeps every pixel, the originals can be kept in the pack, and the description states how far the pack is from its files.

Out of scope: ECW and MrSID (their readers are not free), making heights from photographs, textured 3D models, and showing single laser points on the map.

## 2 to 11. Design

- **JPEG 2000.** OpenJPEG stays out while its faults are open. The candidate is `hayro-jpeg2000`, which forbids unsafe code and gave the same bytes as OpenJPEG on a whole Sentinel-2 picture, but used 1.6 GB. T01 has to bring that to at most 512 MB by decoding one tile of the picture at a time; if it cannot, the owner is asked. The position is read from the boxes of the file.
- **Where a decoder runs.** In a WebAssembly module inside the process that builds packs, not in a program of its own as this plan first said (ADR-0095): it has no file, no network and no clock.
- **Point clouds.** Points that their maker sorted (ground, buildings, trees) become the ground, the surface and the canopy. Points that nobody sorted get an estimated ground, and the window and the pack say so; the filter is a model assumption with an error of its own (T05, ADR-0096).
- **Heights between points and lines** are worked out over triangles, so the measured points keep their heights. Cells far from any point stay empty. The stated error is measured by leaving points out and comparing.
- **Drawings (DXF).** GDAL reads the entities; `drawing.ts` groups them by layer, guesses each by the words that name features anywhere else, and lets the planner change it. The system is asked for once, because a drawing never names it. What was said of single layers is kept in the manifest (`originals[].said.layers`, version 4), so a smaller copy is made of the same layers.
- **Owner's yes when built**: each new dependency after its supply-chain check, the assumption of T05, and mockups of what the window says of these files.

## 12. Work breakdown

One branch `milestone/m18`, one pull request, then the owner's review.

| # | Task | Needs |
|---|---|---|
| T01 | Spike: JPEG 2000 tile by tile within 512 MB, and `.laz` read as a stream; the full supply-chain check of both crates; report and go or no-go | M2 T185 |
| T02 | The decoder program: built for Linux and Windows, started and guarded as GDAL is, with hostile files as tests | T01 |
| T03 | JPEG 2000 in "New pack from files": position, bands, 16 bits; every pixel equal to a second decoder | T02 |
| T04 | Sorted point clouds to ground, surface and canopy; the height reference and the coordinate system read from the file or asked for | T02 |
| T05 | Point clouds that nobody sorted: a filter for the ground, measured against sorted ones, with its error stated. **Owner's yes** to the assumption before it is built | T04 |
| T06 | Heights from scattered points, contour lines and spot heights, over triangles; the error from points left out | M2 T185 |
| T08 | DXF drawings: the planner says which layer of the drawing is roads, water or buildings and in which coordinate system it was drawn; after a mockup for the owner (asked for on 25 December 2026) | M2 T185 |
| T07 | The window after a mockup for the owner; journey, limits of size and time, READMEs, the texts of the guide in English and Greek, demo script | T03, T04, T06, T08 |
| T09 | What drones and their programs leave: points in `.ply`, `.pcd`, `.e57` and as lines of text, read by code of our own and copied to LAS once; whole project folders, in which photographs, 3D models and working files stand as one row each; grids of plants, warmth or brightness are no heights; up to 2,000 files (owner's card, 26 December 2026) | T05, T07 |

## 13. Risks, open questions and fallbacks

- The two crates are young or small projects. A doubtful check means that the format waits, and the owner is told.
- A point cloud of a town can hold billions of points: it is read in pieces, and size and time are shown before the build.
- **Tests.** 16 tests and 1 journey (owner's card, 25 December 2026), in the row of M2 in `test-strategy.md` section 7.

## 14. Exit checklist

1. A whole Sentinel-2 picture goes into an exact pack with every pixel equal to that of a second decoder, within 512 MB of memory for the decoder.
2. From a sorted point cloud, ground and surface lie within the error that the pack states, measured against the height files that the publisher made of the same points.
3. Heights from contour lines and points lie within the stated error at points that were left out.
4. Hostile and cut-off files are refused without harm to the application.
5. The journeys pass by mouse and by touch without a request to the network, and axe-core reports no violation.

**Demo script** (`docs/demos/M18-demo.md`).

1. Drop a Sentinel-2 picture and a height file together, build an exact pack, and compare the picture with the original.
2. Drop a laser point cloud of a village, build the pack, and draw a sight line that a house stops.
