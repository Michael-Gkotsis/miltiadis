<!-- GENERATED: by `pnpm exec vitest run packages/domain/src/formats/map-sheet.test.ts -u` from packages/domain/src/schemas/map-sheet.ts and the test itself. Do not edit. -->

# Format: map sheet (version 1)

A map from a drawing program, a scan or a photograph, placed on the ground beside a terrain pack. It is only looked at: no height and no distance is read from it. The pack itself is not changed.

| | |
|---|---|
| File | `sheet.json` in `sheets/<sheetId>/` of the pack folder, beside `sheet.pmtiles` and, when `file.isKept` is true, `source`, a copy of the file; for a pack that cannot be written, the same tree in the application's own folder |
| `kind`, `schemaVersion` | `map-sheet`, `1` |
| Schema | [`MapSheetV1`](../../packages/domain/src/schemas/map-sheet.ts) |
| Parser | [`parseMapSheet`](../../packages/domain/src/formats/map-sheet.ts) |
| Plan | [M15 reconcile](../progress/M15-reconcile.md) |

## Rules

- The file is UTF-8 JSON of at most 262144 bytes, and every object is strict.
- A `map-sheet` with a `schemaVersion` above 1 is refused as `sheet.newer-schema`; every other refusal is `sheet.invalid`.
- `file.page` and `file.dpi` are stated exactly for a PDF, and `placed.utmZone` exactly for a grid with zones.
- The ids of the points differ, and points and margin lie on the sheet.
- The fit is not saved: `placeSheet` works it out from the points, the same on every machine.
- Whoever opens the sheet compares `packId` with that of the pack, and the size with `sheet.pmtiles`. The digest tells one state of a sheet from another; it is not worked out at each opening.

## Fields

Every field is required.

| Field | Value | Meaning |
|---|---|---|
| `kind` | `map-sheet` | File kind; always map-sheet. |
| `schemaVersion` | `1` | Format version; this schema reads only 1. |
| `sheetId` | text, matching `^s\d{4}$` | Name of the sheet at its pack, and of its folder. |
| `packId` | text, 3 to 48 characters, matching `^[a-z0-9]+(-[a-z0-9]+)*$` | Identifier of the pack it lies beside. |
| `name` | text, 1 to 120 characters | Name shown to the planner. |
| `source` | text, at most 300 characters | Source and licence, as the planner typed them. |
| `marking` | text, at most 120 characters | Marking that is shown with the sheet; may be empty. |
| `file` | object | The file that it was made from. |
| `file.format` | `pdf` or `png` or `jpeg` or `tiff` or `bmp` or `webp` or `tiles` | What the file is. |
| `file.name` | text, 1 to 255 characters | Its name, without a folder. |
| `file.bytes` | integer, above 0 | Its size, in bytes. |
| `file.sha256` | text, matching `^[0-9a-f]{64}$` | SHA-256 of the file. |
| `file.page` | integer, 1 to 100000 or null | Page of a PDF; null for the others. |
| `file.dpi` | integer, 50 to 1200 or null | Dots for each inch at which a PDF was drawn; null for the others. |
| `file.layersOff` | list of text, at most 400 characters, at most 1000 entries | Layers of a PDF that were left out, by their ids. |
| `file.widthPx` | integer, 1 to 2147483647 | Width of the sheet, in pixels. |
| `file.heightPx` | integer, 1 to 2147483647 | Height of the sheet, in pixels. |
| `file.isKept` | true or false | Whether a copy lies in the folder, as `source`, to place it anew. |
| `placed` | object | How it got its place. |
| `placed.by` | `points` | Placed by points. |
| `placed.grid` | `wgs84-utm` or `ed50-utm` or `ggrs87-tm87` or `wgs84-geo` or `pack-frame` | The grid that is printed on the sheet. |
| `placed.utmZone` | integer, 1 to 60 or null | Zone of a grid with zones; null for the others. |
| `placed.paper` | `flat` or `angled` or `bent` | What the paper went through. |
| `placed.points` | list of object, 2 to 200 entries | The points. |
| `placed.points[].id` | integer, 1 to 9999 | Number of the point, as the planner sees it. |
| `placed.points[].at` | object | Where it stands on the sheet. |
| `placed.points[].at.xMilli` | integer, 0 to 65536000 | Thousandths of a pixel from the left edge. |
| `placed.points[].at.yMilli` | integer, 0 to 65536000 | Thousandths of a pixel from the top edge. |
| `placed.points[].east` | integer, -10000000000000 to 10000000000000 | East in the grid, in millimetres; for `wgs84-geo` the longitude in 10^-8 degree. South of the equator a northing has the false northing. |
| `placed.points[].north` | integer, -10000000000000 to 10000000000000 | North in the grid, or the latitude, in that unit. |
| `placed.points[].isUsed` | true or false | Whether the sheet is placed by it. |
| `placed.offMm` | integer, 0 to 10000000000000 | The largest distance of a point from its place, in millimetres, without one that does not fit. |
| `placed.by` | `file` | The file states where it lies. |
| `placed.crs` | text, at most 200 characters | Name of the coordinate system of the file. |
| `margin` | list of object, 4 to 4 entries or null | Corners of what is kept of the sheet, in turn; null for all of it. |
| `isWhiteClear` | true or false | Whether white is see-through. |
| `picture` | object | The placed sheet as map tiles, in `sheet.pmtiles` beside this file. |
| `picture.bytes` | integer, above 0 | Size, in bytes. |
| `picture.sha256` | text, matching `^[0-9a-f]{64}$` | SHA-256 of the archive. |
| `picture.minZoom` | integer, 0 to 24 | First zoom of its tiles. |
| `picture.maxZoom` | integer, 0 to 24 | Last zoom of its tiles. |
| `picture.pixelMm` | integer, 1 to 1000000000 | Ground under one pixel of the sheet, in millimetres. |
| `picture.extentE7` | object | The box around it, on WGS 84. |
| `picture.extentE7.minLonE7` | integer, -1800000000 to 1800000000 | West edge, in 10^-7 degree. |
| `picture.extentE7.minLatE7` | integer, -900000000 to 900000000 | South edge, in 10^-7 degree. |
| `picture.extentE7.maxLonE7` | integer, -1800000000 to 1800000000 | East edge, in 10^-7 degree. |
| `picture.extentE7.maxLatE7` | integer, -900000000 to 900000000 | North edge, in 10^-7 degree. |
