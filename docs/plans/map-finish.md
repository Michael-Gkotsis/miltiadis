# Completing the map part in M2: what moved forward, and from where

Written 25 December 2026. Binding on M2 to M6, M12 and M15 to M17. Where it and an earlier plan differ, this page wins. Saving and the division into two parts are in [map-projects.md](map-projects.md).

**The owner's words, 25 December 2026.** "Anything that fits, that plans, and we left it for later ... to close it as a complete mapping tool ... We can integrate it here, and then adjust the plans of the rest to build on top of that" (12:33 UTC). Card, 12:45 UTC: **everything inside M2**. The close of M2 waits for all of section 1.

## 1. What moved

| Task | Piece | From | What stays there |
|---|---|---|---|
| M02-T62 | "Seen from…" on a drawn line | M5 scope 15; parts of T12 and T13 | The exposure of a route, in seconds |
| M02-T63 | Several observers together | M5 scope 9; parts of T12 and T13 | Observers and conditions stored with a scenario, the least-exposure variant, the time gate of the kernel, the GPU path |
| M02-T64 | What is seen while moving along a line | New | |
| M02-T128 | Drawings in and out as GeoJSON, KML and GPX | M4 scope 8; T17 and most of T18 | The tactical fields and types on the same readers and writers |
| M02-T129 | Named views | New; the list is in the project file | M12: bookmarks of a replay |
| M02-T140 to T145 | Printed map and PDF, true to scale | M6 T17 in part, and question 3 of its section 13.3 | The products and their page layouts |
| M02-T150 | Night map style and day theme | Night map: M2, promised without a task. Day theme: M3 | Colours of tactical symbols and screens |
| M02-T155 | Greek for the map part | M3 T20 in part, and the clipped-text walker of its review additions | Greek of the tactical part, and the doctrinal terms |
| M15-T11 | Ready-made map tiles | M4 T28 | Nothing |
| M15-T12 | Map sheets remembered in the project | M4 T30 | Nothing |

**What did not move.** Radio check: M6 (the owner, the same day, 11:18 UTC). SVG, CorelDRAW and LibreOffice Draw files read directly, and T29 of M4: M4. Routes with times, mobility, weather and light: as planned. The studio, with pictures and videos of the map, is the owner's own card and M2 too, in tasks of its own.

**Each piece needs the owner's yes** to a picture before what changes the look is built, to each new channel between the window and main, and to a new dependency: reading the finished PDF in the tests needs pdf.js, for development only, as M6 planned it.

## 2. Seen from, several observers, along a line

- **T62.** The design is M5 plan 4.9, "Exposure of a drawn line", and its row in M5 section 8. The parts of a line are seen, uncertain or not seen, with their lengths, by exact sight lines through `tk_los_batch`. The three differ by pattern as well as colour. Nothing is written into the drawing.
- **T63.** The planner chooses kept views, or places observers. The map shows by how many each place is seen: 0, 1, 2, 3 or more, with the uncertain ground hatched. The kernel is `tk_exposure_accumulate` of M5 (its section 4.8), brought forward as it is described there: Rust, its TypeScript twin and a vector together. If the ABI number has to rise for it, the numbers planned for M5, M7, M8 and M10 move up by one, and M8 section 3.8 says so in the same change.
- **T64.** An observer is moved along a drawn line by a slider, by touch or by keys, and the view follows. "The whole line" adds the views from places along it with the kernel of T63 and shows from how much of the line each place is seen. The card states the distance between those places and that the ground between them was not looked at. The number of places has a limit, set by measurement.
- All three show the same in 2D and 3D, work on a pack alone, and are kept in the project like the other terrain tools, as entries of `terrain.json` once T122 is there: what was asked is kept, and the answers are worked out again on opening ([M2-structure.md](../progress/M2-structure.md), decision 12).

## 3. Drawings in and out (T128)

The design is M4 plan 3.10, 4.8 and 7.5: `domain/exchange/` with its own XML tokenizer that refuses a `DOCTYPE`, exact coordinates, the limits, and the worker. What differs because it comes before tactical graphics:

- What is read becomes **drawings**, in one undo step, after a preview that lists what is brought in, changed or left out. A foreign point, line or area becomes the drawing of that kind; its name becomes the label.
- What is written holds each drawing's own fields under one namespaced key, so that a drawing comes back as it was. Another program sees the geometry and the name. Rings, sectors and arrows are also offered as plain shapes.
- The key of the map part is `md`, version 1, in GeoJSON and as `md.<field>` in KML; its XML namespace is `urn:x-miltiadis:drawing:1`. `tp` and `urn:x-tp:exchange:1` of M4 plan 3.10 are left for tactical graphics, and M4 does not change the first.
- Every file carries the marking of the project (section 7). A coordinate system other than WGS 84 is refused with the reason.
- Kept sight lines and views are not written; their raster has no place in these formats.
- KMZ is read through the guarded zip reader.

