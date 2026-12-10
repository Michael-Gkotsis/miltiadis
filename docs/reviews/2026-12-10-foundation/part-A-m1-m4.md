# Foundation review, part A: map, terrain, scenario, graphics (M1 to M4, R5, R6, fixtures)

Reviewed 10 December 2026. Read: shared decisions, M01 to M04, R5, R6 (project-folder copy), fixtures MANIFEST, build plan M1 to M4, the import mock-up. Online checks are listed at the end.

## 1. What we have

- **Library versions are current.** Registry `latest` today equals the plans: maplibre-gl 6.21.0, pmtiles 4.5.0, geotiff 3.0.5, pdfjs-dist 6.5.438, proj4 2.23.0, mil-sym-ts-web 2.11.1, flatbush 4.9.0. GDAL is 3.13.3 (plans say 3.13).
- **Geodesy is specified to build.** Own transverse Mercator, UTM and MGRS in the point's true zone, truncation rule, the 24 degrees east edge, geodesic distance, three bearing kinds, WMM2025, with reference sets from PROJ and GeographicLib (M1 4.1 to 4.8, 10.1, 10.2).
- **Greek sheet grids are covered for import.** ED50 / UTM 34 and 35 (EPSG:1133), Greek Grid TM87 (EPSG:2100 with EPSG:1272), HATT by control points. R6's parameters and accuracies match epsg.io (1133: -87, -98, -121, 10 m; 1140 Greece-only: 44 m). The ED50-typed-as-WGS 84 trap (62 m east, 182 m north) is designed against.
- **The pack format is sound.** Content hash over decoded tiles, per-source licence and attribution, vertical datum, data card, reproducible build controls, display tiles never read for a number (M1 3.1 to 3.6).
- **M2's four grid layers fit real lidar deliveries.** Elevation, surface, canopy, land cover; sparse levels for a 1 m patch in a 30 m base; stated vertical error and a marginal class; a seam report. The Hellenic Cadastre lidar project delivers 1 m DTM and DSM at RMSEz 0.30 m, a 10-class surface classification and 25 cm orthophotos over 61,500 km2 (about 47 % of Greece).
- **mil-sym-ts-web is suitable.** Apache-2.0, 11 releases from August to November 2026. Its README states full MIL-STD-2525D Change 1 and 2525E Change 1, APP-6D, and APP-6E v2 icons only. `WebRenderer` renders multipoint graphics to GeoJSON, as M4 4.7 assumes. Its data contains 28 or more of M4's 32 catalogue names.
- **M3 and R5 are ready.** Byte-stable bundle, undo, capability CSV truth, Greek folding, `node:sqlite` probed on Electron 45.7.0.
- **Import security is designed.** Sandboxed import window, single-use token mount, pdf.js hardening, hostile-file corpus (M1 11.1, R6 section 9). 35 public fixtures carry hashes, licences and control points.

## 2. Gaps

**A1. Critical. A planner cannot load their own area.**
Evidence: M1 4.9, 7.5, 11 ("The installer carries no pack"; `pnpm tools pack build` in a pinned GDAL container); M2 1.3 and 4.16; M14 has no builder packaging.
Gap: the pack builder is a developer command that needs a repository checkout, pnpm, a container runtime and GDAL. In-app import is one elevation GeoTIFF that is already in the pack's UTM zone and on the cell ladder. A map sheet also needs an existing pack.
Fix: name the role that builds packs. Then either ship the builder as an installed command with a documented GDAL install for Windows and Ubuntu, or add an in-app "New pack from files" flow that drives a user-installed GDAL under the IMPT-72 rules already written for LibreOffice. Add a planner-level acceptance item: "build a pack for a new area on a machine with no repository".
Land by: decision before M1 T10; delivery M2. Owner decision: yes.

**A2. High. Real terrain sources and their licences are not specified.**
Evidence: M1 13.3 Q1 (only Copernicus GLO-30 and OpenStreetMap, as a sample); no plan or research file mentions Hellenic Cadastre, HMGS, EU-DEM, EEA-10, WorldCover or CORINE; M2 7.8 `pack:grid --dtm --dsm --canopy --landcover --classes`.
Gap: land cover and canopy rasters have no named source and no derivation recipe. GLO-30 is a surface model (buildings and vegetation included, EGM2008, 4 m LE90), yet the sample puts it in `elevation`, which M2 3.1 defines as bare earth. Nobody is asked to secure national data.
Fix: add `docs/data/sources.md` and one build recipe per source: GLO-30; EEA-10 (10 m, restricted users, check eligibility); Hellenic Cadastre lidar and the older 5 m DEM (access terms and delivery CRS unknown); OpenStreetMap (ODbL); a 10 m land cover product; a canopy rule (DSM minus DTM where the class is vegetation). Add `surfaceKind: 'dtm' | 'dsm'` per elevation source and show it in the analysis legend. Do not plan on EU-DEM: the Copernicus DEM page offers GLO-30, GLO-90 and EEA-10 and does not mention it.
Land by: M1 T25 (sources page), M2 T05 (recipes). Owner decision: yes (data access).

