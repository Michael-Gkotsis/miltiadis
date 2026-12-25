/**
 * What each kernel call reads and writes, from its parameters alone (M2 plan 3.9).
 *
 * @remarks
 * Owns: `regionsOf`, the one list of ranges by kernel: the TypeScript set refuses calls whose ranges touch,
 * and a capture saves exactly these.
 * Does not own: the records (`@miltiadis/domain/layout`); whether the ranges lie in the memory.
 * Runs in: every runtime that runs kernels. No DOM, no Node imports.
 */
import { GRID_TILE_CELLS } from '@miltiadis/domain';
import {
  CLASSIFY_PARAMS,
  CLASSIFY_RESULT,
  EXPOSURE_PARAMS,
  EXPOSURE_VIEW,
  LOS_PAIR,
  LOS_PARAMS,
  PYRAMID_PARAMS,
  PYRAMID_RESULT,
  SAMPLE_OUT,
  SAMPLE_PARAMS,
  SLOPE_PARAMS,
  SLOPE_RESULT,
  TILE_CODEC_PARAMS,
  UPSAMPLE_PARAMS,
  VIEWSHED_PARAMS,
} from '@miltiadis/domain/layout';
import { i32At } from '../memory/views.ts';
import type { KernelName } from './kernel-set.ts';
import type { WasmMemory } from './wasm-types.ts';

/** A range of the shared memory. */
export interface Region {
  readonly offset: number;
  readonly bytes: number;
}

/** The ranges of one call; the record itself is the first input. */
export interface CallRegions {
  readonly inputs: readonly Region[];
  readonly outputs: readonly Region[];
}

/** Reads a field of the record by its byte offset, unsigned. */
export type ReadField = (field: number) => number;

/** The record of each kernel, for its size. */
export const PARAMS_BYTES: Readonly<Record<KernelName, number>> = {
  tileDecode: TILE_CODEC_PARAMS.BYTES,
  tileFilter: TILE_CODEC_PARAMS.BYTES,
  pyramidReduce: PYRAMID_PARAMS.BYTES,
  tileUpsample: UPSAMPLE_PARAMS.BYTES,
  losBatch: LOS_PARAMS.BYTES,
  losProfile: LOS_PARAMS.BYTES,
  windowBuild: VIEWSHED_PARAMS.BYTES,
  viewshedR2: VIEWSHED_PARAMS.BYTES,
  viewshedR3: VIEWSHED_PARAMS.BYTES,
  classify: CLASSIFY_PARAMS.BYTES,
  slope: SLOPE_PARAMS.BYTES,
  profile: SAMPLE_PARAMS.BYTES,
  samplePoints: SAMPLE_PARAMS.BYTES,
  exposure: EXPOSURE_PARAMS.BYTES,
};

const codecRegions = (read: ReadField): CallRegions => ({
  inputs: [{ offset: read(TILE_CODEC_PARAMS.src), bytes: read(TILE_CODEC_PARAMS.srcBytes) }],
  outputs: [{ offset: read(TILE_CODEC_PARAMS.dst), bytes: read(TILE_CODEC_PARAMS.dstBytes) }],
});

/** One tile from up to four of the same size; offset 0 stands for a tile without cells. */
const fourTiles = (
  read: ReadField,
  record: typeof PYRAMID_PARAMS | typeof UPSAMPLE_PARAMS,
): CallRegions => {
  const cols = read(record.cols);
  const bytes = cols * cols * read(record.cellBytes);
  const sources = [record.swSrc, record.seSrc, record.nwSrc, record.neSrc].map(read);
  return {
    inputs: [...new Set(sources)]
      .filter((offset) => offset !== 0)
      .map((offset) => ({ offset, bytes })),
    outputs: [
      { offset: read(record.dst), bytes },
      { offset: read(record.result), bytes: PYRAMID_RESULT.BYTES },
    ],
  };
};

/** Bytes of the margins, one word for each source rank. */
export const MARGIN_BYTES = 64;

const losRegions = (read: ReadField): CallRegions => ({
  inputs: [
    { offset: read(LOS_PARAMS.pairs), bytes: read(LOS_PARAMS.count) * LOS_PAIR.BYTES },
    { offset: read(LOS_PARAMS.margins), bytes: MARGIN_BYTES },
  ],
  outputs: [{ offset: read(LOS_PARAMS.out), bytes: read(LOS_PARAMS.outBytes) }],
});

/** The parts of the window of a viewshed. */
export interface ViewParts {
  /** Height of what blocks, for each cell. */
  readonly blocking: Region;
  /** What stands there, or the ground. */
  readonly under: Region;
  /** Largest source rank of each tile that the window touches. */
  readonly ranks: Region;
  /** The texels. */
  readonly out: Region;
}

/** The `ViewshedParams.targetMm` of a call that asks for no classes. */
export const NO_TARGET = 0xffff_ffff;

/** Bit 2 of `ViewshedParams.flags`: the window holds the highest of each cell, and the ground beside it. */
const HIGHEST = 4;

/** The parts of the window that the record at `read` describes. */
export function viewParts(read: ReadField): ViewParts {
  const [cols, rows] = [read(VIEWSHED_PARAMS.winCols), read(VIEWSHED_PARAMS.winRows)];
  const cells = cols * rows;
  const tilesOf = (first: number, count: number): number =>
    ((first + count - 1) >> 9) - (first >> 9) + 1;
  const tiles =
    tilesOf(read(VIEWSHED_PARAMS.winCol), cols) * tilesOf(read(VIEWSHED_PARAMS.winRow), rows);
  const underBytes = (read(VIEWSHED_PARAMS.flags) & HIGHEST) === 0 ? 1 : 4;
  return {
    blocking: { offset: read(VIEWSHED_PARAMS.blk), bytes: 4 * cells },
    under: { offset: read(VIEWSHED_PARAMS.obj), bytes: underBytes * cells },
    ranks: { offset: read(VIEWSHED_PARAMS.ranks), bytes: tiles },
    out: { offset: read(VIEWSHED_PARAMS.out), bytes: 4 * cells },
  };
}

