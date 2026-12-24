/**
 * The tile kernels as the grid step calls them: one instance of the module on a memory of its own.
 *
 * @remarks
 * Owns: where a tile, its four children and a payload lie in that memory during a call.
 * Does not own: the kernels (`crates/`) or the format (`@miltiadis/terrain`).
 * Runs in: Node 24 and 26 only.
 *
 * INVARIANT: one call at a time, and every result is copied out before the next.
 */
import { InvariantError } from '@miltiadis/domain';
import {
  FIXED_BYTES,
  PYRAMID_PARAMS,
  PYRAMID_RESULT,
  SIZES,
  TILE_CODEC_PARAMS,
} from '@miltiadis/domain/layout';
import { GRID_TILE_CELLS } from '@miltiadis/domain';
import {
  compileKernels,
  createSmallestMemory,
  instantiateKernels,
  scratchOffset,
  STATUS,
  u32At,
  u8At,
  type ChildTile,
  type KernelInstance,
  type ReducedTile,
  type TileCells,
} from '@miltiadis/terrain/kernels';

const COLS = GRID_TILE_CELLS;

/** A slot of the pool for each child, and one for the tile that is made. */
const slot = (i: number): number => FIXED_BYTES + i * SIZES.poolBlockBytes;
const MADE = 4;

const bytesOf = (cells: TileCells): Uint8Array =>
  new Uint8Array(cells.buffer, cells.byteOffset, cells.byteLength);

/** Decodes, filters and reduces tiles of 512 by 512 cells. */
export class GridKernels {
  readonly #kernels: KernelInstance;
  readonly #params: number;

  private constructor(kernels: KernelInstance) {
    this.#kernels = kernels;
    this.#params = scratchOffset(kernels.workerIndex);
  }

  /** The kernels of the module with these bytes. */
  static async of(module: Uint8Array<ArrayBuffer>): Promise<GridKernels> {
    const attached = instantiateKernels(await compileKernels(module), createSmallestMemory());
    if (!attached.ok) {
      throw new InvariantError('grid.kernels', {
        data: { reason: JSON.stringify(attached.error) },
      });
    }
    return new GridKernels(attached.value);
  }

  /** The tile's cells after `predictor`, ready to compress. */
  filter(cells: TileCells, predictor: number): Uint8Array<ArrayBuffer> {
    const { memory, ctx, exports } = this.#kernels;
    u8At(memory, slot(0), cells.byteLength).set(bytesOf(cells));
    this.#codec({
      src: slot(0),
      srcBytes: cells.byteLength,
      dst: slot(MADE),
      dstBytes: cells.byteLength,
      cellBytes: cells.BYTES_PER_ELEMENT,
      codec: predictor,
    });
    const status = exports.tk_tile_filter(ctx, this.#params) >>> 0;
    if (status !== STATUS.ok) throw new InvariantError('grid.filter', { data: { status } });
    return Uint8Array.from(u8At(memory, slot(MADE), cells.byteLength));
  }

  /**
   * Fills `cells` from `payload`; false when it is damaged or its CRC is not `crc`; null
   * skips that check, for bytes this program wrote itself.
   */
  decode(payload: Uint8Array, codec: number, crc: number | null, cells: TileCells): boolean {
    const { memory, ctx, exports } = this.#kernels;
    const src = this.#params + 1024;
    u8At(memory, src, payload.length).set(payload);
    this.#codec({
      src,
      srcBytes: payload.length,
      dst: slot(MADE),
      dstBytes: cells.byteLength,
      staging: slot(0),
      cellBytes: cells.BYTES_PER_ELEMENT,
      codec,
      checkCrc: crc === null ? 0 : 1,
      crc: crc ?? 0,
    });
    const status = exports.tk_tile_decode(ctx, this.#params) >>> 0;
    if (status === STATUS.corrupt) return false;
    if (status !== STATUS.ok) throw new InvariantError('grid.decode', { data: { status } });
    bytesOf(cells).set(u8At(memory, slot(MADE), cells.byteLength));
    return true;
  }

  /** Makes `out` from the four tiles below it: south-west, south-east, north-west, north-east. */
  reduce(children: readonly (ChildTile | null)[], rule: number, out: TileCells): ReducedTile {
    const { memory, ctx, exports } = this.#kernels;
    const result = this.#params + 512;
    const words = this.#record(PYRAMID_PARAMS.BYTES);
    words(PYRAMID_PARAMS.dst, slot(MADE));
    words(PYRAMID_PARAMS.result, result);
    words(PYRAMID_PARAMS.cols, COLS);
    words(PYRAMID_PARAMS.cellBytes, out.BYTES_PER_ELEMENT);
    words(PYRAMID_PARAMS.rule, rule);
    children.forEach((child, i) => {
      if (child === null) return;
      u8At(memory, slot(i), out.byteLength).set(bytesOf(child.cells));
      const at = PYRAMID_PARAMS.swSrc + i * (PYRAMID_PARAMS.seSrc - PYRAMID_PARAMS.swSrc);
      words(at, slot(i));
      words(at + 4, child.base);
      words(at + 8, child.shift);
    });
    const status = exports.tk_pyramid_reduce(ctx, this.#params) >>> 0;
    if (status !== STATUS.ok) throw new InvariantError('grid.reduce', { data: { status } });
    bytesOf(out).set(u8At(memory, slot(MADE), out.byteLength));
    const made = u32At(memory, result, PYRAMID_RESULT.BYTES / 4);
    const read = (field: number): number => made[field / 4] ?? 0;
    return {
      base: read(PYRAMID_RESULT.base) | 0,
      shift: read(PYRAMID_RESULT.shift),
      minQ: read(PYRAMID_RESULT.minQ),
      maxQ: read(PYRAMID_RESULT.maxQ),
      valid: read(PYRAMID_RESULT.valid),
    };
  }

  #codec(fields: Partial<Record<Exclude<keyof typeof TILE_CODEC_PARAMS, 'BYTES'>, number>>): void {
    const words = this.#record(TILE_CODEC_PARAMS.BYTES);
    words(TILE_CODEC_PARAMS.cols, COLS);
    for (const [name, value] of Object.entries(fields)) {
      words(TILE_CODEC_PARAMS[name as keyof typeof fields], value);
    }
  }

  /** An empty record at the place of the parameters, and the function that sets a field of it. */
  #record(bytes: number): (field: number, value: number) => void {
    const words = u32At(this.#kernels.memory, this.#params, bytes / 4).fill(0);
    return (field, value) => {
      words[field / 4] = value;
    };
  }
}
