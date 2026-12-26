# @miltiadis/packs
The terrain pack builder: a `.tpack` folder from elevation rasters, vector data and optional pictures, by the programs of a GDAL of 3.8 or newer.

## Runs in
Node 24 and 26, and an Electron utility process; never in main or the renderer. GDAL programs are started only through `gdal/runner.ts`, with no network, each on one thread; only contours, blocks and base map are made side by side.

## Public interface
- `@miltiadis/packs`: `src/index.ts`. `buildPack` runs every step, `buildGrid` only those of the analysis grid, `verifyPack` reads a finished pack again, `parsePackBuildConfig` reads a configuration, `forLargeAreas` changes the calls of GDAL for a pack of up to 100 by 100 km.
- `src/from-files/`: a pack from a planner's own files. `listPlannerFiles` opens folders and zips, `inspectFile` says what a file holds (heights, a picture, land cover, features, a drawing with layers, or why it cannot be used), `previewHeights` draws the heights small, and `makePack` builds. Features are recognised by the rules of `feature-rules.ts`; what no rule knows is left out. `land-cover.ts` knows four published maps of land cover and brings their numbers to one set of codes. `spare-files.ts` sets aside what a drone survey leaves beside its maps, such as photographs and 3D models.
- `src/from-shapes/`: heights from contour lines and spot heights. `vertices.ts` writes the measured points of a file, `triangles.ts` makes one raster over the triangles between them, in blocks, and finds its error by leaving some out. `from-files/height-shapes.ts` recognises such files and puts the raster in their place.
- `src/from-files/packed-pictures.ts`, `src/jpeg2000/` and `src/decoders.ts`: JPEG 2000 pictures, which GDAL does not read here. Their tiles are found in TypeScript and decoded by the module of `decoders/` (ADR-0095); the pixels go into a plain file that GDAL reads.
- `src/point-cloud/`, `src/from-files/point-files.ts` and `point-rasters.ts`: laser points (LAS, LAZ) as ground and surface (ADR-0096). `las.ts` reads the points, `cells.ts` counts them into cells, `ground-filter.ts` estimates the ground of points that nobody sorted. `other-points.ts` knows points in PLY, PCD, E57 and lines of text, and copies them to LAS once (`las-writer.ts`); from there on there is one format.
- `src/from-files/drawing.ts`: DXF drawings. Each layer is what its name or the planner says; a pack takes a copy of each sort of thing, in the system that the planner names, and keeps the drawing once.
- `src/join/`: a pack from other packs. `joinPacks` takes heights, roads, contours and photos as they are where one pack has the ground and puts them together at the borders; packs that all kept their files are built again from those. `estimateJoin` and `pictureOfPacks` say and show what it would be.
- `src/from-files/` also makes an area larger than one pack: `planArea` says into which packs it can be cut (`splitArea`) and what they cost, `gatherFiles` reads the files once for all of them, `makePack` builds each, and `makeAreaOverview` the overview. Heights and contours of two neighbours are taken from beyond the cut, so that they meet.
- `src/overview/`: the overview of a region. `makeOverview` warps heights and copies the larger water, roads and towns into tiles of zooms 4 to 8. Its manifest is a kind of its own (`docs/formats/overview-pack-manifest-v1.md`); `verifyPack` checks it too.
- `src/sheet/`: a map sheet. `recognise.ts` says what a file is by its first bytes, `readSheet` reads a picture or a tile set (a folder of tiles, a PMTiles archive and the pieces of a cut sheet become one file first: `sheet-folder.ts`, `gather-sheet.ts`) and cuts it into the tiles of the window that places it, `buildSheet` puts it on the ground and writes `sheet.pmtiles` (ADR-0097).
- `geoid/egm96-15.tif`: the geoid EGM96, `us_nga_egm96_15.tif` of [PROJ-data](https://github.com/OSGeo/PROJ-data), public domain (NGA). `from-files/above-sea.ts` turns heights above the WGS 84 ellipsoid into heights above the sea with it. A test holds its SHA-256.
- `@miltiadis/packs/testing`: what the tests start from.
- Steps, in the order of `pipeline.ts`: `validate`, `frame`, `dem-utm`, `grid` (`steps/grid.ts` and `grid/`, which also measures how far the heights are from the files), `contours`, `blocks` (estimated buildings and woods for the map in 3D), `basemap`, `elevation`, `imagery`, `originals` (the planner's files, hashed and kept when wanted), `magnetic`, `manifest` (hashes, data card, licence notices, build report, then `manifest.json`), `verify`.
- GDAL 3.11 is needed for imagery and for elevation with holes.
- The command line and the made-up inputs of the fixture packs are in `packages/tools/src/pack/`.

The formats are [the configuration](../../docs/formats/pack-build-config-v1.md) and [the folder and its hashes](../../docs/formats/terrain-pack-layout-and-hashes.md).

## Depends on / must not import
- Imports `domain` (geodesy, the manifest and its parser, the PMTiles bytes), `terrain` (the grid file format and the tile kernels, built by `pnpm kernels:build`), `pmtiles` (the reader) and `zod/mini`. Never `sim`, `symbology`, `app` or `tools`.

## Invariants
- The same inputs and the same GDAL give the same bytes in every file but `build-report.json`.
- The content hash is over decoded tiles (`content-hash.ts`), so it does not depend on a system's deflate.
- `manifest.json` is written last, and removed when `verify` finds a fault: a folder without it is an unfinished build.
- Display elevation is a picture. Its filled holes never reach `dem_utm.tif`, from which the grid is made.
- A build never writes into a folder that holds a manifest.

## Test
`pnpm --filter @miltiadis/packs test`. The tests that run GDAL are skipped where there is none: run `bash ci/gdal.sh install` first.

## Decisions
- ADR-0006: the terrain pack builder. ADR-0045, ADR-0046: the pack format and our raster writer. ADR-0054: which GDAL. ADR-0057: the GDAL in the application. ADR-0097: map sheets.
