<!-- GENERATED: by `pnpm exec vitest run packages/domain/src/formats/pack-manifest.test.ts -u` from packages/domain/src/schemas/pack-manifest.ts and the test itself. Do not edit. -->

# Format: terrain pack manifest (version 1)

What a terrain pack holds: its identity, the frame in its working zone, the magnetic values, the sources with their licences, and one entry for each map archive.

| | |
|---|---|
| File | `manifest.json` in the pack folder `<name>.tpack/`, beside the archives it lists |
| `kind`, `schemaVersion` | `terrain-pack`, `1` |
| Schema | [`PackManifestV1` and `PackLayerV1`](../../packages/domain/src/schemas/pack-manifest.ts) |
| Parser | [`parsePackManifest`](../../packages/domain/src/formats/pack-manifest.ts) |
| Current version | [Version 3](terrain-pack-manifest-v3.md); a version 1 file is read as version 3 and is never rewritten |
| Plan | [M1 plan 3.1 to 3.3 and 3.11](../plans/M01-offline-map.md) |

## Rules

A pack comes from another person's machine, so a reader takes the manifest through `parsePackManifest` only.

- The file is UTF-8 JSON of at most 8388608 bytes.
- Every object is strict: an unknown field is refused.
- A `terrain-pack` with a `schemaVersion` above 3 is refused as `pack.newer-schema`; every other refusal is `pack.invalid`.
- `layers[].path` is a flat file name, so it has no folder separator and no `..`.
- Each layer key occurs once; `basemap` and `elevation` are present.
- `minZoom` is not above `maxZoom`.
- In `extentE7` the west edge is below the east edge and the south edge below the north edge. The box holds the whole frame: its four corners, and the points where its edges cross the central meridian of the zone.
- The frame lies within 6 degrees of the central meridian of its zone.
- The parser does not open the archives: their sizes and digests are checked against the files by whoever reads them.

## Fields

Every field is required.

| Field | Value | Meaning |
|---|---|---|
| `kind` | `terrain-pack` | File kind; always terrain-pack. |
| `schemaVersion` | `1` | Format version; this schema reads only 1. |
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
| `licence` | text, at most 200 characters | Licence of the pack as a whole. |
| `attribution` | text, at most 400 characters | Notice shown with the map of the pack. |
| `layers` | list of object, 1 to 8 entries | The archives of the pack; `basemap` and `elevation` are required. |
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
