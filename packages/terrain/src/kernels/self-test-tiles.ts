/**
 * Known answers of the kernels that work on tiles, for the self-test (M2 plan 4.17; IMP-01).
 *
 * @remarks
 * Owns: the cases, in a fixed order, and their results. A new kernel adds a case here.
 * Does not own: the other steps of the self-test (`self-test.ts`); correctness beyond these few cells
 * (the vectors in `crates/kernels-check/vectors/`).
 * Runs in: every runtime that runs kernels. No DOM, no Node imports.
 *
 * The cases of the tile kernels work on tiles of 16 by 16 cells in the worker's scratch, those of the sight
 * lines and of the viewshed on tiles without cells of their own, so that the step costs microseconds.
 */
import { imul } from '@miltiadis/domain';
import {
  CLASSIFY_PARAMS,
  CLASSIFY_RESULT,
  EXPOSURE_PARAMS,
  EXPOSURE_VIEW,
  LOS_OUT,
  LOS_PAIR,
  LOS_PARAMS,
  PARTS,
  PYRAMID_PARAMS,
  PYRAMID_RESULT,
  SAMPLE_OUT,
  SAMPLE_PARAMS,
  SIZES,
  SLOPE_PARAMS,
  SLOPE_RESULT,
  TILE_CODEC_PARAMS,
  UPSAMPLE_PARAMS,
  VIEWSHED_PARAMS,
} from '@miltiadis/domain/layout';
import { i32At, scratchOffset, u16At, u32At, u8At, writeRecord } from '../memory/views.ts';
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
/** The word of a page whose cells all have the value in its low bits (`cache/page-table.ts`). */
const CONSTANT_PAGE = 0x4000_0000;
/** CRC-32 of what each case writes, in the order of the cases. */
const EXPECTED = [
  'c7dc7ffe fd59b8d',
  'efbf9a8d fd59b8d',
  'e9d96f21 7965276b',
  '7f1fb512 27b18249',
  'adac6e41',
  'cc792a75',
  '112d3f94',
  '66ebc860',
  '6ff19aa6',
  '1713568b 59dd304a',
  '3436344d',
  '644aee70 acbda168',
  'c63f015a',
  '1ed4ca5f',
];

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

  const { profile, sights } = losCases(set, worker);
  return [
    ...[filtered, decoded, reduced, upsampled, sights, profile],
    ...viewCases(set, worker),
    ...surfaceCases(set, worker),
  ];
}

/** Cells on a side of the frame of one tile that the sight lines cross, 10 m each. */
const FRAME = 512;

/**
 * Gives tile `tile` of the level one height, in centimetres, and what stands on it 2 m.
 *
 * THREAD: the tiles are constant pages of the plane of highest cells at the finest level. No pack uses
 * them, since the highest and the only cell are the same there, and every worker writes the same words, so
 * it does not matter that others test at the same time.
 */
function setTile({ memory }: WorkerBlock, tile: number, groundCm: number, rank: number): void {
  const word = u32At(memory, PARTS.pageTable.offset, PARTS.pageTable.count);
  const setPage = (page: number, value: number, sourceRank: number): void => {
    i32At(memory, PARTS.pageBase.offset, PARTS.pageBase.count)[page] = 0;
    u8At(memory, PARTS.pageShift.offset, PARTS.pageShift.count)[page] = 0;
    u8At(memory, PARTS.pageSourceRank.offset, PARTS.pageSourceRank.count)[page] = sourceRank;
    word[page] = CONSTANT_PAGE + value;
  };
  setPage(PAGES.groundPage + tile, groundCm, rank);
  setPage(PAGES.surfacePage + tile, 8, 2);
}

/** The pages of `setTile`. */
const PAGES = {
  groundPage: SIZES.tilesPerPlane,
  surfacePage: 3 * SIZES.tilesPerPlane,
  canopyPage: 0xffff_ffff,
} as const;

/**
 * Two sight lines both ways over even ground with something 2 m high on it, and the profile of the second.
 */
function losCases(set: KernelSet, worker: WorkerBlock): { sights: string; profile: string } {
  const { memory, ctx } = worker;
  const params = scratchOffset(worker.workerIndex);
  const [pairs, margins, out] = [params + 256, params + 512, params + 1024];
  setTile(worker, 0, 10_000, 1);
  u32At(memory, margins, 16).forEach((_, rank, words) => {
    words[rank] = 100 * (rank + 1);
  });
  // From low eyes the second line is hidden, from high ones the first is free.
  writeRecord(memory, pairs, LOS_PAIR, {
    bx: 511,
    by: 300,
    eyeAMm: 9000,
    tgtBMm: 7000,
    eyeBMm: 1700,
    tgtAMm: 2100,
  });
  writeRecord(memory, pairs + LOS_PAIR.BYTES, LOS_PAIR, {
    ax: 100,
    ay: 511,
    bx: 87,
    eyeAMm: 1700,
    tgtBMm: 2000,
    eyeBMm: 12_000,
    tgtAMm: 9000,
  });
  const call = {
    margins,
    cols: FRAME,
    rows: FRAME,
    cellMm: 10_000,
    ...PAGES,
    flags: 1,
  };
  const answer = (status: number, bytes: number): string =>
    status === STATUS.ok
      ? crc32Ts(u8At(memory, out, bytes)).toString(16)
      : `status ${String(status)}`;
  const outBytes = 4 * LOS_OUT.BYTES;
  writeRecord(memory, params, LOS_PARAMS, { ...call, pairs, count: 2, out, outBytes });
  const sights = answer(set.losBatch(ctx, params), outBytes);
  const profileBytes = 8 * FRAME;
  writeRecord(memory, params, LOS_PARAMS, {
    ...call,
    pairs: pairs + LOS_PAIR.BYTES,
    count: 1,
    out,
    outBytes: profileBytes,
  });
  return { sights, profile: answer(set.losProfile(ctx, params), profileBytes) };
}

