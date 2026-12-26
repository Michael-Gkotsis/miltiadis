# M15 reconcile: map sheets, the old design against the application of today

Started 25 December 2026 on `milestone/m2` at b4b49eb. The design (Addition A1 in `docs/plans/M01-offline-map.md`) is from 10 December, before GDAL shipped in the application, before projects were saved and before the icon strip. This page says what M15 builds instead. The owner approved the pictures, the formats, the requests and the PDF reader on 25 December 2026 (cards, 21:34 and 21:35 UTC) and the tests on the card of the `milestone/m2` session. ADR-0097 to ADR-0099 hold the decisions; "As it was built" below says where the building left this page.

## The main change: the pack builder does the heavy work

GDAL has shipped since M2 (ADR-0057, ADR-0070), and a process of its own already warps pictures, cuts them into tiles and writes a PMTiles archive for packs (ADR-0071, ADR-0088). A second warper, sampler, pyramid, encoder and TIFF reader beside it would be the same work twice, with a second set of tests.

| Old design | Now | Reason |
|---|---|---|
| T03: `terrain/sheet` with block planner, lattice, sampler and pyramid | Not built. `gdalwarp` places the sheet from places that our fit has worked out, `gdal raster tile` and our PMTiles writer store it | The same programs as the pictures of a pack |
| T05: `ImageSheetSource`, `TiffSheetSource`, the library `geotiff` in the window | Not built. GDAL reads PNG, JPEG, TIFF, BigTIFF, BMP and WebP | No limit of 64 megapixels, and one dependency less |
| T05, T06: a PDF is rendered in blocks while it is warped | The hidden window draws the page once as pictures of 2,048 pixels; the builder takes them as one picture | The page is drawn in seconds, and the window can close before the warp starts |
| T09: `tools sheet import`, equal hashes from the application and the tools | Not built, as the foundation review (A14) advises | One way in |
| T11: MBTiles read by our own SQLite process | GDAL's MBTiles reader in the builder process. Tiles of a folder or of a PMTiles archive are copied into an MBTiles file first, unchanged | Already shipped and already isolated |
| Warp workers beside the map, budgets for them | The builder process, which M2 has measured beside the map | Nothing new competes with the map |
| 110 tests | 22 tests, 1 journey (below) | Most of the code is not written |

What stays ours: the fit, its residuals and the point that does not fit (`domain/georef`), because the window shows them while a point is moved. GDAL is given the places that our fit has worked out; tests hold the fit against known places, and the marks of finished sheets against the ground.

## Other differences

| Old design | Now |
|---|---|
| "Map sheets" in the layers panel, a wizard of six steps | A group in the Layers panel of the icon strip (`left-panel.md`), and two steps: the sheet, and placing it. The third is the map itself |
| Models named affine, projective, polynomial | "Paper: flat, photographed at an angle, folded or bent". Bent paper takes order 2. The spline of M4's T29 is not offered: it fits every point, so no error could be named |
| Every point is typed | After two points on a printed grid the application suggests the crossing under the pointer |
| Residual and leave-one-out in two columns | One figure, "Off by": the distance of a point from where the fit puts it, and one sentence that names a point that does not fit; the fit is then that of the others |
| Neatline as a polygon | "Cut away the margin" with four corners, so that neighbouring sheets join |
| Sheet and pack in settings `map.sheets.display` | Order, strength and visibility are in the project, in the entry `sheets.json` (`map-projects.md` section 2), changed by commands and so under undo. Settings hold nothing |
| Scenario overlays of M4 | The entry of T12 in the project |
| In the pack folder `sheets/<id>/` | Unchanged: found, opened, numbered and removed as patches are (`main/packs/patches.ts`) |
| 3D did not exist | The sheet is one more raster source of the one map (ADR-0073), so it lies over the ground |
| Print and pictures | A sheet that is shown brings its source and marking through `outputMarking` (T140) |

## Tried on 25 December 2026

Electron 45.8.2, pdfjs-dist 6.5.438 outside the repository, a hidden window with sandbox, context isolation, a session of its own and the content policy of section 11.1. In no run did the window ask for anything outside its own files. Container of 4 cores without a graphics card; the reference machine is not measured.

| File | Page in pixels | Time | Highest memory of the window |
|---|---|---|---|
| Drawing exported by LibreOffice Draw, A4, 300 dpi | 3,508 × 2,481 | 0.6 s | under 0.1 GB |
| The same at 600 dpi | 7,016 × 4,961 | 0.4 s | 0.13 GB |
| Scan as PDF, one JPEG of 30 megapixels | 4,984 × 5,992 | 1.3 s | 0.6 GB |
| US Topo sheet of 2024, 62 MB, vector with some 25 layers and an aerial photo | 7,201 × 8,700 | 7.5 s | 2.2 GB |
| US Topo sheet of 2024, 23 MB, photo switched off | 7,201 × 8,700 | 6.7 s | 2.7 GB |

