# The performance pass over the whole application: M2

What was measured for the column *Speed* of [the final check](../progress/M2-final-check.md), row by row, what was found and what was changed. The pass is open: rows that are not here have not been measured yet.

**Where.** 26 December 2026, commit 4764d25d, on the build machine: a cloud container with 4 cores and no graphics card, window of 1280 by 800 pixels, the end-to-end build. The pack is a dense city of 10.8 by 9.2 km with outlines of all buildings, the heaviest ground there is for the map.

**How.** The application was driven as a planner would. A program draws in place of the graphics card here and takes 0.1 to 0.6 s for a frame of this city, which hides everything else. So most rows were measured with the draw calls of WebGL left out: what stays is the application's own work. *Blocks* are the moments in which the window could not answer for more than 50 ms. *Work* is processor time of the window. Frame times with a graphics card belong to the reference machine.

## At rest and in the window

| Row | What was done | Time | Longest block | Work | Finding |
|---|---|---|---|---|---|
| A1 | Window until its first content | 0.4 s | | | |
| A3, A1 | Nothing touched for 5 s, without and with a pack, in 2D and 3D | | none | 0.00 s | Uses no processor time at all |
| A4 | Change between the four panels | | none | 0.05 s | |
| A5, F7, A8 | Open Export, Display, the guide, the shortcuts | under 0.1 s | none | 0.06 s | |
| A5 | Open each of the six cards of the bar at the top, eight times each, commit b66d55b0 | 11 to 29 ms the first time, 14 to 19 ms after it | none | 9 to 20 ms | As quick as the menus before it, measured the same way at 98bcca6c: 19 to 41 ms, then 14 to 19 ms |
| C4 | Search a place, 5 letters | | none | 0.2 s | |
| B1 | Open the pack: from the answer of the dialog to the new view | 0.07 s | none | | |

**Nothing is drawn for nothing.** The draw calls of the map were counted: 0 for opening and typing in the search, 0 for moving the pointer, for the menus and for changing panels, 0 while a line is pulled with the mouse (it lies on its own canvas). Opening or closing the panel changes the size of the map and takes 3 to 4 frames.

## The map

| Row | What was done | Longest block | Work of the window |
|---|---|---|---|
| C1 | Zoom in by 4 steps | none | 3.0 s in 1.8 s, on several threads |
| C1 | Zoom out by 4 steps | none | 1.7 s |
| C1 | Pull the map in 60 small movements | none | 1.8 s |
| C9 | In 3D: zoom in by 4 steps | 99 ms | 3.5 s |
| C9 | In 3D: pull the map in 60 small movements | 75 ms | 2.7 s |

What 3D costs the graphics card stands in [its own document](ground-3d-M2.md), with a list of what could be made lighter.

## Drawings

300 and 2,300 lines, areas and markers, brought in from a GeoJSON file.

| Row | What was done | 300 drawings | 2,300 drawings |
|---|---|---|---|
| D8 | Read the file and show the list | 0.6 s, block 198 ms | 0.6 s, block 189 ms |
| D8 | Bring them in | 0.4 s, no block | 0.5 s, block 81 ms |
| D6 | Open the panel, scroll it, search in it | no block | no block |
| C1 | Zoom and pull the map | as without drawings | as without drawings |
| D1 | Draw a line of two points | | blocks up to 80 ms |
| D3 | Pull a point of a line, 30 steps | | blocks up to 102 ms |
| D7 | Undo, redo | no block | block 81 ms |

**Every further kind (D4)**, drawn one after the other: line, freehand, arrow, corridor, area, freehand area, rectangle, circle, ellipse, sector, wide arrow, marker, text and note. None blocks the window for 50 ms, and neither does a type of the planner's own (D5), made and drawn.

With 2,300 drawings a step of pulling a point takes about 15 ms of the window. About a quarter of it looks for places near by to join to. That is far more than a plan holds, so nothing was changed.

## Terrain tools

