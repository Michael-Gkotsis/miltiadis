# Format: pack build configuration (version 1)

The JSON file that `pnpm tools pack build --config <file>` reads: the area, the input files and their
licences. The schema is `PackBuildConfig` in `packages/packs/src/config.ts`; only the builder reads it.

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
| `imagery` | A source with `format` (`"webp"`, `"jpeg"` or `"png"`), or `null`. Optional `under`: paths of more pictures with as many colours, which lie under it, the lowest first; the manifest gives the hash of the one on top |
| `contours` | `intervalM` (metres, whole), `indexEvery` (every how many contours is an index one), `fromCellM` (cell of the smoothed raster the contours are cut from, metres) |
| `quality` | Optional, `"smaller"`: `"exact"` keeps every pixel of the pictures and the finest worthwhile cells of the heights ([ADR-0088](../decisions/0088-exact-packs-beside-smaller-ones.md)) |
| `demStepInv` | Optional, 64: steps of 1/64 m in the display elevation. A power of two up to 256 |
| `grid` | Optional, `null`: the [heights for analysis](#the-analysis-grid). Without it the pack only shows a map |
| `licence` | Licence of the pack, the text of the manifest |
| `originals` | Optional: the files behind the inputs, which may be converted copies of them. `isKept` (whether the pack holds a copy of each) and `sets`, each with `of` (the source: `elevation-1`, `vector`, `imagery`, `dsm`, …), an optional `name` for the first file, an optional `said` (what the planner said of the files, as in the manifest), `files`, the main one first, and an optional `isLeftOut` for files that the pack holds no copy of whatever `isKept` says. The manifest then gives their hashes in place of those of the inputs |

### A source

| Field | Value |
|---|---|
| `path` | A file GDAL reads; a relative path starts at the folder of the configuration |
| `title` | Up to 200 characters |
| `licence` | Up to 120 characters |
| `attribution` | Up to 2,000 characters: the notice the licence asks to show |
| `verticalDatum` | Elevation only, such as `EPSG:3855` |
| `acquiredOn` | Elevation only: `YYYY-MM-DD` or `null` |

### The analysis grid

| Field | Value |
|---|---|
| `verticalErrorMm` | Vertical error of the elevation, and of `dsm`, as a root-mean-square error, whole millimetres above 0; the largest of several sources. An LE90 figure is divided by 1.6449 |
| `verticalErrorBasis` | `"rmse"`, `"le90-converted"` or `"declared-by-user"` |
| `frameCellMm` | Optional, `"auto"`: cell of level 0, one of 125, 250, 500, 1000, 2000, … 64000. Auto takes 1 m, the data's own when that is finer, or the finest that fits |
| `dsm`, `canopy`, `landcover` | Optional, `null`: a source (below, without `verticalDatum` and `acquiredOn`) of one band, with an optional `under` as for pictures. Heights of the surface in metres on the vertical datum of the elevation; heights of trees above ground in metres; whole codes 0 to 254 |
| `objects` | Optional: [buildings and woods with estimated heights](../design/buildings-and-woods.md), for the surface where `dsm` has no height. `buildings`: a source with `sql`, a `SELECT` of outlines with the columns `height` (metres) and `floors`, `NULL` where not known; or `null` for only the trees of `canopy`. `typicalMm` (optional, 8000): the height of a building with neither. `floorMm` (optional, 3000): the height of one floor. A height is at most 63,500 |
| `classes` | The meaning of each code of `landcover`: `code`, `key`, `label`. Empty exactly without `landcover` |

The data keeps the largest cell of that ladder that is at most 1.1 times its own: 30 m data lies in cells of 32 m, 25 m data in cells of 16 m. A plane has at most 16,384 tiles over all levels, so a pack of about 50 km fits 1 m and one of 100 km fits 2 m. Finer data in a larger pack is refused, unless `frameCellMm` asks for the coarser cell; it is then averaged. With `objects` the data is kept in cells of 4 m or less, or 8 m in a `smaller` pack above 50 by 50 km; coarser heights are drawn onto them as a curve.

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
- An `exact` pack takes `webp` or `png` pictures, which lose nothing.
- At most 15 vector layers, none named `boundary`.
- Each `sql` holds `ORDER BY`.
- The distinct notices of all sources, joined, take at most 2,000 characters.
- `grid.objects` has outlines in `buildings`, or `grid.canopy` is there, or both.
- `grid.classes` is there exactly when `grid.landcover` is.
- No path starts with `/vsi` (GDAL's virtual file systems reach archives and the network).

The `validate` step then refuses an input that GDAL cannot read or place on the earth (`pack.input-invalid`).
The SQL is run as written: it is the text of the person who builds the pack.