- **pdf.js runs under the strict policy.** Risk A1-R1 is closed on Linux; Windows is open.
- **Memory breaks the limit of the plan** (1 GiB, stopped at 1.5 GiB) for sheets with a large aerial photo, also when the photo's layer is off. A limit of 64 MB for each decoded picture (`canvasMaxAreaInBytes`) brought 2.7 GB to 1.7 GB, with the photo less sharp. T05 decides the limit by the free memory of the machine and says so before it reduces anything.
- **A page is drawn on white, never on transparent.** On a transparent page the US Topo sheet came out black, because its colours multiply with what lies below. "White is see-through" is applied afterwards.
- **Place.** The US Topo sheet was placed by its four printed corners in degrees alone. The four corners fit within 0.2 m, and four crossings of its printed kilometre grid, which had no part in the fit, came out about one pixel (2 m) or less from where they are printed, judged by eye on an enlargement.
- **GDAL gives the reference values of the plan** for ED50 / UTM 34 and the Greek Grid, which the tests of `domain` hold too, within 2 mm.
- GDAL 3.13.4 took all four kinds of fit (order 1, order 2, thin plate spline, homography) from the same points; that was the development set, not the one that ships.
- LibreOffice writes no layers into its PDF, so the list of layers is only shown when a file has some.
- **Not tried:** a PDF made by CorelDRAW, because no openly licensed one was found; a dense vector page of A0; a scan of 140 megapixels; Windows.

## The PDF reader, checked for compromise

