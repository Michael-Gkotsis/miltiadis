/**
 * A viewshed by rays over hills, its window and its walk, on one thread (M2 plan 5.1, 5.5): the time of a
 * radius of 800 cells, that of sight lines to every cell of some rows, and what radii of 800 and 2,000 cells
 * take in samples and cells.
 *
 * @remarks
 * Owns: the hills, made from integers alone so that every process has the same.
 * Does not own: the kernels (`tk_window_build`, `tk_viewshed_r2_sector`,
 * `tk_viewshed_r3_rows`); sharing the sectors out among
 * workers (`jobs/`).
 * Runs in: Node 24 and 26 only.
 */
import { sha256, toHex } from '@miltiadis/domain';
import { COUNTERS, FIXED_BYTES, SIZES, VIEWSHED_PARAMS } from '@miltiadis/domain/layout';
import { PAGE, sharedTables } from '@miltiadis/terrain';
import {
  createTerrainMemory,
  scratchOffset,
  STATUS,
  u16At,
  u8At,
  writeRecord,
  type KernelInstance,
} from '@miltiadis/terrain/kernels';
import type { CounterCase, TimedCase } from '../registry.ts';
import { attachKernels } from './kernels.ts';

const TILE = 512;
/** Tiles on a side of the frame; four different ones repeat over it. */
const SIDE = 8;
const COLS = TILE * SIDE;
const OWN_TILES = 4;
const SECTORS = 4;

/** Hills in the memory of one worker, and the viewshed asked for on them. */
export interface HillsState {
  readonly kernels: KernelInstance;
  readonly params: number;
  readonly call: Readonly<Record<string, number>>;
  readonly rows: number;
  readonly out: Uint8Array;
}

/** Hills that meet at the edges of the tiles, and a viewshed of `radius` cells in the middle of them. */
export const hillsAround = (radius: number) => async (): Promise<HillsState> => {
  const across = 2 * radius + 1;
  const cells = across * across;
  const memory = createTerrainMemory({
    poolBlocks: OWN_TILES,
    heapPages: Math.ceil((9 * cells + 4096) / SIZES.wasmPageBytes),
  });
  if (!memory.ok) throw new Error(`bench: ${memory.error.code}`);
  const kernels = await attachKernels(memory.value);
  const fold = (at: number, length: number): number => {
    const within = at % (2 * length);
    return within < length ? within : 2 * length - within;
  };
  for (let tile = 0; tile < OWN_TILES; tile += 1) {
    const at = FIXED_BYTES + tile * SIZES.poolBlockBytes;
    const values = u16At(memory.value, at, TILE * TILE);
    for (let i = 0; i < values.length; i += 1) {
      const x = (tile % 2) * TILE + (i % TILE);
      const y = (tile >> 1) * TILE + (i - (i % TILE)) / TILE;
      values[i] = 11 * fold(x + 2 * y, 256) + 5 * fold(3 * x + y, 128) + ((i * 7) & 15);
    }
  }
  const tables = sharedTables(memory.value);
  for (let page = 0; page < SIDE * SIDE; page += 1) {
    const [x, y] = [page % SIDE, (page - (page % SIDE)) / SIDE];
    tables.pageWords[page] = PAGE.resident | (2 * ((x % 2) + 2 * (y % 2)));
  }
  const blk = FIXED_BYTES + OWN_TILES * SIZES.poolBlockBytes;
  const out = blk + 4 * cells;
  const ranks = out + 4 * cells;
  const middle = COLS / 2;
  const call = {
    groundPage: 0,
    surfacePage: 0xffff_ffff,
    canopyPage: 0xffff_ffff,
    cols: COLS,
    rows: COLS,
    cellMm: 1000,
    flags: 1,
    obsCol: middle,
    obsRow: middle,
    eyeMm: 2000,
    radiusCells: radius,
    winCol: middle - radius,
    winRow: middle - radius,
    winCols: across,
    winRows: across,
    sectorsPerOctant: SECTORS,
    blk,
    out,
    ranks,
    obj: ranks + 256,
  };
  return {
    kernels,
    params: scratchOffset(kernels.workerIndex),
    call,
    rows: across,
    out: u8At(memory.value, out, 4 * cells),
  };
};

