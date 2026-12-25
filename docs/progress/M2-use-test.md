# M2: the application used as a planner would

25 December 2026, on commit e4c63b3 and the fixes after it (M02-T35). The end-to-end build on Linux with a software renderer, 1,280 by 800, driven by mouse; the journeys repeat the fixes by touch. Three packs of public data, none of them in the repository: a dense city, a mountain forest and open country with a river valley.

## What was done
- A rough line drawn at 1:430,000, then corrected at 1:16,500: points added, moved and taken out, a leg bent, a leg branched off, the line curved and led along roads.
- Its height profile open while the map is zoomed and its points are dragged.
- Viewsheds of 3 and 20 km and sight lines started from drawn points, kept and named.
- Areas, bearings, rings and texts among them; slopes under them; the map tilted and turned.
- The pack changed with drawings and an open card on the map, and changed back.
- 30 lines of 33 km with 180 points at once: they are drawn, and the map still moves.

No error, no refused request and no crash in any session.

## The figures against separate calculations
Python with its own Vincenty inverse, an authalic area and the public height file itself; none of our code.

| Figure | Application | Separate |
|---|---|---|
| Length of a line of two legs | 2,779 m | 2,779.1 m |
| Area, and its perimeter | 3.04 km², 7,042 m | 3.038 km², 7,041.7 m |
| Lowest and highest place of the line | 46 and 136 m | 45.5 and 135.9 m |
| Steepest 96 m | 38 % | 38.0 % |
| Climb and descent | about 140 and 130 m | 148 and 138 m, every ripple counted |
| Heights of four places | 147, 262, 62, 51 m | 146.5, 263.3, 62.3, 50.7 m |
| A sight line | blocked after 1,842 m | blocked after 1,852 m |

## The viewshed against laser heights with buildings and trees
Canada's open HRDEM mosaic at 1 m, thinned to 4 m, against the 30 m satellite heights that packs are made of; 24 observers each, targets 2 m tall on open ground within 2.5 km.

| Ground | "Visible" was right | "Dead ground" was right |
|---|---|---|
| Open hills (USGS lidar, ADR-0064) | 94 to 97 % | 99.9 % |
| Mountain forest | 83 to 85 % | 99.7 to 100 % |
| Dense city | 4 to 7 % | 100 % |

In a dense city "visible" is as good as never right: streets are narrower than a cell, and the buildings are not in the heights. With footprints of what stands there laid on the heights in cells of 4 m, it is right for 49 to 71 % (one height for all, 8 m) or 88 to 92 % (each its own height). These footprints were taken from the laser heights themselves, so a real source of buildings would do less well.

## Gaps
| Gap | State |
|---|---|
| With a tool in hand, a drag from a point of the chosen drawing drew a new line in place of moving the point | fixed |
| A long curve drawn far out showed corners close by | fixed: a step for each 100 m, at most 240 |
| A leg bent near one of its ends made a loop | fixed: it passes where it is pulled |
| A leg over about 9 km was called "without a road" | fixed: the readout asks for a point in between (ADR-0058 keeps the limit) |
| Labels lay over each other and over place names | fixed: one of them stays, the planner's own names first |
| A point of a line did not offer the height profile of its line | fixed |
| `Esc` did nothing in a field of a card | fixed: it gives the keys back to the map |
| The cards did not say that buildings and trees are missing from the heights | fixed: a sentence in the viewshed and sight line cards |
| The viewshed does not know the buildings of a town | after M2 (owner, 25 December 2026, 09:42 UTC): [M17](../plans/M17-buildings-in-towns.md) |
| A removed drawing cannot be brought back | M3 brings undo |
| Two open cards cover most of a 1,280 by 800 window, and the pack's sources take half of the left panel | open, for the owner: needs a mock-up |
| New range rings are 300 and 600 m also where that is a dot on the screen | left: the planner's last radii are kept |
