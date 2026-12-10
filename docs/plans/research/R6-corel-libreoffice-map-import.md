# R6 Map import from CorelDRAW, LibreOffice Draw and other drawings

Written 10 December 2026 for the technical plans in `tech-plans/`. It answers one new requirement confirmed by the owner: "We also want to support maps and tiles coming out in the format of Corel and Libre, plus what we have now." Confirmed reading: map sheets and overlays drawn or assembled in **CorelDRAW** and **LibreOffice Draw** must be importable, from their native files (`.cdr`, `.odg`) and from their usual exports (PDF, SVG, PNG, TIFF, JPEG, possibly GeoPDF, possibly large sheets cut into image tiles), with a way to georeference maps that carry no coordinates, for use as a basemap or as an overlay in a terrain pack or a scenario.

Cite items as `IMPT-nn`. Evidence labels: **[R]** read today from the source listed in section 13; **[A]** arithmetic shown; **[C]** computed today (PROJ 9.8.1 through pyproj 3.8.0, and NumPy 2.5, scripts kept outside the repository); **[E]** estimate, to be replaced by a measurement; **[P]** prior knowledge, not re-read today. Section 12 lists what is not verified. Where this file and `00-shared-decisions.md` differ, the shared decisions win (section 3.10 there records the binding part of this file).

---

## 0. Plain answer

The tool will import **PDF, PNG, JPEG and TIFF (including GeoTIFF)** directly, on any offline machine, with nothing else installed. A person georeferences a sheet that has no coordinates by placing control points (typed MGRS, UTM, Greek Grid or latitude and longitude, or clicked on the open map), by typing the four corners, or by giving the scale and one point. The result is a "map sheet": tiles stored beside the terrain pack, shown as a basemap or as an overlay with opacity and order. **CorelDRAW `.cdr` and LibreOffice `.odg` files** are converted to PDF by **LibreOffice, installed by the user** (no converter ships with the tool); without it, the user exports PDF or TIFF from CorelDRAW or LibreOffice by a short guide. SVG overlays, conversion to editable graphics, tile sets (MBTiles, XYZ, PMTiles) and scenario overlays follow at M4.

---

## 1. Constraints this research works under

- **IMPT-01 Stack.** Electron 45, React 19, MapLibre 6 with PMTiles, offline, Windows and Linux, 4 to 6 cores and 8 GB (shared decisions 3.5). **No native Node modules** (3.1): native converters run as external programs the user installed, or as WebAssembly.
- **IMPT-02 Licence allow-list** STD-DEP-04: MIT, ISC, BSD-2-Clause, BSD-3-Clause, Apache-2.0, 0BSD, CC0-1.0; anything else needs the owner. M12 declined an MPL-2.0 library on this rule.
- **IMPT-03 Files are untrusted** (STD-SEC-09), including "Imported SVG is not rendered", which binds section 5.
- **IMPT-04 Building blocks.** M1: PMTiles pack folder, our tiler and PMTiles writer, the `~pack` range service, `det-math` and transverse Mercator, `terrain_layer`. M2: the GeoTIFF patch pattern (main picks the file and mounts it at `app://bundle/~import/<token>/`, a sandboxed worker parses it with `geotiff` 3.0.5, main writes atomically; patches sit in `<pack>/patches/` outside the pack content hash). M3: guarded zip, bundle limits (600 entries, 64 MB per entry, 256 MB unpacked). M4: the XML tokenizer that rejects `<!DOCTYPE`, the exchange worker, `graphic/import`.

---

## 2. Format support table

| Format | How it is read | Where | Fidelity | Licence of what we ship | Verdict |
|---|---|---|---|---|---|
| PDF (export from CorelDRAW, LibreOffice, GIS) | pdf.js 6.5.438: one chosen page, optional-content layers selectable, rendered in windows of about 2,048 pixels | Sandboxed import window (M1) | Very good for vector art and embedded images; text exact when fonts are embedded or text was converted to curves; overprint and spot colours approximated [P] | Apache-2.0; Wasm decoders BSD-2-Clause, MIT, BSD-3-Clause [R] | **Supported, M1** (IMPT-30) |
| GeoPDF (ISO 32000 geospatial, OGC best practice) | Builder: GDAL PDF driver reads the georeferencing [R]. App: pages render as plain PDF; a georeferencing dictionary is detected and the user is told | `tools` (M1); in-app reading of the dictionary at M4 | As PDF | GDAL not shipped | **Builder at M1, in-app at M4** (IMPT-33) |
| PNG, JPEG | Chromium's decoders through `createImageBitmap`, at most 64 Mpx decoded; larger files decoded at a reduced size or converted to tiled TIFF | Import window (M1) | Exact (lossless) or as stored | Platform | **Supported, M1** |
| TIFF, GeoTIFF, cloud-optimised GeoTIFF | `geotiff` 3.0.5 (already admitted at M2), striped or tiled, 8-bit RGB, RGBA, grey or palette; none, LZW, Deflate, PackBits, JPEG | Worker in the import window (M1) | Exact | MIT [P] | **Supported, M1** |
| World files `.pgw .jgw .tfw .tifw .wld` | Six-line text, our parser | `domain` (M1) | Exact affine | Ours | **Supported, M1** |
| QGIS `.points`, GDAL GCP list | CSV text, our parser and writer | `domain` (M1) | Exact | Ours | **Supported, M1** (exchange) |
| `.aux.xml` (GDAL PAM) | M4 XML tokenizer, `GeoTransform` and `GCPList` only | Exchange worker (M4) | Exact | Ours | **M4** |
| SVG (export from CorelDRAW, LibreOffice, Inkscape) | Our subset reader on the M4 tokenizer to a display list; drawn by our code with `Path2D` on an `OffscreenCanvas`; simple shapes may become editable graphics | Exchange worker (M4) | Good for paths, fills, strokes, transforms, CSS classes, embedded PNG or JPEG; text in the bundled font only; no filters, masks, patterns [E] | Ours | **M4** (IMPT-34) |
| CorelDRAW `.cdr` | LibreOffice headless (libcdr inside it) converts to PDF; Inkscape command line as the second converter | External program run by main, user-installed (M4) | Fair: shapes, fills, outlines, bitmaps, multiple pages; effects, some text and the newest versions degrade or fail [P] | Nothing shipped | **M4, with LibreOffice present**; else the export guide (IMPT-22) |
| LibreOffice Draw `.odg` | LibreOffice headless to PDF | As `.cdr` (M4) | Native, best possible | Nothing shipped | **M4, with LibreOffice present**; else the guide |
| Folder of image tiles (cut sheet) | Grid of equal tiles by name pattern or world files, assembled as one virtual image, then georeferenced once | Import window (M4) | Exact | Ours | **M4** |
| XYZ or TMS tile folder, MBTiles, PMTiles | Copied tile by tile into a sheet archive, no warp; MBTiles read with `node:sqlite` hardened | Utility process for MBTiles, import window for folders (M4) | Exact | Ours | **M4** (IMPT-50) |
| libcdr compiled to WebAssembly | Not built | | | MPL-2.0 plus dependencies outside the allow-list | **Rejected for now**; owner decision if wanted later (IMPT-23) |
| Direct `.odg` XML reader | Not built | | Custom shapes need LibreOffice's geometry engine | | **Rejected** (IMPT-12) |