| Row | What was done | Time |
|---|---|---|
| E3 | Viewshed of 400 and 800 m | 29 to 49 ms |
| E3 | Viewshed of 1.6 km | 77 ms |
| E3 | Viewshed of 3 km | 0.27 s |
| E3 | Viewshed of 6 and 8 km | 0.8 and 1.1 s |
| E3 | The same again | taken from memory |
| E1, E2 | Sight line, profile with its graph | answer with the click, no block |

One terrain worker ran, as on every machine with 4 threads; the reference machine has 8 and runs 2. All with estimated buildings and trees in the way.

The card says how long a view took from the question to the picture. Without a graphics card that holds two frames of the map, so it said 0.75 s for 800 m. On a computer with one the difference is some 20 ms.

## North, heights and the other settings in the middle of work

Test area of 96 by 96 km, commit 5b93f945.

| Row | What was done | Result |
|---|---|---|
| C6 | Grid, true and magnetic north, with drawings and a sight line | no block over 50 ms; the bearing on the card follows, 117° of the grid and 116° true |
| C7 | Heights from a chosen place | 0.1 s, no block |
| Z4 | WGS 84, ED50 and TM87 with drawings and a finished sight line | no block; the card stays right |
| Z4 | 3D, back to 2D, into the studio and out, with the card open | 1.1 s, 0.6 s and 1.2 s |
| Z4 | Another pack while results are open | 3.1 s, longest block 182 ms; the results of the other pack are gone |

## Map sheets

A photo of 100 megapixels with coordinates, 96 MB, on a pack of 11 by 11 km, commit 5b93f945.

| Row | What was done | Result |
|---|---|---|
| C11 | From the file to the step that places it | 22 s |
| C11 | Put on the map | 37 s, longest block 180 ms |
| C12 | Pull the map with the sheet on it | no block when nothing is drawn; the software graphics of this machine alone take up to 171 ms a picture |
| C12 | Off and on | 0.16 s and 0.14 s |
| C12 | Strength in 20 steps | follows each step |
| C12 | 3D and back | 1.2 s and 2.5 s; the sheet lies on the hills |

## Studio and print

| Row | What was done | With 300 drawings |
|---|---|---|
| F5 | Open the studio | 0.07 s, block 53 ms |
| F5 | Make a video from all drawings | 0.5 s, block 179 ms |
| F6 | Play for 4 s, go to the end, step | no block |
| F3 | Open the print window | 1.2 s, with drawing |
| F3 | Save an A4 sheet as PDF | 7.5 s, with drawing; 1.1 MB |

## Exports and projects

The dense city with 300 drawings, commit 170e3b4e, with drawing. A program draws in place of the graphics card, which makes most of the time of pictures.

| Row | What was done | Time | Size |
|---|---|---|---|
| F4 | Picture of the map, 1920 by 1080 and 3840 by 2160 | 5.2 and 5.4 s | 3.2 and 9.3 MB |
| F4 | The drawings alone on clear ground, 3840 by 2160 | 1.9 s | 2.6 MB |
| F4 | SVG with editable drawings | 8.4 s | 1.6 MB |
| D8 | Drawings as KML, GeoJSON and GPX | 0.5 s each, no block | 0.3 to 0.8 MB |
| F2 | Project to a file | under 1.2 s, no block | 23 KB |
| F1 | Open a project with 300 drawings and a video | 0.28 s, no block | |
| F6 | One frame of a video, 1280 by 720 and 1920 by 1080, without the drawing itself | about 50 and 56 ms | |

A video says how long is left and stops within one frame; nothing half made stays on the disk.

## Several packs

Two packs of about 90 by 90 km that overlap by a fifth, commit 206be0a7, with drawing.

