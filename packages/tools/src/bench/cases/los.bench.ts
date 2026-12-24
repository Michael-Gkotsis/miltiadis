/**
 * One sight line of 2,000 cells over hills, both ways, on tiles that lie in the pool (M2 plan 5.1, 5.5):
 * its time, and the steps that it takes.
 *
 * @remarks
 * Owns: the hills, made from integers alone so that every process has the same.
 * Does not own: the kernel (`tk_los_batch`).
 * Runs in: Node 24 and 26 only.
 */
import { sha256, toHex } from '@miltiadis/domain';
import {
  COUNTERS,
  FIXED_BYTES,
  LOS_OUT,
  LOS_PAIR,
  LOS_PARAMS,
  SIZES,
} from '@miltiadis/domain/layout';
import { seededInts } from '@miltiadis/domain/testing';
import { PAGE, sharedTables } from '@miltiadis/terrain';
import {
  scratchOffset,
  STATUS,
  u16At,
  u32At,
  u8At,
  writeRecord,
  type KernelInstance,
} from '@miltiadis/terrain/kernels';
import type { CounterCase, TimedCase } from '../registry.ts';
import { attachKernels } from './kernels.ts';

const TILE = 512;
const TILES = 4;
const COLS = TILE * TILES;

interface State {
  readonly kernels: KernelInstance;
  readonly params: number;
  readonly out: Uint8Array;
}

/** Four elevation tiles in a row and one pair, 2,000 cells apart, that see each other. */
async function setup(): Promise<State> {
  const kernels = await attachKernels();
  const { memory, workerIndex } = kernels;
  const ints = seededInts(0x6c6f_7332);
  const fold = (at: number, length: number): number => {
    const within = at % (2 * length);
    return within < length ? within : 2 * length - within;
  };
  const tables = sharedTables(memory);
  for (let tile = 0; tile < TILES; tile += 1) {
    const cells = u16At(memory, FIXED_BYTES + tile * SIZES.poolBlockBytes, TILE * TILE);
    for (let i = 0; i < cells.length; i += 1) {
      const x = tile * TILE + (i % TILE);
      const y = (i - (i % TILE)) / TILE;
      cells[i] = 9 * fold(x + 2 * y, 311) + 5 * fold(y + 40, 173) + ints.below(4);
    }
    tables.pageWords[tile] = PAGE.resident | (2 * tile);
  }
  const params = scratchOffset(workerIndex);
  const [margins, pairs, out] = [params + 256, params + 512, params + 1024];
  u32At(memory, margins, 16).fill(300);
  // High enough that the walk goes to its end.
  const [ax, ay, bx, by] = [10, 20, 2010, 400];
  const above = { eyeAMm: 60_000, tgtBMm: 50_000, eyeBMm: 60_000, tgtAMm: 50_000 };
  writeRecord(memory, pairs, LOS_PAIR, { ax, ay, bx, by, ...above });
  const outBytes = 2 * LOS_OUT.BYTES;
  writeRecord(memory, params, LOS_PARAMS, {
    pairs,
    count: 1,
    out,
    outBytes,
    margins,
    cols: COLS,
    rows: TILE,
    cellMm: 1000,
    groundPage: 0,
    surfacePage: 0xffff_ffff,
    canopyPage: 0xffff_ffff,
    flags: 3,
  });
  return { kernels, params, out: u8At(memory, out, outBytes) };
}

function run({ kernels, params, out }: State): number {
  if (kernels.exports.tk_los_batch(kernels.ctx, params) !== STATUS.ok) {
    throw new Error('bench: the sight line was refused');
  }
  return out[0] ?? 0;
}

const checksum = ({ out }: State): string => toHex(sha256(out.slice()));
const EXPECTED = '62f558ee0c63509a4f960621e6d2628ebba3d2149204bb02e7a513737a523ccc';

/** The same timing under the budget of the reference machine and under the ratio against the base. */
const pointTimed = (id: string): TimedCase<State> => ({
  kind: 'timed',
  id,
  budgetIds: [id],
  runtime: 'node',
  kernelSet: 'wasm',
  unit: 'ms',
  expectedChecksum: EXPECTED,
  setup,
  run,
  checksum,
  toValue: (latencyMs) => latencyMs,
});

const pointSteps: CounterCase<State> = {
  kind: 'counter',
  id: 'terrain.los.point-2km.steps',
  budgetIds: ['terrain.los.point-2km.steps'],
  runtime: 'node',
  kernelSet: 'wasm',
  unit: 'steps',
  expectedChecksum: EXPECTED,
  setup,
  run,
  checksum,
  counters: ({ kernels }) => ({
    losSteps: kernels.counters[COUNTERS.losSteps] ?? 0,
    cursorTileSwitches: kernels.counters[COUNTERS.cursorTileSwitches] ?? 0,
  }),
};

export const losCases = [
  pointSteps,
  pointTimed('terrain.los.point-2km'),
  pointTimed('terrain.los.point-2km.p50'),
];