`pdfjs-dist` 6.5.438, Mozilla, Apache-2.0, published 1 November 2026 (54 days), the newest version. Published from GitHub Actions by trusted publishing with SLSA provenance; its SHA-512 is the one of the registry; no install scripts; no dependency but the optional `@napi-rs/canvas`, which is refused. Known faults: CVE-2024-4367 (fixed in 4.2.67) and [CVE-2026-16633](https://github.com/mozilla/pdf.js/security/advisories/GHSA-hq66-cqwq-w95j) (5.6.83 and later, fixed in 6.2.108); npm's advisory service names none for 6.5.438. Both let a hostile PDF run script, so the reader runs without scripting and in a window that has no access to files, network or the project. It brings OpenJPEG for pictures in JPEG 2000, which GDAL's set leaves out for open findings; here it is WebAssembly inside that window. The full procedure of the `dependency-check` skill is run by the task that adds it, after the owner's yes.

## What needs the owner's yes

1. The look: file, placing, and the group in the Layers panel.
2. `pdfjs-dist` 6.5.438 as a new dependency of the application.
3. Two new formats, the record of a sheet and the entry `sheets.json` of a project, and at most seven requests between window and core: choose a file, look at it, preview a page, build, cancel, change a record, remove.
4. 22 tests and one journey, on the one card that the session of `milestone/m2` sends.

| Tests | What a planner would notice if it broke |
|---|---|
| Fit, 6 | Known answers of each model; too few points or points on one line; there and back; the point that does not fit is named; the suggested crossing; the place from the saved record |
| Files, 3 | World file and QGIS points; the record and its rules; a `.cdr`, `.odg` or renamed file is recognised |
| Building, 4 | A sheet lands on its place; margin and white; a file with coordinates; tile sets, also hostile ones |
| Keeping, 3 | Hostile records; a stopped build leaves nothing; order and removal |
| Hidden window, 3 | Its locks; hostile PDFs; wrong messages |
| Project, map and window, 3 | A project comes back with its sheets, and says which are missing; order, strength, hiding the map below; points with undo |
| Journey | A PDF of LibreOffice Draw is placed by four points, shown in 2D and 3D, saved and opened again, without a request to any network |

## Order of work after the yes

T02 (fit and formats), T04 (choose, recognise, keep), T05 (hidden window), T06 (build with GDAL), T07 (placing), T08 (panel and map), T11 (ready-made tiles), T12 (project), T10 (hostile files, journey, export guide with the guide's session). T03 and T09 fall away if the owner agrees; their rows stay in the tasks file with that note.

## As it was built

- **The window shows tiles**, not the page: main cuts the drawn sheet into tiles of 512 pixels, so a scan of 30 megapixels can be moved and enlarged at once.
- **Seven requests**: choose, look, prepare, build, cancel, change, remove. `packs:open` also answers with the sheets of the pack. Nothing else was added but the file kind `points` of the export request, for "Save the points for QGIS".
- **The map takes sheets** through `setSheets`, over all of the pack and below grid, calculations and drawings. A sheet that hides the map lies on itself in white, so the edge is that of the sheet, and the names of the pack inside its outline are taken out.
- **While it is placed** the sheet is painted over the borrowed map on a second canvas of the map adapter (`preview`); `live` belongs to the tools, which clear it when the map moves.
- **"Embed sheets"** (T12) is not built: a project names its sheets and says which are missing. **The place in a GeoPDF** is not read.
- **Beside what the pictures show** the window has "Open QGIS points…", "Keep all of it" for the margin, and words for faults.

## Faults found while trying it, and mended

1. Lending the map to a window moved the view: `hold-ground.ts` took the new place for a panel that was pulled wider. The print window had the same fault without anyone seeing it. The map now stands where it was, to the metre.
2. The sheet vanished from the map while it was placed, as soon as the map moved.
3. "Cut away the margin…" in the menu opened without corners.
4. The bar at the foot named a sheet only after the next start.
5. A new name went to the wrong entry of a project whose sheets have other numbers on this pack.
6. The packaging refused the worker of the PDF reader, whose name the list of modules held without its folder.
7. The view moved east by half the width of the panel at each start, about 1 km at 1:19 400, because the panel that comes back was taken for one that is pulled wider. An older fault of M2.
8. The list of what an application archive may hold did not know the files of the PDF reader. It names their exact kinds now; the two fallbacks without WebAssembly are not shipped.

## Found by the independent review, and mended

1. With a point that does not fit, the window told how well the others fit, and the sheet was built by a compromise between all of them. What is shown, built and kept is now the fit of the others.
2. The figure for the fit said nothing of ED50 (about 10 m) and the Greek Grid (about 1 m), whose place on WGS 84 is known only so well. Window and list name it beside the fit.
3. A page of the PDF window that was taken over could have given GDAL a text that names other files. Main takes only the start of a PNG of the right size, in pieces up to the limit, and GDAL reads it only as a PNG.
4. Scans with 16 bits a colour were refused.
5. Placing a sheet anew failed when its folder lay on another disk than the place for new ones, and at the most sheets a pack can have; and after any failure the old one was off the map until the pack was opened again.
6. Printed degrees on both sides of the equator were taken for a sheet that lies face down.

The journey `own-packs` found that the working folders of a sheet lay in the library of packs; they are in `sheet-work` of the application's folder now.

The points and their undo have a module of their own (`placed-points.ts`). In a video the sheets fade as one layer, "Map sheets".

## Found by the review of the guide, and mended (26 December 2026)

1. Points saved for QGIS were pixels of a drawing whose sharpness the file did not name. Opened on the same page drawn twice as sharp they fitted each other within 0 m, and the sheet lay kilometres off. The file names the size of the sheet now, in two columns that QGIS passes over, and the window scales the points. For a file without that size it says that the fit was not checked against it. Taking opened points back brings the grid of the old ones back too.
2. The same file did not name its grid. It does now, as an EPSG number in the first line, in a form that QGIS reads, and the window takes the grid from there or asks for it.
3. With two points the window promised a check after one more. It takes two more, because the third changes the model.
4. After "Move the points…" of a page, "Back" led to a step without a picture of the page and without a way on. The points are kept there: they move along onto a sharper drawing of the page, and another page starts without them.
5. A file with a grid of the other side of the equator, or of a sheet whose shape differs by more than the rounding of its pixels, is not taken without a word. What could not be checked stays on the screen for as long as the points do.

Not told apart: another page or file of exactly the same shape. The guide asks for the same page. A sheet that is built keeps no note of what was in doubt about its points: the planner was told before it was built, and points saved from it name the grid and size that it was built with.

## Sets of files, and what the independent review of them changed (26 December 2026)

- **Rows from the south.** Programs that write TMS folders mostly do not say so; `gdal raster tile` does not. Read the wrong way, such a set lies on the other side of the equator without a word. `sheets:prepare` therefore names the open pack, and a set that lies on its parallels only when it is read from the south is read so. On a pack across the equator both may fit; then the rows are read from the north, and the guide says to export XYZ there.
- **Limits.** 250,000 tiles, 8 MiB for a tile, 8 GiB for a set, 1,000 pieces, 400 million pixels for the pieces together. Directories and tiles of a PMTiles archive are unpacked up to 8 MiB, and the number of entries that a directory claims is held against its size.
- **Pieces** that are missing, are there twice, leave a hole, or have other colours are refused with a message of their own.
- **Several packs (M16).** A sheet lies beside the pack that was open when it was imported. After "Work here" in a neighbour it stays on the map while its pack is drawn there, and only its points and margin wait for its own pack. A joined pack covers those that it was made from, which are then not drawn, and it has no sheets of its own: the list says "missing beside this pack" until the file is imported again. Tried in the application on 26 December 2026. Open: taking the sheets along when packs are joined.
- **Zooms.** Tiles deeper than zoom 22 are passed over, as GDAL does not read them. Where a zoom in the middle is missing, those above it are left out. The ground that only a lower zoom covers is not shown; the guide says so.
