# `domain/src/geo`: geodesy on WGS 84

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
- The polar grid (outside 80 S to 84 N) is out of scope: `mgrs.polar`.

## Files
| File | Holds |
|---|---|
| `geodetic.ts` | `Geodetic`, `GeoError`, the valid range, the wrap of longitudes |
| `ellipsoid.ts` | WGS 84 and its series constants, as literals |
| `transverse-mercator.ts` | Forward and inverse projection with convergence and point scale |
| `utm.ts` | Zones with the exceptions of Norway and Svalbard, bands, UTM coordinates |
| `mgrs.ts` | References: format and parse |
| `geodesic.ts` | Length and direction of the shortest line, and the end of a line |
| `area.ts` | Area and perimeter of a polygon, and whether it crosses itself |
| `bearing.ts` | The bearing brands, their conversions, whole degrees and mils |
| `magnetic/` | The magnetic declination by the World Magnetic Model 2025, and its coefficients |
| `pack-frame.ts` | The frame of a terrain pack: grid millimetres, the box in degrees, the convergence plane and the scale error |
| `mgrs-grid.ts` | The lines and labels of the MGRS grid over a map view |

## Hot paths
`tmForward`, `tmInverse`, `gridMmFromGeodetic` and `geodeticFromGridMm` write into the caller's array and return a `GeoStatus`: they allocate nothing. `mgrsGridLines` writes into the caller's buffers and grows them when they are too small. The other functions return a `Result`.
