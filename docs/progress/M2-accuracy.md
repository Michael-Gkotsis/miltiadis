# How exact the figures of M2 are

The owner, 25 December 2026, 14:21 UTC: "wrong data leads to wrong results. So except from all the functionality working perfectly together, we need to make sure that all our data are accurate and they are used properly and calculated properly." This page is task M02-T65.

Each figure was worked out a second time by programs that share no code with the application, from the original height files and not from the pack ([how](../../packages/tools/src/accuracy/README.md)). First round: 25 December 2026, on two packs of 30 m heights, one of high mountains (38 by 36 km) and one of hills and plains (92 by 87 km). The 3D map, saved projects, pictures, videos, paper and a drone survey followed the same day. **Open: the parts that are still to come into M2.**

The drawings were checked by a script of their own, against GeographicLib, PROJ and GEOS (shapely 2.1.2), on random shapes from 20 m to some 50 km between 35° and 42° north. It reads the drawing code of the renderer, which `packages/tools` may not, so it is kept with the project's files (`m2-build/accuracy-drawings/`) and not here.

## Results

"Typical" is the root mean square, "95 %" the size that 95 of 100 errors stay under.

| Figure | Checked at | Typical | 95 % | Worst |
|---|---|---|---|---|
| Coordinates: UTM, ED50, Greek Grid | 600 places | under 0.01 mm | under 0.01 mm | under 0.01 mm |
| Length of a line, up to 30 km | 600 lines | under 0.01 mm | under 0.01 mm | under 0.01 mm |
| Bearing, true and grid (in steps of one mil, 0.056°) | 600 lines | 0.016° | 0.026° | 0.028° |
| Area, up to 10 km wide | 200 areas | 0.00001 % | 0.00001 % | 0.00001 % |
| Drawings: length of lines, corridors and arrows, straight and smooth | 3,600 lines | under 0.01 mm | under 0.01 mm | under 0.01 mm |
| Drawings: closed areas, straight and smooth | 1,200 areas | 0.00001 % | 0.00001 % | 0.00002 % |
| Drawings: circles, ellipses, rectangles, sectors: radii, sides and areas | 2,400 figures | under 0.00001 % | 0.00001 % | 0.00003 % |
| Drawings: area of a corridor, up to 8 bends | 3,000 corridors | 0.004 % | 0.01 % | 0.02 % |
| Drawings: area of a corridor of half to 8 widths, bent sharply, where one is shown | 30,000 corridors | under 0.01 % | 0.08 % | 0.11 % |
| Drawings: area of a wide arrow | 3,000 arrows | 0.002 % | 0.005 % | 0.02 % |
| Drawings: legs after moving, turning or resizing | 7,200 legs | under 0.00001 % | 0.00001 % | 0.00002 % |
| Height at a place, mountains | 990 places | 0.5 m | 1.1 m | 3.4 m |
| Height at a place, hills | 990 places | 0.3 m | 0.7 m | 1.7 m |
| Heights along a profile, mountains | 25,025 | 0.5 m | 1.1 m | 8.0 m |
| Heights along a profile, hills | 26,523 | 0.3 m | 0.7 m | 3.0 m |
| Metres climbed along a line | 114 lines | 2 % | 3 to 4 % | 8 % |
| Slope | 5,259 cells | 96 % in the band that is shown | | 99.8 % in it or the next |
| "Seen" and "hidden" for certain, sight lines | 2,856 lines | all right | | |
| "Seen" and "hidden", cells of a viewshed | 4,533 cells | 99.7 % right | | wrong ones by 0.1 to 0.6 m in the middle, 2.1 m at most |
| Place under the pointer on the 3D map, tilted up to 55°, heights ×1 and ×3 | 528 places | half of them within 0.5 m | 90 of 100 within 4 m | 8 m |
| The same, tilted 70° and seen from far off | 142 places | half of them within 6 m, less than a pixel (15 m) | 90 of 100 within 16 m | one place 16 km off, behind a crest |
| Drawings on the 3D map: 9 kinds drawn there and on the flat map, tilted 45° | every length, area, bearing and climb in the list | all the same | | |
| Course of a sight line in the air, 4 to 10 km | 7 lines | under 0.05 m | | 0.06 m |
| Where it meets the ground that is drawn | the same 7 lines | 5 at the same step along the line | | 2 blocked close to A, where the line passes 1.8 and 3.4 m over the drawn ground |

