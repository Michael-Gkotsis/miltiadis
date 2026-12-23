# `domain/src/geo`: geodesy on WGS 84

Projection, references and bearings for the map, the measuring tools and the pack builder. Everything here is exported from `@miltiadis/domain`; there is one implementation for the application and for Node (M1 plan 2.3, 4.2 to 4.8).

## Units and conventions
- Positions are degrees, latitude north positive and longitude east positive. Distances are metres.
- UTM: scale 0.9996, false easting 500,000 m, false northing 10,000,000 m in the southern hemisphere.
- True bearing = grid bearing + convergence. Convergence is positive east of the central meridian in the northern hemisphere.

## Files
| File | Holds |
|---|---|
| `geodetic.ts` | `Geodetic`, `GeoError`, the valid range, the wrap of longitudes |
| `ellipsoid.ts` | WGS 84 and its series constants, as literals |
| `transverse-mercator.ts` | Forward and inverse projection with convergence and point scale |

## Hot paths
`tmForward` and `tmInverse` write into the caller's array and return a `GeoStatus`: they allocate nothing. The other functions return a `Result`.
