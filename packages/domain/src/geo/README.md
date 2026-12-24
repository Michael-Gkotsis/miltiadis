# `domain/src/geo`: geodesy on WGS 84, with ED50 and the Greek Grid beside it

Projection, references and bearings for the map, the measuring tools and the pack builder. Everything here is exported from `@miltiadis/domain`; there is one implementation for the application and for Node (M1 plan 2.3, 4.2 to 4.8).

## Units and conventions
- Positions are degrees, latitude north positive and longitude east positive. Distances are metres.
- UTM: scale 0.9996, false easting 500,000 m, false northing 10,000,000 m in the southern hemisphere.
- True bearing = grid bearing + convergence. Convergence is positive east of the central meridian in the northern hemisphere.
- Magnetic bearing = true bearing - declination. Declination is positive east.
- Bearings, convergence and declination are whole numbers of 2^-32 turns, each kind a brand of its own; the brands are made in `bearing.ts` only.
- Grid millimetres are whole numbers from the south-western corner of a pack's frame, in the zone and hemisphere that the frame names, whatever the true zone of the point is.

## References
- A reference uses the point's true zone, whatever zone a terrain pack is forced into. An edge belongs to the zone east of it and the band north of it.
- Digits are truncated from the unrounded coordinate, so a reference names the cell that contains the point. Systems built on GEOTRANS round to the millimetre first and name the next metre for a point less than 0.5 mm below it. Changing this rule is the owner's decision.
- References on ED50 have the same letters for the 100 km squares as on WGS 84. Only grids on Clarke 1866, Clarke 1880 and Bessel 1841 shift the row letters by ten (NGA.STND.0037, appendix C; the code of GEOTRANS), and ED50 is on International 1924. This was not compared with a printed Greek sheet.
- The polar grid (outside 80 S to 84 N) is out of scope: `mgrs.polar`.

## Datums
Everything in the application is on WGS 84. ED50 and GGRS87 exist only in the text of a reference, in typed coordinates, in the grid lines of the map and on map sheets. Both transformations are approximate: three translations of the geocentric coordinates, without a height. The accuracy is the one that the EPSG registry (12.029) states; nothing here measured it.

| System | Projection | Transformation to WGS 84 | Accuracy | Area by EPSG | Used within |
|---|---|---|---|---|---|
| WGS 84 MGRS | UTM, WGS 84 | none | none lost | world | 80 S to 84 N |
| ED50 MGRS | UTM (EPSG:23034, 23035), International 1924 | EPSG:1133: -87, -98, -121 m | 10 m | 17 countries and territories of western Europe, Greece among them | 34 to 72 N, 10 W to 32 E |
| Greek Grid TM87 | EPSG:2100: 24 E, 0.9996, 500,000 m, GRS 1980 | EPSG:1272: -199.87, 74.79, 246.62 m | 1 m | Greece, onshore | 34 to 42 N, 19 to 29.9 E |

- The registry also has EPSG:1140 for Greece alone (-84, -95, -130 m). It rests on 2 stations and states 44 m, so EPSG:1133, from 85 stations, is used.
- The rectangles of the last column are wider than the areas of EPSG: they take in Gavdos, Kastellorizo and the sea, and with them places in countries that EPSG does not name. Outside them the answer is `geo.out-of-area`.
- The zone and band of a reference follow from the degrees of its own datum, so on ED50 zones 34 and 35 meet about 55 m west of the 24th meridian of WGS 84.
- Coordinates of the Greek Grid are rounded to the nearest metre, not truncated: they are a point and not the name of a cell.
- What a person types under the coordinate reference setting is read by `parseReferenceText`: latitude and longitude are on WGS 84 whatever the system is, because phones and GPS units give WGS 84, and may name no other datum. `parseCoordinateText` reads degrees on the datum of the grid it is given, as the margin of a map sheet prints them.
- The system of the setting also sets the grid of a grid bearing and of a distance on the grid (`referenceGridLeg`). Grid north of the Greek Grid lies up to some degrees from that of UTM: near 24 E, 38 N it is 1.84 degrees (33 mils) west of grid north of zone 34.

## Files
| File | Holds |
|---|---|
| `geodetic.ts` | `Geodetic`, `GeoError`, the valid range, the wrap of longitudes |
| `ellipsoid.ts` | WGS 84, GRS 1980 and International 1924 with their series constants, as literals |
| `datum.ts` | ED50 and GGRS87: their transformations to WGS 84, accuracies and areas |
| `transverse-mercator.ts` | Forward and inverse projection with convergence and point scale, for UTM and the Greek Grid |
| `crs.ts` | The grids of map sheets, the systems of the coordinate reference setting, and a position as text |
| `coordinate-text.ts` | Reading typed MGRS, easting and northing, and degrees, for a map sheet or under the setting |
| `utm.ts` | Zones with the exceptions of Norway and Svalbard, bands, UTM coordinates |
| `mgrs.ts` | References: format and parse |
| `geodesic.ts` | Length and direction of the shortest line, and the end of a line |
| `area.ts` | Area and perimeter of a polygon, and whether it crosses itself |
| `bearing.ts` | The bearing brands, their conversions, the bearing and length of a line on a grid, whole degrees and mils |
| `magnetic/` | The magnetic declination by the World Magnetic Model 2025, and its coefficients |
| `pack-frame.ts` | The frame of a terrain pack: grid millimetres, the box in degrees, the convergence plane and the scale error |
| `mgrs-grid.ts` | The lines and labels of the grid of a system over a map view |

## Hot paths
`tmForward`, `tmInverse`, `datumFromWgs84`, `wgs84FromDatum`, `gridFromGeodetic`, `geodeticFromGrid`, `gridMmFromGeodetic` and `geodeticFromGridMm` write into the caller's array and return a `GeoStatus`: they allocate nothing, except that `gridFromGeodetic` allocates where it has to find the zone. `mgrsGridLines` and `referenceGridLines` write into the caller's buffers and grow them when they are too small. The other functions return a `Result`.
