<!-- GENERATED: by `pnpm exec vitest run packages/domain/src/formats/pack-manifest.test.ts -u` from packages/domain/src/schemas/pack-manifest-v2.ts and the test itself. Do not edit. -->

# Format: terrain pack manifest (version 2)

Version 1 with the analysis grid, which holds the heights that sight lines and slopes are computed from, and with the stated error of every source.

| | |
|---|---|
| File | `manifest.json` in the pack folder `<name>.tpack/`; the files of the analysis grid lie in its folder `grid/` |
| `kind`, `schemaVersion` | `terrain-pack`, `2` |
| Schema | [`PackManifestV2`](../../packages/domain/src/schemas/pack-manifest-v2.ts) |
| Parser | [`parsePackManifest`](../../packages/domain/src/formats/pack-manifest.ts) |
| Current version | [Version 4](terrain-pack-manifest-v4.md); a version 2 file is read as version 4 and is never rewritten |
| Step from version 1 | [`packManifestV1ToV2`](../../packages/domain/src/formats/migrations/pack-manifest-v1-to-v2.ts): `analysisGrid` and the new fields of sources and layers are null |
| Plan | [M2 plan 3.1 to 3.3](../plans/M02-terrain-analysis.md) |

## Rules

The rules of [version 1](terrain-pack-manifest-v1.md) hold, and these:

- `verticalErrorMm` and `verticalErrorBasis` of a source are both null or both stated.
- The frame of the analysis grid is the rectangle of `frame` in cells of `cellMm`: zone, hemisphere, origin, columns, rows, level count and `frameHash` all follow from those two and are refused when they do not.
- Each key of a grid layer occurs once, its file is `<key>.tgs`, and `elevation` is present. Every layer holds the plane `value`.
- `nativeLevel` is below `levelCount`.
- Every source behind the grid layer `elevation` states its error, and the error of the layer is the largest of them.
- `surfaceClasses` has entries exactly when there is a `landcover` layer. Codes and keys occur once, and no key is `default`.

## Fields

Every field is required.