| Row | What was done | Result |
|---|---|---|
| B14 | Open the second beside the first | in view after 1.5 s, longest block 202 ms, the window from 350 to 570 MB |
| B14 | Nothing touched for 3 s | 0.00 s of work |
| E3, B14 | Viewshed of 8 km at the edge | 0.8 to 0.9 s; the card says what is cut off |
| B15 | Join two packs of 91 by 87 and 96 by 96 km to one of 90 by 90 km | 5 min 40 s, the window had said about 7 minutes; GDAL took up to 0.8 GB |
| Z5 | Zoom, viewshed, sight line and drawing while the packs are joined | no block over 50 ms |
| B14 | Change the pack one works in | 0.26 s, longest block 90 ms |
| E4 | Add a second to fifth place, range 3 km | 0.1 to 0.2 s each, no block |
| E5 | What is seen along a line of 5.3 km, then 20 steps of the slider | 0.17 s, then 21 ms a step, no block |

## The rows of a joined pack

A pack of 91.6 by 91.6 km, joined from two, commit cf32e6e0 and the ones after it, with the long run of row Z3 beside it on the same four cores. So these figures are the worst case.

| Row | What was done | Longest block or time |
|---|---|---|
| A6, C5 | Move the pointer to 60 places; position, kind of ground, height and slope follow | no block |
| A7 | Change to each look | under 0.2 s, no block |
| B4 | Look at two height files of 87 MB in "New pack from files" | 0.84 s |
| B15 | Split 167 by 111 km into 4 packs, "Smaller", beside a video that was being saved | 4 min 5 s at most; the window had said about 3 minutes, and about 37 minutes for "Exact" |
| C2 | Switch each layer off and on | no block |
| C3 | Slope colours on, then exact cells, then zoom | 78 ms, no block, 62 ms |
| C8 | Keep a view and go back to it | no block |
| D2 | Draw along roads, curved, straight | 111 ms for roads, no block for the others |
| D9 | Ground under a drawing | no block |
| E6 | Keep a sight line | 102 ms |
| E7 | Viewshed of 3 km with trees left out | 84 ms |
| F5 | Open the studio | 844 ms, under this load; 53 ms on a quiet machine |
| Z5 | Save a video of 9 s, 1920 by 1080, 271 frames, while packs are built | 4.5 min without a graphics card, 1.25 MB; it says how long is left |

Map sheets have [a benchmark of their own](../progress/milestones/M15.tasks.json): from the choice to the map a page of A0 at 300 dots per inch takes 85.2 s and a picture of 64 megapixels 36.3 s, and the window that draws needs 316 MiB. The limits are 180 s, 60 s and 1,024 MiB.

## Building packs of every kind of file

Commit 05d5c57e, on the same four cores. *Built* runs from the button to the finished and checked pack, exact, with the original files kept.

| Row | Files | Looked at in | Built in | Size of the pack |
|---|---|---|---|---|
| B9 | A survey of 10 by 10 km: ground and surface in cells of 4 m, photo of 100 megapixels | 0.9 s | 69 s | 245 MB |
| B5, B7 | Contour lines every 2 m over the same 10 by 10 km, with a JPEG 2000 photo of 36 megapixels | 0.4 s | 65 s | 85 MB |
| B7 | Laser points of 1 by 1 km, 95 MB as LAZ, cells of 0.47 m | 5.9 s | 2 min 48 s | 121 MB |
| B5 | A photo of 100 megapixels with 16 bits | 0.3 s | | |
| B6 | The same ground with 66,000 features, 23 MB of GeoJSON: houses with floors, and roads | 3.9 s | 41 s | 66 MB |
| B8 | A CAD drawing; asks for its coordinate system, knows 7 of 11 layers by name | 0.3 s | 3.7 s | 0.5 MB |
| B10 | Laser points of 1 by 1 km, exact, originals kept | 5.9 s | 2 min 3 s, "about 2 minutes" said before | 121 MB |
| B10 | The smaller copy, made from the originals in that pack | at once | 35 s | 6 MB |

