# Terrain pack commands

The command line of the terrain pack builder (`packages/packs/`) and the made-up inputs of the fixture packs.

## Runs in
Node 24 and 26 only, never in the application. The GDAL is the pinned one of `ci/gdal.sh`, or a planner's own.

## Public interface
- `pnpm tools pack build --config <file> --out <folder> [--work <dir>] [--keep-work] [--gdal-bin <dir>]`: exit 0 built, 1 a step failed, 2 wrong arguments or configuration. GDAL is that of `--gdal-bin`, else `MILTIADIS_GDAL_BIN`, else `PATH`. `packages/packs/src/config.ts` is the format of the configuration.
- `pnpm tools pack verify <pack>` (every tile read, every hash computed again) and `pack info <pack>` (the data card).
- `pnpm tools pack grid`, with the options of `build`: only the files of `grid/`. `pack dump-grid <file> [--tile L/x/y]`: what a grid file says of itself, or the heights of one tile.
- `pnpm tools pack synth-grid --seed <n> --cells <n> --out <dir>`: a made-up area of any size without GDAL. `T-synth-20k` of the plans is `--seed 1 --cells 20480`; it is never committed.
- `pnpm tools pack area`: the pack of a row of an areas file. `packs/make.sh` runs it, after fetching public data (`packs/README.md`).
- `pnpm tools pack synth-inputs --seed <n> --out <dir>`: the synthetic inputs and configuration of the fixture. With `--analytic` in place of the seed: those of `fixture-analytic`, whose heights follow from formulas.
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
`@miltiadis/packs` (the builder), `domain`. Never `app`.

## Test
`pnpm exec vitest run --project tools packages/tools/src/pack`. The tests that run GDAL are skipped where there is none: run `bash ci/gdal.sh install` first.

## Decisions
- ADR-0006: the terrain pack builder. ADR-0044: a planner builds packs with a GDAL they install.
- ADR-0045, ADR-0046: the pack format and our raster writer. ADR-0054: which GDAL.
