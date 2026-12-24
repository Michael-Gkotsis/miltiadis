/**
 * One tile of a finer level from the coarser tiles under it: the TypeScript twin of
 * `crates/tk-core/src/upsample.rs`, which explains the rules (M2 plan 4.12; `TER-LEVEL-V1`).
 *
 * @remarks
 * Owns: `upsampleTileTs`.
 * Does not own: which coarse tiles lie under a tile (the tile cache).
 * Runs in: every runtime that runs kernels, when the module is not used. No DOM, no Node imports.
 *
 * UNITS: a height is `base + (q << shift)` centimetres.
 *
 * DETERMINISM: whole numbers below 2^37, so doubles are exact; the same rounding as the kernel. Test:
 * `upsample.parity.test.ts`.
 */
import { floor, max, min } from '@miltiadis/domain';
import type { TileCells } from './predictor.ts';
import type { ChildTile, ReducedTile } from './pyramid.ts';

/** A coarse tile: its cells, one height or value for all of them, or null without any. */
export type UpsampleSource = ChildTile | { readonly constant: number } | null;

/** Where the new tile lies over its sources; positions count from the first one's south-west cell. */
export interface UpsamplePlace {
  /** Cells of a row of every tile. */
  readonly cols: number;
  /** Binary logarithm of the fine cells along a coarse one, 1 to 8. */
  readonly steps: number;
  /** Fine cells to the new tile from the west and the south edge of the first source. */
  readonly col0: number;
  readonly row0: number;
  /** The last coarse column and row inside the frame. */
  readonly lastCol: number;
  readonly lastRow: number;
}

/**
 * Fills `out` from `sources`, in the order south-west, south-east, north-west, north-east: heights by
 * their distance to the centres of the coarse cells, values of 8 bits from the coarse cell they lie in.
 */
export function upsampleTileTs(
  sources: readonly UpsampleSource[],
  at: UpsamplePlace,
  out: TileCells,
): ReducedTile {
  const { cols, steps, col0, row0, lastCol, lastRow } = at;
  const isHeight = out.BYTES_PER_ELEMENT === 2;
  const noData = isHeight ? 0xffff : 0xff;
  const coarse = (col: number, row: number): number | null => {
    const right = col >= cols ? 1 : 0;
    const up = row >= cols ? 1 : 0;
    const source = sources[2 * up + right] ?? null;
    if (source === null) return null;
    if ('constant' in source) return source.constant;
    const q = source.cells[(row - up * cols) * cols + col - right * cols] ?? noData;
    return q === noData ? null : source.base + (q << source.shift);
  };

  const heights = new Int32Array(out.length);
  let valid = 0;
  let low = 0x7fff_ffff;
  let high = -0x7fff_ffff;
  const whole = 2 << steps;
  for (let i = 0; i < out.length; i += 1) {
    const x = i % cols;
    const col = col0 + x;
    const row = row0 + (i - x) / cols;
    let value: number | null;
    if (isHeight) {
      const [atCol, atRow] = [2 * col + 1 - (1 << steps), 2 * row + 1 - (1 << steps)];
      const [lowCol, lowRow] = [atCol >> (steps + 1), atRow >> (steps + 1)];
      const [right, up] = [atCol & (whole - 1), atRow & (whole - 1)];
      const [west, east] = [max(0, min(lowCol, lastCol)), max(0, min(lowCol + 1, lastCol))];
      const [south, north] = [max(0, min(lowRow, lastRow)), max(0, min(lowRow + 1, lastRow))];
      const [sw, se] = [coarse(west, south), coarse(east, south)];
      const [nw, ne] = [coarse(west, north), coarse(east, north)];
      if (sw === null || se === null || nw === null || ne === null) {
        value = null;
      } else {
        const sum =
          (sw * (whole - up) + nw * up) * (whole - right) + (se * (whole - up) + ne * up) * right;
        const square = whole * whole;
        value = floor((sum + square / 2) / square);
      }
    } else {
      value = coarse(min(col >> steps, lastCol), min(row >> steps, lastRow));
    }
    out[i] = value === null ? noData : 0;
    if (value === null) continue;
    heights[i] = value;
    valid += 1;
    if (value < low) low = value;
    if (value > high) high = value;
  }
  if (valid === 0) return { base: 0, shift: 0, minQ: noData, maxQ: noData, valid };
  const base = isHeight ? low : 0;
  let shift = 0;
  while ((high - base + (1 << shift) - 1) >> shift >= noData) shift += 1;
  let minQ = noData;
  let maxQ = 0;
  for (let i = 0; i < out.length; i += 1) {
    if (out[i] === noData) continue;
    const q = ((heights[i] ?? 0) - base + ((1 << shift) >> 1)) >> shift;
    out[i] = q;
    if (q < minQ) minQ = q;
    if (q > maxQ) maxQ = q;
  }
  return { base, shift, minQ, maxQ, valid };
}
