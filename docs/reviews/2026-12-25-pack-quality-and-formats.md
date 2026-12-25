# What a pack keeps of a planner's files, and which files it takes

The owner, 25 December 2026, 14:11 UTC: keep as much of the quality of the source data as possible, and build packs from as many formats and in as many ways as possible. This page compares "New pack from files" at 8dc82d4 with that, for his choice. Nothing of it is built.

"Measured" means: with the GDAL of test version 5 or with the builder, on public data (Copernicus heights, a Sentinel-2 picture) or on small files made for the purpose. "Read" means: from the code only.

## Where quality is lost today

| | What happens | Found | Way to mend it | Cost |
|---|---|---|---|---|
| Q1 | A picture is stored at a zoom that is never finer than its source, so its pixels are up to twice as large: 14.3 m for a 10 m picture, 0.45 m for a 0.25 m one at 41.5° north | Measured, worked out | Take the next zoom | Picture part of a pack 2 to 4 times larger |
| Q2 | The same for the heights that are drawn (shading and 3D): 1.8 m for 1 m heights. For 30 m heights it is 28.6 m, which is nearly the source | Worked out | Take the next zoom when the pixel is over a tenth coarser than the source | About 3.4 times this part, for fine data only; packs of 30 m heights stay as they are |
| Q3 | Pictures are compressed as WebP with quality 75 | Measured | Quality 90 | About twice the size |
| Q4 | Two or more pictures are first joined in degrees, which makes pixels of 8.8 by 11.8 m of 10 m ones, and then warped again. The last file lies on top, not the finest | Measured, read | Warp once, finest on top | None |
| Q5 | Pictures of 16 bits are stretched from their smallest to their largest value. One cloud makes the ground nearly black: the middle grey of a satellite band became 26 of 255 | Measured | Stretch between the 2nd and 98th percentile, the same for all files and bands | None |
| Q6 | A picture whose bands are blue, green, red, infrared is shown with red and blue exchanged. A single band of 16 bits is taken for heights | Measured | Read the names of the bands; let the planner say what a file is (F2) | None |
| Q7 | Heights are brought to the grid by straight lines between cells (bilinear): 1.04 m off the source (RMS) in mountains at 30 m, 0.44 m in hills | Measured | Cubic: 0.58 m and 0.23 m. To check first: overshoot at cliffs and holes | None |
| Q8 | Contours are never closer than 5 m, and are cut from cells of 10 m or more, also for a survey with 0.1 m cells | Read | 1 m contours for data up to 1 m, 2 m up to 2.5 m | Larger contour part for fine data |
| Q9 | At most 200 files at once; tiled surveys have thousands. On Windows a program call holds 32,767 characters, which 200 long paths can pass | Read | Give the programs a list in a file, raise the limit to 10,000 | None |

Kept as it is: heights in the grid are whole centimetres, the smallest cell is 0.25 m, a pack of 100 km holds 2 m cells (splitting, M16, keeps finer ones). Below 0.25 m a sight line gains nothing that the error of a survey does not hide, and it would change the pack format.

Q1, Q2, Q7 and Q8 change the bytes of the committed sample pack, so they need a golden update.

## Formats and ways to build

Accepted today: the table in [`ci/gdal-app/README.md`](../../ci/gdal-app/README.md). Tried and refused, or taken for something else:

| | File | Today | What it takes | Cost |
|---|---|---|---|---|
| F1 | Heights as `.asc` or `.xyz` without a `.prj`, a GeoTIFF without a system | "Does not say where on the earth it lies" | The planner chooses the coordinate system in the window | No dependency; picture of the screen first |
| F2 | Surface model beside ground model (every drone survey); land cover as a raster; a shapefile of roads with an unusual name | Both models are read as ground, and one covers the other. Land cover is taken for a picture. Unknown shapes are left out | The planner says what a file is: ground, surface with trees and buildings, land cover, roads and so on. The pack format has places for all of these | No dependency, no format change; picture of the screen first |
| F3 | JPEG 2000 (`.jp2`, Sentinel-2) | Refused | A decoder other than OpenJPEG (below) | A new dependency |
| F4 | Point clouds (`.las`, `.laz`), heights as scattered points (`.csv`) | Refused | Read the points, make ground and surface from them. Points that are not sorted into ground and other need a filter of their own | A new dependency for `.laz`; about 5 tasks |
| F5 | Contour lines and spot heights (`.dxf`, `.shp`), common for national maps | Left out | Heights worked out between the lines, with an error that says so | About 2 tasks |
| F6 | Railways, power lines, walls | Left out | New layers and their look on the map | Mockup; about 2 tasks |
| F7 | Tile sets, PDF sheets | An `.mbtiles` picture is read; the rest is refused | Planned in M15 | None here |
| F8 | ECW, MrSID | Refused | Readers that are not free | Not proposed |

## JPEG 2000: does the finding still hold?

Yes. OpenJPEG's last release is 2.5.4 of September 2025. A fault that writes outside its memory while a picture is decoded is mended in its repository but in no release ([report](https://freenode.net/article/openjpeg-leaves-heap-overflow-in-all-releases-as-project-goes-idle)), another in the encoder has no fix at all ([oss-security, 24 October 2026](https://www.openwall.com/lists/oss-security/2026/10/24/8)), and the project says that nobody maintains it.

There is another way: `hayro-jpeg2000` 0.6.0 (7 December 2026, MIT or Apache-2.0), a decoder in Rust that forbids unsafe code. On a whole Sentinel-2 colour picture (10,980 by 10,980 pixels, 135 MB) it gave the same bytes as OpenJPEG for every pixel, in 29 s against 13 s, with 1.6 GB of memory. That is too much beside the application on a machine with 8 GB, so the picture would have to be decoded in its own tiles; not tried. It hands out no position, so the box in the file has to be read as well. For point clouds, `laz` 0.14.0 (Apache-2.0) reads `.laz`; not tried. Neither has had the full supply-chain check: `api.osv.dev` and GitHub's advisories cannot be reached from here.

## Proposal

1. **In M2** (M02-T180 on): Q1 to Q9, F1 and F2. About 6 tasks, no dependency, no change of the pack format; one golden update; a picture of the window first.
2. **Right after M2, beside M16 and M17**: F3, F4 and F5, each dependency with its check and the owner's yes. M17 gains most from F4, since point clouds hold the buildings.
3. **Later**: F6 with a mockup, F7 in M15.
