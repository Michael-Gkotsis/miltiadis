/**
 * Decoding one elevation tile of a grid file (M2 plan 5.1, 4.12): inflate, joining the bytes, undoing the
 * predictor and the CRC, into a slot of the pool.
 *
 * @remarks
 * Owns: the tile, made from integers alone so that every process has the same, and its packing with
 * Node's zlib as the pack builder packs one.
 * Does not own: the kernel (`tk_tile_decode`) or the format (`@miltiadis/terrain`).
 * Runs in: Node 24 and 26 only.
 */
import { deflateRawSync } from 'node:zlib';
import { sha256, toHex } from '@miltiadis/domain';
import { FIXED_BYTES, SIZES, TILE_CODEC_PARAMS } from '@miltiadis/domain/layout';
import { seededInts } from '@miltiadis/domain/testing';
import { tileBytesOf } from '@miltiadis/terrain';
import {
  COMPRESSOR,
  crc32Ts,
  filterTileTs,
  PREDICTOR,
  scratchOffset,
  STATUS,
  u32At,
  u8At,
} from '@miltiadis/terrain/kernels';
import type { TimedCase } from '../registry.ts';
import { attachKernels } from './kernels.ts';

const COLS = 512;
const BYTES = tileBytesOf(2);

/** Slopes of 1 to 30 % with 3 cm of noise, as a lidar model has them; heights in centimetres. */
function hillTile(): Uint16Array {
  const ints = seededInts(0x7469_6c65);
  const fold = (at: number, length: number): number => {
    const within = at % (2 * length);
    return within < length ? within : 2 * length - within;
  };
  return Uint16Array.from({ length: COLS * COLS }, (_, i) => {
    const x = i % COLS;
    const y = (i - x) / COLS;
    return (
      9 * fold(x + 2 * y, 311) + 21 * fold(y + 40, 173) + 4 * fold(3 * x + y, 97) + ints.below(4)
    );
  });
}

interface State {
  /** One decode; returns the status. */
  readonly decode: () => number;
  readonly slot: Uint8Array;
}

const decodeTile: TimedCase<State> = {
  kind: 'timed',
  id: 'terrain.tile.decode-u16',
  budgetIds: ['terrain.tile.decode-u16'],
  runtime: 'node',
  kernelSet: 'wasm',
  unit: 'ms',
  expectedChecksum: '408b7941d70f6b197a8d3cdbdc1a0a3ba37176337c35c67741ffc79809c5fed6',
  async setup() {
    const { ctx, exports, memory, workerIndex } = await attachKernels();
    const cells = hillTile();
    const payload = deflateRawSync(filterTileTs(cells, PREDICTOR.gradientSplit, COLS), {
      level: 9,
    });
    const params = scratchOffset(workerIndex);
    const src = params + 1024;
    u8At(memory, src, payload.length).set(payload);
    const words = u32At(memory, params, TILE_CODEC_PARAMS.BYTES / 4).fill(0);
    const set = (field: number, value: number): void => {
      words[field / 4] = value;
    };
    set(TILE_CODEC_PARAMS.src, src);
    set(TILE_CODEC_PARAMS.srcBytes, payload.length);
    set(TILE_CODEC_PARAMS.dst, FIXED_BYTES);
    set(TILE_CODEC_PARAMS.dstBytes, BYTES);
    set(TILE_CODEC_PARAMS.staging, src + SIZES.poolBlockBytes + 4096);
    set(TILE_CODEC_PARAMS.cols, COLS);
    set(TILE_CODEC_PARAMS.cellBytes, 2);
    set(TILE_CODEC_PARAMS.codec, PREDICTOR.gradientSplit | (COMPRESSOR.deflate << 4));
    set(TILE_CODEC_PARAMS.checkCrc, 1);
    set(TILE_CODEC_PARAMS.crc, crc32Ts(new Uint8Array(cells.buffer)));
    return {
      decode: () => exports.tk_tile_decode(ctx, params),
      slot: u8At(memory, FIXED_BYTES, BYTES),
    };
  },
  run({ decode, slot }) {
    if (decode() !== STATUS.ok) throw new Error('bench: the tile was refused');
    return slot[0] ?? 0;
  },
  checksum: ({ slot }) => toHex(sha256(slot.slice())),
  toValue: (latencyMs) => latencyMs,
};

export const tileCases = [decodeTile];