The 3D rows were worked out by following the line of sight of each pixel over the height tiles of the high mountains in a program of its own. They hold for the ground that is drawn as well, since the application reads the place from the drawn ground. A place on the far slope of a crest that is seen at a grazing angle may be read on the other side of it: look from higher up to choose such a place.

The drawings were put down at the same places on the flat and on the raised map of the hills, and each set was then switched to the other map: the list said the same figures all four times.

The line in the air was read out of the running application and held against a straight line that sinks with the curve of the earth, and against the height tiles. The tools count with the heights of the pack's grid of metres, the ground is drawn from its picture tiles; on steep ground the two differ by some metres, which is why a line that only just touches may seem to pass over the ground a little.

The same figures were then read off the screen for 25 places, 5 lines and 3 areas. Status bar, measured line, sight line and profile agreed with the references and with each other: positions within a metre, heights within 1.1 m, and lengths, bearings, angles and areas in every digit that is shown.

Saving a project, opening it again, and sending drawings out and in keep what they hold: a place moves by less than 1 mm, a length by at most 1.5 mm, an area by at most a millimetre along its edge, and a file of another program loses nothing more (200 shapes, `exchange.test.ts` of the drawings). Heights are not saved to be shown: they are worked out again from the pack at that place, and kept heights above the ground are whole millimetres.

A saved picture of the map was checked on 25 December 2026, and again after its grid no longer came from the window, with [`check_picture.py`](../../packages/tools/src/accuracy/check_picture.py): two views of the pack of hills at 1920 by 1080, one with north up and one turned by 33°, with PROJ and the places of the drawings from their GeoJSON file.

| In a saved picture, 2D | Checked at | Worst |
|---|---|---|
| Points of drawings, SVG | 14 points | 0.001 of a CSS pixel |
| Grid lines, SVG | 51 lines | 0.03 of a CSS pixel (3.2 m where a pixel is 122 m) |
| Values at the grid lines | 44 values | none wrong |
| Grid lines, PNG | 1,109 places | 1.1 dots; typical 0.4 |
| Scale bar, across the middle | 2 views | 0.14 % |
| North arrow | 2 views | under 0.01° |
| Frames of a video against the picture of the same moment, 1280 by 720, MP4 and WebM | the last frame of each | not moved by a single dot; the colours differ by what the video format loses (35 dB) |

A printed map was checked on 25 December 2026 with [`check_print.py`](../../packages/tools/src/accuracy/check_print.py): six wide sheets of A3 and A4, each with a line of 14 corners over the whole sheet, read from the finished PDF.

| On paper | Scale | Typical | Worst |
|---|---|---|---|
| Places, WGS 84, middle of a zone | 1:25 000 | 0.02 mm (0.5 m) | 0.04 mm (1.0 m) |
| Places, WGS 84, near the edge of a zone | 1:25 000 | 0.03 mm (0.8 m) | 0.07 mm (1.7 m) |
| Places, Greek Grid | 1:25 000 | 0.02 mm (0.6 m) | 0.04 mm (1.0 m) |
| Places, ED50 | 1:50 000 | 0.03 mm (1.7 m) | 0.07 mm (3.7 m) |
| Places, WGS 84 and Greek Grid | 1:100 000 | 0.06 mm (6.3 m) | 0.13 mm (12.5 m) |
| Scale bar, grid lines, line of 100 mm, length of the drawn line | all | 0.01 % short | 0.02 % |

A sharp pencil line is 0.2 mm wide, so nothing of this can be seen or measured by hand. It is the line of the drawing against the grid of the sheet; the ground under it is a picture, fitted to within 0.3 mm. What a printer adds is its own: the line of 100 mm shows it.

A map sheet was checked on 25 December 2026: the PDF of the exercise sheet (A4, 1:25 000, 300 dots per inch), placed in the application by four crossings of its grid that were pressed with the mouse. Its grid lines were looked up in the finished tiles, 548 places, with PROJ. The scripts are kept with the project's files (`map-sheets/accuracy/`).

| A placed map sheet | Typical | Worst |
|---|---|---|
| Grid lines of the sheet on the ground, one pixel is 1.9 m | 0.5 m | 0.9 m |

The application said "Fits within 1 m". With two points more, one of them mistyped by 1 km, the sheet lay just as well. Of the difference, 0.7 m to the west is the press itself, a third of a pixel beside the crossing; the rest is under 0.3 m. A scan or a folded sheet lies as well as its paper and its points allow, which is what the window says of it.

