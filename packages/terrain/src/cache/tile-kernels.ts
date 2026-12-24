/**
 * The kernels that fill a slot, called on the shared memory: decoding a payload, making a tile from coarser
 * ones, and slope bands.
 *
 * @remarks
 * Owns: `TileKernels`, where payload, staging and records lie in the worker's scratch, and the turns in
 * which loads use it.
 * Does not own: the kernels (`crates/`); which set of them is in use (`kernels/fallback.ts`).
 * Runs in: terrain workers, Node. No DOM, no Node imports.
 *
 * INVARIANT: the scratch holds one payload at a time. A load that waits for bytes keeps its turn, so a
 * second load of the same worker starts reading when the first is decoded.
 */
import { cellsAtLevel, GRID_TILE_CELLS, InvariantError, type GridFrame } from '@miltiadis/domain';
import {
  PYRAMID_RESULT,
  SIZES,
  SLOPE_PARAMS,
  SLOPE_RESULT,
  TILE_CODEC_PARAMS,
  UPSAMPLE_PARAMS,
} from '@miltiadis/domain/layout';
import { PAYLOAD_EXCESS_BYTES, tileBytesOf } from '../gridstore/format.ts';
import { STATUS } from '../kernels/abi.generated.ts';
import type { WorkerKernels } from '../kernels/fallback.ts';
import type { ReducedTile } from '../kernels/ts/pyramid.ts';
import type { SlopeBands } from '../kernels/ts/slope.ts';
import type { UpsamplePlace } from '../kernels/ts/upsample.ts';
import { scratchOffset, u32At, u8At, writeRecord } from '../memory/views.ts';

const COLS = GRID_TILE_CELLS;
/** Scratch before the payload: the records of the calls. */
const RECORD_BYTES = 1024;
const RESULT_AT = 512;
/** Room for the longest payload, on a multiple of 8. */
const PAYLOAD_BYTES = SIZES.poolBlockBytes + PAYLOAD_EXCESS_BYTES;

/** A coarse tile in the shared memory; `offset` 0 is one height or value, `base`, for all cells. */
export interface SharedSource {
  readonly offset: number;
  readonly base: number;
  readonly shift: number;
}

/** What the decoder needs of an index entry. */
export interface PackedTile {
  readonly codec: number;
  readonly crc: number;
}

/** The tile whose slopes are asked for; its heights and those around it are pinned. */
export interface SlopeAsked {
  /** Page of the first tile of the heights of the level. */
  readonly groundPage: number;
  readonly frame: GridFrame;
  readonly level: number;
  readonly col: number;
  readonly row: number;
}

/** The tile kernels of one worker. */
export class TileKernels {
  readonly #kernels: WorkerKernels;
  readonly #scratch: number;
  /** Ends when the last load that asked for the scratch is done with it. */
  #turn: Promise<unknown> = Promise.resolve();

  /** The kernels of one worker, on its own scratch. */
  constructor(kernels: WorkerKernels) {
    this.#kernels = kernels;
    this.#scratch = scratchOffset(kernels.workerIndex);
  }

  /**
   * Runs `use` with room for a payload of `bytes`, after the loads that asked before.
   *
   * @throws InvariantError `terrain.payload-size` for more bytes than a checked file has.
   */
  withPayload<T>(bytes: number, use: (payload: Uint8Array) => Promise<T>): Promise<T> {
    if (bytes > PAYLOAD_BYTES) throw new InvariantError('terrain.payload-size');
    const run = this.#turn.then(() =>
      use(u8At(this.#kernels.memory, this.#scratch + RECORD_BYTES, bytes)),
    );
    this.#turn = run.catch(() => undefined);
    return run;
  }

  /**
   * Decodes the payload that `withPayload` gave into the slot at `slot`; false when it is damaged.
   *
   * @throws InvariantError `terrain.kernel` for parameters that no checked file gives.
   */
  decode(payload: Uint8Array, tile: PackedTile, cellBytes: 1 | 2, slot: number): boolean {
    const { set, ctx, memory } = this.#kernels;
    writeRecord(memory, this.#scratch, TILE_CODEC_PARAMS, {
      src: payload.byteOffset,
      srcBytes: payload.length,
      dst: slot,
      dstBytes: tileBytesOf(cellBytes),
      staging: this.#scratch + RECORD_BYTES + PAYLOAD_BYTES,
      cols: COLS,
      cellBytes,
      codec: tile.codec,
      checkCrc: 1,
      crc: tile.crc,
    });
    const status = set.tileDecode(ctx, this.#scratch);
    if (status !== STATUS.ok && status !== STATUS.corrupt)
      throw new InvariantError('terrain.kernel');
    return status === STATUS.ok;
  }

  /**
   * Fills the slot at `slot` from coarser tiles, south-west first; null is one without any value.
   *
   * @throws InvariantError `terrain.kernel` for parameters that no frame gives.
   */
  upsample(
    sources: readonly (SharedSource | null)[],
    place: UpsamplePlace,
    cellBytes: 1 | 2,
    slot: number,
  ): ReducedTile {
    const { set, ctx, memory } = this.#kernels;
    const result = this.#scratch + RESULT_AT;
    const none: SharedSource = { offset: 0, base: 0, shift: 255 };
    const [sw = none, se = none, nw = none, ne = none] = sources.map((source) => source ?? none);
    writeRecord(memory, this.#scratch, UPSAMPLE_PARAMS, {
      dst: slot,
      result,
      cellBytes,
      ...place,
      swSrc: sw.offset,
      swBase: sw.base,
      swShift: sw.shift,
      seSrc: se.offset,
      seBase: se.base,
      seShift: se.shift,
      nwSrc: nw.offset,
      nwBase: nw.base,
      nwShift: nw.shift,
      neSrc: ne.offset,
      neBase: ne.base,
      neShift: ne.shift,
    });
    const status = set.tileUpsample(ctx, this.#scratch);
    if (status !== STATUS.ok) throw new InvariantError('terrain.kernel');
    const words = u32At(memory, result, PYRAMID_RESULT.BYTES / 4);
    const read = (field: number): number => words[field / 4] ?? 0;
    return {
      base: read(PYRAMID_RESULT.base) | 0,
      shift: read(PYRAMID_RESULT.shift),
      minQ: read(PYRAMID_RESULT.minQ),
      maxQ: read(PYRAMID_RESULT.maxQ),
      valid: read(PYRAMID_RESULT.valid),
    };
  }

  /**
   * Fills the slot at `slot` with slope bands.
   *
   * @throws InvariantError `terrain.kernel` for a tile that is not pinned.
   */
  slope({ groundPage, frame, level, col, row }: SlopeAsked, slot: number): SlopeBands {
    const { set, ctx, memory } = this.#kernels;
    const result = this.#scratch + RESULT_AT;
    writeRecord(memory, this.#scratch, SLOPE_PARAMS, {
      groundPage,
      cols: cellsAtLevel(frame.cols, level),
      rows: cellsAtLevel(frame.rows, level),
      cellMm: frame.cellMm * (1 << level),
      tileCol: col,
      tileRow: row,
      dst: slot,
      result,
    });
    const status = set.slope(ctx, this.#scratch);
    if (status !== STATUS.ok) throw new InvariantError('terrain.kernel');
    const [least = 0, most = 0, valid = 0] = u32At(memory, result, SLOPE_RESULT.BYTES / 4);
    return { least, most, valid };
  }
}
