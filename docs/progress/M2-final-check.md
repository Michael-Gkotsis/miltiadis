# The final check of M2: every feature

The list for the two checks at the end of M2, which the owner asked for on 26 December 2026, 02:20 UTC: "the performance check should test everything, every single little thing", the independent review "should test everything together, independently, everything. It should not leave a single thing out", and "It should test for coherence, for functionality, and for meaning, everything."

It holds everything that M0, M1 and M2 built: 64 rows. A part that comes into M2 brings its rows with it. Neither check is finished while a cell of its columns is empty.

## What each column means

| Column | Question | Who fills it |
|---|---|---|
| Speed | How long does it take, how smooth is it and how much memory does it need, against its budget or, without one, against the time a person waits gladly? Is work done that nobody needs? | The performance check |
| Works | Does it do what the guide says, by mouse, touch and keys, in 2D and 3D, also with wrong or odd input? | The independent review |
| Fits | Has it the same words, looks, controls and figures as every other part? Does it work with the parts beside it? | The independent review |
| Makes sense | Is it of use to a planner? Is what it shows right, and can it be understood without help? | The independent review |

A cell holds *ok* with the place of its evidence, a finding with its number, or *not testable here* with the reason. The reviewer has not written the part, starts from the application and the guide, not from our tests, and does not read our verdicts first. A finding is mended and its row checked again. The speed of a row stands for the build machine, which has no graphics card, until the reference machine has run. Accuracy has a list of its own ([M2-accuracy.md](M2-accuracy.md)).

## Start and the window

| | Feature | Look at | Speed | Works | Fits | Makes sense |
|---|---|---|---|---|---|---|
| A1 | Installing, first start, start again, quitting | The installed file on each system; time until the map can be used | | | | |
| A2 | A second start, a crash, a restart after a fault | Work is there again; no second window | ok, [measured](../performance/whole-app-M2.md) | | | |
| A3 | Welcome without a pack, recent packs | Says what to do first | ok, [measured](../performance/whole-app-M2.md) | | | |
| A4 | Panel with the lists: button, tabs, open, close, width, groups | Each group; a narrow and a wide window | ok, [measured](../performance/whole-app-M2.md) | | | |
| A5 | Bar at the top: six words with their cards, the tool in hand | Every row and tile; name, saved, undo, redo, find; by mouse, touch and arrows | ok, [measured](../performance/whole-app-M2.md) | | | |
| A6 | Status bar | Position, scale, ground, slope, system, north | ok, [measured](../performance/whole-app-M2.md) | | | |
| A7 | Looks: Day, Dark, Night | Every panel, window, card and the map itself; contrast | ok, [measured](../performance/whole-app-M2.md) | | | |
| A8 | Every shortcut, changing one, borrowing a tool | The help says what the key does | ok, [measured](../performance/whole-app-M2.md) | | | |
| A9 | Touch alone, and keyboard alone | Every feature can be reached | keys ok, [measured](../performance/whole-app-M2.md); touch at the close | | | |
| A10 | Greek and English | No missing, clipped or mixed text; the same word for the same thing | ok, [measured](../performance/whole-app-M2.md) | | | |
| A11 | Diagnostics, performance panel, export of a fault | Says nothing about the planner's work | ok, [measured](../performance/whole-app-M2.md) | | | |
| A12 | No network request | Every journey, start to end | no figure | | | |

## Packs