---

## 3. Native formats

### IMPT-10 CorelDRAW `.cdr`

- **Structure.** Up to CorelDRAW X3 a `.cdr` file is a RIFF container whose form type names the version [P]. From X4 the file is a ZIP whose drawing data sits in `content/riffData.cdr` (a RIFF or RIFX stream marked `CDRE` for version 14) [R: PRONOM fmt/429]. Later versions keep the ZIP container with further internal parts [P]. The format is proprietary and undocumented by Corel. Two public samples confirm this (section 14, [C]): a CorelDRAW 9 file is `RIFF` with form type `CDR9` and a `vrsn` chunk of 900; a CorelDRAW X4 file is a ZIP of stored entries with `content/riffData.cdr` first (`RIFF`, form `CDRE`, `vrsn` 1400), then `metadata/metadata.xml` (XMP giving the product name, `AppVersion`, page count, layer names and fonts), two BMP thumbnails, `metadata/textinfo.xml` and `links.xml`, and no `mimetype` entry.
- **libcdr.** The Document Liberation Project's import library, built on librevenge, licensed MPL-2.0; Fedora ships 0.1.9 [R]. Its README claims it "can import files of all CorelDRAW versions" [R], but the project is marked low activity (19 commits by two contributors in the year to October 2026) [R], and real files from recent versions fail to load in some reports, for example an Inkscape issue where a `.cdr` opens with "Failed to load the requested file" [R]. Measured today: LibreOffice 24.2.7.2 converted the CorelDRAW 9 sample and refused the X4 sample ("source file could not be loaded"), the same file Inkscape stopped using in 2020 "due to upstream regression" [C, section 14]. libcdr is what LibreOffice Draw and Inkscape use to open `.cdr` [R for LibreOffice; P for Inkscape].
- **Fidelity limits** [P; to be measured on the owner's files]: curves, shapes, solid fills, outlines and embedded bitmaps come through well; gradients and transparency are approximated; lens, contour, blend, extrude and shadow effects are dropped or flattened poorly; fonts that are not installed are substituted, which moves labels and can break Greek; pages and page size are kept; CorelDRAW layers become plain groups.
- **Conversion paths.** LibreOffice: `soffice --headless --convert-to pdf --outdir <dir> <file>` (syntax `--convert-to OutputFileExtension[:OutputFilterName[:OutputFilterParams]]`); graphic exports take JSON filter options such as `PixelWidth` and `PixelHeight` [R]. Inkscape 1.4.4 [R] converts with `inkscape <file> --export-type=pdf --export-filename=<out>` [P]; it is GPL and uses libcdr too [P], so it is only the second converter for machines without LibreOffice. CorelDRAW's own "Publish to PDF" is the most faithful converter (section 11).

### IMPT-11 LibreOffice Draw `.odg`

An OpenDocument Graphics file is a ZIP whose first entry `mimetype` (stored, uncompressed) reads `application/vnd.oasis.opendocument.graphics`, followed, in no fixed order, by `content.xml`, `styles.xml`, `meta.xml`, `settings.xml`, `META-INF/manifest.xml`, `Thumbnails/thumbnail.png`, often empty `Configurations2/` folders, and a `Pictures/` folder only when the drawing embeds images [C: three sample files, section 14]. Layers are declared in `styles.xml` as `draw:layer-set` (five built-in names such as `layout` and `controls`, then the user's layers) and each shape names its layer in `draw:layer` [C]. Shapes are `draw:path`, `draw:polygon`, `draw:polyline`, `draw:line`, `draw:rect`, `draw:ellipse`, `draw:frame` with `draw:image`, and `draw:custom-shape` with `draw:enhanced-geometry` [P]. Text is `text:p` inside shapes, styled from automatic styles.

### IMPT-12 Direct ODG parsing is rejected

A reader for straight paths, polygons and embedded pictures would be about 1,500 lines over the M4 tokenizer [E], but drawing tools produce many custom shapes (arrows, callouts, block shapes) whose outline exists only as formulas in `draw:enhanced-geometry`, and text layout follows LibreOffice's own engine. The reader would draw part of a sheet and silently miss the rest, which is worse than a clear "convert with LibreOffice or export PDF". LibreOffice converts its own format at full fidelity, so the conversion route is preferred.

---

## 4. Where conversion should happen

### IMPT-20 The four options

| | (a) External pack builder `tools` | (b) Bundled converter in the app | (c) libcdr in WebAssembly | (d) User exports PDF, SVG or TIFF |
|---|---|---|---|---|
| Works offline | Yes | Yes | Yes | Yes |
| Reaches the end user | No: the builder is a data-preparation tool run in a pinned container (M1 section 4.9); planners do not run it | Yes | Yes | Yes |
| Installer size | 0 | LibreOffice is about 350 MB installed [E]; not reducible to a Draw-only part in a supported way [P] | libcdr, librevenge, lcms2, ICU data, zlib: about 3 to 6 MB of Wasm plus ICU data [E] | 0 |
| Licence | GDAL and LibreOffice not shipped | MPL-2.0 (LibreOffice), outside the allow-list; owner decision and a large notice burden | MPL-2.0 (libcdr, librevenge), Unicode, BSL, Zlib: several licences outside the allow-list | None |
| Security of parsing untrusted files | External processes on a data-preparation machine | A large C++ parser in our installer, patched on LibreOffice's schedule, not ours | Wasm sandbox contains memory bugs well; output still needs our own SVG or display-list path | Our own parsers only see PDF, TIFF, PNG or JPEG |
| Effort | S | M to L, plus a patch duty every LibreOffice release | L: Emscripten tool chain (a second Wasm tool chain beside Rust), librevenge drawing interface to our display list, ICU [E] | S: a guide in English and Greek, and good error messages |
| Fidelity | LibreOffice's | LibreOffice's | libcdr's (same as LibreOffice for `.cdr`; nothing for `.odg`) | The authoring tool's own, the best possible |

### IMPT-21 Recommendation

1. **Primary path: in-app import of PDF and raster images (option d plus our own readers).** The authoring tool's own PDF or TIFF export is the most faithful rendering of its file, works on every machine, adds no licence, and keeps untrusted parsing to formats we already contain. This is the M1 minimum.
2. **Convenience path: "Convert with LibreOffice" when LibreOffice is installed on the machine (option a's idea, moved into the app).** Main runs the user's `soffice` as an external program under the rules of IMPT-72, gets a PDF, and the PDF follows path 1. Inkscape is accepted as the second converter for `.cdr`. Nothing is shipped. This arrives at M4 with the other part-2 items.
3. **Builder path for data-preparation staff (option a).** `pnpm tools sheet import` produces the same sheet format with the same `domain` code, using GDAL for GeoPDF and very large rasters, and LibreOffice when present. It is useful for preparing many sheets once.
4. **Fallback when nothing converts:** the export guide (section 11), shown by the error message itself.

### IMPT-22 What the user needs installed

Nothing for PDF, PNG, JPEG, TIFF and GeoTIFF. For `.cdr` and `.odg`: LibreOffice at or above the minimum version the app checks (IMPT-72), or CorelDRAW or LibreOffice to export PDF themselves. For the builder path: the pinned builder container, as M1 already requires.

### IMPT-23 libcdr as WebAssembly: not now

Feasible (portable C++ and C; ICU cut down) [E], but it adds an Emscripten tool chain and JavaScript glue that the project's Wasm rules avoid (shared decisions 3.1), several licences outside the allow-list, and no fidelity gain over LibreOffice. An unmodified MPL-2.0 module shipped as a separate file meets MPL's file-level copyleft if its source is offered [P], so it is legally workable, but STD-DEP-04 needs the owner's decision and M12 declined MPL before. It is an option only if path 2 is unavailable on the owner's machines.

---

## 5. PDF and SVG as the interchange

### IMPT-30 pdf.js is the in-app PDF engine

- **Version and licence.** pdfjs-dist 6.5.438, 1 November 2026, Apache-2.0; 37.6 MB unpacked in 570 files, mostly legacy builds, maps and the viewer [R]. Shipped: `pdf.min.mjs` 474 KB, `pdf.worker.min.mjs` 1.27 MB, the renderer worker `pdf.renderer.mjs` (6.x: "Offload canvas drawing operations to a worker"), `openjpeg.wasm` 221 KB (BSD-2-Clause), `jbig2.wasm` 104 KB (PDFium, BSD-style), `qcms_bg.wasm` 97 KB (MIT), standard fonts, character maps and ICC profiles about 2.0 MB [R]: about 4.5 MB [A]. `quickjs-eval.wasm` (form scripts) is not shipped.
- **Optional native dependency** `@napi-rs/canvas` [R]: refused by the pnpm configuration and shown absent by the licence report.
- **CVE-2024-4367:** a crafted font ran attacker JavaScript when `isEvalSupported` was true (fixed in 4.2.67) [R]. The app sets `isEvalSupported: false`, `enableScripting: false`, `enableXfa: false`, `useSystemFonts: false`, draws no annotations or forms, and runs pdf.js only in the import window (IMPT-71), whose policy forbids `eval` anyway.
- **Not PDFium through Chromium:** Electron's PDF viewer has no API to rasterise a page into our canvas [P]. **Not GDAL in the app:** native, large, and its PDF driver needs PDFium (BSD), Poppler (GPL) or PoDoFo (LGPL) [R]. GDAL stays in the builder, where it also reads GeoPDF georeferencing, the `NEATLINE` and PDF layers, at `GDAL_PDF_DPI` (default 150) [R].
- **Layers.** For a PDF with optional content groups, the dialog lets the person choose layers before rendering, through pdf.js's optional content configuration [P]. Samples (section 14, [C]): US Topo GeoPDFs carry 20 to 23 layers in a nested tree, and the 2013 edition's default `/OFF` list names a layer that does not exist; a GDAL sample has layer names ending in a NUL byte and two layers with the same name; **LibreOffice 24.2 Draw's PDF export (default settings) writes no optional content, so an `.odg`'s layers are lost in its PDF**.

### IMPT-31 Memory and canvas limits for large sheets

- An A0 sheet at 300 dpi is 9,933 x 14,043 pixels, 139.5 million pixels, **532 MiB** as RGBA [C]: too much for one canvas on 8 GB, and Chromium caps a canvas at 32,767 pixels a side and about 268 million pixels [P]. A whole-page canvas is never used.
- **Render on demand.** pdf.js renders any rectangle of a page through a shifted viewport transform, reusing the parsed operator list. The warp (section 6) works in blocks of 8 x 8 output tiles: for each block it renders only the source rectangle it needs (plus 2 pixels for bilinear sampling; about 2,048 x 2,048, 16 MiB [A]), warps, encodes and discards. No full-page raster and no temporary file exist.
- **Raster inputs.** PNG and JPEG are decoded whole by Chromium, at most 64 million pixels (256 MiB) [E]; larger files are decoded at a reduced size through `createImageBitmap`'s resize options (the dialog states the ground resolution) or converted to tiled TIFF, which `geotiff` reads by window.

### IMPT-32 Reproducible output

Warping, tiling, the PNG encoder and the PMTiles writer are our deterministic code; the rasteriser is not, since Chromium's canvas may be GPU-backed. Canvases use `willReadFrequently: true`, which keeps them in software [P]. The claim: same file, settings and app version give the same tiles on one machine; equality across machines is reported, not required (M1's rule for GDAL). PNG and TIFF inputs are expected to match across machines.

### IMPT-33 GeoPDF

GeoPDFs come from GIS programs, not from CorelDRAW or LibreOffice [P]. At M1 the builder reads them through GDAL; the app renders them as plain PDFs and, when a quick byte scan finds a geospatial measure dictionary (`/Measure` with `/GEO`, or the older `/LGIDict`) [P], tells the user that the file carries coordinates and offers the builder route. At M4 a small reader of those dictionaries (page `/VP` entries with `/GPTS`, `/LPTS` and the coordinate system) turns them into control points automatically. Samples (section 14, [C]) show both forms in one product line and several georeferenced areas per page: a 2013 US Topo has three `/LGIDict` dictionaries and a 2024 US Topo three `/VP` viewports (the map frame in UTM, a location diagram and an adjoining-sheet diagram in Mercator), so the reader picks the map viewport (by name, else the largest), never the first; `GPTS` are latitude, longitude pairs; `LPTS` can lie outside 0..1 (−0.0166, 1.0166).

### IMPT-34 SVG: our own subset, never the browser's SVG engine

- STD-SEC-09 says imported SVG is not rendered. The browser's SVG engine in image context runs no script and loads nothing [P], but it is a large surface, and no browser decodes SVG in a worker [R, secondary], so a huge SVG would block the interface.
- **Design (M4).** The M4 tokenizer reads a static subset into a display list: `svg`, `g`, `path`, basic shapes, `text` and `tspan` (in the bundled font), `image` with `data:image/png` or `data:image/jpeg` only, local `use`, `clipPath`, gradients, `transform`, presentation attributes, inline `style`, and `<style>` blocks limited to class and element selectors (CorelDRAW's SVG export styles by classes such as `.fil0` [P]). `script`, `foreignObject`, `filter`, `mask`, `pattern`, external `href`, CSS `url()` and `@import` are dropped and counted. Our code draws the list with `Path2D` on an `OffscreenCanvas` in a worker; the SVG engine never sees the file, so STD-SEC-09 stands.
- **resvg** is now Apache-2.0 or MIT, static subset, no scripting, builds to Wasm [R]: the fallback if our subset is too weak, as a crate in `crates/` with our raw-interface rules [E].

### IMPT-35 Vector or raster

- **Rasterise** when the drawing is a map sheet (dense linework, hatching, text, symbols), when it will be a basemap, and for every scan. Pixels draw at constant cost in MapLibre and match what the author saw.
- **Keep as vectors** when the overlay is a few dozen to a few thousand simple lines, areas and points that the planner will edit, measure or reuse in the plan (phase lines, boundaries, objectives drawn in CorelDRAW). After georeferencing, path coordinates become WGS 84 E8 integers and go through M4's `graphic/import` as annotations, where the planner can map them to control-measure types. Curves are flattened to within 0.25 source pixels [E]; text becomes the graphic's label.
- The M4 import preview offers both: "Import as image layer" (always available) and "Convert to editable graphics" (enabled when the display list has at most 5,000 shapes and 500,000 vertices, M4's limits, and no embedded images).

---

## 6. Georeferencing a map that has no coordinates

### IMPT-40 The interaction

1. **Control points.** The person picks a point on the sheet (click, or long press with a magnifier on touch), then gives its position: typed MGRS, UTM, Greek Grid (TM87) or ED50 UTM easting and northing, latitude and longitude in degrees or degrees-minutes-seconds, or a click on the open map. Grid crossings printed on the sheet are the best points; road junctions and summits are next.
2. **Corners.** For a sheet with printed corner coordinates: four positions typed, one per corner, which gives four control points.
3. **Scale and one point.** For a clean export whose scale and output resolution are known: ground pixel = 0.0254 m / dpi x scale denominator (4.2333 m at 1:50,000 and 300 dpi) [C], north up, one known point. This is a similarity transform with no rotation, and the dialog says so.
4. **From the file.** A world file, a GeoTIFF's tags, a QGIS `.points` file or (M4) a GeoPDF dictionary pre-fill the points or the transform.

### IMPT-41 Transform models

| Model | Parameters | Minimum points | Use | Our status |
|---|---|---|---|---|
| Similarity (Helmert) | 4: scale, rotation, two shifts | 2 | Clean vector exports and good scans of a sheet in a known grid | M1 |
| Affine (polynomial 1) | 6 | 3 | Scans with slightly different scale on the two axes (paper shrink, scanner drive), skew | M1, default for scans |
| Projective | 8 | 4 | Photographs of a sheet taken at an angle | M1 |
| Polynomial order 2 | 12 | 6 | Curved or folded scans; old sheets in a grid we do not implement (HATT) | M1 |
| Thin plate spline | 2n + 6 | 10 recommended | Damaged or badly distorted sheets; passes exactly through every point, so residuals are zero and cannot show errors | M4 |

These match QGIS's Georeferencer (Helmert 2 points; polynomial 1, 2, 3 with 3, 6, 10; projective 4; spline usually 10 or more; all but the spline fitted by least squares) [R] and `gdalwarp -order 1..3` and `-tps` [R]. Polynomial 3 is not offered: it over-fits a sheet's edges, where few points lie (QGIS warns of distortion away from points) [R]. The dialog recommends similarity for exports and affine for scans.

### IMPT-42 Fitting, residuals and determinism

- **Plane.** Each fit is done between source pixels (column right, row down, at the source's reference resolution) and the **sheet grid**: the plane the map was drawn in, chosen in the dialog (WGS 84 UTM, ED50 UTM, Greek Grid TM87, geographic) or, when unknown, the pack frame's forced UTM zone. In the right plane an export is exactly affine, so the model stays small.
- **Least squares** by Householder QR on the design matrix (at most 12 columns), with coordinates centred and scaled first (pixel mean and span; grid mean and 1 km), because raw UTM northings near 4.2 x 10^6 m ruin the conditioning of a projective fit. Points are sorted by their stable id before the fit, so the order of entry cannot change a bit of the result. Only `+ - * /` and `Math.sqrt` are used, so results are equal on every runtime (SIM-DET-07).
- **Inverse.** Warping needs grid-to-pixel. Similarity, affine and projective are inverted in closed form. Polynomial 2 and the spline are fitted a second time in the reverse direction from the same points, as GDAL does [P]; the round-trip error at the control points is reported and must stay under 0.5 pixel.
- **Residuals** per point in metres on the ground and in source pixels, the root-mean-square error (RMSE) over enabled points, and the worst point highlighted. Leave-one-out residuals are shown beside them for affine and above, because a point that pulls the fit towards itself hides its own error.
- **Thresholds** [E, owner to confirm]: for a clean export, RMSE above 1 source pixel is a warning; for a scan, RMSE above 2 source pixels or above 1 mm at sheet scale (50 m at 1:50,000) is a warning; any point above three times the RMSE is flagged as a likely typing error.

### IMPT-43 Worked test values [C]

Source pixels (column, row); grid in metres. Exact model: E = 730,000 + 4 col + 0.08 row; N = 4,220,000 + 0.08 col − 4 row (4.0008 m per pixel, rotated 1.146 degrees).

| Case | Points | Expected |
|---|---|---|
| Affine, exact | (0, 0) → (730,000, 4,220,000); (5,000, 0) → (750,000, 4,220,400); (0, 7,000) → (730,560, 4,192,000) | Coefficients exactly (730,000, 4, 0.08) and (4,220,000, 0.08, −4); residuals 0 within 10^-6 m |
| Affine, one error | The three above plus (5,000, 7,000) → (750,563, 4,192,398), that is the true (750,560, 4,192,400) moved by +3 m east and −2 m north | E = 729,999.25 + 4.0003 col + 0.0802142857 row; N = 4,220,000.5 + 0.0798 col − 4.0001428571 row. Residuals (fitted − observed) in metres: (−0.75, +0.50), (+0.75, −0.50), (+0.75, −0.50), (−0.75, +0.50); each point 0.901 m; RMSE 0.901 m |
| Affine, five points | The four above plus the exact centre (2,500, 3,500) → (740,280, 4,206,200) | Residuals (−0.9, 0.6), (0.6, −0.4), (0.6, −0.4), (−0.9, 0.6), (0.6, −0.4); RMSE 0.883 m |
| Similarity, two points | (0, 0) and (5,000, 7,000), exact | a = 4, b = 0.08 in E = a col + b row + t_E, N = b col − a row + t_N; shifts 730,000 and 4,220,000 |
| Inverse | Grid (740,000, 4,200,000) under the one-error affine | Pixel (2,398.781, 5,047.800) |
| Scale and point | 1:50,000 at 300 dpi | 4.2333 m per pixel |

The affine residual pattern is a property worth a test of its own: with four corner points, an error d on one corner spreads as ±d/4 on every corner, so the faulty point does not stand out; a fifth point does show it. This is why the dialog asks for five or more points for an affine fit of a scan.

### IMPT-44 The sheet's own grid, and Greece

| Grid | Definition | Transformation to WGS 84 | Implemented in `domain` |
|---|---|---|---|
| WGS 84 geographic, UTM 34 and 35, MGRS | M1 | Identity | Yes (M1) |
| GGRS87 / Greek Grid "TM87" (EGSA87), EPSG:2100 | Transverse Mercator, central meridian 24° E, k0 0.9996, false easting 500,000 m, GRS 1980 ellipsoid [R] | EPSG:1272, geocentric translation (−199.87, 74.79, 246.62) m, accuracy 1 m [R] | Added by A1 |
| ED50 / UTM 34N and 35N (EPSG:23034, 23035) | UTM on the International 1924 ellipsoid [R] | EPSG:1133, (−87, −98, −121) m, stated accuracy 10 m; a Greece-only EPSG:1140 has 44 m [R] | Added by A1, with the accuracy shown |
| Old Greek datum, HATT projection | Bessel 1841; an azimuthal equidistant projection with a separate centre per sheet; the official conversion to HGRS87 is second-degree polynomials per 1:100,000 sheet, with old-to-new consistency around 1 m and some sheets worse than 5 m [R] | Not a single transformation | **No.** Georeference HATT sheets by control points in a modern grid with polynomial order 2 |

Greek military maps use ED50 with UTM and MGRS [R]. A point at 37.9715 N, 23.7267 E is E 739,511.762, N 4,206,160.915 in WGS 84 UTM 34 but E 739,573.936, N 4,206,343.003 in ED50 UTM 34 [C]: 62 m east, 182 m north. An ED50 grid typed as WGS 84 puts the sheet about 190 m off, and residuals cannot reveal it because every point shifts alike, so the dialog asks "What grid is printed on this map?" before the first typed point. The same point in Greek Grid is E 475,846.006, N 4,202,400.189; 38.4 N, 24.05 E is E 504,216.379, N 4,249,910.868 in Greek Grid and E 766,412.160, N 4,254,785.653 in ED50 UTM 34 [C]. These become unit tests.

Implementation: M1's transverse Mercator gains an ellipsoid parameter with committed Krüger coefficients for WGS 84, GRS 1980 and International 1924; a datum module goes through geocentric coordinates with a three-parameter shift and a fixed iteration count. PROJ stays a test oracle in `tools`.

### IMPT-45 Exchange with QGIS and GDAL

- **QGIS `.points`**: an optional first line `#CRS: <WKT>`, then the header `mapX,mapY,sourceX,sourceY,enable,dX,dY,residual`, then one comma-separated line per point; `enable` is 0 or 1; the reader also accepts older tab-separated lines and needs at least four fields [R: QGIS source `src/app/georeferencer/qgsgcplist.cpp`, read 10 December 2026]. Source Y is negative for an image without georeferencing [P]. The app reads and writes it so a sheet georeferenced in QGIS can be imported, and the reverse.
- **GDAL**: the app shows the equivalent `gdal_translate -a_srs EPSG:<code> -gcp <col> <row> <E> <N> …` and `gdalwarp -order <n> | -tps -t_srs EPSG:3857 -r bilinear` commands. GDAL's default approximation threshold, 0.125 source pixels [R], is our warper's tolerance (IMPT-47).
- **World files** (six numbers: pixel sizes, rotation terms, centre of the upper-left pixel) [P]: read on import, written for similarity and affine fits.
- **`.aux.xml`**: read at M4 (needs the tokenizer).

### IMPT-46 Stored with the import, so it can be redone

The sheet record keeps the source file's SHA-256, size, format and page, the render resolution and layer choice, the sheet grid, the model, every control point (id, pixel position in source pixels at the reference resolution, the coordinate as typed and its parsed grid value, enabled flag) and the fitted coefficients and residuals. "Edit georeference" reopens the dialog with all of it, and a rebuild needs the original file, which the person picks again; the hash check proves it is the same file.

### IMPT-47 Warping to Web Mercator tiles

Per 256-pixel Web Mercator output tile, a 17 x 17 lattice is transformed exactly (Mercator to WGS 84 with `det-math`, datum shift, sheet grid, inverse model) and pixels between lattice points are interpolated; where the lattice misses the exact transform by more than 0.125 source pixels at the tile's centre or corners, the tile is subdivided once. Sampling is bilinear (nearest for palette images). Pixels outside the neatline (the image edge, or a polygon the person draws to cut off margins and legends) are transparent.

---

## 7. Image tiles and existing tile sets

- **IMPT-50 Tile sets** (M4). XYZ and TMS folders: names `<z>/<x>/<y>.<ext>`; TMS rows are flipped (`y = 2^z − 1 − row`). MBTiles 1.3: tables `tiles(zoom_level, tile_column, tile_row, tile_data)` and `metadata(name, value)`, rows in TMS order, `format` one of png, jpg, webp, pbf, views allowed in place of tables [R]. Existing PMTiles: read with the `pmtiles` reader. All three are already Web Mercator, so tiles are copied, re-encoded only if the format is not PNG, JPEG or WebP, and written by our PMTiles writer in tile-id order; vector MBTiles (`pbf`) are refused at A1 with a note. Real files omit required metadata: GDAL's `world_l1.mbtiles` test file has only `bounds`, no `name` and no `format` [C, section 14], so the tile format is sniffed from the tile bytes when `format` is missing.
- **IMPT-51 A huge single image or a cut sheet.** A sheet cut into equal tiles (for example `sheet_r03_c07.png`) is assembled as one virtual image from the name pattern or, when every tile has a world file, from the world files; the virtual image is then georeferenced once.
- **IMPT-52 GeoTIFF and cloud-optimised GeoTIFF** are read by window through `geotiff`, as M2 does for elevation. Their own georeferencing pre-fills the transform when the coordinate system is one of section 6; any other is refused with the `gdalwarp` command that converts it, as M2 does. This is common for scans: every USGS historical topographic GeoTIFF is in its own sheet-local Polyconic projection on NAD27 [C for the sample in section 14; P for the collection], so the dialog also offers "use as a plain scan and place control points".
- **IMPT-53 Reproducibility.** The sheet archive's content hash is M1's `TPL1` stream with the layer key `sheet` over stored tile bytes. PNG tiles come from our own encoder (deterministic); JPEG tiles come from Chromium's encoder and are stable for one app version [P].

---

## 8. Recommended architecture

- **IMPT-60 A map sheet is its own record.** Folder `sheets/<sheetId>/` with `sheet.json` (kind `map-sheet`, schema version 1: source, georeferencing, output, display defaults, attribution and marking text) and `raster.pmtiles`. Sheets live beside a pack in `<pack>/sheets/` with an ordered `sheets/index.json`, or in `<userData>/map-sheets/<packId>/` when the pack folder is read-only: exactly M2's arrangement for patches. Sheet ids `s0001`… come from main's counter. Sheets are **outside the pack content hash** (they are display-only, never read for a number) and the pack manifest gains no field; packs are never rewritten by the app (M1 section 3.11).
- **IMPT-61 The import window.** A hidden `BrowserWindow`, sandboxed, context-isolated, no Node, its own session partition, all requests not to `app://bundle/` cancelled, created per import and destroyed afterwards. It hosts pdf.js (with its own worker and renderer worker), image decoding, the georeference preview renderer and two warp workers. It returns tiles to main through a `MessagePort`. Isolating it in its own process keeps a hostile file's crash, memory blow-up or hang out of the map window, and lets main kill it.
- **IMPT-62 Main** owns the file dialog, the single-use import token and mount, the sheet store (temporary file, `fsync`, header and hash re-check, rename; M2's patch-store pattern), the external converter runs (M4), and the indexer rows.
- **IMPT-63 Catalogue.** No migration: the pack indexer writes one `terrain_layer` row per sheet with `layer_key = 'sheet.<sheetId>'`, `format = 'pmtiles'`, `cell_mm` the source ground pixel, and appends sheet titles to the pack's `search_fts` text. `0002_terrain` already allows this.
- **IMPT-64 Display.** A sheet is a MapLibre raster source and layer in the layer group `sheets`, role `overlay` (above the basemap, below graphics and units, opacity 0 to 100 %, order by drag or arrows) or `basemap` (replaces the vector basemap groups, which switch off). Per-user choices are settings; the sheet record holds defaults.
- **IMPT-65 Split.** Part 1 at M1: PDF, PNG, JPEG, TIFF and GeoTIFF; world files and `.points`; similarity, affine, projective, polynomial 2; the four CRS families of IMPT-44; sheet store, display, layers panel; builder commands. Part 2 at M4: SVG subset and conversion to graphics, `.cdr` and `.odg` through LibreOffice or Inkscape, tile sets, cut sheets, `.aux.xml`, in-app GeoPDF, thin plate spline, scenario overlays and embedding. Effort: part 1 about 45 to 52 developer-days (M1 section 12.1), part 2 about 30 to 40 [E].

---

## 9. Security rules

- **IMPT-70 Main never parses drawings.** It reads bytes through the token mount, sniffs the first 64 bytes for the format (`%PDF-`, PNG, JPEG, TIFF, `PK` plus the ODF `mimetype` entry or CorelDRAW's `content/riffData.cdr` through M3's guarded zip reader, `RIFF` with a `CDR` form), and checks sizes: PDF at most 512 MB, raster images at most 2 GiB, `.cdr` and `.odg` at most 256 MB [E].
- **IMPT-71 The import window** (IMPT-61) runs with `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`, no preload beyond a port handshake, a content security policy of `default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; img-src 'self' blob: data:; connect-src 'self'; style-src 'self'`, navigation and window opening denied, every permission request denied, every request outside `app://bundle/` cancelled and logged as `net.blocked`. pdf.js options as IMPT-30. Main kills the window after 10 minutes without progress, when its private memory passes 1.5 GiB [E], or when the person cancels.
- **IMPT-72 External converters** (M4) run from main with `execFile` (no shell) and an argument array; the input is copied to a fresh temporary folder as `input.cdr` or `input.odg`; a fresh profile is used (`-env:UserInstallation=file:///…`, seeded with macros disabled and link updates off [P]) with `--headless --norestore --nolockcheck --nodefault`; the environment is reduced to what the program needs (CVE-2024-12425 and CVE-2024-12426 showed path traversal through embedded font names and exfiltration of environment and INI values through `vnd.sun.star.expand` [R]); a 120-second timeout kills the process tree; output size is capped. The app reads LibreOffice's version and refuses one below a minimum: the advisories page lists many 2026 fixes in 26.2.x and 26.8.x, several reachable during load or conversion [R], so the minimum is set at the task and re-checked each milestone. On Linux the converter runs without a network namespace when `bwrap` or `unshare` exists [E]. Its PDF then follows the normal PDF path, trusted no more than the original.
- **IMPT-73 Zip bombs.** The app opens `.odg` and newer `.cdr` only to identify them, through M3's guarded reader (entries, sizes, ratio 200 to 1, no links, no Zip64); the converter's unpacking is bounded by the timeout and output cap.
- **IMPT-74 XML** (SVG, `.aux.xml`) goes only through M4's tokenizer: no DTD processing, counted limits; external references and scripts dropped and counted. A `<!DOCTYPE>` without an internal subset is skipped, not refused: LibreOffice's SVG export always begins with `<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" …>` and embeds its glyphs as SVG `<font>` elements [C, section 14]; an internal subset or any entity declaration is still refused.
- **IMPT-75 PDF actions** (links, launch, JavaScript, embedded files, XFA, forms) are never acted on; external resources cannot be fetched (session blocking).
- **IMPT-76 MBTiles** (M4) open in a utility process, read-only, with `trusted_schema=OFF`, `cell_size_check=ON`, `mmap_size=0` and `quick_check` first, as SQLite advises for untrusted files [R]. The catalogue is never involved.
- **IMPT-77 No network during conversion:** session blocking in the import window; networking off in the builder container (M1); offline machine, fresh profile and, on Linux, no network namespace for the converter.
- **IMPT-78 Output re-checked** by main (PMTiles header, directory bounds, tile count) before rename; main never decodes images. Imported text follows `UserText` rules and is shown as text.

---

## 10. Overlays in a scenario

- **IMPT-80 References, not copies, by default.** A scenario lists the sheets it uses in a new optional content file `map/overlays.json` (M4 bundle v2): for each, the pack uid, sheet id, sheet content hash, role, opacity in whole percent, order and visibility; sorted by order; integers only; CPF-1 canonical text. It is byte-stable and enters the scenario content hash like every content file.
- **IMPT-81 Embedding.** For a scenario sent to another machine, "Embed sheets" copies `sheet.json` and `raster.pmtiles` under `map/sheets/<sheetId>/` as content-class entries, within M3's limits (64 MB per entry, 256 MB unpacked); larger sheets stay references and the send dialog says so. A zipped bundle cannot serve ranged reads, so main extracts an embedded sheet to `<userData>/map-sheets/scenario/<contentHash>/` on open and mounts it there.
- **IMPT-82 Missing sheet.** A scenario whose sheet is absent opens normally and shows "Map sheet not found" in the layers panel; the sheet is never needed for any planning computation.
- **IMPT-83 Vector overlays** converted to graphics are ordinary graphics in `plan/graphics.json` with `source.kind = 'imported'` and the format `svg-sheet`, through the existing `graphic/import` command: one undoable step.
- **IMPT-84 Terrain pack manifest.** Unchanged. Sheets never alter the pack's identity, its effective terrain hash (M2) or any analysis result.

---

## 11. The export guide (fallback and best practice)

For `docs/user/` in English and Greek, linked from the error shown for a native file when no converter is found [P: menu names to be checked on the owner's versions]:

- **CorelDRAW, PDF (preferred):** File, Publish to PDF; current page; Acrobat 6 or later; "Export all text as curves" on (keeps Greek labels exact without fonts); no bitmap downsampling; RGB; hyperlinks, bookmarks and JavaScript off.
- **CorelDRAW, image:** File, Export, TIFF; 300 dpi or the scan's own; RGB 24-bit (32-bit with transparent background for overlays); LZW.
- **LibreOffice Draw:** File, Export as PDF with lossless compression and "Reduce image resolution" off; or File, Export, PNG at 300 pixels per inch.
- **Note the scale and the dpi**, so the quick "scale and one point" method can be used.

---

## 12. Not verified

1. libcdr's fidelity on the owner's CorelDRAW versions, and which recent versions fail. Public samples (section 14) show a version 9 file converting and an X4 file failing in LibreOffice 24.2.7.2; files from CorelDRAW X5 and later are still untested, and owner files, if supplied, add evidence (open question 1).
2. Whether CorelDRAW writes layers as PDF optional content groups. (LibreOffice 24.2 Draw does not, with default export settings [C, section 14].)
3. pdf.js 6.5's renderer worker in Electron 45 under our content security policy, and its memory on a dense A0 page; windowed rendering cost per window.
4. Chromium's canvas size limits in Electron 45, and whether `willReadFrequently` keeps rasterisation in software in every case.
5. Whether `createImageBitmap` with resize options decodes a large JPEG without a full-size buffer.
6. The LibreOffice profile settings that disable macros and link updates in headless mode, and the exact minimum version to require.
7. The sign convention of source Y in QGIS `.points` files (header and column order now read from QGIS source, IMPT-45).
8. Inkscape's Windows build including the CorelDRAW importer.
9. The size of a LibreOffice installation on the owner's systems (the figure of about 350 MB is an estimate).
10. Every [E] figure in sections 5, 8 and 9, and the residual thresholds of IMPT-42.

---

## 13. Sources (read 10 December 2026 unless marked)

- libcdr package, version and licence: Fedora packages, https://packages.fedoraproject.org/pkgs/libcdr/libcdr
- libcdr README ("all CorelDRAW versions"): https://download.salixos.org/sbo/15.0/libraries/libcdr/README
- libcdr activity and licence: https://openhub.net/p/libcdr
- Inkscape issue, CorelDRAW file fails to load: https://gitlab.com/inkscape/inbox/-/issues/7560
- CorelDRAW X4 structure, PRONOM fmt/429: https://pronom.nationalarchives.gov.uk/fmt/429
- LibreOffice start parameters (26.8 help): https://help.libreoffice.org/latest/et/text/shared/guide/start_parameters.html
- LibreOffice command-line graphic export parameters: https://help.libreoffice.org/latest/hu/text/shared/guide/graphic_export_params.html
- LibreOffice security advisories: https://www.libreoffice.org/about-us/security/advisories/CVE-2024-12426 and https://www.libreoffice.org/advisories
- Report on CVE-2024-12425 and CVE-2024-12426: https://cybersecuritynews.com/libreoffice-vulnerabilities-arbitrary-file/
- Inkscape 1.4.4 release notes: https://wiki.inkscape.org/wiki/Release_notes/1.4.4
- pdf.js releases (6.5.438): https://github.com/mozilla/pdf.js/releases
- pdfjs-dist registry metadata and package contents: https://registry.npmjs.org/pdfjs-dist/latest (tarball listing inspected)
- CVE-2024-4367 advisory: https://github.com/advisories/GHSA-wgrm-67xf-hhpq
- GDAL PDF driver: https://gdal.org/en/stable/drivers/raster/pdf.html
- GDAL gdalwarp: https://gdal.org/en/stable/programs/gdalwarp.html
- GDAL PMTiles driver (vector only): https://gdal.org/en/stable/drivers/vector/pmtiles.html
- resvg README (licence, scope): https://raw.githubusercontent.com/linebender/resvg/main/README.md
- SVG decoding in workers (secondary): https://coderapp.vercel.app/answer/79196371; Chromium review on `createImageBitmap` and SVG: https://codereview.chromium.org/1890613002
- QGIS Georeferencer: https://docs.qgis.org/4.4/en/docs/user_manual/managing_data_source/georeferencer.html
- EPSG:2100: https://epsg.io/2100; EPSG:23034: https://epsg.io/23034
- HGRS87: https://en.wikipedia.org/wiki/Hellenic_Geodetic_Reference_System_1987
- Transforming the old Greek map series (HATT): https://mycoordinates.org/transforming-the-old-map-series-to-the-modern-geodetic-reference-system/
- MBTiles 1.3: https://github.com/mapbox/mbtiles-spec/blob/master/1.3/spec.md
- SQLite, untrusted database files: https://www.sqlite.org/security.html
- Computed values [C]: PROJ 9.8.1 through pyproj 3.8.0 (transformations EPSG:1272 and EPSG:1133 as `+towgs84` parameters); NumPy least squares for section 6.
- QGIS `.points` writer and reader: https://github.com/qgis/QGIS/blob/master/src/app/georeferencer/qgsgcplist.cpp

---

## 14. Test fixtures from public sources

Added 10 December 2026. Because the owner has no sample files, a set of freely licensed fixtures was collected and checked: `research/fixtures/`, described file by file in `research/fixtures/MANIFEST.md` (source URL, licence evidence, SHA-256, format, layers, georeferencing, printed grid, control points, and the test each serves). 35 files, 39.3 MB:

- `geopdf/`: two USGS US Topo GeoPDFs of the same quadrangle (2013 with `/LGIDict`, 2024 with ISO 32000 `/VP`), a GDAL vector GeoPDF with a printed UTM grid, and three tiny GDAL GeoPDFs for parser unit tests.
- `geotiff/`: a USGS 1936 1:62,500 scan as GeoTIFF (sheet-local Polyconic, NAD27).
- `scans/`: the same scan as plain JPEG, quarter-size PNG and plain PDF, with no georeferencing; ground truth for its 16 printed graticule crossings in `sidecars/`.
- `vector/`: a synthetic map-like sheet on an ED50 / UTM 34N 1 km grid exported by LibreOffice to PDF, SVG and PNG (made for this project, CC0), and two Inkscape PDFs with optional content groups.
- `cdr/`: CorelDRAW 9 (RIFF) and X4 (ZIP) files from Inkscape's test data (GPL-2.0-or-later repository).
- `odg/`: the synthetic sheet as `.odg` and flat `.fodg`, and two LibreOffice test documents with layers (MPL-2.0).
- `tiles/`: GDAL's `world_l1.mbtiles` and an XYZ folder derived from it.
- `sidecars/`: world files, `.prj` and QGIS `.points` files for the plain scans and the synthetic PNG.

What the samples changed in this file: the `.cdr` structure and libcdr result (IMPT-10), the ODG entries and layers (IMPT-11), PDF layers and LibreOffice's PDF export (IMPT-30), several georeferenced areas per GeoPDF page (IMPT-33), DOCTYPE handling for LibreOffice SVG (IMPT-74), missing MBTiles metadata (IMPT-50), USGS scans in a CRS we do not implement (IMPT-52), and the QGIS `.points` format (IMPT-45). Gaps: no Greek sheet could be downloaded (the library hosts holding public-domain Greek sheets are blocked from the research container; candidates are recorded in the manifest), no `.cdr` map and no CorelDRAW X5 or later file, no CorelDRAW-exported PDF or SVG. Owner-supplied sheets are now optional extras that would close those gaps, not a prerequisite.

Note for tests: the project file store adds a signed C2PA manifest to image and SVG files written into it, so those files' stored hashes differ from the published bytes (both are in the manifest); pixels and georeferencing are unchanged.
