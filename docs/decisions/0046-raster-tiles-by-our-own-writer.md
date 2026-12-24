---
status: accepted
date: 2026-12-24
decision-makers: Michael Gkotsis (owner)
source: M1 plan sections 1.5 (change 1), 4.9 and 9.3 (no DR or PA id)
---
# Write raster tiles and their archives with our own PMTiles writer

## Context and Problem Statement
GDAL's PMTiles driver writes vector tiles only (shared decisions 3.7). Display elevation, and imagery, need a second tool in the pack builder. Which one?

## Considered Options
- Our own raster tiler and PMTiles version 3 writer in `tools`.
- The external `pmtiles convert`.

## Decision Outcome
Chosen option: "our own writer", because elevation must be encoded tile by tile after the warp in any case, a single-threaded integer writer is reproducible by construction (SIM-GEO-06), and it adds no further pinned binary. GDAL still writes the two vector archives. Imagery is cut by `gdal raster tile` and packed by our writer.

`pmtiles convert` is the recorded fallback if the writer is found to have a format fault.

### Consequences
- Good, because the same inputs give the same bytes.
- Bad, because the PMTiles format is ours to get right.

### Confirmation
Every build is read back with the `pmtiles` reader that the application uses (`verify`); `packages/tools/src/pack/raster.test.ts` covers the tiler and the hashes.