**A3. High. Mixing national and global data is refused instead of handled.**
Evidence: M1 3.6 ("refuses ... different vertical datums", a free string); M2 4.16 steps 1 and 2; M2 3.3 (a patch is `elevation.tgs` only).
Gap: the realistic first pack is a 1 m national patch (EPSG:2100, national heights) on a GLO-30 base (EGM2008). The builder refuses the datum mix by string comparison. The in-app import refuses every EPSG:2100 raster. A bare-earth patch on a surface-model base leaves canopy-height steps at forest edges, and surface, canopy and land cover cannot be patched at all.
Fix: a closed list of vertical datum keys with a rule table (warn when the known difference is below the coarser source's error; refuse only orthometric against ellipsoidal). Multi-layer patches. In-app resampling of elevation from EPSG:2100 or a neighbouring UTM zone, reusing A1's TM87 projection and warp lattice (about 5 to 8 days).
Land by: M2. Owner decision: scope only.

**A4. High. Coordinates on screen are WGS 84 only.**
Evidence: M1 2.5, 4.3, 8 (readout, go-to and grid overlay use WGS 84 MGRS); ED50 and TM87 exist only in `geo/crs.ts` for sheet control points (4.13); R6 IMPT-44 ("Greek military maps use ED50").
Gap: a grid reference copied between the tool and an ED50 paper sheet is about 190 m off, with the same letters and no warning.
Fix: one `coordinateReference` setting (WGS 84 MGRS, ED50 MGRS, TM87 easting and northing) for readout, go-to, grid overlay, vertex entry (M4) and printed products (M6). Always print the datum beside a reference. About 3 to 4 days once T28 exists.
Land by: M1 (screen), M6 (print). Owner decision: yes (with A1-3).

**A5. High. M1 is about twice an XL, and estimates are not on one scale.**
Evidence: M1 1.5 row 13 (L, upper end); M1 12.1 (52 days for 12 tasks); M2 12 (45 to 55 days for 25 tasks, "XL plus 20 to 25 %", so XL is about 37 to 44 days); M4 1.6 (30 to 40 days for 6 tasks, no per-task figures). No size is defined in days anywhere.
Gap: M1 with A1 is about 75 to 88 days. It becomes the largest milestone and sits in front of M2, the first critical-path risk. M2 allows 2 days per task for every kernel twice, an inflater in two languages and a lock-free tile pool; A1 allows 4.3 days per task. One of them is wrong.
Fix: keep only what M2 needs in M1 (ellipsoid parameter T28, `domain/pmtiles` T30, the import mount from T32: about 10 days). Run the rest of part 1 as its own milestone after M2. Define S, M, L, XL in days in shared decisions. Re-baseline M2 from measured M0 and M1 velocity, with an owner checkpoint after M2 T12.
Land by: before M1 starts. Owner decision: yes (A1-7 already asks).

**A6. High. A1 part 2 has no design in M4.**
Evidence: M4 1.6 ("Each item below gets its full design in this plan's T00 reconciliation task"); T25 to T30; M4 5, 10, 11 and 14 do not mention it.
Gap: no schema for `map/overlays.json`, no SVG subset definition, no spline algorithm, no MBTiles limits, no budgets, tests, exit item or demo step. An agent would design six features inside a reconcile task.
Fix: write the "Addition A1" subsections under M4's headings, as M1 has them, before M4 starts. Add exit items and a demo step.
Land by: M4 start. Owner decision: no.

**A7. High. The symbol standard is never chosen.**
Evidence: M3 3 (`Sidc` regex, stored whole in scenario v1); M4 3.4 (`sidcOf`); "MIL-STD-2525E" everywhere; APP-6 appears in no document. Library constants: 2525D Ch1 = 11, 2525E = 13, 2525E Ch1 = 15, APP-6D = 10, APP-6E v2 = 16 (icons only).
Gap: the version digits are frozen into every saved SIDC at M3. A NATO army normally works to APP-6. With this library the full choices are 2525E Change 1 or APP-6D.
Fix: the owner chooses before the M3 v1 golden is frozen. Store `symbolStandard` in the scenario; `sidcOf` and templates take it; one coverage table per standard.
Land by: M3 T03. Owner decision: yes.

**A8. Medium. M3's icon path rests on a wrong premise.**
Evidence: shared decisions 3.4 ("mil-sym-ts draws icons into an atlas through OffscreenCanvas in a worker"); M3 10.3 spike M3-S1 ("non-empty bitmaps"). In 2.11.1 `MilStdIconRenderer` exposes only `RenderSVG`, returning an SVG string or data URI. The bundle also has one `document.createElement("canvas")` and one `fetch(`.
Gap: SVG text must be rasterised by us. We know of no Chromium API that does this reliably inside a worker.
Fix: make M3-S1 test exactly that. If it fails, decode on the main thread from a `data:` image in idle slices (the M0 policy already allows `img-src data:`), or draw the library's paths with `Path2D` using the SVG subset reader now planned for M4 T25. Correct 3.4.
Land by: M3 T01. Owner decision: no.

**A9. Medium. The graphic catalogue uses names the library does not, and is thin for a defence.**
Evidence: M4 3.4. Library data has "Weapon/Sensor Range fan, Sector" (no "sector of fire"), "Coordinating Point", "Linkup Point", "Final Protective Fire (FPF)"; no land "Danger Area". It also has minefields, restrictive fire line, no-fire area, casualty collection point, ambush and breach, which the catalogue omits; obstacles are one `obstacle-general` line.
Fix: generate the coverage table from `MSLookup.getIDList(version)` and `MSInfo` (draw rule, minimum and maximum points) instead of matching hand-typed names. Put the full list in front of the owner with question 1.
Land by: M4 T01. Owner decision: yes (existing question 1).

**A10. Medium. The licence gate will fail on `geotiff`.**
Evidence: R1 STD-DEP-04 allow-list (MIT, ISC, BSD-2, BSD-3, Apache-2.0, 0BSD, CC0). `geotiff` 3.0.5 depends on `pako` ^2.0.4, licence "(MIT AND Zlib)". It also brings `lerc` and `zstddec` (both with Wasm) and `web-worker`. M1 11 and M2 13.2 list the tree as unverified.
Fix: add Zlib to the allow-list by owner decision; record the extra Wasm decoders in the admission note and in M2's Zstandard decision.
Land by: M1 T11. Owner decision: yes (small).

**A11. Medium. Fixtures cover parsers well, but not CorelDRAW or Greece.**
Evidence: MANIFEST "Gaps" 1 to 6; M1 10.7 and M4 12 do not reference the set (they predate it).
Gap: no file made by CorelDRAW except two small `.cdr` (version 9 and X4; X4 fails in LibreOffice). No CorelDRAW PDF or SVG. No Greek sheet, no TM87 or HATT sheet. The only GeoTIFF is in an unsupported CRS, so the success path has no real file. No photograph of a sheet (the projective case), no 1-bit, palette or CMYK TIFF, no sheet above 100 megapixels.
Fix: someone with CorelDRAW opens the synthetic sheet and exports PDF (RGB and PDF/X), SVG and current `.cdr`; control points are already known. Fetch the recorded Greek candidates from a machine the proxy does not block. Write GeoTIFFs of the synthetic PNG in EPSG:32634, 23034 and 2100 with GDAL. Name the fixture for each test in M1 10.7 and M4 T25 to T30.
Land by: M1 T38, M4 T25. Owner decision: A1-1.

**A12. Medium. No rule for how fixtures enter the repository.**
Evidence: MANIFEST "Read this first" (C2PA changes ten image and SVG files); sizes: six files hold 38.5 MB (23.1 and 5.5 MB US Topo PDFs, four Bowers files), the other 29 hold about 0.8 MB; two sources are GPL and MPL test files; the X4 `.cdr` has unclear origin.
Fix:
1. Commit the 29 small files, about 0.8 MB, with a machine-readable `fixtures.lock.json` (path, bytes, SHA-256, URL, licence, tier).
2. Never copy image or SVG fixtures from the project folder. Take the source bytes: extract the XYZ tiles from the MBTiles (byte-equal again), re-export the synthetic PNG and SVG from the `.fodg`, download the USGS files and check the source hash.
3. Keep the six large files out of git. `pnpm fixtures:fetch` downloads by URL and hash into a cache; only nightly, milestone and benchmark tiers use them, so pull requests stay under 10 minutes and offline.
4. Keep two C2PA-stamped copies on purpose as "foreign metadata" cases (JPEG APP11, SVG `<metadata>`).
5. Add a test-data rule to STD-DEP-04: GPL and MPL fixtures are allowed in tests, never in the installer, checked by the SBOM. Fetch the X4 `.cdr`; do not commit it.
Land by: M1 T38 (rule decided at M0). Owner decision: item 5 only.

**A13. Medium. The approved import mock-up promises formats no plan delivers.**
Evidence: `docs/design/mockups/s_import.py` line 8 lists GeoTIFF / COG, PMTiles, MBTiles, GeoJSON, KML, GPX, GeoPackage, Shapefile in one dialog. Shapefile and GeoPackage appear in no plan. The other formats land in three separate features (M2, M4, M4).
Gap: Greek public vector data usually arrives as Shapefile in EPSG:2100.
Fix: either remove the two chips, or add a Shapefile reader (with `.prj`, TM87 to WGS 84 in `domain`) and a GeoPackage reader in the utility process beside MBTiles, in A1 part 2.
Land by: M4. Owner decision: yes.

**A14. Medium. A1 part 1 is engineered beyond its purpose.**
Evidence: M1 4.13 and 10.7: bit-identical fits in all 120 point orders, `det-math` in the warp, one content hash from the app and from `pnpm tools sheet import`, a second import path with a GDAL route (T37), our own PDF writer. Yet 1.6 says a sheet is a picture, never read for a number.
Fix: keep the sorted-point fit and the residual tests. Drop app-against-tools hash parity and the `tools` import path until someone needs it. Saves about 8 to 10 days.
Land by: with A5. Owner decision: no.

**A15. Low. The sample pack cannot show what M2 is for.**
Evidence: M1 13.3 Q1; M2 14 demo steps 1 and 4; M2 13.4 Q3 and Q4.
Gap: a 30 m surface model has no micro-terrain. Its marginal band is about 4.9 m (twice 4 m / 1.6449), which swallows platoon-scale results. Sight lines depend on relative error, which the manifest does not hold.
Fix: add a second sample from any openly licensed 1 m lidar DTM and DSM until Greek data is available; add optional `relativeVerticalErrorMm`.
Land by: M2 T05. Owner decision: with Q1.

## 3. No-regret improvements

- **Close "unverified" items now from today's checks** (1 hour): `pmtiles` 4.5.0 depends only on `fflate` (MIT); the `geotiff` tree is in A10; `WebRenderer` output formats are KML 0, GeoJSON 2, GeoSVG 3; ship only `C5Ren.mjs` (9.65 MB), not the 16 MB source map.
- **Add MapLibre v6 changes to M1 13.2** (1 hour): `map.transform` is removed (the instanced layer must use the public custom-layer input), `zoomLevelsToOverscale` changes default overzoom rendering and `queryRenderedFeatures` (M1 relies on overzoom past z15), bundlers still need `setWorkerUrl()`.
- **Leave room in manifest v1** (half a day): `frame.projection` (`'utm'` now; a TM87 frame would cover Greece without the 24 degree split or resampling national data), `surfaceKind`, the datum key list. Cheaper than manifest v3 and a migration.
- **Run the library coverage script before M3** (half a day): it settles A7 and A9 with facts and needs no app code.
- **Attribution in the app** (half a day): show each source's required notice (Copernicus, ODbL) in the pack panel and on M6 prints, from the manifest.
- **Count A1 in the test budget** (1 hour): M1's allowance is 110 tests and 4 journeys; A1 alone lists about 30 named cases and 8 flows (M1 10.7).

## Sources checked online (10 December 2026)

- npm registry dist-tags and package metadata for the packages named; PyPI for GDAL.
- https://epsg.io/1133 and https://epsg.io/1140
- https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM
- https://maplibre.org/maplibre-gl-js/docs/guides/v5-to-v6-migration-guide/
- https://eurogeographics.org/app/uploads/2025/06/04.-Lolonis-P-et-al.-2025-Quality-control-procedures-for-high-definition-aerial-LIDAR-data-in-Greece-SDQ-2025-5th-Int-Work-on-SDQ-EuroSDR-Eurogeographics-Athens-Nov-20-21.pdf
- `@armyc2.c5isr.renderer/mil-sym-ts-web` 2.11.1 tarball: `README.md`, `C5Ren.d.mts`, `C5Ren.mjs`.