- **The window while laser points are built**, with drawing: moving, zooming and viewsheds took as long as on a quiet machine. The builder and its programs now stand back behind the map (nice 10): the longest block went from 189 to 158 ms, and the pack was ready just as soon.
- **Better heights for a part (B11)**, 6 million cells of 1 m: added in 2.4 s with blocks up to 112 ms, shown on the map in blocks up to 156 ms, taken away in 0.2 s. The seam is given: 0.00 m on average, 0.51 m at most.
- **Stop (B13)** ends a build in 0.1 s, and nothing of it is left in the library.
- **Delete (B2)**: the question names the size and, for the open pack, that it is closed first. 0.14 s for a closed pack, 0.25 s for the open one; the files go to the recycle bin.
- **What a pack says of itself (B3)**: size, cells and a way to its sources in the panel; zone, height reference, licence and size on disk in the list.
- What a build says at its end was right: heights to the centimetre, or how far they are off, and how much of the tallest buildings the pack cannot hold.

## Everything on at once

Row Z2, dense city, commit 170e3b4e: 3D, every layer, slope colours in exact cells, buildings and trees as blocks, 300 drawings and a viewshed.

| What was done | Result |
|---|---|
| Nothing touched for 5 s | 0.1 s of work in the graphics process, none in the window |
| Zoom in and out by 3 steps | longest block 144 ms |
| Pull the map in 60 small movements | blocks up to 76 ms |
| Memory | window 620 to 780 MB, graphics process 570 to 650 MB |

## Memory and long use

| Row | What was done | Window | Graphics process |
|---|---|---|---|
| A3 | Without a pack | 200 MB | 90 MB |
| B1 | With the dense city | 400 MB | 150 MB |
| Z3 | 39 rounds of mixed work, 5 min: sight line, profile, viewshed, zoom, 3D on and off, a line and undo | 716 MB, 564 MB after a pause | 198 MB |
| C9 | 3D, zoomed in | 1,050 MB | 640 MB |

- **No round took longer than the first**: 7.8 s each, from the first to the 39th.
- **No leak.** The heap of JavaScript stays at 68 to 70 MB, nodes and listeners do not grow. What grows is the store of finished viewsheds, which has a limit of its own (M2 plan, section 3), and tiles that are given back at rest.
- **86 minutes of the same work with three packs, the studio, looks and panels**: 462 rounds, 8.0 s for the median of the first twenty and 8.4 s for the last. The heap stays between 54 and 145 MB. The memory of the window went from 1.0 GB to between 1.35 and 1.8 GB. The test gave up when two other programs used the whole machine. Afterwards a fault of the test itself showed: its second clicks fell on the open card, so its sight lines and profiles were begun and not finished. What it says of zoom, 3D, studio, looks and panels counts. The two hours are to be run again with the mended test, and what the window holds at rest is to be read then.

## Starting, keys and the second kernels

Commit 4373ce3a.

- **A second start (A2)** while the application runs ends after 0.2 s and brings the open window to the front. After a crash the work is there again (projects journey).
- **Keys alone (A9)**: 23 stops of the Tab key go once round the window, and each shows where it is. The palettes are one stop each and take the arrow keys, as the pattern for toolbars says.
- **The TypeScript kernels (E8)** gave the same card, word for word, for a sight line, a profile and a viewshed at the same places. The viewshed of the small test range took 0.47 s instead of 0.14 s.
- **The heaviest input (Z6)** is spread over this page: the area of 96 by 96 km, the dense city, laser points of a square kilometre and photos of 100 megapixels.
- **The same figure (Z7)**: a line of 25.8 km and 136° read so on the map, in the list, in its details, on the profile card and in 3D. Prints, pictures and videos draw the same text; the accuracy check of the close reads them.

## One whole piece of work (Z1) and Greek (A10)

Commit 1eaf0454 with its two notes, a survey of 10 by 10 km: heights of the ground and of the surface in cells of 4 m, and a picture of 1 m.

