# Map sheet import: technical plan

**When.** Built inside M2 since 25 December 2026, 19:42 UTC ([shared decisions](00-shared-decisions.md) 2.23), before the performance pass; the owner can still leave it for later. It carries the number 15 because the numbers M3 to M14 are cited throughout the plans, the code and the decision records.

**Why it exists.** On 23 December 2026 the owner moved part 1 of Addition A1 (maps from CorelDRAW, LibreOffice Draw and other drawings) out of M1 into a milestone of its own after M2 (ADR-0044). The design was not changed by the move.

## 1. Outcome and scope

A planner imports a map sheet or overlay as PDF, PNG, JPEG, TIFF or GeoTIFF, georeferences it if it has no coordinates, and sees it on the map as an overlay or as the basemap, offline. The scope, and what is out of scope, are those of part 1 in `M01-offline-map.md` section 1.6.

M1 delivers the groundwork: the ellipsoid parameter, the datums, the sheet grids and the coordinate text parser (M01-T28), and the PMTiles code in `domain` (M01-T30). M2 adds the single-use `~import/<token>` mount for its patch import, or this milestone's T04 does, whichever is built first.

## 2 to 11. Design

The design is the set of subsections titled "Addition A1" in `M01-offline-map.md`: 2.6 (architecture), 3.12 (data), 4.13 (algorithms), 5.6 (budgets), 6 (patterns), 7.6 (interfaces), 8.1 (screens), 9.5 (standards and records), 10.7 (tests) and 11.1 (security). Where they say M1, read this milestone. The first task compares them with the code of M1 and M2 as it is by then.

**From M2 (section 1.9 there):** a sheet, like a picture in a pack, can be stored without loss, and its original file can be kept beside it. T03 takes the rule and the code of M02-T183 for sheets that are north up, and T06 states the loss of a warped one. T09 leaves large rasters and JPEG 2000 to the builder of M2 and [M18](M18-more-source-files.md).

## 12. Work breakdown

One branch `milestone/m15`, one pull request, then the owner's review. The task numbers in brackets in older documents are M1's: T27 is T01, T29 is T02, T31 is T03, T32 is T04, T33 is T05, T34 is T06, T35 is T07, T36 is T08, T37 is T09, T38 is T10.

