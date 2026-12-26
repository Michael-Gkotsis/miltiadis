<!-- GENERATED: by `pnpm exec vitest run packages/domain/src/formats/overview-manifest.test.ts -u` from packages/domain/src/schemas/overview-manifest.ts and the test itself. Do not edit. -->

# Format: overview pack manifest (version 1)

A coarse map of a large region, drawn under and between the terrain packs of the library. It is for orientation: nothing is calculated from it.

| | |
|---|---|
| File | `manifest.json` in the pack folder `<name>.tpack/` |
| `kind`, `schemaVersion` | `overview-pack`, `1` |
| Schema | [`OverviewManifestV1`](../../packages/domain/src/schemas/overview-manifest.ts) |
| Parser | [`parseOverviewManifest`](../../packages/domain/src/formats/overview-manifest.ts) |
| Plan | [M16 plan, T07](../plans/M16-neighbouring-packs.md) |

## Rules

- The file is UTF-8 JSON of at most 8388608 bytes, and every object is strict.
- It has no frame, no zone, no analysis grid and no stated error, so nothing can calculate with it. An application that knows only terrain packs refuses it.
- An `overview-pack` with a `schemaVersion` above 1 is refused as `pack.newer-schema`; every other refusal is `pack.invalid`.
- There is one archive of each key, and no zoom is above 8, where terrain packs begin. Nearer in, the last zoom is drawn larger.
- The box is ordered, does not cross the antimeridian and ends at 85 degrees north and south.
- The layers of the vector tiles are those of a terrain pack, with only the larger water, roads and places.

## Fields

Every field is required.

| Field | Value | Meaning |
|---|---|---|
| `kind` | `overview-pack` | File kind; always overview-pack. |
| `schemaVersion` | `1` | Format version; this schema reads only 1. |
| `id` | text, 3 to 48 characters, matching `^[a-z0-9]+(-[a-z0-9]+)*$` | Identifier of the pack; stays the same when the pack is rebuilt. |
| `name` | text, 1 to 120 characters | Name shown to the planner. |
| `description` | text, at most 2000 characters | Free text about the pack. |
| `fictional` | true or false | Synthetic terrain; the status bar says so while the pack is open. |
| `contentHash` | text, matching `^[0-9a-f]{64}$` | SHA-256 over the box and the content hash and zooms of every layer. |
| `builtOn` | text, matching `^\d{4}-\d{2}-\d{2}$` | Date of the build, YYYY-MM-DD, as given to the builder; never read from a clock. |
| `builder` | object | The tools that made the pack. |
| `builder.version` | text | Version of the pack builder. |
| `builder.gdal` | text | GDAL version of the build. |
| `builder.proj` | text | PROJ version of the build. |
| `extentE7` | object | Box of the region. |
| `extentE7.minLonE7` | integer | West edge, WGS 84 degrees times 10^7. |
| `extentE7.minLatE7` | integer | South edge, WGS 84 degrees times 10^7. |
| `extentE7.maxLonE7` | integer | East edge, WGS 84 degrees times 10^7. |
| `extentE7.maxLatE7` | integer | North edge, WGS 84 degrees times 10^7. |
| `sources` | list of object, 1 to 64 entries | The input data of the build. |
| `sources[].id` | text, at most 40 characters | Identifier of the source in this pack. |
| `sources[].title` | text, at most 200 characters | Title of the source. |
| `sources[].role` | `elevation` or `vector` or `imagery` | What the source gave to the pack. |
| `sources[].licence` | text, at most 120 characters | Licence of the source. |
| `sources[].attribution` | text, at most 2000 characters | Notice that the licence asks to show. |
| `sources[].acquiredOn` | text, matching `^\d{4}-\d{2}-\d{2}$` or null | Date the source was obtained, YYYY-MM-DD, or null. |
| `sources[].fileSha256` | text, matching `^[0-9a-f]{64}$` | SHA-256 of the input file; of several files, of their SHA-256 values as text, one after another. |
| `sources[].fileCount` | integer, above 0 | Input files behind the source. |
| `licence` | text, at most 200 characters | Licence of the pack as a whole. |
| `attribution` | text, at most 2000 characters | Notice shown with the map of the pack. |
| `layers` | list of object, 2 to 2 entries | The two archives of the map, each once. |
| `layers[].key` | `basemap` or `elevation` | What the archive holds. |
| `layers[].format` | `pmtiles` | Container format; always PMTiles version 3. |
| `layers[].encoding` | `mvt` or `terrarium-png` or `png` or `webp` or `jpeg` | Encoding of each tile. |
| `layers[].path` | text, matching `^[a-z0-9-]+\.pmtiles$` | File name of the archive in the pack folder; no folder separators. |
| `layers[].bytes` | integer, above 0 | Size of the archive, in bytes. |
| `layers[].fileSha256` | text, matching `^[0-9a-f]{64}$` | SHA-256 of the bytes of the archive file. |
| `layers[].contentHash` | text, matching `^[0-9a-f]{64}$` | SHA-256 of the decoded tiles of the layer. |
| `layers[].minZoom` | integer, 0 to 8 | Lowest zoom the archive holds. |
| `layers[].maxZoom` | integer, 0 to 8 | Highest zoom the archive holds; not below `minZoom`. |
| `layers[].tileSizePx` | `256` or `512` or null | Edge of a raster tile, in pixels; null for vector tiles. |
| `layers[].tileCount` | integer, above 0 | Number of tiles the archive addresses. |
| `layers[].sourceCellMm` | integer, above 0 or null | Finest source cell behind a raster layer, in millimetres, or null. |
| `layers[].vectorLayers` | list of text, at most 32 characters, at most 16 entries | Names of the layers inside the vector tiles; empty for raster. |
| `layers[].demStepInv` | integer, above 0 or null | Elevation only: heights are multiples of 1/demStepInv metres; otherwise null. |
| `layers[].noDataFilled` | true or false | Elevation only: cells with no data were filled for display. |
| `layers[].verticalErrorMm` | integer, at least 0 or null | Largest stated vertical error of its sources, in millimetres, or null. |
| `layers[].acquiredOn` | text, matching `^\d{4}-\d{2}-\d{2}$` or null | Oldest date of its sources, YYYY-MM-DD, or null. |
| `area` | object or null | The large area that was cut into packs, of which this is the overview; or null. |
| `area.id` | text, 3 to 48 characters, matching `^[a-z0-9]+(-[a-z0-9]+)*$` | Identifier of the pack; stays the same when the pack is rebuilt. |
| `area.name` | text, 1 to 120 characters | Name shown to the planner. |