Pictures of the 3D map were held against the map in the window on 25 December 2026, 1920 by 1080 against 896 by 724: a line of five corners, flat, raised, and turned with heights ×2. Half of its dots lie within 0.4 of a dot of the picture. What lies on the raised ground is blurred there, which does not move it.

Open: paper from a real printer, and other places on the earth.

A drone survey was checked on 25 December 2026, through an exact pack (heights of 0.10 m made into cells of 0.125 m; bare ground, and the surface with trees and buildings) against the survey's own two files, at four sets of random places:

| In the pack of a drone survey | Checked at | Typical | 95 % | Worst |
|---|---|---|---|---|
| Height at a place | 919 places | under 0.01 m | 0.01 m | 0.12 m |
| Heights along a profile | 106,693 | 0.02 m | 0.02 m | 1.2 m, on a steep edge |
| Metres climbed along a line | 10 lines | 2 % | | 4 % |
| Slope | 3,129 cells | 75 to 84 % in the band that is shown | | 99.8 % in it or the next |
| Heights shown along a sight line, with trees and buildings | 36,225 | 0.07 m | 0.09 m | 7 m, beside a wall or a tree |
| "Seen" and "hidden" for certain, sight lines | 690 lines | all right | | |
| "Seen" and "hidden", cells of a viewshed | 6,454 cells | 99.6 % right | | wrong ones by 0.1 m at most |

A wall stands in one cell of the pack and may stand in the next one of the survey, 0.1 m further: there a single height is off by the height of the wall, and nothing else is. How true the survey itself is, is another matter: see its own note.

Packs that were joined, and one of a large area that was cut, were checked on 26 December 2026 against their source files, read by GDAL at the middle of 4,000 random cells each:

| Heights in the pack | Typical | 95 % | Worst |
|---|---|---|---|
| One pack, 30 m source | 0.4 m | 1.0 m | 2.5 m |
| Joined, one zone and one grid | 0.3 m | 0.6 m | 2.8 m |
| Joined over two zones | 0.5 m | 1.2 m | 4.5 m |
| One pack of a large area, 90 m source | 1.4 m | 3.1 m | 9.7 m |

They lie on other ground, so only the size of the errors compares. Joining in one grid adds none: the cells are copied. Joining over two zones turns the heights once more and adds about as much as any pack has from being built. The source of 90 m is coarse, and so is what is read between its cells.

The file types that came in with M18 were checked on 25 and 26 December 2026. "States" is the error that the pack gives for its heights; single places may be further off, as the column "Worst" says (empty: not recorded). These are the measurements of the pack builder's own thread; the second round checks them independently. The clouds are public laser points of the USGS (2020), one square kilometre each, and the drone survey from above.

| Heights made from | Held against | Typical | 95 % | Worst | The pack states |
|---|---|---|---|---|---|
| Laser points whose ground the maker marked, a town | the publisher's own heights, 0.5 m cells | 0.07 m | 0.10 m | 3.3 m | 0.10 m |
| The same points without the marks: estimated ground | the same | 0.39 m | 0.31 m | 7.8 m | 0.5 m |
| Estimated ground, steep forest | the ground of the marked points | 0.19 m | 0.22 m | 11.3 m | 0.5 m |
| Points of the drone survey: estimated ground | the ground of OpenDroneMap, an estimate itself | 0.17 m | | | 0.5 m |
| Points of the drone survey: surface | the surface of OpenDroneMap | 0.27 m | | | 0.5 m |
| Contour lines every 10 m, 100 km² of mountains | the heights that they were drawn from | 1.4 m | 3.4 m | | 3.2 m |
| 1,024 sheets of heights as one pack | the sheets | 0.04 m | | | |

The same points saved as `.las`, `.ply`, `.e57`, `.pcd`, `.xyz` and `.txt` give the same ground and surface to the last digit, at 13,340 places. Estimated ground can be metres off in single places: a ramp onto a roof, a bridge, a rock that stands free. The pack says that it is an estimate. Between contour lines nothing is known: a hilltop above the last line is flat.

## What was wrong, and is mended

