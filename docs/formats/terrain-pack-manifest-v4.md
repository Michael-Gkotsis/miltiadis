<!-- GENERATED: by `pnpm exec vitest run packages/domain/src/formats/pack-manifest.test.ts -u` from packages/domain/src/schemas/pack-manifest-v4.ts and the test itself. Do not edit. -->

# Format: terrain pack manifest (version 4)

Version 3 with what is estimated in a pack, and with the packs that it was joined from or cut with.

| | |
|---|---|
| File | `manifest.json` in the pack folder `<name>.tpack/` |
| `kind`, `schemaVersion` | `terrain-pack`, `4` |
| Schema | [`PackManifestV4`](../../packages/domain/src/schemas/pack-manifest-v4.ts) |
| Parser | [`parsePackManifest`](../../packages/domain/src/formats/pack-manifest.ts) |
| Step from version 3 | [`packManifestV3ToV4`](../../packages/domain/src/formats/migrations/pack-manifest-v3-to-v4.ts): `isEstimate` is false, `objects` and `area` are null, `joinedFrom` is empty |
| Decision | [ADR-0094](../decisions/0094-estimated-buildings-and-woods.md) |

## Rules

The rules of [version 3](terrain-pack-manifest-v3.md) and the versions before it hold, and these:

- With `analysisGrid.objects` the grid has a layer `surface`, which holds the estimated buildings and woods. What only they hide is called probably hidden.
- An archive `objects` comes only with `analysisGrid.objects`.
- `isEstimate` is general: it marks the canopy map and the outlines whose heights were worked out, and also ground that a filter found among laser points.
- The counts of a joined pack are the sums of its parts, so a building across a border may count twice.
- `area.part` is at most `area.parts`.
- A builder writes version 3 for a pack that uses none of the new fields (`storedPackManifest`). The application refuses a pack with a field that it cannot show yet as one of a newer version.
- `contentHash` covers `analysisGrid.objects` where it is not null; `isEstimate`, `joinedFrom` and `area` are outside it.

## Fields

Every field is required.