function run({ kernels, params, call, rows, out }: HillsState): number {
  const { exports, ctx, memory } = kernels;
  writeRecord(memory, params, VIEWSHED_PARAMS, { ...call, end: rows });
  const built = exports.tk_window_build(ctx, params);
  writeRecord(memory, params, VIEWSHED_PARAMS, { ...call, end: 8 * SECTORS });
  if (built !== STATUS.ok || exports.tk_viewshed_r2_sector(ctx, params) !== STATUS.ok) {
    throw new Error('bench: the viewshed was refused');
  }
  return out[0] ?? 0;
}

const checksum = ({ out }: HillsState): string => toHex(sha256(out.slice()));

const SUMS = {
  800: '778bbe6ad6f7d040628640a32f6d29c2c3af9575ef26ecb90faef2c1c22c1234',
  2000: '46c562a33dad9b9a960f59592e0d0944e7cab2b98cae03a274fcde71fbe14c94',
} as const;
/** What the budgets call the two radii, with cells of 1 m. */
const NAMES = { 800: 'terrain.viewshed.r2-800m', 2000: 'terrain.viewshed.r2-2km' } as const;

/** One exact count of a whole viewshed; the harness compares the first one. */
const counted = (
  radius: keyof typeof SUMS,
  name: string,
  slot: 'r2Samples' | 'r2Cells' | 'windowCells',
): CounterCase<HillsState> => ({
  kind: 'counter',
  id: `${NAMES[radius]}.${name}`,
  budgetIds: [`${NAMES[radius]}.${name}`],
  runtime: 'node',
  kernelSet: 'wasm',
  unit: name,
  expectedChecksum: SUMS[radius],
  setup: hillsAround(radius),
  run,
  checksum,
  counters: ({ kernels }) => ({
    [slot]: kernels.counters[COUNTERS[slot]] ?? 0,
    r2HorizonUpdates: kernels.counters[COUNTERS.r2HorizonUpdates] ?? 0,
  }),
});

const timed: TimedCase<HillsState> = {
  kind: 'timed',
  id: 'terrain.viewshed.r2-800m.one-thread',
  budgetIds: ['terrain.viewshed.r2-800m.one-thread'],
  runtime: 'node',
  kernelSet: 'wasm',
  unit: 'ms',
  expectedChecksum: SUMS[800],
  setup: hillsAround(800),
  run,
  checksum,
  toValue: (latencyMs) => latencyMs,
};

/** One of this many rows is answered by sight lines; all of them take seconds. */
const R3_EVERY = 64;
/** The exact method: a sight line to each cell of 26 rows of the same viewshed. */
const exact: TimedCase<HillsState> = {
  ...timed,
  id: 'terrain.viewshed.r3-800m',
  budgetIds: ['terrain.viewshed.r3-800m'],
  expectedChecksum: 'fd637246d8c5b2d8fa6e45a4815f10dd5a513029d3221a730950d5ebc3bf49d7',
  run({ kernels, params, call, rows, out }) {
    const { exports, ctx, memory } = kernels;
    // The sight lines add the curvature themselves, so the window has none.
    writeRecord(memory, params, VIEWSHED_PARAMS, { ...call, flags: 0, end: rows });
    let status = exports.tk_window_build(ctx, params);
    for (let first = 0; first < rows; first += R3_EVERY) {
      const chunk = { first, end: first + 1, targetMm: 0xffff_ffff, margins: call['obj'] ?? 0 };
      writeRecord(memory, params, VIEWSHED_PARAMS, { ...call, ...chunk });
      status ||= exports.tk_viewshed_r3_rows(ctx, params);
    }
    if (status !== STATUS.ok) throw new Error('bench: the sight lines were refused');
    return out[0] ?? 0;
  },
};

export const viewshedCases = [
  counted(800, 'samples', 'r2Samples'),
  counted(800, 'cells', 'r2Cells'),
  counted(800, 'window-cells', 'windowCells'),
  counted(2000, 'samples', 'r2Samples'),
  counted(2000, 'cells', 'r2Cells'),
  timed,
  exact,
];
