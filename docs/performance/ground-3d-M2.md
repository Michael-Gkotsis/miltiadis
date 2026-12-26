# The map in 3D: measurements of M2

What the 3D map costs, for the proof of M02-T44, and what is slower than it needs to be. The performance check of the whole application starts from the list at the end.

**Where.** 26 December 2026, on the build machine: a cloud container with 4 cores and no graphics card, so Chromium draws in software. Compare the rows with each other; the times say nothing of a computer with a graphics card. Counts (triangles, textures, their size) do not depend on the machine. The map was 1280 by 800 pixels.

**How.** The same 30 views one after the other for each movement, each drawn to its end before the next: sideways, in and out, and round. Each set ran three times in one start. In the 3D tables the time is the mean of a view over the second and third time, when the tiles are there. The hooks that count are part of every time.

## The flat map, before 3D and now

One pack of 100 km, four movements at zoom 12 to 16, 5 starts of each version in turn, 360 views in a start. Seconds for all views of a start:

| Version | Start 1 | 2 | 3 | 4 | 5 | Mean |
|---|---|---|---|---|---|---|
| 5f9ed3d8, before 3D | 49.7 | 58.9 | 53.3 | 53.3 | 52.9 | 53.6 |
| 0d022f70, with 3D | 52.9 | 57.8 | 54.4 | 55.4 | 52.6 | 54.6 |
| 5a795202, milestone/m2 | 57.8 | 58.6 | 57.1 | 53.3 | 54.0 | 56.2 |

- **3D itself changed nothing.** With it the flat map gives the graphics card the same work: with all tiles loaded, the counts of draw calls and triangles are equal but for a few tiles that arrive earlier or later. The means are 2 % apart, and starts of one version differ by up to 19 %.
- **Milestone/m2 is 5 % above the version before 3D**, inside the same scatter: in starts 1 to 3 it ran last each time and was slower in two of them, in starts 4 and 5, where it ran first, it was not. The work of the window's thread, taken in starts 4 and 5, is equal (2.1 s for all views). A difference of a few in a hundred cannot be excluded here; the reference machine has to tell.

## 3D

| Pack and view | Time of a view | Triangles in a view | Textures of the ground, 2048 px | All textures | Memory of the graphics process |
|---|---|---|---|---|---|
| Dense city, tilted 60°, flat | 271 ms | 0.61 million | 0 | 9 MB | 363 MB |
| Dense city, 3D, buildings and woods off | 598 ms | 0.69 million | 13 to 14 | 354 to 382 MB | 619 MB |
| Dense city, 3D, with them as blocks | 734 ms | 1.18 million | 13 to 14 | 354 to 382 MB | 666 MB |
| Town with an aerial photo of 10 cm, tilted, flat | 186 ms | 0.02 million | 0 | 103 to 128 MB | 299 MB |
| The same in 3D, with measured roofs and trees | 910 ms | 0.81 million | 14 to 17 | 481 to 572 MB | 741 MB |
| Open hills, tilted, flat | 180 ms | 0.21 million | 0 | 33 MB | 283 MB |
| The same in 3D | 489 ms | 0.59 million | 9 to 12 | 265 to 351 MB | 530 MB |

- Without a graphics card, 3D takes 2.2 to 4.9 times as long as the same tilted view on the flat map.
- Buildings and woods as blocks add 23 % to the time in the dense city, half a million triangles to a view and about 50 MB.
- The slowest single view was 2.7 s in the city and 2.8 s with the photo, always while zooming.
- The memory is given back: after leaving 3D the graphics process went from 634 to 262 MB, below what it had before.
- The window's thread needs 7 to 18 ms for a view in 3D and 7 to 14 ms for the tilted flat map: most of the difference lies in the drawing.

**On a real graphics card**, the owner's desktop with an RTX 4070 (their pictures of the performance panel, 25 December 2026, test versions 8 and 9, before blocks and roofs came in): 6.9 / 8.3 / 9.9 ms at p50 / p95 / p99 in 3D with a photo, 0 of 1,024 frames over 16.7 ms, no stall over 50 ms in 30 s. Whether they were zooming is not known.

## Smooth woods and upright buildings

