# Format: pack build configuration (version 1)

The JSON file that `pnpm tools pack build --config <file>` reads: the area, the input files and their
licences. The schema is `PackBuildConfig` in `packages/tools/src/pack/config.ts`; only `tools` reads it.

A whole example is [the sample pack's](../../packs/sample-public-01.json). `pnpm tools pack synth-inputs`
writes another, with its inputs.

## Fields

Every object is strict: an unknown key is refused. All fields are required unless said otherwise.

| Field | Value |
|---|---|
| `kind`, `schemaVersion` | `"pack-build-config"`, `1` |
| `id` | 3 to 48 characters: lower-case letters, digits and single hyphens. Stays the same when rebuilt |
| `name` | 1 to 120 characters, shown to the planner |
| `description` | Up to 2,000 characters |
| `fictional` | `true` for synthetic terrain; the status bar says so |
| `builtOn` | `YYYY-MM-DD`; also the date the magnetic declination is computed for |
| `extent` | `minLon`, `minLat`, `maxLon`, `maxLat` in WGS 84 degrees; latitude from -80 to 84 |
| `utmZone` | `"auto"` (the zone of the centre) or 1 to 60 |
| `elevation` | One source or more; a later one lies over an earlier one |
| `vector` | One source with its `layers` |
| `imagery` | A source with `format` (`"webp"`, `"jpeg"` or `"png"`), or `null` |
| `contours` | `intervalM` (metres, whole), `indexEvery` (every how many contours is an index one), `fromCellM` (cell of the smoothed raster the contours are cut from, metres) |
| `demStepInv` | Optional, 64: steps of 1/64 m in the display elevation. A power of two up to 256 |
| `licence` | Licence of the pack, the text of the manifest |

### A source

| Field | Value |
|---|---|
| `path` | A file GDAL reads; a relative path starts at the folder of the configuration |
| `title` | Up to 200 characters |
| `licence` | Up to 120 characters |
| `attribution` | Up to 300 characters: the notice the licence asks to show |
| `verticalDatum` | Elevation only, such as `EPSG:3855` |
| `acquiredOn` | Elevation only: `YYYY-MM-DD` or `null` |

### A vector layer

`vector.layers` maps a layer name (`^[a-z][a-z0-9_]{0,31}$`) to `sql` (an SQLite `SELECT` over the input,
with `ORDER BY`) and `minZoom` (8 to 15). The SQL returns the geometry and the attributes.

The application draws these layers and reads these attributes; other layers are stored and not drawn.

| Layer | Geometry | Attributes |
|---|---|---|
| `landcover` | Polygon | `class`: wood, scrub, field, open, built, rock, sand, wetland |
| `water` | Polygon | none read |
| `waterway` | Line | `class` (`river` is drawn wider), `intermittent` |
| `road` | Line | `class`: motorway, primary, secondary, minor, track, path; `bridge`, `tunnel`, `name`, `ref` |
| `building` | Polygon | none |
| `place` | Point | `class`: city, town, village, hamlet, peak; `name`, `name_el`, `name_en`, `ele_m` |

The builder writes a `boundary` layer itself, the outline of the frame.

## Rules across fields

A configuration that breaks one is `pack.config-invalid`, naming the field (exit status 2).

- Each minimum of `extent` is below its maximum.
- All elevation sources name one vertical datum.
- At most 15 vector layers, none named `boundary`.
- Each `sql` holds `ORDER BY`.
- The distinct notices of all sources, joined, take at most 400 characters.
- No path starts with `/vsi` (GDAL's virtual file systems reach archives and the network).

The `validate` step then refuses an input that GDAL cannot read or place on the earth (`pack.input-invalid`).
The SQL is run as written: it is the text of the person who builds the pack.
