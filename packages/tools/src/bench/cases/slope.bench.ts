/**
 * The slope bands of one tile of hills, with the tiles around it, on one thread (M2 plan 5.1, 5.5).
 *
 * @remarks
 * Owns: the call. Does not own: the hills (`viewshed.bench.ts`); the kernel (`tk_slope_band_tile`).
 * Runs in: Node 24 and 26 only.
 */
import { sha256, toHex } from '@miltiadis/domain';
import { COUNTERS, SLOPE_PARAMS } from '@miltiadis/domain/layout';
import { STATUS, writeRecord } from '@miltiadis/terrain/kernels';
import type { CounterCase, TimedCase } from '../registry.ts';
import { hillsAround, type HillsState } from './viewshed.bench.ts';

/** Cells of a tile, one byte each. */
const TILE_BYTES = 512 * 512;

function run({ kernels, params, call, out }: HillsState): number {
  const { exports, ctx, memory } = kernels;
  const { cols = 0, cellMm = 0, out: dst = 0, ranks: result = 0 } = call;
  const place = { groundPage: 0, cols, rows: cols, cellMm, tileCol: 3, tileRow: 4 };
  writeRecord(memory, params, SLOPE_PARAMS, { ...place, dst, result });
  if (exports.tk_slope_band_tile(ctx, params) !== STATUS.ok) {
    throw new Error('bench: the slope tile was refused');
  }
  return out[0] ?? 0;
}

const shared = {
  runtime: 'node',
  kernelSet: 'wasm',
  expectedChecksum: '3d4d84e14e50e95103c51debece96d15976d15e3d88e41c4d589bed2c732b325',
  // Room for more than a tile of bytes.
  setup: hillsAround(300),
  run,
  checksum: ({ out }: HillsState): string => toHex(sha256(out.slice(0, TILE_BYTES))),
} as const;

const timed: TimedCase<HillsState> = {
  ...shared,
  kind: 'timed',
  id: 'terrain.slope.tile',
  budgetIds: ['terrain.slope.tile'],
  unit: 'ms',
  toValue: (latencyMs) => latencyMs,
};

const counted: CounterCase<HillsState> = {
  ...shared,
  kind: 'counter',
  id: 'terrain.slope.tile.cells',
  budgetIds: ['terrain.slope.tile.cells'],
  unit: 'cells',
  counters: ({ kernels }) => ({ slopeCells: kernels.counters[COUNTERS.slopeCells] ?? 0 }),
};

export const slopeCases = [counted, timed];