## 4. Named views (T129)

`map.json` holds the list ([map-projects.md](map-projects.md) section 2): a name and the pose of the camera with the relief factor (`CameraPose`, [M2-structure.md](../progress/M2-structure.md), decision 7). Save the present view, go to one, rename, delete, put in order, with undo. A video of the studio may point at one; a view that is gone is shown as missing there. `B` stays the bookmark of a replay (shared decisions 2.16); a key for saved views, if any, goes into `docs/design/keys.md` first.

## 5. The printed map (T140 to T145)

The owner chose one sheet and several on 25 December 2026 (12:55 UTC). The full design is the page `map-print.md`, which comes with the printing branch and then wins over this section.

- **Paper:** A4 and A3, upright or across. The planner sets the scale and moves the frame on the map; both are shown before anything is printed.
- **On the page:** the map in light colours for paper, the drawings and what is shown of the terrain answers, the grid with its numbers and its name, a scale bar and the scale in figures, north (grid, true and magnetic, from the pack), a legend of what is shown, the sources, the date and the marking on every page (section 7).
- **True to scale.** The screen map is in Web Mercator, whose scale changes with latitude. The scale holds at the middle of the page; the page states the largest error at its edge, and a page where that would mislead is refused with the reason. The limit is proposed to the owner with the picture. A check measures the scale bar and two known places in the finished PDF.
- A map sheet of M15 that is printed brings its own sources and marking onto the page.
- The settings are kept in `print.json` of the project.
- **3D is not printed to scale.** A picture of a 3D view is the studio's.
- **How.** The picture under the drawings comes from the studio's function for a map of fixed size (M02-T103), in pieces if the graphics limit asks for it; drawings, labels and grid come from its SVG writer (M02-T104). T143 builds the print service of M6 plan 4.10: `PNode` and `toHtmlString`, the token root, the hidden window with the controls of M6 section 11, and the PDF. The spike S-M6-1 of the M6 plan (Greek in the header of every page) is T143's first step. M6 adds its products to that service and builds none of its own. A printer is offered through the window of the system if it proves to work offline on both systems.
- The hidden window is an exception to STD-SEC-01, as in M6, with its decision record here.

## 6. Colours and Greek (T150, T155)

- T150 fills the themes `day` and `night-map` of the tokens (shared decisions 2.10). Every pair of colours meets the contrast rule in each theme. The terrain colours stay apart from each other in each, also for colour-blind readers.
- T155 comes after the last English text of M2. Every namespace has Greek; a missing key fails the check; the walker finds clipped text in both languages at the smallest window. Terms go into `docs/glossary/el-terms.csv` as provisional until the owner confirms them.

- M15, M16 and M17 bring the Greek of their own texts with the English ones, since the check then covers them.

## 7. The marking

M2 builds the one function that says which marking an output carries, in the map part, for printed pages, exchanged files, pictures and videos. The marking is a field of the project (`manifest.json`), set in the project window of T125. When it is empty the output says nothing in its place, until M3 adds the application setting with its default text (`banner.default`). M3 adds that setting and the line for placeholder values through the same function (its `resolveBanner`), and builds no second one. The export and import log stays M6's and then takes in the outputs of the map part.

## 8. Order

T62 and T128, T129 and T150 need nothing from each other. T63 comes before T64. T140 and T143 can start at once; T141 waits for the studio's T103 and T142 for its T104. T155 is last. The order of the branches and the task numbers of all M2 work are in `docs/progress/M2-branches.md`.

## 9. Tests

- `hot:los`: a line's seen and hidden parts equal single sight lines along it (moved from M5's exit); counts of observers do not depend on their order, and one more never lowers a count; both kernel sets agree.
- `hot:formats`: each kind of drawing out and in again in the three formats is the same drawing; foreign files; the hostile set of M4 (X-5 to X-10). The budget `m4.import.parse-ms` comes with the work and keeps its name, which M14 looks for.
- `exit`: scale, text and marking read back from the PDF, in English and Greek; no request to the network during a print.
- **Open, for the owner:** `test-strategy.md` section 7 gives these tests to M3 to M6. They move with the work and the total stays. Proposed: 12 tests and 1 journey from M4, 8 tests from M5, 8 from M6, 4 from M3. That table is changed only after the owner's yes.
