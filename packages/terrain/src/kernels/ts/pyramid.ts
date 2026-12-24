/**
 * One tile of a coarser level from the four tiles below it: the TypeScript twin of
 * `crates/tk-core/src/pyramid.rs`, which explains the rules (M2 plan 3.1, 4.12).
 *
 * @remarks
 * Owns: `reduceTilesTs`.
 * Does not own: which tiles lie below which (the builder, the import).
 * Runs in: every runtime that runs kernels, when the module is not used. No DOM, no Node imports.
 *
 * UNITS: a height is `base + (q << shift)` centimetres.
 *
 * DETERMINISM: integers only; the same rounding as the kernel. Test: `pyramid.parity.test.ts`.
 */
import type { TileCells } from './predictor.ts';

/** How four cells become one: their mean, or the highest. */
export const PYRAMID_RULE = { mean: 0, max: 1 } as const;

/** A tile below the new one. */
export interface ChildTile {
  /** `cols` by `cols` cells, row 0 south. */
  readonly cells: TileCells;
  readonly base: number;
  readonly shift: number;
}

/** What the index entry of the new tile says. */
export interface ReducedTile {
  readonly base: number;
  readonly shift: number;
  /** Smallest and largest value; the no-data code in both when no cell has one. */
  readonly minQ: number;
  readonly maxQ: number;
  /** Cells that have a value. */
  readonly valid: number;
}

/**
 * Fills `out` from `children`, in the order south-west, south-east, north-west, north-east; null is a
 * tile without any value. Every tile has `cols` by `cols` cells and `cols` is even.
 */
export function reduceTilesTs(
  children: readonly (ChildTile | null)[],
  cols: number,
  rule: number,
  out: TileCells,
): ReducedTile {
  const noData = out.BYTES_PER_ELEMENT === 2 ? 0xffff : 0xff;
  const half = cols >> 1;
  // First the heights themselves, because base and shift follow from all of them.
  const heights = new Int32Array(out.length);
  let valid = 0;
  let low = 0x7fff_ffff;
  let high = -0x7fff_ffff;
  children.forEach((child, c) => {
    const corner = (c >> 1) * half * cols + (c & 1) * half;
    for (let y = 0; y < half; y += 1) {
      for (let x = 0; x < half; x += 1) {
        const at = corner + y * cols + x;
        const from = 2 * (y * cols + x);
        let sum = 0;
        let count = 0;
        let most = -0x7fff_ffff;
        for (const i of [from, from + 1, from + cols, from + cols + 1]) {
          const q = child?.cells[i] ?? noData;
          if (child === null || q === noData) continue;
          const cm = child.base + (q << child.shift);
          sum += cm;
          count += 1;
          if (cm > most) most = cm;
        }
        out[at] = count === 0 ? noData : 0;
        if (count === 0) continue;
        const cm = rule === PYRAMID_RULE.max ? most : halfUp(sum, count);
        heights[at] = cm;
        valid += 1;
        if (cm < low) low = cm;
        if (cm > high) high = cm;
      }
    }
  });
  if (valid === 0) return { base: 0, shift: 0, minQ: noData, maxQ: noData, valid };
  const base = noData === 0xff ? 0 : low;
  const up = (d: number, by: number): number => (d + (1 << by) - 1) >> by;
  let shift = 0;
  while (up(high - base, shift) >= noData) shift += 1;
  let minQ = noData;
  let maxQ = 0;
  for (let at = 0; at < out.length; at += 1) {
    if (out[at] === noData) continue;
    const d = (heights[at] ?? 0) - base;
    const q = rule === PYRAMID_RULE.max ? up(d, shift) : (d + ((1 << shift) >> 1)) >> shift;
    out[at] = q;
    if (q < minQ) minQ = q;
    if (q > maxQ) maxQ = q;
  }
  return { base, shift, minQ, maxQ, valid };
}

/** `sum / count` rounded to the nearest whole number, halves up, also below zero. */
function halfUp(sum: number, count: number): number {
  const top = 2 * sum + count;
  const rest = top % (2 * count);
  return (top - rest) / (2 * count) - (rest < 0 ? 1 : 0);
}
