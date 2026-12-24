/**
 * From metres to the cells of a grid tile (M2 plan 3.1; SIM-GEO-07).
 *
 * @remarks
 * Owns: the one rounding rule, the range of heights, and the base and shift of a height tile.
 * Does not own: reading a raster (the pack builder; the patch import) or the coarser levels, whose
 * base and shift the pyramid kernel chooses by the same rule (`../kernels/ts/pyramid.ts`).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * UNITS: metres in, centimetres or quarter metres out.
 *
 * DETERMINISM: one multiplication, one addition and `floor` on doubles, which every runtime rounds the
 * same way.
 */
import { floor, InvariantError } from '@miltiadis/domain';
import type { ChildTile } from '../kernels/ts/pyramid.ts';

/** The heights that a grid holds, in centimetres. */
export const HEIGHT_MIN_CM = -100_000;
/** The highest of them. */
export const HEIGHT_MAX_CM = 900_000;

/** Stands for "no data" among centimetres. */
export const NO_HEIGHT_CM = -0x8000_0000;

/** The largest height above ground that a cell of 8 bits holds, in quarter metres: 63.5 m. */
export const ABOVE_GROUND_MAX = 254;

/** The code of a cell without a height above ground. */
export const NO_ABOVE_GROUND = 0xff;

/** A height in whole centimetres. */
export const heightCmOf = (metres: number): number => floor(metres * 100 + 0.5);

/** A height above ground in quarter metres, not yet cut to `ABOVE_GROUND_MAX`; never below 0. */
export const aboveGroundOf = (metres: number): number => (metres > 0 ? floor(metres * 4 + 0.5) : 0);

/**
 * The tile of `heights`, in centimetres or `NO_HEIGHT_CM`: the smallest height as its base, and the
 * smallest shift that fits its relief into 16 bits.
 *
 * @throws InvariantError `grid.height` for a height out of range, which the caller has to refuse first.
 */
export function heightTile(heights: Int32Array): ChildTile {
  let low = HEIGHT_MAX_CM + 1;
  let high = HEIGHT_MIN_CM - 1;
  for (const cm of heights) {
    if (cm === NO_HEIGHT_CM) continue;
    if (cm < low) low = cm;
    if (cm > high) high = cm;
  }
  const cells = new Uint16Array(heights.length).fill(0xffff);
  if (high < low) return { cells, base: 0, shift: 0 };
  if (low < HEIGHT_MIN_CM || high > HEIGHT_MAX_CM) throw new InvariantError('grid.height');
  let shift = 0;
  while ((high - low + (1 << shift) - 1) >> shift >= 0xffff) shift += 1;
  const half = (1 << shift) >> 1;
  for (let at = 0; at < heights.length; at += 1) {
    const cm = heights[at] ?? NO_HEIGHT_CM;
    if (cm !== NO_HEIGHT_CM) cells[at] = (cm - low + half) >> shift;
  }
  return { cells, base: low, shift };
}