| Step | Time |
|---|---|
| Three files dropped and looked at | 0.8 s |
| An exact pack of 244 MB, checked against its files | 51 s, no block of the window over 50 ms |
| A line, an area | drawn as fast as the clicks |
| Sight line, viewshed | under 1.2 s with the pauses of the script; the viewshed itself 83 ms |
| 3D on | complete within 9 s without a graphics card |
| A sheet of A4 at 1:25,000 as PDF, 1.9 MB | 9 s with the preview |
| Video of 1280 by 720 from all drawings, 1.1 MB | 82 s without a graphics card |
| Project saved to a file of 2.5 KB | 0.7 s |
| Opened on a second, empty installation with the same pack | 2.6 s at most; lengths, climb, area and perimeter read the same |
| From English to Greek | 0.25 s; the texts are read when they are first asked for |

Seen on the way, for the reviewer: the printed sheet explains the signs of roads, woods and fields although this pack holds none.

## Found and changed

| What | Row | State |
|---|---|---|
| Ground outside the pack printed in the dark colour of the screen, a sheet full of ink; the design says that it prints as empty ground | F3 | Mended, 3baa9e6a |
| Where magnetic north lies to the west, its arm ran into the last figure of the scale bar | F3 | Mended, 3baa9e6a |
| A view that the edge of a pack cuts off offered only to join, also where the pack beside it holds the whole view | B14 | Mended, a8b0fd8e |
| The heading of the viewshed card broke into two lines beside a scroll bar | E3 | Mended, a8b0fd8e |
| A disk that fills up while GDAL writes ends the build with "the map program failed" instead of "the disk is full" | B13 | Mended, 0445390b |
| Beyond the outer edge of the heights the shaded picture goes on as stripes, up to 100 cells (2.3 km at 23 m), which look like ridges; calculations rightly have no heights there | B15, C9 | Mended: such ground stays empty after 4 cells || Mended for packs that are built from now on |
| Zoomed out below zoom 8 the sea has the colour of land: the base map of a pack begins there. It matters with several packs, for which one zooms out further | B14, C2 | Mended: base map and heights begin at zoom 5, in packs that are built again || Mended for packs that are built from now on |
| The preview of a print over several packs showed fewer packs than the sheet, which was right | F3, B14 | Mended |
| The last letter of the source of the map was cut off in the bottom bar when there was little room | A6 | Mended |
| The switch for estimated heights said the same on the profile card, where it does something else | E2, E7 | Mended |
| A sight line named heights of several kilometres where a slope close by hides the target | E1 | Mended: it says that the ground close by hides it |
| The map moved aside by half the width of the open panel with each visit to the studio | F5, A4 | Mended; the studio journey holds it |
| A photo on the list that lies beside the chosen area ended the build with an error, after all other steps. In a large area this ended every pack that only the box of a photo touches | B5, B12, B15 | Mended: such files are left out from the start |
| A sight line that is longer than 30 km, or whose ends lie in one cell, said only that it could not be worked out | E1 | Mended: the card says which of the two it is |
| The window for new packs gave the range of heights of a small sample: 1 to 75 m for a file that reaches 234 m. The pack was right | B5 | Mended: a file is read whole, and a very large one says that it is a sample |
| The list of packs showed the code EPSG:5703 as the height reference of an American pack | B3 | Mended: NAVD88 |
| Esc and the arrow keys no longer reached a window after its focused button was replaced, such as at the end of a probe | A9, A11 | Mended for every window; the diagnostics journey holds it |
| An exact pack with a surface made its two height pictures one after the other, on one core: 71 s of 2 minutes | B7, B10 | Mended: side by side, 41 s; the pack is ready after 91 s instead of 123 s |
| A build took the same share of the processor as the map | Z5 | Changed: it stands back |

## Still to measure

With the close of M2: Greek (A10), touch alone (A9), one whole piece of work (Z1) and two hours of use (Z3), all on the last state. An installed file on real Windows (A1) and the reference machine for every row: when the owner is at it.