| # | Task | Needs |
|---|---|---|
| T01 | Spike A1-S1 (M1 plan 13.4): pdf.js 6.5 in a sandboxed hidden window under the policy of section 11.1; windowed rendering of a dense A0 page; `willReadFrequently` and canvas limits on both systems; `createImageBitmap` resize on a 140-megapixel JPEG. Decides window against worker and fixes the memory figures | M1 T12 |
| T02 | `georef/`: four models, normalisation, QR, inverse, residuals, leave-one-out; world files, QGIS `.points`, GDAL commands; `MapSheetV1` and the format pages | M1 T28 |
| T03 | `terrain/sheet`: block planner, lattice, sampler, pyramid; Node and worker parity | T02, M1 T30 |
| T04 | Main: pick, sniff, `~import` token mount; sheet store, index, assembly; `~pack` allow-list; indexer rows; `sheets:*` channels with contract and security tests | M1 T12, M1 T15, M1 T30 |
| T05 | Import window: lifecycle, sandbox, session blocking, watchdog; `PdfSheetSource`, `ImageSheetSource`, `TiffSheetSource`; preview and detail ports | T01, T04 |
| T06 | Build pipeline: blocks, warp workers, encoders, tile streaming, commit, cancel, progress | T03, T05 |
| T07 | Georeference workspace: split view, point placement by mouse, touch and keyboard, typed references in the grid printed on the sheet, map positions in the chosen coordinate system, each named, loupe, grid question, table with residuals, models, quick methods, live preview | M1 T18, T02, T05 |
| T08 | Import wizard; "Map sheets" section, display, opacity, order, basemap role, settings | M1 T14, T06, T07 |
| T09 | `pnpm tools sheet import, info, verify, synth`; minimal PDF writer; GDAL route for GeoPDF and large rasters | T02, T03 |
| T10 | Fixtures, PDF and image security corpus, end-to-end suites by mouse and by touch, `pnpm bench m1-sheets`, budgets; export guide (English), decision records, READMEs | T06, T07, T08, T09 |
| T11 | Ready-made map tiles and cut sheets (from M4 T28; owner's card, 25 December 2026): folders of XYZ and TMS tiles, MBTiles read in a utility process with SQLite's settings for untrusted files, PMTiles through `domain/pmtiles`; folders of equal images put together as one; written by the sheet store of T04 (IMPT-50, -51, -76). Hostile MBTiles and PMTiles are refused | T06, T08 |
| T12 | Map sheets in the project (from M4 T30; the same card): the entry `sheets.json` of class `map` with each sheet's id, content hash, role, opacity, order and visibility; "Embed sheets" puts the sheets into the project file; a missing sheet never blocks opening (IMPT-80 to -82); a printed sheet brings its sources and marking onto the page. **Owner's yes** to the format before it is built | T08, T11, M2 T122 |

## 13. Risks, open questions and fallbacks

The risks and questions are those of `M01-offline-map.md` section 13.4. Answered on 23 December 2026: A1-7 (this milestone); A1-1 (the owner has no sample sheets, so openly licensed ones are found and listed in `fixtures.lock.json`). Still open: A1-2 to A1-6. GDAL ships in the application since M2 (24 December 2026, ADR-0057): the first task of this milestone proposes whether GeoPDF and rasters above the in-app limits, which the design leaves to the command line with a GDAL of one's own (T09), are opened in the application instead. That changes the scope, so the owner decides. The import wizard and the georeference workspace need approved mockups before the milestone starts.

The foundation review (A14) advises dropping the second import path in `tools` and the hash parity between it and the app; that is decided when the milestone starts.

## 14. Exit checklist

1. The A1 unit, property, golden, parity and security tests of section 10.7 pass on Windows and Linux; the PNG fixture sheet has the same content hash from the app and from `pnpm tools sheet import` on both systems; the PDF result across machines is in the report.
2. The A1 end-to-end flows pass by mouse and by touch, including the zero-request test during an import; axe-core reports no violation on the import wizard and the georeference workspace.
3. On the reference machine: `sheet.import.a0-pdf-300dpi` at most 180 s, `sheet.import.png-64mpx` at most 60 s, `sheet.import.peak-private-bytes` at most 1,024 MiB, and `map.pan-zoom.base-layers` p95 at most 16.7 ms during an import.
4. The licence report lists pdfjs-dist and its three Wasm decoders under allowed licences and shows `@napi-rs/canvas` and `quickjs-eval.wasm` absent; the decision records of section 9.5, the `map-sheet` format pages and the English export guide are merged; the A1 questions of section 13.4 are answered or deferred.
5. A folder of tiles, an MBTiles and a PMTiles file open as map sheets, and hostile ones are refused; a project reopens with its sheets as they were, and says which are missing; a sheet that is printed brings its sources and marking (T11, T12). The texts of this milestone are there in English and Greek.

**Demo script** (`docs/demos/M15-demo.md`).

1. Still offline, choose "Import map sheet…" and pick an overlay exported as PDF from CorelDRAW or LibreOffice Draw (the owner's sample if available, else the fixture). Switch off a PDF layer, answer the grid question, place five control points (two by mouse on printed grid crossings with typed references in the sheet's own grid, three by touch with the loupe and taps on the map), read the residual table and the RMSE, and build while panning the map.
2. Set the sheet's opacity to 50 %, move it above another sheet, then switch "Use as basemap" and see the vector basemap give way. Choose "Edit georeference", disable the worst point, rebuild, and export the control points for QGIS.
3. Pick a `.cdr` file and read the message that points to the export guide; open the guide in English.