| Field | Value | Meaning |
|---|---|---|
| `kind` | `terrain-pack` | File kind; always terrain-pack. |
| `schemaVersion` | `2` | Format version; this schema reads only 2. |
| `id` | text, 3 to 48 characters, matching `^[a-z0-9]+(-[a-z0-9]+)*$` | Identifier of the pack; stays the same when the pack is rebuilt. |
| `name` | text, 1 to 120 characters | Name shown to the planner. |
| `description` | text, at most 2000 characters | Free text about the pack. |
| `fictional` | true or false | Synthetic terrain; the status bar says so while the pack is open. |
| `contentHash` | text, matching `^[0-9a-f]{64}$` | SHA-256 over the frame and the content hash and zooms of every layer. |
| `inputsHash` | text, matching `^[0-9a-f]{64}$` | SHA-256 over the build configuration, the input files and the tool versions. |
| `builtOn` | text, matching `^\d{4}-\d{2}-\d{2}$` | Date of the build, YYYY-MM-DD, as given to the builder; never read from a clock. |
| `builder` | object | The tools that made the pack. |
| `builder.version` | text | Version of the pack builder. |
| `builder.gdal` | text | GDAL version of the build. |
| `builder.proj` | text | PROJ version of the build. |
| `frame` | object | The rectangle of the pack in its working zone. |
| `frame.utmZone` | integer, 1 to 60 | The one working UTM zone of the pack. |
| `frame.hemisphere` | `N` or `S` | Hemisphere of the working zone. |
| `frame.originEastingM` | integer, a multiple of 512 | Easting of the south-west corner, in metres; a multiple of 512. |
| `frame.originNorthingM` | integer, a multiple of 512 | Northing of the south-west corner, in metres; a multiple of 512. |
| `frame.widthM` | integer, at most 100000, above 0, a multiple of 512 | Width of the frame, in metres; a multiple of 512. |
| `frame.heightM` | integer, at most 100000, above 0, a multiple of 512 | Height of the frame, in metres; a multiple of 512. |
| `extentE7` | object | WGS 84 box around the frame, rounded outward. |
| `extentE7.minLonE7` | integer | West edge, WGS 84 degrees times 10^7. |
| `extentE7.minLatE7` | integer | South edge, WGS 84 degrees times 10^7. |
| `extentE7.maxLonE7` | integer | East edge, WGS 84 degrees times 10^7. |
| `extentE7.maxLatE7` | integer | North edge, WGS 84 degrees times 10^7. |
| `grid` | object | How the grid of the working zone differs from true ground. |
| `grid.maxScaleErrorPpm` | integer | Largest difference of the grid scale factor from 1 in the frame, times 10^6. |
| `grid.convergence` | object | Plane fit of the grid convergence over the frame; true bearing = grid bearing + convergence. |
| `grid.convergence.c0` | integer | Convergence at the south-west corner of the frame, in micro-degrees. |
| `grid.convergence.cE` | integer | Change per kilometre east, in micro-degrees. |
| `grid.convergence.cN` | integer | Change per kilometre north, in micro-degrees. |
| `grid.convergence.maxFitError` | integer | Largest residual of the fit, in micro-degrees. |
| `magnetic` | object | Magnetic declination of the pack. |
| `magnetic.model` | `WMM2025` | Geomagnetic model. |
| `magnetic.validUntil` | text, matching `^\d{4}-\d{2}-\d{2}$` | Last date for which the model is valid. |
| `magnetic.evaluatedOn` | text, matching `^\d{4}-\d{2}-\d{2}$` | Date for which the values were computed. |
| `magnetic.declinationMicroDeg` | integer | Declination at the frame centre, in micro-degrees, east positive. |
| `magnetic.annualChangeMicroDeg` | integer | Change of the declination per year, in micro-degrees. |
| `resolution` | object | Detail of the source data. |
| `resolution.finestCellMm` | integer, above 0 | Finest source cell, in millimetres. |
| `verticalDatum` | text, matching `^[A-Za-z0-9:._-]{2,40}$` | Vertical datum of every height in the pack. |
| `sources` | list of object, 1 to 64 entries | The input data of the build. |
| `sources[].id` | text, at most 40 characters | Identifier of the source in this pack. |
| `sources[].title` | text, at most 200 characters | Title of the source. |
| `sources[].role` | `elevation` or `vector` or `imagery` | What the source gave to the pack. |
| `sources[].licence` | text, at most 120 characters | Licence of the source. |
| `sources[].attribution` | text, at most 300 characters | Notice that the licence asks to show. |
| `sources[].acquiredOn` | text, matching `^\d{4}-\d{2}-\d{2}$` or null | Date the source was obtained, YYYY-MM-DD, or null. |
| `sources[].fileSha256` | text, matching `^[0-9a-f]{64}$` | SHA-256 of the input file. |
| `sources[].verticalErrorMm` | integer, at least 0 or null | Stated vertical error as a root-mean-square error, in millimetres; null when not stated. |
| `sources[].verticalErrorBasis` | `rmse` or `le90-converted` or `declared-by-user` or null | Where the error comes from; null exactly when the error is null. |
| `sources[].nativeCellMm` | integer, above 0 or null | Side of a cell of the source, in millimetres; null when not known. |
| `licence` | text, at most 200 characters | Licence of the pack as a whole. |
| `attribution` | text, at most 400 characters | Notice shown with the map of the pack. |
| `layers` | list of object, 1 to 8 entries | The archives of the map; `basemap` and `elevation` are required. |
| `layers[].key` | `basemap` or `contours` or `elevation` or `imagery` | What the archive holds; each key at most once in a pack. |
| `layers[].format` | `pmtiles` | Container format; always PMTiles version 3. |
| `layers[].encoding` | `mvt` or `terrarium-png` or `png` or `webp` or `jpeg` | Encoding of each tile. |
| `layers[].path` | text, matching `^[a-z0-9-]+\.pmtiles$` | File name of the archive in the pack folder; no folder separators. |
| `layers[].bytes` | integer, above 0 | Size of the archive, in bytes. |
| `layers[].fileSha256` | text, matching `^[0-9a-f]{64}$` | SHA-256 of the bytes of the archive file. |
| `layers[].contentHash` | text, matching `^[0-9a-f]{64}$` | SHA-256 of the decoded tiles of the layer. |
| `layers[].minZoom` | integer, 0 to 22 | Lowest zoom the archive holds. |
| `layers[].maxZoom` | integer, 0 to 22 | Highest zoom the archive holds; not below `minZoom`. |
| `layers[].tileSizePx` | `256` or `512` or null | Edge of a raster tile, in pixels; null for vector tiles. |
| `layers[].tileCount` | integer, above 0 | Number of tiles the archive addresses. |
| `layers[].sourceCellMm` | integer, above 0 or null | Finest source cell behind a raster layer, in millimetres, or null. |
| `layers[].vectorLayers` | list of text, at most 32 characters, at most 16 entries | Names of the layers inside the vector tiles; empty for raster. |
| `layers[].demStepInv` | integer, above 0 or null | Elevation only: heights are multiples of 1/demStepInv metres; otherwise null. |
| `layers[].noDataFilled` | true or false | Elevation only: cells with no data were filled for display. |
| `layers[].verticalErrorMm` | integer, at least 0 or null | Largest stated vertical error of its sources, in millimetres, or null. |
| `layers[].acquiredOn` | text, matching `^\d{4}-\d{2}-\d{2}$` or null | Oldest date of its sources, YYYY-MM-DD, or null. |
| `analysisGrid` | object or null | The heights that analysis reads; null for a pack that only shows a map, whose analysis tools stay off. |
| `analysisGrid.frame` | object | The cells, on the rectangle of `frame`. |
| `analysisGrid.frame.utmZone` | integer, 1 to 60 | The working UTM zone of the pack. |
| `analysisGrid.frame.hemisphere` | `N` or `S` | Hemisphere of the working zone. |
| `analysisGrid.frame.originEastingMm` | integer | Easting of the south-west corner, in millimetres. |
| `analysisGrid.frame.originNorthingMm` | integer | Northing of the south-west corner, in millimetres. |
| `analysisGrid.frame.cellMm` | `250` or `500` or `1000` or `2000` or `4000` or `8000` or `16000` or `32000` or `64000` | Side of a cell of level 0, in millimetres. |
| `analysisGrid.frame.cols` | integer, 1 to 65536 | Cells of level 0 from west to east. |
| `analysisGrid.frame.rows` | integer, 1 to 65536 | Cells of level 0 from south to north. |
| `analysisGrid.frame.levelCount` | integer, 1 to 8 | Levels of the grid; the last is the first that fits one tile. |
| `analysisGrid.frame.frameHash` | text, matching `^[0-9a-f]{64}$` | SHA-256 over the fields above, as the header of a grid file holds them. |
| `analysisGrid.layers` | list of object, 1 to 4 entries | The files in the folder `grid/`; `elevation` is required. |
| `analysisGrid.layers[].key` | `elevation` or `surface` or `canopy` or `landcover` | What the cells hold; each key at most once. |
| `analysisGrid.layers[].format` | `gridstore` | File format; always the grid store. |
| `analysisGrid.layers[].file` | `elevation.tgs` or `surface.tgs` or `canopy.tgs` or `landcover.tgs` | File name, `<key>.tgs`; the folder is not part of it. |
| `analysisGrid.layers[].bytes` | integer, above 0 | Size of the file, in bytes. |
| `analysisGrid.layers[].contentHash` | text, matching `^[0-9a-f]{64}$` | SHA-256 of the decoded tiles, as the file states it. |
| `analysisGrid.layers[].nativeLevel` | integer, 0 to 7 | Finest level that the file holds; below it the data has no more detail. |
| `analysisGrid.layers[].planes` | list of `value` or `max`, 1 to 2 entries | The planes that the file holds. |
| `analysisGrid.layers[].sourceIxs` | list of integer, at least 0, 1 to 64 entries | Positions in `sources` of the data behind the layer. |
| `analysisGrid.layers[].verticalErrorMm` | integer, at least 0 or null | Largest stated vertical error of its sources, in millimetres, or null. |
| `analysisGrid.layers[].acquiredOn` | text, matching `^\d{4}-\d{2}-\d{2}$` or null | Oldest date of its sources, YYYY-MM-DD, or null. |
| `analysisGrid.layers[].saturatedCells` | integer, at least 0 | Cells whose height was cut to the largest, 63.5 m. |
| `analysisGrid.surfaceClasses` | list of object, at most 255 entries | The codes of the land cover layer; empty without one. |
| `analysisGrid.surfaceClasses[].code` | integer, 0 to 254 | Value of a cell. |
| `analysisGrid.surfaceClasses[].key` | text, matching `^[a-z][a-z0-9-]{0,39}$` | Key of the class; `default` is reserved and refused. |
| `analysisGrid.surfaceClasses[].label` | text, 1 to 80 characters | Name of the class. |
| `analysisGrid.quantisation` | `floor(m*100+0.5)` | How metres became whole centimetres. |
