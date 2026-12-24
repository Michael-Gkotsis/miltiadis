# M1: the unverified items of the plan, answered

For the milestone report (M1 plan 13.2 and exit item M01-X09). The plan marked these **[U]**: assumed, to
be settled by the task that needed them. "Cloud VM" means the build machine, with no graphics processor;
nothing on this page is from the reference laptop or from Windows.

| Item | Answer | Settled by |
|---|---|---|
| GDAL 3.13 option names for PMTiles and raster tiling | Fixed against GDAL 3.13.4, and two builds give the same bytes. See below | T10, T11 |
| Reads `pmtiles` 4.5.0 issues before the first tile | One read of 16,384 bytes for each archive (header and root directory); 3 on the fixture pack. Leaf directories are read when needed | T12, T13, T22 |
| MapLibre 6 hillshade paint properties | Used and working: `hillshade-illumination-anchor`, `-illumination-direction`, `-exaggeration`, `-shadow-color`, `-highlight-color`, `-accent-color` | T14 |
| MapLibre 6 per-source tile cache options | **Not settled**: none is used, so none was checked. MapLibre's own cache is left as it is | |
| Local fonts for Greek at small sizes | MapLibre draws Greek from the bundled Inter with no glyph files; seen by eye in software rendering only (ADR-0051) | T14 |
| Dependency tree of `pmtiles` | One package, `fflate` 0.8.4 (`docs/security/audit-2026-12-11.md`, addendum M01-T09) | T09 |
| Precision of the published WMM test table | Declination is printed to 0.01°; all 100 rows agree within 0.005°. The declination formed from the table's north and east field agrees within 2e-6°, its yearly change within 0.5e-6° | T06 |
| Pack-open time on the owner's disk | **Not measured.** It waits for the run on the laptop (budget 2,000 ms) | T23, T25 |

## GDAL options as used

- Vector archives: `ogr2ogr -f PMTiles` with `-dsco` `NAME`, `MINZOOM`, `MAXZOOM`, `CONF` (JSON with a
  zoom range for each layer), `MAX_SIZE` and `MAX_FEATURES`. The last two are needed: by default the
  driver drops features from a tile above 500,000 bytes or 200,000 features, silently and with status 0.
- Imagery: `gdal raster tile --tiling-scheme WebMercatorQuad --convention xyz --min-zoom --max-zoom
  --tile-size 256 --output-format PNG|WEBP|JPEG --resampling bilinear --overview-resampling average
  --skip-blank --webviewer none --num-threads 1`.
- Holes: `gdal raster fill-nodata --max-distance 100`, which needs GDAL 3.11.
- `ogr2ogr` refuses `-spat_srs` together with `-sql`, so `-spat` is used for longitude and latitude input
  only; `-clipdst` always.

OpenStreetMap `.pbf` and projected vector input were not tried (T10).

## The risks that carried a [U] (plan 13.1)

- Risk 2, GDAL's vector writer: kept, with the two limits above. No fallback was needed.
- Risk 5, local fonts: kept; glyph files stay the fallback.
- Risk 12, the tile protocol on the main thread: not measured on the laptop; no change was made.
- Risk 13, `gdal raster tile` and `geotiff`: `geotiff` is not used; GDAL writes raw floats that the tiler
  reads.
