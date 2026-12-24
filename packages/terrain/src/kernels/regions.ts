/**
 * What each kernel call reads and writes, from its parameters alone (M2 plan 3.9).
 *
 * @remarks
 * Owns: `regionsOf`, the one list of ranges by kernel: the TypeScript set refuses calls whose ranges touch,
 * and a capture saves exactly these.
 * Does not own: the records (`@miltiadis/domain/layout`); whether the ranges lie in the memory.
 * Runs in: every runtime that runs kernels. No DOM, no Node imports.
 */
import {
  LOS_PAIR,
  LOS_PARAMS,
  PYRAMID_PARAMS,
  PYRAMID_RESULT,
  TILE_CODEC_PARAMS,
  UPSAMPLE_PARAMS,
} from '@miltiadis/domain/layout';
import type { KernelName } from './kernel-set.ts';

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
const MARGIN_BYTES = 64;

const losRegions = (read: ReadField): CallRegions => ({
  inputs: [
    { offset: read(LOS_PARAMS.pairs), bytes: read(LOS_PARAMS.count) * LOS_PAIR.BYTES },
    { offset: read(LOS_PARAMS.margins), bytes: MARGIN_BYTES },
  ],
  outputs: [{ offset: read(LOS_PARAMS.out), bytes: read(LOS_PARAMS.outBytes) }],
});

const OF_KERNEL: Readonly<Record<KernelName, (read: ReadField) => CallRegions>> = {
  tileDecode: codecRegions,
  tileFilter: codecRegions,
  pyramidReduce: (read) => fourTiles(read, PYRAMID_PARAMS),
  tileUpsample: (read) => fourTiles(read, UPSAMPLE_PARAMS),
  losBatch: losRegions,
  losProfile: losRegions,
};

/** What the call of `kernel` with the record at `params` reads and writes; `read` reads that record. */
export function regionsOf(kernel: KernelName, params: number, read: ReadField): CallRegions {
  const { inputs, outputs } = OF_KERNEL[kernel](read);
  return { inputs: [{ offset: params, bytes: PARAMS_BYTES[kernel] }, ...inputs], outputs };
}