| | Feature | Look at | Speed | Works | Fits | Makes sense |
|---|---|---|---|---|---|---|
| B1 | Open a folder or a zip, by button, drop and recent list | Also damaged, unsafe and newer ones | ok, [measured](../performance/whole-app-M2.md) | | | |
| B2 | Delete a pack | Asks first; the open pack | ok, [measured](../performance/whole-app-M2.md) | | | |
| B3 | What a pack says of itself | Sources, errors, estimates, credits | ok, [measured](../performance/whole-app-M2.md) | | | |
| B4 | New pack from files: heights | Every format of the guide; units, ellipsoid heights, gaps, several files | ok, [measured](../performance/whole-app-M2.md) | | | |
| B5 | New pack from files: pictures | Every format, JPEG 2000, 16 bits, transparency | ok, [measured](../performance/whole-app-M2.md) | | | |
| B6 | New pack from files: features | OpenStreetMap, shapefile, GeoPackage and the rest; old Greek letters | ok, [measured](../performance/whole-app-M2.md) | | | |
| B7 | Laser points, contour lines, spot heights | Sorted and unsorted points; stated error | ok, [measured](../performance/whole-app-M2.md) | | | |
| B8 | CAD drawings | Layers by name and by answer | ok, [measured](../performance/whole-app-M2.md) | | | |
| B9 | Drone survey | Ground, surface and picture together | ok, [measured](../performance/whole-app-M2.md) | | | |
| B10 | Exact or smaller, kept originals, smaller copy | Differences as stated | ok, [measured](../performance/whole-app-M2.md) | | | |
| B11 | Better heights for a part of a pack | The seam, and which heights count | ok, [measured](../performance/whole-app-M2.md) | | | |
| B12 | Every reason why a file is refused | The message says what to do | no figure | | | |
| B13 | Stop a build, no room on the disk, a build that goes on | Nothing half made is left | ok, [measured](../performance/whole-app-M2.md) | | | |
| B14 | Neighbouring packs as one map | The edge in 2D, 3D, print and video | finding: the map from far away, [measured](../performance/whole-app-M2.md) | | | |
| B15 | Join packs, split a large area, overview | Heights at the seam | ok, [measured](../performance/whole-app-M2.md) | | | |

## The map

| | Feature | Look at | Speed | Works | Fits | Makes sense |
|---|---|---|---|---|---|---|
| C1 | Move, zoom, turn, tilt, back to north | Mouse, touch, keys; no blank tiles | ok, [measured](../performance/whole-app-M2.md) | | | |
| C2 | Every layer, its strength, its order | Imagery, hillshade, contours, land cover, roads, water, buildings, names, grids | ok, [measured](../performance/whole-app-M2.md) | | | |
| C3 | Slope colours, smooth and exact | The key beside them | ok, [measured](../performance/whole-app-M2.md) | | | |
| C4 | Position under the pointer, copy, go to | MGRS, WGS 84, ED50, Greek Grid; places by name | ok, [measured](../performance/whole-app-M2.md) | | | |
| C5 | Kind of ground, height, slope under the pointer | Also where the pack says nothing | ok, [measured](../performance/whole-app-M2.md) | | | |
| C6 | North: grid, true, magnetic | In every figure that uses it | ok, [measured](../performance/whole-app-M2.md) | | | |
| C7 | Heights from a chosen place | In every figure that uses it | ok, [measured](../performance/whole-app-M2.md) | | | |
| C8 | Kept views | Also in the studio and in print | ok, [measured](../performance/whole-app-M2.md) | | | |
| C9 | 3D: raise, move round, height factor | Each tool gives the same figures as in 2D | ok, [measured](../performance/whole-app-M2.md) | | | |
| C10 | Buildings and trees as blocks | The switch, the estimate, tapping a block | ok, [measured](../performance/whole-app-M2.md) | | | |
| C11 | Map sheets: import, place, check, margin | PDF, picture, points from QGIS, another sharpness | ok, [measured](../performance/whole-app-M2.md) | | | |
| C12 | Map sheets: show, order, fade, remove | 2D, 3D, print, video | ok, [measured](../performance/whole-app-M2.md) | | | |

## Draw and measure

| | Feature | Look at | Speed | Works | Fits | Makes sense |
|---|---|---|---|---|---|---|
| D1 | Way with legs, bearing, area, range rings, text | Length, area and direction against a separate calculation | ok, [measured](../performance/whole-app-M2.md) | | | |
| D2 | Curves, roads, bends, fixed angles, joining | Every key that changes them | ok, [measured](../performance/whole-app-M2.md) | | | |
| D3 | Points: add, move, remove, exact entry | On every kind of line | ok, [measured](../performance/whole-app-M2.md) | | | |
| D4 | Every further kind of line, area and marker | Dashes, arrows, ends, fills, sizes | ok, [measured](../performance/whole-app-M2.md) | | | |
| D5 | Own types and their meaning | Label, look, card | ok, [measured](../performance/whole-app-M2.md) | | | |
| D6 | Groups, several at once, order, lock, hide | The list and the map agree | ok, [measured](../performance/whole-app-M2.md) | | | |
| D7 | Remove, bring back, undo, redo | Each kind of change | ok, [measured](../performance/whole-app-M2.md) | | | |
| D8 | Send to and bring in from other programs | GeoJSON, KML, GPX, tables; hostile files | ok, [measured](../performance/whole-app-M2.md) | | | |
| D9 | Ground under a drawing | Heights, climb, steepest part, area figures | ok, [measured](../performance/whole-app-M2.md) | | | |

