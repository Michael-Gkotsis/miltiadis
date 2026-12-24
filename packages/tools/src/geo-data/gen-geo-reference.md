# How the geodesy reference files are made

The files `packages/domain/fixtures/geo/<name>-reference.v1.csv` hold coordinates, MGRS references, geodesics and polygon areas from other programs, against which the `geo` modules of `@miltiadis/domain` are tested (M1 plan 3.9, 10.2; task M01-T05). They are written once, committed, and listed in `tests/fixtures.lock.json`. No check writes them again. A change of a file is the owner's decision.

## Command

```
python3 packages/tools/src/geo-data/gen-geo-reference.py <folder of GeoConvert> packages/domain/fixtures/geo
```

Written on 23 December 2026, and with more rows on 24 December, with Python 3.13.18. None of the tools is a dependency of the repository; they are installed by hand where the script runs.

| Tool | Version | From | Gives |
|---|---|---|---|
| PROJ | 9.8.1, in pyproj 3.8.0 | PyPI | Easting and northing |
| GeographicLib, C++ | 2.7, `geographiclib-cpp-2.7-hb700be7_0.conda`, SHA-256 `8d05d60178581a7a5f6cd3266cd5172f9cf18c89c8751ca9c76704f7b1b45916` | conda-forge | MGRS references (`GeoConvert`), convergence and scale (`TransverseMercatorProj`) |
| GeographicLib, Python | 2.1 | PyPI | Geodesics and polygons |
| GEOTRANS | in the Python package mgrs 1.7.1 | PyPI | The second opinion on references |

The script stops if PROJ and GeographicLib differ by more than 0.002 mm in a coordinate; they did not.

## Rows

The numbers are the least that the M1 plan asks for (10.2), and the edges, which random points miss, come on top.

- `utm-reference`, 5,012 rows: a lattice of half degrees over 34 to 42 N and 19 to 30 E, in zone 34 and in zone 35; 1,800 random points there; 2,600 anywhere from 80 S to 84 N, up to 6 degrees from the central meridian.
- `mgrs-reference`, 21,674 rows: 12,000 random points over Greece and 8,000 anywhere, first in the file; the edge of every zone and band, of Norway and of Svalbard, each with the points 10^-8 degrees (1.1 mm) before and after it; and points within 2 mm of the corners of 100 km squares.
- `geodesic-reference`: 2,000 lines from 10 m to 200 km, 500 end points, 100 polygons of 3 to 12 corners up to 24 km wide.
- `crs-reference`, 469 rows: ED50 and Greek Grid coordinates; see the next section.

## ED50 and the Greek Grid

```
python3 packages/tools/src/geo-data/gen-crs-reference.py <folder of GeoConvert> packages/domain/fixtures/geo
```

Written on 23 December 2026 with the same tools (task M01-T28). The script reads the parameters from the EPSG registry inside PROJ (12.029) by code: the transformations EPSG:1133 (ED50, 10 m, area with Greece) and EPSG:1272 (GGRS87, 1 m, Greece onshore), the projections EPSG:23034, 23035 and 2100. PROJ 9.8.1 also offers EPSG:1133 first for WGS 84 to ED50 over Greece. The rows are 6 named points, 63 on both sides of 24 degrees east on ED50, and 400 random ones over Greece.

The positions back differ from the first ones by up to 2 mm: the transformations drop the height of up to 61 m that a point of one ellipsoid has over the other. That is how EPSG's two-dimensional variant works, and `datum.ts` does the same.

GeoConvert takes the ED50 metres for WGS 84 ones to write the references. This is right only because both ellipsoids use the same letters, which the file cannot prove; the sources are in the header of `packages/domain/src/geo/mgrs.ts`.

## GEOTRANS and the last metre

GEOTRANS names another cell in 168 rows: 19 of the 20,000 random ones (0.1 %) and 149 of the edges. It rounds coordinates to the millimetre before it truncates them, so a point less than 0.5 mm below a metre line gets the next metre, and beside a square's edge another square. In 4 of the rows, 1.1 mm south of the equator, it takes the point for one on the equator. GeographicLib and our rule truncate the coordinate itself (M1 plan 4.3 and open question 2). `reference.golden.test.ts` checks both counts and that every difference has this reason.