1. **Heights on the card of a sight line held the curve of the earth.** In the middle of the line they read too high: 0.4 m on a line of 5 km, 1.7 m on 10 km, 15 m on 30 km. The graph, its table, the saved file and the slope along the line had the same fault. Whether a place is seen was always right, and so was the elevation profile.
2. **The angle from A to B left out that the earth is round.** It was 0.04° too high at 10 km and 0.12° at 30 km, which shows in the last digit from about 13 km on.
3. **The length on the cards of sight line and profile was that of the map grid between the middles of two cells.** On these packs it was up to 0.04 % off (4 m on 10 km), up to 0.1 % near the edge of a zone, and could miss each end by most of a cell (11 m). Now it is the length on the ground between the two places, as the distance tool gives it.
4. A viewshed with several places could fall back to coarser cells one step too early, at exactly 2,048 cells.
5. In a saved SVG picture some values stood at the wrong grid line. Found by eye on the first try-out and mended before anyone had it.
6. The cards said "Error up to 2.4 m" of the height data. That figure is a typical error, not a limit; they now say so.
7. Corridors and wide arrows were laid off with one rounded length of a degree, so they were up to 0.34 % too wide or too narrow. Found and mended before they came into M2.
8. **The area of a corridor that bends sharply and is not much longer than wide was wrong without a word.** Of random ones about 1 in 35 was more than 0.5 % off, the worst 20 %; most were shorter than three widths, single ones up to 6. An earlier note called this "some per cent", which was too mild. Its edge is now held against the ground that the corridor covers. Where they differ, the readout says "No area: it bends too sharply for its width". About 1 in 240 is refused although its area would have been right.
9. The edge of a wide arrow that starts its head in a bend left out a sliver behind the head, up to 1 % of its area. Mended.

## Where the figures are not exact, and why

- **The height data itself** is the largest error by far. Copernicus states that 90 % of its heights are within 4 m, which is 2.4 m as a typical error; the cards say "Typical error 2.4 m; single places can be further off". It is measured from above, so trees and roofs are in it, and it rounds off sharp summits: 400 peaks of OpenStreetMap read about 3 m lower than their published height in low hills, and in the high mountains between 27 m lower and 27 m higher, part of which is the published figures' own error. Better heights, such as a drone survey or laser data, are the only cure.
- **From the file to the pack** heights move by 0.3 to 0.5 m, because they are turned from degrees onto the grid of metres. Most of the "typical" errors above are this. Exact packs (T180 to T188) take it down to about 0.03 m.
- **A wide arrow whose head starts in a bend** has a small wedge between its body and its head. The application counts it as covered, as it is drawn, and so does the reference. A corridor is laid off with the length that a degree has at its middle: one that runs 30 km north to south is 0.2 % too wide at one end and as much too narrow at the other, and its area stays right. A corridor that lies over itself shows no area and says that its edges cross. Where a corridor shows no area, the figures of its ground are those of the outline that is drawn.
- **Metres climbed** depend on how finely a line is read; small steps of the ground that lie within a cell do not count. Hence "about" on the cards.
- **The length at the tip of a sight line that runs in a video** is the same share of the whole length as the tip is of the way on the map. Against lengths on a sphere it was at most 0.6 m off in the middle of a line of 10 km and 5.8 m on 30 km (0.02 %), and the whole length at the end is the one of the card.
- **What can be seen** is right for the heights in the pack, not for what stands on the ground: see the [measurements in towns and woods](M2-use-test.md).

## Second round, 26 December 2026

After neighbouring packs, estimated buildings and woods, and the new file types were in (cf32e6e0). First, two new packs of 91 by 87 and 96 by 96 km, made of 30 m heights in cells of 8 m, a river plain with hills and a coast with an island. Coordinates, lengths, bearings and areas came out as in the first round.

| Figure | Hills and plain: typical, 95 %, worst | Coast and island: typical, 95 %, worst |
|---|---|---|
| Height at a place, 990 places | 0.29, 0.64, 1.96 m | 0.22, 0.50, 1.94 m |
| Heights along a profile, 55,000 each | 0.27, 0.61, 2.57 m | 0.23, 0.51, 4.07 m |
| Metres climbed along a line | 3, 4 and 14 % | 4, 9 and 15 % (little to climb there) |
| Slope in the band that is shown | 85.0 %; 99.9 % in it or the next | 93.6 %; 100 % |
| "Seen" and "hidden" for certain, 1,500 sight lines | all right | all right |
| "Seen", cells of viewsheds | all of 427 right | 99.9 % of 3,084 |
| "Hidden", cells of viewsheds | 99.6 % of 2,994 | 97.7 % of 1,594; the wrong ones miss by 0.05 m in the middle, 1.6 m at most |