/**
 * A window over two tiles, the eastern one 4 m higher and of another source, and what is seen in it from a
 * low eye beside the step, but for a part in the west: by rays, by sight lines, and the classes of the latter
 * for another target.
 */
function viewCases(set: KernelSet, worker: WorkerBlock): string[] {
  const { memory, ctx } = worker;
  setTile(worker, 0, 10_000, 1);
  setTile(worker, 1, 10_400, 3);
  const params = scratchOffset(worker.workerIndex);
  const [radius, across] = [9, 19];
  const cells = across * across;
  const blk = params + 1024;
  const [out, obj] = [blk + 4 * cells, blk + 8 * cells];
  const call = {
    ...PAGES,
    cols: 2 * FRAME,
    rows: FRAME,
    cellMm: 100_000,
    flags: 3,
    obsCol: 508,
    obsRow: 100,
    eyeMm: 700,
    radiusCells: radius,
    limLx: -1000,
    limLy: 301,
    limRx: -1000,
    limRy: -299,
    winCol: 508 - radius,
    winRow: 100 - radius,
    winCols: across,
    winRows: across,
    blk,
    obj,
    ranks: obj + cells,
    out,
    sectorsPerOctant: 2,
  };
  const answer = (status: number, offset: number, bytes: number): string =>
    status === STATUS.ok
      ? crc32Ts(u8At(memory, offset, bytes)).toString(16)
      : `status ${String(status)}`;
  writeRecord(memory, params, VIEWSHED_PARAMS, { ...call, end: across });
  const window = answer(set.windowBuild(ctx, params), blk, 9 * cells + 2);
  writeRecord(memory, params, VIEWSHED_PARAMS, { ...call, end: 16 });
  const byRays = answer(set.viewshedR2(ctx, params), out, 4 * cells);
  const [result, margins, classes] = [params + 256, params + 512, blk + 10 * cells];
  u32At(memory, margins, 16).forEach((_, rank, words) => {
    words[rank] = 100 * (rank + 1);
  });
  writeRecord(memory, params, VIEWSHED_PARAMS, { ...call, end: across, targetMm: 1500, margins });
  const bySights = answer(set.viewshedR3(ctx, params), out, 4 * cells);
  writeRecord(memory, params, CLASSIFY_PARAMS, {
    texels: out,
    count: cells,
    out: classes,
    result,
    targetMm: 3700,
    margins,
  });
  const status = set.classify(ctx, params);
  const tally = answer(status, result, CLASSIFY_RESULT.BYTES);
  // The same viewshed three times, over two edges of an area of 24 by 20 cells and in its middle.
  const [views, area] = [params + 640, classes + cells + 1];
  [
    [-4, -2],
    [3, 1],
    [11, 8],
  ].forEach(([col = 0, row = 0], i) => {
    const place = { texels: out, cols: across, rows: across, col, row };
    writeRecord(memory, views + i * EXPOSURE_VIEW.BYTES, EXPOSURE_VIEW, place);
  });
  const [areaCols, areaRows] = [24, 20];
  writeRecord(memory, params, EXPOSURE_PARAMS, {
    views,
    viewCount: 3,
    out: area,
    cols: areaCols,
    rows: areaRows,
    first: 0,
    end: areaRows,
    targetMm: 3700,
    margins,
  });
  const counted = answer(set.exposure(ctx, params), area, 4 * areaCols * areaRows);
  return [window, byRays, bySights, `${answer(status, classes, cells)} ${tally}`, counted];
}

/**
 * The slope bands of a tile of which three rows lie on the frame, beside one that is 4 m higher; a line over
 * the step between the two; three points.
 */
function surfaceCases(set: KernelSet, worker: WorkerBlock): string[] {
  const { memory, ctx } = worker;
  setTile(worker, 0, 10_000, 1);
  setTile(worker, 1, 10_400, 3);
  const params = scratchOffset(worker.workerIndex);
  const [points, result, out] = [params + 256, params + 512, params + 1024];
  const answer = (status: number, offset: number, bytes: number): string =>
    status === STATUS.ok
      ? crc32Ts(u8At(memory, offset, bytes)).toString(16)
      : `status ${String(status)}`;
  const level = { ...PAGES, cols: 2 * FRAME, cellMm: 5000 };
  writeRecord(memory, params, SLOPE_PARAMS, {
    groundPage: level.groundPage,
    cols: level.cols,
    rows: 3,
    cellMm: level.cellMm,
    dst: out,
    result,
  });
  const status = set.slope(ctx, params);
  // The rows beyond the frame are all alike.
  const slope = `${answer(status, out, 4 * FRAME)} ${answer(status, result, SLOPE_RESULT.BYTES)}`;
  const at = FRAME * level.cellMm;
  i32At(memory, points, 6).set([at - 9000, 7777, at + 6001, 2_000_123, at + 1, 0]);
  const call = { ...level, rows: FRAME, points, out };
  writeRecord(memory, params, SAMPLE_PARAMS, { ...call, count: 33 });
  const profile = answer(set.profile(ctx, params), out, 33 * SAMPLE_OUT.BYTES);
  writeRecord(memory, params, SAMPLE_PARAMS, { ...call, count: 3 });
  return [slope, profile, answer(set.samplePoints(ctx, params), out, 3 * SAMPLE_OUT.BYTES)];
}

/** Whether every case gives its known answer. */
export const tilesPass = (set: KernelSet, worker: WorkerBlock): boolean =>
  tileCases(set, worker).every((found, i) => found === EXPECTED[i]);
