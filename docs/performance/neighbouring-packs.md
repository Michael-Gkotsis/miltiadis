# Neighbouring packs on one map: memory and frame times (M16-T01)

Measured on 25 December 2026 with a trial that is not in the application, to decide whether M16 is built as designed ([the design](../design/neighbouring-packs.md)). The rule was set before: if memory grows with the number of packs, the design goes back to the owner.

**Result: go, with one set of map sources.** Memory follows what the screen shows, not the number of packs that are open. Three conditions come out of it, at the end of this page.

## How it was measured

- The packaged application in a window of 1,440 by 900, all layers on. The build machine has 4 cores and **no graphics processor**, so the map is drawn in software at about 8 frames a second flat and one frame in 1 to 4 s in 3D. The figures compare the ways with each other. They say nothing of the frame times of the reference machine, which are open.
- Eight packs of public data, 2 rows of 4, each about 47 by 48 km, in two UTM zones; neighbours overlap a little. A ninth pack covers the ground of the middle four at once and shows what the same map costs as one pack.
- **Own sources**: each pack brings its map sources, as one pack does today. **One set**: a source for each layer, and the tile protocol asks the pack that covers the tile; a tile that a frame edge crosses is put together from its packs.
- 3D has one source of heights in both ways, since the map library takes only one.
- Places: *inside*, in the middle of one pack; *corner*, where four packs meet; *region*, all eight in view. At each of the first two the map pans 10 s, zooms 8 s and turns 6 s, and memory is read at rest after garbage collection.
- Memory is what all processes of the application hold for themselves, in MB. The part of the graphics process is main memory here.

## Memory

One set of sources, second round; flat: both runs, 3D: one run.

| Place | One pack over the ground of four | 4 packs | 8 packs |
|---|---|---|---|
| Flat, inside | 516, 521 | 541, 537 | 570, 606 |
| Flat, corner | 565, 569 | 658, 663 | 655, 714 |
| Flat, region (8 packs show more ground) | 664, 671 | 727, 699 | 717, 804 |
| 3D, inside | 773 | 820 | 869 |
| 3D, corner | 897 | 942 | 1,006 |
| 3D, region (8 packs show more ground) | 988 | 1,049 | 1,085 |

Eight packs were 0 to 70 MB above four. In those runs the map opened on the region, where eight packs also draw more. So a third round opened the packs with the map already at one place, three times each:

| Place, flat | 4 packs | 8 packs |
|---|---|---|
| Once the packs are open | 462, 432, 456 (mean 450) | 449, 451, 450 (mean 450) |
| Inside | 521, 508, 543 (mean 524) | 521, 524, 551 (mean 532) |
| Corner | 631, 604, 618 (mean 618) | 626, 629, 670 (mean 642) |

- **Four more open packs cost 0 to 24 MB, less than the runs differ among themselves.** The script heap grows by 2 to 3 MB. The tiles in view and those kept out of view are as many with 8 packs as with 4, so the limits of M02-T30 hold for all packs together.
- **A border costs more than the same ground in one pack:** 15 to 95 MB flat and 45 to 60 MB in 3D. A picture that was put together is held as pixels, 1 MB each, not as the small file it came from.
- With own sources, 8 packs took 955 and 940 MB with the region in view, against 856 and 800 for one set in the same round, and kept twice as many tiles. That round is not to be read beyond this comparison: the trial then counted joined pictures as nothing in the store of tiles read ahead and kept too many, which made one set look worse than it is.

## Frame times

Median time between two frames in ms while the map pans, zooms and turns, flat; both runs.

| Place | One pack over the ground of four | One set, 4 packs | One set, 8 packs | Own sources, 3 packs | Own sources, 8 packs |
|---|---|---|---|---|---|
| Inside | 127 to 221 | 138 to 193 | 152 to 286 | 120 to 189 | 131 to 200 |
| Corner | 121 to 177 | 129 to 212 | 135 to 222 | 299 to 310 | 394 to 433 |

- **Own sources make the map two to three times slower where packs meet**: every pack draws all of its layers. One set is near the time of one pack.
- With 8 packs one set was up to 40 % slower than with 4 in this round, and 3 to 10 % in the third, where the map opened at the place itself. The trial drew the outline of each pack from a source of its own; the outlines get one source for all.
- In 3D a movement gave only 3 to 6 frames, too few for a comparison. The median lay between 1.1 and 4.4 s for one pack and for several.
- **Putting a tile together** takes 9 to 23 ms for heights at a corner of four packs, and up to 10 ms for roads, water and names. Contours take under 0.5 ms. A tile that lies whole in one pack costs nothing more.

## What follows for M16

1. One set of sources (T03). Own sources are ruled out.
2. Tiles are put together outside the window's own thread (T04): 23 ms is more than one frame of 16.7 ms. The store of tiles read ahead counts a joined picture by its pixels.
3. The outlines of all packs come from one source (T05).

To be looked at again: frame times with 8 packs on the reference machine, with those of M02-T30, and `map.pan-zoom.base-layers` in T12.

In the trial features were not cut at a frame edge, so roads were drawn twice in an overlap, and heights beyond all packs were 0 m. T04 does both properly.

## The finished application

Measured on 26 December 2026 on the same machine with the packaged application, one run each, flat, window of 1,440 by 900. Four packs are those that meet at the corner; eight are all.

| | 4 packs | 8 packs |
|---|---|---|
| Memory, the whole region in view (8 packs show more ground) | 598 MB | 681 MB |
| Memory at the corner of four packs, after the scripted camera path | 507 MB | 499 MB |
| Time between frames on that path, median and 95 % | 125 and 160 ms | 123 and 176 ms |

So the finished application behaves as the trial did: what is in view counts, not how many packs there are. Frame times on a graphics card, and those of the reference machine, are open.

## Far out, with a base map from zoom 5 (26 December 2026)

The same eight packs in the application, once as they were and once with a base map and heights from zoom 5; one run each, flat, on the build machine. Before, nothing but outlines was drawn beyond a scale of about 1:1,000,000.

| Scale | Memory before | From zoom 5 | Until drawn, before | From zoom 5 |
|---|---|---|---|---|
| 1:795,000 | 1,533 MB | 1,594 MB | 2.9 s | 2.8 s |
| 1:1,050,000 | 1,535 MB | 1,624 MB | 1.0 s | 3.2 s |
| 1:1,830,000 | 1,458 MB | 1,613 MB | 0.6 s | 1.7 s |
| 1:3,200,000 | 1,450 MB | 1,623 MB | 1.0 s | 1.4 s |

Memory here is the working set of all processes together, so what they share counts more than once; it does not compare with the tables above. Far out it stays where it is at 1:795,000. The times are those of a map drawn in software.