- **Estimated trees and buildings hide more, as they should.** Asked with them, nothing said to be seen was wrong. No file outside the pack knows their heights, so the table is for the ground alone (`--bare`).
- **Slopes agree less often because the cells are half as large, not because they are worse.** The heights lie 30 m apart; how a program fills the space between them now decides more of the bands. Held against ground measured by laser in two open landscapes of 16 by 16 km, slopes out of satellite heights are off by 2.1 to 2.2° in cells of 8 m and by 1.9 to 2.0° in cells of 16 m, and 85 to 86 % against 87 to 88 % of the places get the right band. No slope out of 30 m heights is surer than that, in any program.

Then both packs were joined in the application, over 91 by 91 km, and the joined pack was asked at other random places:

| Joined pack | Typical, 95 %, worst |
|---|---|
| Height at a place, 919 places | 0.25, 0.58, 1.27 m |
| Heights along a profile, 46,500 | 0.26, 0.59, 2.09 m |
| Slope in the band that is shown | 82.6 %; 99.8 % in it or the next |
| "Seen" and "hidden" for certain, 1,500 sight lines | all right |
| "Seen" and "hidden", cells of viewsheds | 99.6 % of 538 and 98.8 % of 2,624; the wrong ones miss by 0.10 m in the middle, 0.55 m at most |

It is as good as the packs it was joined from. On it, in the application itself:

- **The screen.** At 40 places the bar at the foot was off by less than a metre in position, 0.4 m in height (0.75 m at worst) and always in the right band of slope. Lengths, bearings, angles, lowest and highest ground, climb and areas on the cards of six lines and three areas agreed with the references to the last digit shown; metres climbed were up to 6 % high.
- **Pictures.** In a saved SVG the points of the drawings are 0.007 pixels off at most, the grid lines 0.1 m, and none of 18 grid values is wrong; the clear PNG has its lines in the same places to half a dot.
- **Printed maps.** At 1:25,000 in WGS 84, ED50 and Greek Grid the points of a line are 0.4 m off as a rule and 0.9 m at most, which is 0.04 mm of paper. Scale bar and ruler line are true to 0.02 %.
- **Projects.** Drawings that were saved to a file and opened again are the same in every digit.

`check_picture.py` looked for the points of lines, which a picture no longer shows; it reads the lines themselves now.

**Laser points.** The square kilometre of a town (USGS, 2020) was made into a pack in the application itself, once with the ground that the maker had marked and once without. Both were asked at new random places and held against the maker's own height file, which the application never saw.

| Figure | Marked ground: typical, 95 %, worst | Estimated ground: typical, 95 %, worst |
|---|---|---|
| Height at a place, 381 places | 0.09, 0.09, 1.56 m | 0.49, 0.52, 5.39 m |
| Heights along a profile, 42,864 | 0.07, 0.10, 2.38 m | 0.48, 0.36, 6.30 m |
| Slope in the band that is shown | 68.4 %; 90.6 % in it or the next | 52.8 %; 81.2 % |
| "Seen" for certain, sight lines | 99.1 % of 331 | 99.2 % of 262 |
| "Hidden" for certain, sight lines | 98.8 % of 80 | 62.6 % of 99 |
| "Seen", cells of viewsheds | 99.7 % of 2,643 | 98.3 % of 2,523 |
| "Hidden", cells of viewsheds | 96.4 % of 695 | 77.9 % of 815 |

- **Marked ground is as good as the pack says** (0.10 m). The town is flat, so many lines pass the ground by centimetres; the wrong answers miss by 0.05 m in the middle and 1 m at most.
- **Estimated ground hides too much.** What is left of a roof or a hedge in it stands in the way, so a third of the lines "hidden" were open. "Seen" stays sure. The window says that such ground is an estimate.
- **Slopes in cells of half a metre are those of kerbs and flower beds.** Two ways to fill a cell from the same points differ there; it is no error in the slope.

**A pack with the far view.** The hills and plain from above were built again, drawn from zoom 5, and asked at other random places. The far view is a picture and changes no figure: heights at places 0.27, 0.56 and 1.75 m (typical, 95 %, worst of 990), along profiles 0.27, 0.60 and 2.32 m, slopes 83.0 % in the band and 99.7 % in it or the next, and all of 1,398 sight lines "seen" or "hidden" for certain were right. Of the cells of viewsheds, 94.4 % of 234 "seen" and 99.5 % of 2,628 "hidden" were right; the wrong ones miss by 0.28 m in the middle and 1 m at most.
