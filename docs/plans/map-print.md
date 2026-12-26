# The printed map: A4 and A3, true to scale

Written 25 December 2026. Part of M2, tasks T140 to T145; `map-finish.md` section 5 points here. M6 prints its products through the same window and channels.

**The owner's decisions, 25 December 2026.** Card, 12:45 UTC: everything on the list "Completing the map tool before the tactical part" is built inside M2, printing with it. Card, 12:55 UTC, with pictures: "One sheet and several". It approves the look of the print window and of the sheet, A4 and A3 wide or tall at a fixed scale, as a PDF or to the printer, what stands on every sheet, and a hidden window with up to five channels, brought forward from M6. Card, 24 December (shared decisions 2.16): the chosen coordinate system also holds in print and is named.

## 1. What a planner does

"Print or PDF…" in the Export menu, or Ctrl+P, opens the print window with the sheet over the middle of the view. The planner chooses paper, scale and title, moves the map under the sheet, and saves a PDF or prints. "Several, to join" divides the ground into up to 5 by 5 sheets that move as one. "Fit drawings" and "Fit my view" take the largest scale that holds them; with several sheets, the fewest sheets at the scale chosen.

3D is not printed to scale: the window prints the flat map, and gives the 3D view back as it was when it closes. A place outside the pack prints as empty ground.

## 2. The sheet

`packages/domain/src/print/sheet-layout.ts` holds the sizes. The map takes 270 by 146 mm of a wide A4 and 393 by 233 mm of a wide A3.

- **Always there:** the marking of the project, if it has one; title, date, scale and sheet number; grid lines with their figures in the margin (between two kilometres, at 1:5 000, with the hundreds of metres small behind); name of the coordinate system and zone, a reference of the centre; scale bar; a line of 100 mm to check with a ruler; the sources of the map data, which their licences ask for. A map sheet of M15 brings its own sources and marking.
- **North:** grid north is up. The angle to magnetic north is worked out for the middle of the sheet at the date of printing (WMM 2025), in degrees and mils, with its yearly change, and the angle to true north. After 2029 it carries the warning of the model.
- **Can be left out:** drawings and sight lines, the explanation of the signs. "Lighter hills" is off at first.
- **Several sheets:** neighbours share 20 mm. An overview page comes first, and each sheet names its neighbours in the margin.
- Contours that a sheet's explanation names are the ones that it draws.
- **Colours of a calculation** (slopes, a viewshed, a seen line) come with a key in the lower left corner of the map, made from the words of the card that shows them. It is there only while such colours are. The owner has not seen it on the approved picture.
- The sources are those of the pack and of heights that were added to it, each once.

## 3. True to scale

A sheet is a rectangle of the chosen grid: UTM of the zone of the middle, on WGS 84 or ED50, or the Greek Grid. All sheets of one map use one zone, so that they join. At 1:25 000 a kilometre of the grid is 40 mm. Against the ground this differs by the scale factor of the grid, at most 1 in 1,000 inside a zone.

The map is drawn in Web Mercator, which stretches north and east differently (0.4 % at latitude 41). So the picture is fitted to the grid in both directions apart, and turned by the convergence. What is left is the change of scale across the sheet, about 0.3 mm on the 393 mm of an A3 at 1:50 000. At smaller scales it can grow to more than a millimetre. So where one picture would lie more than 0.3 mm off, the map is drawn in as many pieces as it takes, up to 16, each fitted alone. The overview, on which nothing is measured, takes the best fit there is. A name can be cut where two pieces meet.

Grid, figures, drawings and texts are shapes, placed by calculation and not taken from the picture. Tolerance: a kilometre line lies within 0.5 mm of its place in the PDF at every scale.

A printer can still shrink a page. The line of 100 mm shows it, and the text beside it says what to do.

## 4. Detail

The map picture has 300 dots per inch. A sheet is drawn at a closer zoom than a screen of the same scale would use, because the pack holds its closest contours only from zoom 14 on; widths, letters and spacings of the style grow by the same measure, so that they come out at their size on paper. Letters on the map are at least 6 points.

