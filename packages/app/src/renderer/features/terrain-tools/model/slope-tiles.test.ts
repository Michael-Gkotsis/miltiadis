import { expect, test } from 'vitest';
import { TILE_CELLS, WIDE_CELLS, withMargin } from './slope-tiles.ts';

test(
  'a slope tile takes the nearest cell of each neighbour round it, and no bands where there is none',
  { tags: ['hot:view'] },
  () => {
    const last = TILE_CELLS - 1;
    /** Every cell another band; `at` makes the tiles differ. */
    const tile = (at: number): Uint8Array =>
      Uint8Array.from({ length: TILE_CELLS * TILE_CELLS }, (_, i) => (i * 7 + at) % 16);
    const tiles = new Map<string, Uint8Array>();
    for (const [i, key] of ['0,0', '1,0', '-1,0', '0,1', '1,1', '-1,1', '-1,-1'].entries()) {
      tiles.set(key, tile(i));
    }
    const wide = withMargin((dCol, dRow) => tiles.get(`${String(dCol)},${String(dRow)}`));
    /** The band at a cell of the middle tile's own rows and columns, or past them. */
    const drawn = (col: number, row: number) => wide[(row + 1) * WIDE_CELLS + col + 1];
    const held = (key: string, col: number, row: number) =>
      tiles.get(key)?.[row * TILE_CELLS + col];

    for (const at of [0, 200, last]) {
      expect(drawn(at, at)).toBe(held('0,0', at, at));
      expect(drawn(-1, at)).toBe(held('-1,0', last, at));
      expect(drawn(TILE_CELLS, at)).toBe(held('1,0', 0, at));
      expect(drawn(at, TILE_CELLS)).toBe(held('0,1', at, 0));
      // No tile to the south.
      expect(drawn(at, -1)).toBe(255);
    }
    expect(drawn(TILE_CELLS, TILE_CELLS)).toBe(held('1,1', 0, 0));
    expect(drawn(-1, TILE_CELLS)).toBe(held('-1,1', last, 0));
    expect(drawn(-1, -1)).toBe(held('-1,-1', last, last));
    expect(drawn(TILE_CELLS, -1)).toBe(255);
  },
);