| Field | Value | Meaning |
|---|---|---|
| `kind` | `terrain-pack` | File kind; always terrain-pack. |
| `schemaVersion` | `4` | Format version; this schema reads only 4. |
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
| `sources[].attribution` | text, at most 2000 characters | Notice that the licence asks to show. |
| `sources[].acquiredOn` | text, matching `^\d{4}-\d{2}-\d{2}$` or null | Date the source was obtained, YYYY-MM-DD, or null. |
| `sources[].fileSha256` | text, matching `^[0-9a-f]{64}$` | SHA-256 of the input file; of several files, of their SHA-256 values as text, one after another. |
| `sources[].verticalErrorMm` | integer, at least 0 or null | Stated vertical error as a root-mean-square error, in millimetres; null when not stated. |
| `sources[].verticalErrorBasis` | `rmse` or `le90-converted` or `declared-by-user` or null | Where the error comes from; null exactly when the error is null. |
| `sources[].nativeCellMm` | integer, above 0 or null | Side of a cell of the source, in millimetres; null when not known. |
| `sources[].fileCount` | integer, above 0 | Input files behind the source. |
| `sources[].difference` | object or null | Heights of the analysis grid against those of the source; null when not measured. |
| `sources[].difference.rmsMm` | integer, at least 0 | Root of the mean of the squared differences, in millimetres. |
| `sources[].difference.p95Mm` | integer, at least 0 | 95 of 100 differences are at most this, in millimetres. |
| `sources[].difference.largestMm` | integer, at least 0 | Largest difference, in millimetres. |
| `sources[].difference.places` | integer, above 0 | Cells of the source that were compared. |
| `sources[].isEstimate` | true or false | Whether its heights were worked out by a model or a rule and not measured. |
| `licence` | text, at most 200 characters | Licence of the pack as a whole. |
| `attribution` | text, at most 2000 characters | Notice shown with the map of the pack. |
| `layers` | list of object, 1 to 8 entries | The archives of the map; `basemap` and `elevation` are required. |
| `layers[].key` | `basemap` or `contours` or `elevation` or `surface` or `imagery` or `objects` | What the archive holds; each key at most once in a pack. `surface`: the ground with trees and buildings, for the map in 3D. `objects`: buildings and woods of estimated height as blocks, for the map in 3D. |
| `layers[].format` | `pmtiles` | Container format; always PMTiles version 3. |
| `layers[].encoding` | `mvt` or `terrarium-png` or `png` or `webp` or `jpeg` | Encoding of each tile. |
| `layers[].path` | text, matching `^[a-z0-9-]+\.pmtiles$` | File name of the archive in the pack folder; no folder separators. |
| `layers[].bytes` | integer, above 0 | Size of the archive, in bytes. |
| `layers[].fileSha256` | text, matching `^[0-9a-f]{64}$` | SHA-256 of the bytes of the archive file. |
| `layers[].contentHash` | text, matching `^[0-9a-f]{64}$` | SHA-256 of the decoded tiles of the layer. |
| `layers[].minZoom` | integer, 0 to 24 | Lowest zoom the archive holds. |
| `layers[].maxZoom` | integer, 0 to 24 | Highest zoom the archive holds; not below `minZoom`. |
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
| `analysisGrid.frame.cellMm` | `125` or `250` or `500` or `1000` or `2000` or `4000` or `8000` or `16000` or `32000` or `64000` | Side of a cell of level 0, in millimetres. |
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
| `analysisGrid.objects` | object or null | The buildings and woods of estimated height in `surface` and `canopy`; null when there are none. |
| `analysisGrid.objects.withHeight` | integer, at least 0 | Buildings whose height the map data gives. |
| `analysisGrid.objects.withFloors` | integer, at least 0 | Buildings with a number of floors and no height. |
| `analysisGrid.objects.withTypical` | integer, at least 0 | Buildings with neither, which got the typical height. |
| `analysisGrid.objects.floorMm` | integer, at most 63500, above 0 or null | Height of one floor, in millimetres; null when joined packs differ. |
| `analysisGrid.objects.typicalMm` | integer, at most 63500, above 0 or null | The typical height, in millimetres; null when joined packs differ. |
| `quality` | `exact` or `smaller` or null | Whether the pack keeps every pixel and the finest worthwhile heights; null for older packs. |
| `originals` | list of object, at most 10000 entries | The files the pack was made of; empty when they were left out. |
| `originals[].sourceIx` | integer, at least 0 | Position in `sources` of the source that the file belongs to. |
| `originals[].name` | text, 1 to 255 characters | Name of the file as the planner had it. |
| `originals[].path` | text, matching `^originals\/\d{1,5}(?:\/[A-Za-z0-9][A-Za-z0-9._-]{0,99}){1,2}$` | Place in the pack folder; files that belong together share a numbered folder. |
| `originals[].bytes` | integer, at least 0 | Size of the file, in bytes. |
| `originals[].sha256` | text, matching `^[0-9a-f]{64}$` | SHA-256 of the bytes of the file. |
| `originals[].said` | object or null | What the planner said of it; null when the file says everything itself. |
| `originals[].said.crs` | text, matching `^EPSG:\d{4,6}$` or null | Coordinate system of a file that names none. |
| `originals[].said.shapes` | `road` or `path` or `water` or `waterway` or `building` or `wood` or `place` or `peak` or `height` or null | What its shapes are; `height`: points or lines that give heights. |
| `originals[].said.verticalDatum` | text, 1 to 40 characters or null | From where its heights are measured, for a file that does not say it. |
| `originals[].said.layers` | list of object, 1 to 1024 entries | What single layers of a drawing show; left out when nothing was said. |
| `originals[].said.layers[].name` | text, 1 to 255 characters | Name of the layer. |
| `originals[].said.layers[].shapes` | `road` or `path` or `water` or `waterway` or `building` or `wood` or `place` or `peak` or `height` or null | What it shows; null for one that is not used. |
| `joinedFrom` | list of object, at most 1024 entries | The packs that this one was joined from; empty for any other. |
| `joinedFrom[].id` | text, 3 to 48 characters, matching `^[a-z0-9]+(-[a-z0-9]+)*$` | Identifier of the pack. |
| `joinedFrom[].name` | text, 1 to 120 characters | Its name. |
| `joinedFrom[].contentHash` | text, matching `^[0-9a-f]{64}$` | Its content hash. |
| `area` | object or null | The large area that was cut into packs, of which this is one; or null. |
| `area.id` | text, 3 to 48 characters, matching `^[a-z0-9]+(-[a-z0-9]+)*$` | Identifier that all packs of the area share. |
| `area.name` | text, 1 to 120 characters | Name of the whole area. |
| `area.part` | integer, above 0 | Which of the packs this one is, from 1. |
| `area.parts` | integer, at most 1024, above 0 | How many packs the area was cut into. |