The picture is drawn in one piece, with the canvas limit of MapLibre raised, because names would be placed differently in each piece. Where the graphics card cannot hold it, the sheet has fewer dots per inch and the window says so. Sheets are drawn one after the other, and each picture is given up and its canvases emptied before the next, so memory does not grow with their number.

Without a graphics card a drawing of every dot takes seconds. So the tiles are awaited with few dots, and the rasters of calculations are added for the last drawing only.

Measured on 25 December 2026 with software graphics on 4 cores, one A4 from "Save PDF…" to the save dialog:

| Sheet | With the drawings | Without |
|---|---|---|
| 1:25 000 | 4.3 s | 1.7 s |
| 1:25 000 with slopes and a viewshed | 16 to 19 s | 6.3 s |
| 1:100 000 | 7 s | |

An overview and 25 sheets of A3 with a drawing: 286 s before the last improvement of the drawing, and a file of 53 MB. All processes together held 1.3 GB before, 1.9 GB at most while drawing and 2.2 GB while the PDF is written. Not measured: a graphics card, the reference machine.

## 5. From the window to the PDF

1. The map at a fixed size comes from the studio (T103), the drawings and seen lines as shapes over it (T104), sharp at any size.
2. The renderer composes each sheet as one SVG. It sets the look by SVG attributes: the content policy of the hidden window allows no `style`. Its map pictures are JPEG, which the PDF takes over unchanged; with drawings, the names of the map are a clear PNG of their own between the lines and areas and the points and words of the drawings, so that no line runs through a name. The policy lets no address hold a picture, so the small PNGs of patterns and marks go beside the page, each once.
3. Main lays the sheets out in a hidden window and calls `printToPDF`, or the printer of the system (ADR-0083).
4. Main shows the save dialog and writes the file. The renderer never sees a path.

SECURITY: titles and labels are the planner's or come from a project of another person. The document is built from typed nodes that escape all text, and the hidden window runs no script and reads nothing but its own document.

Open: the notice of the sources gets smaller letters the longer it is. Over about 1,600 letters, which takes several added sources of heights, they are hard to read, and from 2,200 on they reach the facts above.

## 6. Tests

At most twelve, and one journey: the sizes, the division, the lines and figures of the grid (four tests, `sheet-layout.test.ts`); the settings in `formats.test.ts`; the fit of the picture to the grid in all three systems; the escaping of texts; the options of the hidden window; the job from its first page to the file (three tests, `print.test.ts`). One journey: several sheets are saved as a PDF, whose page size and distance between two grid lines are measured in the file. The marking is on every sheet and on the overview: read in the pages that are handed to the printed document. Another project, pack or better heights end a job (`print-session.test.ts`).

## 7. Tasks

| Task | What | After |
|---|---|---|
| T140 | Sizes, scales, division into sheets, grid lines and figures; the settings `print.json`; `outputMarking`, the one function that says which marking a print, an exchanged file, a picture or a video carries | T31 |
| T141 | The fit of the map picture to the grid, with the look for paper and the drawing in pieces | T103, T140 |
| T142 | The sheet as SVG: margin, foot, overview, neighbours, drawings | T104, T141 |
| T143 | First the spike S-M6-1 of the M6 plan (Greek in the header of every page); then the hidden window, the channels, the PDF, and the printer if it works offline on both systems | T140 |
| T144 | The print window, by mouse, touch and keyboard, with the entry in the Export menu and the settings in the project | T125, T142, T143 |
| T145 | The journey; memory and time measured on 25 sheets; user guide and demo step; a print of the owner checked with a ruler | T144 |

The tests and the journey are allowed (owner's card, 25 December 2026, 13:12 UTC). The channels are approved by the card, up to five. pdf.js, which M6 planned as a development dependency, is not needed here: the journey unpacks the pages of the file with Node's `zlib` and reads the paths of the grid lines.

## 8. What M6 changes

M6 keeps its products, their documents and the order package, and prints them through T143. Its own window, channels and paper rules (M6 plan 4.10 and T17) shrink to what a document of many pages adds. Its question 3, a map under the printed overlay, is answered: the sheet of this page is that map.