Since 26 December 2026 the tile worker makes the ground with woods on it and the bodies of measured buildings ([ADR-0100](../decisions/0100-woods-and-measured-buildings-made-by-the-tile-worker.md)). Compared with the version before (a533479c) on the same machine without a graphics card: the median of 8 small turns of a tilted view with everything loaded, one start of each version, and the memory of the graphics process and the window's process before them.

| Pack and view | Before | After |
|---|---|---|
| Dense city, flat map | 170 ms, 220 MB, 559 MB | 167 ms, 220 MB, 531 MB |
| Dense city, 3D, woods and buildings on | 2,514 ms, 554 MB, 571 MB | 2,585 ms, 551 MB, 463 MB |
| Dense city, 3D, off | 2,443 ms, 533 MB, 508 MB | 2,408 ms, 535 MB, 328 MB |
| Town with an aerial photo of 10 cm, flat map | 95 ms, 193 MB, 397 MB | 100 ms, 192 MB, 395 MB |
| The same, 3D, measured buildings on | 1,194 ms, 525 MB, 473 MB | 1,282 to 1,366 ms, 621 to 633 MB, 526 to 557 MB |
| The same, 3D, off | 1,210 ms, 530 MB, 497 MB | 1,209 ms, 549 MB, 387 MB |

- **Until the first picture is complete:** 21 s before and 26 s after in the dense city, 16 and 23 s in the town, since the worker shares the processor with the drawing here.
- **One tile in the worker, alone:** the ground of the dense city 31 ms at zoom 14 and 92 ms at zoom 13, which is made of four tiles; in the mountain town 18 and 23 ms. The bodies of a tile with 490 buildings of the dense city 210 to 320 ms, of the mountain town 40 to 140 ms; the dense city has no measured surface, so its buildings were made here on invented heights.
- **A tile of bodies** has 10,000 to 110,000 triangles, 48 bytes for each, and a picture of 1024 by 1024 pixels, 5.6 MB with its smaller copies. Up to some 40 tiles are drawn, more only on ground that has more tiles itself, and 12 out of view are kept.
- **With the rest of milestone M2 of that morning in it**, the dense city takes 175 ms flat, 1,060 ms in 3D and 990 ms with the switch off, with 220, 552 and 536 MB. What made 3D faster there was not looked for: it came with other work.
- Compare within a row. The times differ from the table above, which took other views.

## Open: the reference machine

The laptop has integrated graphics, which share the main memory. Waiting for it: frame times of the flat map (`pnpm bench --ref`), and in 3D frame times, the memory and the longest stall with the dense city and with a photo.

## Slower than it needs to be

In the order of what is likely to matter on the laptop. The causes were counted or read in MapLibre 6.21.0; no remedy has been tried.

1. **Memory of the ground's textures.** Each tile of the ground keeps a texture of 2048 by 2048 pixels, 22 MB with its smaller copies, whatever the size of the window: 9 to 17 of them are 200 to 380 MB here. The size is `tileSize` times `qualityFactor` (2) of MapLibre's terrain. With 1 they take a quarter, and the ground is less sharp: a choice for weak computers, to be shown to the owner as pictures.
2. **Zooming paints textures again.** Sideways, most are kept. While zooming, a tile with other map tiles under it is painted anew, one in a frame, and at a whole zoom step the new tiles are painted all at once: up to 19 new textures in 30 views. This is the slowest view of every row. Remedies: smaller textures (1), or new tiles spread over frames, which MapLibre does not offer.
3. **The ground is drawn twice in every frame.** Once for the picture and once for the depths that hide names behind hills. Each of about 10 tiles has a mesh of 34,000 triangles however flat it is, 0.33 million each time. MapLibre holds the size of the mesh in `meshSize` (128); 64 would leave a quarter of the triangles, and coarser hills. Fine heights near the eye would lose.
4. **All blocks to the horizon.** Buildings and woods are drawn from zoom 14 on, at every distance and of every size: half a million triangles in the dense city. Small buildings far away could be left out by a filter on size and zoom in `style/fragments/blocks.ts`. That changes what is seen, so it needs pictures too.
5. **The first look in 3D.** 14 to 20 s here until the picture of the city or the photo is complete, against 4 to 6 s on the flat map: all textures and the programs of the graphics card are made at once. `relief/spare-ground.ts` helps only from the second movement on.
