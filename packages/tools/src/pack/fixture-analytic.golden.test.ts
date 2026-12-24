/**
 * The golden of the analysis grid (M2 plan 10.1, 10.4): `fixture-analytic` built with a real GDAL and
 * read back cell by cell against the formulas. It is skipped, with a note, where no GDAL is installed.
 */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { GRID_TILE_CELLS } from '@miltiadis/domain';
import { analyticPackCell, type AnalyticCell } from '@miltiadis/terrain/testing/analytic';
import { expect, onTestFinished, test } from 'vitest';
import { parsePackBuildConfig } from './config.ts';
import { createProcessRunner } from './gdal/process-runner.ts';
import { gdalBin } from './golden-update.ts';
import { GridFile } from './grid/grid-file.ts';
import { builtGridKernels } from './grid/read-layer.ts';
import { buildGrid } from './pipeline.ts';
import { analyticInputs } from './synth-analytic.ts';

/** Over decoded tiles, so they are the same with every GDAL and zlib. */
const CONTENT_HASHES = {
  elevation: '49da5baaff15abab5b7de1e796052d84c90af121084c9c2571ceb3f0004bc14f',
  surface: '3d24d518ef0366901ea1e9936aeff9ce5593b90e1c153663964be564ecc1e136',
  canopy: '6f79a50dc0bda46cef5521420bfff2dc6b932c6d47023380f87a54bdba5d46ed',
  landcover: '7aa4b98f8c18ce5f848af4c9eef042cb04e7df5cd33aa36f5f125bd2310d97e2',
};

/** What a cell of the native level has to hold, by layer; null for no data. */
const EXPECTED: Record<string, (cell: AnalyticCell) => number | null> = {
  elevation: ({ groundCm }) => groundCm,
  surface: ({ groundCm, objectCm }) =>
    groundCm === null ? null : Math.min(254, Math.round(objectCm / 25)),
  canopy: ({ canopyCm }) => canopyCm / 25,
  landcover: ({ landcover }) => landcover,
};

test(
  'every cell of the analysis grid is the height that was put in',
  // Slow: it warps with a real GDAL and reads four grids of 4 million cells.
  { tags: ['determinism', 'slow'], timeout: 120_000 },
  async (context) => {
    const binDir = gdalBin(resolve(import.meta.dirname, '../../../..'));
    context.skip(binDir === undefined, 'no GDAL: run `bash ci/gdal.sh install`');
    const folder = mkdtempSync(join(tmpdir(), 'analytic-'));
    onTestFinished(() => {
      rmSync(folder, { recursive: true, force: true });
    });
    const inputs = join(folder, 'inputs');
    const config = parsePackBuildConfig(readFileSync(analyticInputs(inputs), 'utf8'), inputs);
    if (!config.ok) throw config.error;
    const runner = createProcessRunner({ binDir: binDir ?? '', env: process.env });
    const built = await buildGrid(config.value, {
      runner,
      workDir: join(folder, 'w'),
      outDir: folder,
    });
    if (!built.ok || built.value === null) throw new Error('no grid');

    const { layers } = built.value;
    const hashes = layers.map(({ key, contentHash }) => [key, contentHash]);
    expect(Object.fromEntries(hashes)).toEqual(CONTENT_HASHES);
    const kernels = await builtGridKernels();
    const wrong: string[] = [];
    const files = layers.map(({ key, path }) => ({ key, grid: GridFile.open(path) }));
    // The tiles of level 0 come first in every file, row by row from the south-west.
    for (let tile = 0; tile < 16; tile += 1) {
      const read = files.map(({ key, grid }) => ({
        expected: EXPECTED[key],
        noData: grid.header.noData,
        base: grid.index.bases[tile] ?? 0,
        cells: grid.tile(tile, kernels),
      }));
      for (let at = 0; at < GRID_TILE_CELLS * GRID_TILE_CELLS; at += 1) {
        const col = (tile % 4) * GRID_TILE_CELLS + (at % GRID_TILE_CELLS);
        const row = (tile >> 2) * GRID_TILE_CELLS + Math.floor(at / GRID_TILE_CELLS);
        const cell = analyticPackCell(col, row);
        for (const [i, { expected, noData, base, cells }] of read.entries()) {
          const q = cells[at];
          const value = q === noData ? null : base + (q ?? 0);
          if (value !== expected?.(cell)) {
            wrong.push(`${files[i]?.key ?? ''} ${String(col)}, ${String(row)}: ${String(value)}`);
          }
        }
      }
    }
    for (const { grid } of files) grid.close();
    expect(wrong.slice(0, 5)).toEqual([]);
  },
);
