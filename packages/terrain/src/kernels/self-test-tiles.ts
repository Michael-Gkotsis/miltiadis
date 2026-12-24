/**
 * Known answers of the kernels that work on tiles, for the self-test (M2 plan 4.17; IMP-01).
 *
 * @remarks
 * Owns: the cases, in a fixed order, and their results. A new kernel adds a case here.
 * Does not own: the other steps of the self-test (`self-test.ts`); correctness beyond these few cells
 * (the vectors in `crates/kernels-check/vectors/`).
 * Runs in: every runtime that runs kernels. No DOM, no Node imports.
 *
 * Every case works on tiles of 16 by 16 cells in the worker's scratch, so that the step costs microseconds.
 */
import { imul } from '@miltiadis/domain';
import {
  PYRAMID_PARAMS,
  PYRAMID_RESULT,
  TILE_CODEC_PARAMS,
  UPSAMPLE_PARAMS,
} from '@miltiadis/domain/layout';
import { scratchOffset, u16At, u32At, u8At, writeRecord } from '../memory/views.ts';
import { STATUS } from './abi.generated.ts';
import type { KernelSet } from './kernel-set.ts';
import type { WorkerBlock } from './load.ts';
import { crc32Ts } from './ts/crc32.ts';
import { PREDICTOR } from './ts/tile-codec.ts';

const COLS = 16;
const CELLS = COLS * COLS;
const TILE_BYTES = 2 * CELLS;

/** A DEFLATE stream with dynamic codes: the tile whose cell `i` is `i * i mod 1,000`, packed by Python's zlib after predictor 2. */
const PACKED =
  '5d8cb111c2300c4583e1908e0274141414141414141c47414183466004366014b14146c80a6cc008acc008c85662642bcabf2fbd6f35613a9b2f57ebcd76b73f9cce9786cb7afb41988fd9691173cb65e06e902c42f2c888923ccd8926624caeec03422f23945aff0589bf4f5fa18126f2f9bf5642dc51ef2257e9fc63fd6e521ce4a6aa50cd233f40e690142baeeb60102d8290396092600e340105b7350623983a72047f5f390eb422da2a13ec5de445c2b6e36af903';
/** CRC-32 of what each case writes, in the order of the cases. */
const EXPECTED = ['c7dc7ffe fd59b8d', 'efbf9a8d fd59b8d', 'e9d96f21 7965276b', '7f1fb512 27b18249'];

/** What each case gives, as CRC-32 in hex; a status other than 0 gives its number. */
export function tileCases(set: KernelSet, worker: WorkerBlock): string[] {
  const { memory, ctx } = worker;
  const params = scratchOffset(worker.workerIndex);
  const result = params + 256;
  const tile = (n: number): number => params + 1024 + n * 1024;
  const heights = u16At(memory, tile(0), CELLS);
  // Slopes with a cell without data in each row, so that predictor, mean and interpolation have work.
  for (let i = 0; i < CELLS; i += 1) {
    heights[i] = i % 17 === 5 ? 0xffff : (imul(i % COLS, 37) + imul(i >> 4, 211)) & 0xfff;
  }
  const crcOf = (offset: number, bytes: number): string =>
    crc32Ts(u8At(memory, offset, bytes)).toString(16);
  const answer = (status: number, ...offsets: number[]): string =>
    status === STATUS.ok
      ? [
          ...offsets.map((offset) => crcOf(offset, TILE_BYTES)),
          crcOf(result, PYRAMID_RESULT.BYTES),
        ].join(' ')
      : `status ${String(status)}`;
  u32At(memory, result, PYRAMID_RESULT.BYTES / 4).fill(0);

  const codec = { cols: COLS, cellBytes: 2, dstBytes: TILE_BYTES };
  writeRecord(memory, params, TILE_CODEC_PARAMS, {
    ...codec,
    src: tile(0),
    srcBytes: TILE_BYTES,
    dst: tile(1),
    codec: PREDICTOR.gradientSplit,
  });
  const filtered = answer(set.tileFilter(ctx, params), tile(1));

  const packed = u8At(memory, tile(2), PACKED.length / 2);
  for (let i = 0; i < packed.length; i += 1) {
    packed[i] = Number.parseInt(PACKED.slice(2 * i, 2 * i + 2), 16);
  }
  writeRecord(memory, params, TILE_CODEC_PARAMS, {
    ...codec,
    src: tile(2),
    srcBytes: packed.length,
    dst: tile(3),
    codec: 0x10 + PREDICTOR.gradientSplit,
    staging: tile(4),
  });
  const decoded = answer(set.tileDecode(ctx, params), tile(3));

  writeRecord(memory, params, PYRAMID_PARAMS, {
    dst: tile(5),
    result,
    cols: COLS,
    cellBytes: 2,
    swSrc: tile(0),
    swBase: 100,
    seSrc: tile(0),
    seBase: 5000,
    seShift: 1,
    neSrc: tile(0),
    neBase: -300,
  });
  const reduced = answer(set.pyramidReduce(ctx, params), tile(5));

  writeRecord(memory, params, UPSAMPLE_PARAMS, {
    dst: tile(6),
    result,
    cols: COLS,
    cellBytes: 2,
    steps: 2,
    col0: 58,
    row0: 7,
    lastCol: 2 * COLS - 1,
    lastRow: COLS - 1,
    swSrc: tile(0),
    seBase: 700,
    nwShift: 255,
    neShift: 255,
  });
  const upsampled = answer(set.tileUpsample(ctx, params), tile(6));
  return [filtered, decoded, reduced, upsampled];
}

/** Whether every case gives its known answer. */
export const tilesPass = (set: KernelSet, worker: WorkerBlock): boolean =>
  tileCases(set, worker).every((found, i) => found === EXPECTED[i]);