## Terrain tools

| | Feature | Look at | Speed | Works | Fits | Makes sense |
|---|---|---|---|---|---|---|
| E1 | Sight line | Seen, hidden, probably hidden; the gap; the blocking place | ok, [measured](../performance/whole-app-M2.md) | | | |
| E2 | Elevation profile and its graph | A and B, cursor, zoom, export, side views | ok, [measured](../performance/whole-app-M2.md) | | | |
| E3 | Viewshed | Ranges, heights of eye and target, dead ground | ok, [measured](../performance/whole-app-M2.md) | | | |
| E4 | Several observers | The count and who sees | ok, [measured](../performance/whole-app-M2.md) | | | |
| E5 | What is seen from a line, and of a line | The slider and the whole | ok, [measured](../performance/whole-app-M2.md) | | | |
| E6 | Results that are kept, named, moved and shown again | After a restart and on another pack | ok, [measured](../performance/whole-app-M2.md) | | | |
| E7 | Buildings and trees in the results | With and without them | ok, [measured](../performance/whole-app-M2.md) | | | |
| E8 | The TypeScript kernels in place of the WebAssembly ones | The same results | ok, [measured](../performance/whole-app-M2.md) | | | |

## Work and exports

| | Feature | Look at | Speed | Works | Fits | Makes sense |
|---|---|---|---|---|---|---|
| F1 | Projects: name, new, open, remove, versions | Loss of power; an older version of the application | ok, [measured](../performance/whole-app-M2.md) | | | |
| F2 | Project file to another computer | With and without its pack | ok, [measured](../performance/whole-app-M2.md) | | | |
| F3 | Print: one sheet, several sheets, true scale | Marking, legend, grid, credits; with a ruler | ok, [measured](../performance/whole-app-M2.md) | | | |
| F4 | Picture of the map: PNG and SVG | The same as the screen | ok, [measured](../performance/whole-app-M2.md) | | | |
| F5 | Studio: steps, times, ways to appear, looks, views | Every kind of drawing and result | ok, [measured](../performance/whole-app-M2.md) | | | |
| F6 | Studio: play, scrub, save a video | 2D, 3D, the profile beside the map, several packs | ok, [measured](../performance/whole-app-M2.md) | | | |
| F7 | Guide: every chapter, link and search | What it says is what the application does | ok, [measured](../performance/whole-app-M2.md) | | | |
| F8 | Every message and question | Plain words, and what to do next | no figure | | | |

## All together

| | Situation | What happens | Speed | Works | Fits | Makes sense |
|---|---|---|---|---|---|---|
| Z1 | A whole piece of work | From files to a pack, sheets on it, drawings, sight lines and viewsheds, 3D, a print, a video, the project file on another computer | ok, [measured](../performance/whole-app-M2.md) | | | |
| Z2 | Everything on at once | All layers, sheets, blocks, 3D, a viewshed, open graph, hundreds of drawings, several packs | ok, [measured](../performance/whole-app-M2.md) | | | |
| Z3 | Long use | Two hours of changing work: memory comes back, nothing slows down | | | | |
| Z4 | Changes in the middle | Another pack, look, coordinate system, north or height reference while results, a graph, a build or the studio are open | ok, [measured](../performance/whole-app-M2.md) | | | |
| Z5 | Two things at the same time | A pack is built or a video saved while the planner goes on working | ok, [measured](../performance/whole-app-M2.md) | | | |
| Z6 | The heaviest input | 100 by 100 km, a dense city, a fine drone survey, a large photo | ok, [measured](../performance/whole-app-M2.md) | | | |
| Z7 | The same figure everywhere | A length, height, position or result reads the same on the map, card, list, graph, print, picture and video | no figure | | | |

## What cannot be tested here

Named openly, with who can try it. Each stays open until somebody has.

| What | Who |
|---|---|
| Real Windows: installer, recycle bin, print dialog, saving videos, touch | The owner, with each test version |
| Speed and memory on the reference laptop | The owner, when at the laptop |
| A real printer, and a ruler on its paper | The owner |
| A PDF made by CorelDRAW itself | The owner |
| Real fingers on a touch screen; here touch is sent by the test program | The owner |
| A graphics card; here a program draws in its place, so frame times are higher than on any computer with one | The owner |
| A screen reader read aloud; here only its names and roles are checked | Open |
