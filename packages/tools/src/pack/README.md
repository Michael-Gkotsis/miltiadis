# Terrain pack builder

Builds a `.tpack` folder from elevation rasters, vector data and optional imagery, with a GDAL of 3.8 or newer: the pinned one of `ci/gdal.sh`, or a planner's own.

## Runs in
Node 24 and 26 only, never in the application. GDAL programs are started one at a time, only through `gdal/runner.ts`, with no network.

## Public interface
- `pnpm tools pack build --config <file> --out <folder> [--work <dir>] [--keep-work] [--gdal-bin <dir>]`: exit 0 built, 1 a step failed, 2 wrong arguments or configuration. GDAL is that of `--gdal-bin`, else `MILTIADIS_GDAL_BIN`, else `PATH`. `config.ts` is the format of the configuration.
- `pnpm tools pack verify <pack>` (every tile read, every hash computed again) and `pack info <pack>` (the data card).
- `pnpm tools pack grid`, with the options of `build`: only the files of `grid/`. `pack dump-grid <file> [--tile L/x/y]`: what a grid file says of itself, or the heights of one tile.
- `pnpm tools pack synth-grid --seed <n> --cells <n> --out <dir>`: a made-up area of any size without GDAL. `T-synth-20k` of the plans is `--seed 1 --cells 20480`; it is never committed.
- `pnpm tools pack area`: the pack of a row of an areas file. `packs/make.sh` runs it, after fetching public data (`packs/README.md`).
- `pnpm tools pack synth-inputs --seed <n> --out <dir>`: the synthetic inputs and configuration of the fixture. With `--analytic` in place of the seed: those of `fixture-analytic`, whose heights follow from formulas.
- Steps, in the order of `pipeline.ts`: `validate`, `frame`, `dem-utm`, `grid` (`steps/grid.ts` and `grid/`), `contours`, `basemap`, `elevation`, `imagery`, `magnetic`, `manifest` (hashes, data card, licence notices, build report, then `manifest.json`), `verify`.
- GDAL 3.11 is needed for imagery and for elevation with holes.
- The public sample pack is built from `packs/sample-public-01.json`; its data card and the procedure that fetches its inputs are `packs/sample-public-01.md`. Neither pack nor inputs are committed.
- The fixture pack is `packages/app/e2e/fixtures/packs/fixture-tiny.tpack`, fictional terrain for the tests of the application, with `fixture-tiny.landmarks.json` beside it. `pnpm golden:update` (`golden-update.ts`) is its only writer.

## Run it with the pinned GDAL
On Linux x86_64, from the root of the repository (no container is used):

```bash
bash ci/gdal.sh install
pnpm tools pack build --config <file> --out <name>.tpack --gdal-bin "$(bash ci/gdal.sh bin)"
```

The formats are [the configuration](../../../../docs/formats/pack-build-config-v1.md) and [the folder and its hashes](../../../../docs/formats/terrain-pack-layout-and-hashes.md).

## Depends on / must not import
`domain` (geodesy, the manifest and its parser, the PMTiles bytes), `terrain` (the grid file format and the tile kernels, built by `pnpm kernels:build`), `../pmtiles/` (writer, deflate, file source), `pmtiles` (the reader), `zod/mini`. Never `app`.

## Invariants
- The same inputs and the same GDAL give the same bytes in every file but `build-report.json`.
- The content hash is over decoded tiles (`content-hash.ts`), so it does not depend on a system's deflate.
- `manifest.json` is written last, and removed when `verify` finds a fault: a folder without it is an unfinished build.
- Display elevation is a picture. Its filled holes never reach `dem_utm.tif`, from which the grid is made.
- A build never writes into a folder that holds a manifest.

## Test
`pnpm exec vitest run --project tools packages/tools/src/pack`. The tests that run GDAL are skipped where there is none: run `bash ci/gdal.sh install` first.

## Decisions
- ADR-0006: the terrain pack builder. ADR-0044: a planner builds packs with a GDAL they install.
- ADR-0045, ADR-0046: the pack format and our raster writer. ADR-0054: which GDAL.