/** The points of a call and the answers; a profile has two points, its ends. */
const sampleRegions = (read: ReadField, points: number): CallRegions => ({
  inputs: [{ offset: read(SAMPLE_PARAMS.points), bytes: 8 * points }],
  outputs: [
    { offset: read(SAMPLE_PARAMS.out), bytes: read(SAMPLE_PARAMS.count) * SAMPLE_OUT.BYTES },
  ],
});

/** A viewshed in a count of observers: its texels, and where they lie in the area. */
export interface ExposureView {
  readonly texels: Region;
  readonly cols: number;
  readonly rows: number;
  readonly col: number;
  readonly row: number;
}

/** The viewsheds that the record at `read` names. The records themselves must lie in the memory. */
export function exposureViews(memory: WasmMemory, read: ReadField): ExposureView[] {
  // No records lie anywhere, also not at an offset that no word can have.
  if (read(EXPOSURE_PARAMS.viewCount) === 0) return [];
  const words = EXPOSURE_VIEW.BYTES / 4;
  const records = i32At(
    memory,
    read(EXPOSURE_PARAMS.views),
    read(EXPOSURE_PARAMS.viewCount) * words,
  );
  return Array.from({ length: read(EXPOSURE_PARAMS.viewCount) }, (_, i) => {
    const signed = (field: number): number => records[i * words + field / 4] ?? 0;
    const [cols, rows] = [signed(EXPOSURE_VIEW.cols) >>> 0, signed(EXPOSURE_VIEW.rows) >>> 0];
    return {
      texels: { offset: signed(EXPOSURE_VIEW.texels) >>> 0, bytes: 4 * cols * rows },
      cols,
      rows,
      col: signed(EXPOSURE_VIEW.col),
      row: signed(EXPOSURE_VIEW.row),
    };
  });
}

const OF_KERNEL: Readonly<Record<KernelName, (read: ReadField) => CallRegions>> = {
  tileDecode: codecRegions,
  tileFilter: codecRegions,
  pyramidReduce: (read) => fourTiles(read, PYRAMID_PARAMS),
  tileUpsample: (read) => fourTiles(read, UPSAMPLE_PARAMS),
  losBatch: losRegions,
  losProfile: losRegions,
  windowBuild: (read) => {
    const { blocking, under, ranks, out } = viewParts(read);
    return { inputs: [], outputs: [blocking, under, ranks, out] };
  },
  viewshedR2: (read) => {
    const { blocking, under, ranks, out } = viewParts(read);
    return { inputs: [blocking, under, ranks], outputs: [out] };
  },
  viewshedR3: (read) => {
    const { blocking, under, ranks, out } = viewParts(read);
    const margins = { offset: read(VIEWSHED_PARAMS.margins), bytes: MARGIN_BYTES };
    const more = read(VIEWSHED_PARAMS.targetMm) === NO_TARGET ? [] : [margins];
    return { inputs: [blocking, under, ranks, ...more], outputs: [out] };
  },
  classify: (read) => {
    const count = read(CLASSIFY_PARAMS.count);
    return {
      inputs: [
        { offset: read(CLASSIFY_PARAMS.texels), bytes: 4 * count },
        { offset: read(CLASSIFY_PARAMS.margins), bytes: MARGIN_BYTES },
      ],
      outputs: [
        { offset: read(CLASSIFY_PARAMS.out), bytes: count },
        { offset: read(CLASSIFY_PARAMS.result), bytes: CLASSIFY_RESULT.BYTES },
      ],
    };
  },
  slope: (read) => ({
    inputs: [],
    outputs: [
      { offset: read(SLOPE_PARAMS.dst), bytes: GRID_TILE_CELLS * GRID_TILE_CELLS },
      { offset: read(SLOPE_PARAMS.result), bytes: SLOPE_RESULT.BYTES },
    ],
  }),
  profile: (read) => sampleRegions(read, 2),
  samplePoints: (read) => sampleRegions(read, read(SAMPLE_PARAMS.count)),
  // The texels stand in the records of the viewsheds (`exposureViews`), so a capture adds them itself.
  exposure: (read) => ({
    inputs: [
      {
        offset: read(EXPOSURE_PARAMS.views),
        bytes: read(EXPOSURE_PARAMS.viewCount) * EXPOSURE_VIEW.BYTES,
      },
      { offset: read(EXPOSURE_PARAMS.margins), bytes: MARGIN_BYTES },
    ],
    outputs: [
      {
        offset:
          read(EXPOSURE_PARAMS.out) + 4 * read(EXPOSURE_PARAMS.first) * read(EXPOSURE_PARAMS.cols),
        bytes:
          4 *
          (read(EXPOSURE_PARAMS.end) - read(EXPOSURE_PARAMS.first)) *
          read(EXPOSURE_PARAMS.cols),
      },
    ],
  }),
};

/** What the call of `kernel` with the record at `params` reads and writes; `read` reads that record. */
export function regionsOf(kernel: KernelName, params: number, read: ReadField): CallRegions {
  const { inputs, outputs } = OF_KERNEL[kernel](read);
  return { inputs: [{ offset: params, bytes: PARAMS_BYTES[kernel] }, ...inputs], outputs };
}
