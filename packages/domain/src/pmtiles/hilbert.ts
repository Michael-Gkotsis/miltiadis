/**
 * PMTiles tile ids: the tiles of all zoom levels in one sequence, each level along a Hilbert curve
 * (PMTiles v3 specification, section 4.1).
 *
 * @remarks
 * Owns: `tileIdFromZxy` and `zoomOfTileId` for zoom 0 to 26, the levels whose ids are exact numbers.
 * Does not own: the way back from an id to `x` and `y`; the `pmtiles` reader has it.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * INVARIANT: ids pass 2^32 from zoom 16 on, so no bit operation touches an id. Bit operations see
 * only `x`, `y` and the square size, all at most 2^26; an id is built with `+` and `*`, and every
 * value on the way is an integer below 2^53, which a number holds exactly.
 */
import { InvariantError } from '../core/errors.ts';

/** The deepest zoom level: the last id of zoom 26 is below 2^53, that of zoom 27 is not. */
export const PM_MAX_ZOOM = 26;

/** The number of tiles of zoom `z`, 4^z, for `z` from 0 to 26. */
const tilesAt = (z: number): number => (1 << z) * (1 << z);

/** The id of the first tile of zoom `z`: the number of tiles of all lower levels. */
const firstIdOf = (z: number): number => (tilesAt(z) - 1) / 3;

/**
 * The id of the tile `x`, `y` of zoom `z`, in the XYZ scheme (`y` grows southwards).
 *
 * @throws InvariantError `pmtiles.bad-tile` unless `z` is an integer from 0 to 26 and `x` and `y`
 *   are integers from 0 to 2^z - 1.
 */
export function tileIdFromZxy(z: number, x: number, y: number): number {
  const size = 1 << z;
  const inside = (v: number): boolean => Number.isInteger(v) && v >= 0 && v < size;
  if (!Number.isInteger(z) || z < 0 || z > PM_MAX_ZOOM || !inside(x) || !inside(y)) {
    throw new InvariantError('pmtiles.bad-tile', { data: { z, x, y } });
  }
  let u = x;
  let v = y;
  let along = 0;
  // From the whole level down: which quarter holds the tile, then turn the quarter so that the curve
  // inside it has the shape of the curve outside.
  for (let half = size >> 1; half > 0; half >>= 1) {
    const right = (u & half) === 0 ? 0 : 1;
    const lower = (v & half) === 0 ? 0 : 1;
    along += half * half * ((3 * right) ^ lower);
    if (lower === 0) {
      if (right === 1) {
        u = size - 1 - u;
        v = size - 1 - v;
      }
      const swapped = u;
      u = v;
      v = swapped;
    }
  }
  return firstIdOf(z) + along;
}

/**
 * The zoom level of the tile with this id.
 *
 * @throws InvariantError `pmtiles.bad-tile-id` unless `tileId` is an integer from 0 to the last id
 *   of zoom 26.
 */
export function zoomOfTileId(tileId: number): number {
  if (Number.isInteger(tileId) && tileId >= 0) {
    for (let z = 0; z <= PM_MAX_ZOOM; z += 1) {
      if (tileId < firstIdOf(z) + tilesAt(z)) return z;
    }
  }
  throw new InvariantError('pmtiles.bad-tile-id', { data: { tileId } });
}
