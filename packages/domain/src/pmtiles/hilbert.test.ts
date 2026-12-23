import { expect, test } from 'vitest';
import { InvariantError } from '../core/errors.ts';
import { tileIdFromZxy, zoomOfTileId } from './hilbert.ts';

test(
  'tile ids follow the PMTiles v3 Hilbert order up to zoom 26, past 2^32',
  { tags: ['format'] },
  () => {
    // Zoom 0 to 12: the table of the specification, section 4.1. Zoom 26: the first tile of a level
    // follows all lower levels, (4^26 - 1) / 3, and the curve ends at the right end of the top row, on
    // the last id of the level, (4^27 - 1) / 3 - 1.
    const known: readonly (readonly [number, number, number, number])[] = [
      [0, 0, 0, 0],
      [1, 0, 0, 1],
      [1, 0, 1, 2],
      [1, 1, 1, 3],
      [1, 1, 0, 4],
      [2, 0, 0, 5],
      [12, 3423, 1763, 19_078_479],
      [26, 0, 0, 1_501_199_875_790_165],
      [26, 67_108_863, 0, 6_004_799_503_160_660],
    ];
    for (const [z, x, y, id] of known) {
      const row = `${String(z)}/${String(x)}/${String(y)}`;
      expect.soft(tileIdFromZxy(z, x, y), row).toBe(id);
      expect.soft(zoomOfTileId(id), row).toBe(z);
    }
    const outside: readonly (readonly [number, number, number])[] = [
      [27, 0, 0],
      [-1, 0, 0],
      [1, 2, 0],
      [1, 0, -1],
      [1, 0.5, 0],
    ];
    for (const [z, x, y] of outside) {
      expect
        .soft(() => tileIdFromZxy(z, x, y), `${String(z)}/${String(x)}`)
        .toThrow(InvariantError);
    }
    expect.soft(() => zoomOfTileId(6_004_799_503_160_661)).toThrow(InvariantError);
  },
);
