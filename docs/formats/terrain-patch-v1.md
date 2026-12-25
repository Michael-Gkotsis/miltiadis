<!-- GENERATED: by `pnpm exec vitest run packages/domain/src/formats/pack-manifest.test.ts -u` from packages/domain/src/schemas/terrain-patch.ts and the test itself. Do not edit. -->

# Format: terrain patch manifest (version 1)

Better heights for a part of a terrain pack, which the planner added. The pack itself is not changed.

| | |
|---|---|
| File | `patch.json` in `patches/<patchId>/` of the pack folder, beside `elevation.tgs`; for a pack that cannot be written, the same tree in the application's own folder |
| `kind`, `schemaVersion` | `terrain-patch`, `1` |
| Schema | [`TerrainPatchV1`](../../packages/domain/src/schemas/terrain-patch.ts) |
| Parser | [`parseTerrainPatch`](../../packages/domain/src/formats/terrain-patch.ts) |
| Plan | [M2 plan 3.3](../plans/M02-terrain-analysis.md) |

## Rules

- The file is UTF-8 JSON of at most 65536 bytes, and every object is strict.
- A `terrain-patch` with a `schemaVersion` above 1 is refused as `patch.newer-schema`; every other refusal is `patch.invalid`.
- The source states its vertical error, and the error of the layer is the same.
- The footprint ends within 65536 cells of the origin on both sides.
- There is one layer, `elevation`, whose only source is the `source` of the patch, and `contentHash` is that of the layer.
- Whoever opens the patch compares `packId`, `frameHash` and `verticalDatum` with those of the pack.

## Fields

Every field is required.

| Field | Value | Meaning |
|---|---|---|
| `kind` | `terrain-patch` | File kind; always terrain-patch. |
| `schemaVersion` | `1` | Format version; this schema reads only 1. |
| `patchId` | text, matching `^p\d{4}$` | Name of the patch in its pack, and of its folder. |
| `packId` | text, 3 to 48 characters, matching `^[a-z0-9]+(-[a-z0-9]+)*$` | Identifier of the pack it belongs to. |
| `frameHash` | text, matching `^[0-9a-f]{64}$` | Frame hash of the analysis grid of that pack. |
| `name` | text, 1 to 120 characters | Name shown to the planner. |
| `source` | object | The file it was made from; its error is stated. |
| `source.id` | text, at most 40 characters | Identifier of the source in this pack. |
| `source.title` | text, at most 200 characters | Title of the source. |
| `source.role` | `elevation` or `vector` or `imagery` | What the source gave to the pack. |
| `source.licence` | text, at most 120 characters | Licence of the source. |
| `source.attribution` | text, at most 300 characters | Notice that the licence asks to show. |
| `source.acquiredOn` | text, matching `^\d{4}-\d{2}-\d{2}$` or null | Date the source was obtained, YYYY-MM-DD, or null. |
| `source.fileSha256` | text, matching `^[0-9a-f]{64}$` | SHA-256 of the input file. |
| `source.verticalErrorMm` | integer, at least 0 or null | Stated vertical error as a root-mean-square error, in millimetres; null when not stated. |
| `source.verticalErrorBasis` | `rmse` or `le90-converted` or `declared-by-user` or null | Where the error comes from; null exactly when the error is null. |
| `source.nativeCellMm` | integer, above 0 or null | Side of a cell of the source, in millimetres; null when not known. |
| `madeFrom` | object | What the file held before its heights were brought to the cells of the pack. |
| `madeFrom.crs` | text, at most 200 characters | Name of the coordinate system of the file. |
| `madeFrom.verticalDatum` | text, matching `^[A-Za-z0-9:._-]{2,40}$` or null | Vertical datum that the file states; null when it states none. |
| `madeFrom.files` | integer, 1 to 65536 | How many files were put together. |
| `verticalDatum` | text, matching `^[A-Za-z0-9:._-]{2,40}$` | Vertical datum of the heights; the same as that of the pack. |
| `footprint` | object | The rectangle that the source covers. |
| `footprint.col0` | integer, at least 0 | First column, in cells of level 0. |
| `footprint.row0` | integer, at least 0 | First row, in cells of level 0. |
| `footprint.cols` | integer, 1 to 65536 | Columns, in cells of level 0. |
| `footprint.rows` | integer, 1 to 65536 | Rows, in cells of level 0. |
| `layers` | list of object, 1 to 1 entries | The files in the folder of the patch; one, `elevation`, in this version. |
| `layers[].key` | `elevation` or `surface` or `canopy` or `landcover` | What the cells hold; each key at most once. |
| `layers[].format` | `gridstore` | File format; always the grid store. |
| `layers[].file` | `elevation.tgs` or `surface.tgs` or `canopy.tgs` or `landcover.tgs` | File name, `<key>.tgs`; the folder is not part of it. |
| `layers[].bytes` | integer, above 0 | Size of the file, in bytes. |
| `layers[].contentHash` | text, matching `^[0-9a-f]{64}$` | SHA-256 of the decoded tiles, as the file states it. |
| `layers[].nativeLevel` | integer, 0 to 7 | Finest level that the file holds; below it the data has no more detail. |
| `layers[].planes` | list of `value` or `max`, 1 to 2 entries | The planes that the file holds. |
| `layers[].sourceIxs` | list of integer, at least 0, 1 to 64 entries | Positions in `sources` of the data behind the layer. |
| `layers[].verticalErrorMm` | integer, at least 0 or null | Largest stated vertical error of its sources, in millimetres, or null. |
| `layers[].acquiredOn` | text, matching `^\d{4}-\d{2}-\d{2}$` or null | Oldest date of its sources, YYYY-MM-DD, or null. |
| `layers[].saturatedCells` | integer, at least 0 | Cells whose height was cut to the largest, 63.5 m. |
| `contentHash` | text, matching `^[0-9a-f]{64}$` | SHA-256 of the decoded tiles, equal to that of the one layer. |
| `seam` | object | How the heights of the patch meet those of the pack. |
| `seam.samples` | integer, at least 0 | Points compared along the edge. |
| `seam.meanOffsetMm` | integer | Mean of patch minus pack, in millimetres. |
| `seam.rmsOffsetMm` | integer, at least 0 | Root mean square of the offsets, in millimetres. |
| `seam.p95AbsOffsetMm` | integer, at least 0 | Offset that 95 % of the points do not exceed, in millimetres. |
| `seam.maxAbsOffsetMm` | integer, at least 0 | Largest offset, in millimetres. |
| `noDataCells` | integer, at least 0 | Cells inside the footprint that have no height. |
| `terrainModelVersion` | integer, at least 0 | Version of the calculation that made the patch. |
