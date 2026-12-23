---
status: accepted
date: 2026-12-09
decision-makers: Michael Gkotsis (owner)
source: DR-6
---
# Build terrain packs offline with a command-line builder; the app only reads packs

## Context and Problem Statement
The application must work offline and stay small, yet it needs a vector basemap, display elevation and analysis grids for a training area. Where does the heavy reprojection and tiling happen?

## Decision Drivers
- Heavy reprojection and tiling should stay out of the app.
- The app should stay small and offline.

## Considered Options
- Terrain packs built offline by a command-line builder (GDAL) into a vector basemap PMTiles file, a display elevation PMTiles file, and analysis grids (bare earth, surface, land cover, obstacles) in UTM.
- GDAL inside the app.

## Decision Outcome
Chosen option: "a command-line pack builder (GDAL)", because heavy reprojection and tiling stay out of the app, which only reads packs.

### Consequences
- The pack builder is part of `tools`, offline and command-line. In-app import still supports a GeoTIFF already in UTM for quick high-resolution patches.
- Line of sight takes two layers: bare earth for the ground and a surface or obstruction layer for what blocks the view (design proposal, outdated defaults).
- Contours are generated in the builder as vector tiles so they match the analysis grid exactly.
- Amendment PA-3 refines the decision with a tiled, quantised grid store with a pyramid (ADR-0019). GDAL's PMTiles driver is vector only, so raster basemap and elevation tiles need a second tool in the builder (shared decisions 3.7).

### Confirmation
No check exists at M0. From M1: the pack builder runs on a public sample area and the map opens the pack with the network disconnected.

## Pros and Cons of the Options
### Offline builder
- Good, because the app stays small and offline.

### GDAL inside the app
- Bad, because it is a large native dependency.

## More Information
Source: DR-6 of the [design proposal](sources/design-proposal-2026-12-09.md), approved by the owner on 9 December 2026. Refined by ADR-0019 (PA-3). The source gives no separate decision drivers or consulted and informed parties.
