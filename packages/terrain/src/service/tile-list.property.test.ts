import { abs, floor, max, type GridFrame } from '@miltiadis/domain';
import { seededInts } from '@miltiadis/domain/testing';
import { expect, test } from 'vitest';
import type { OpenGridFile } from '../cache/grid-file-source.ts';
import { PageMap } from '../cache/page-table.ts';
import { tileKey } from '../gridstore/format.ts';
import { packTile, tilesDigest, tilesOf, tilesOfLine, unpackTile } from './tile-list.ts';

const FRAME = {
  ...{ utmZone: 34, hemisphere: 'N', originEastingMm: 0, originNorthingMm: 0 },
  ...{ cellMm: 1000, cols: 5000, rows: 4000, levelCount: 5 },
} as GridFrame;

test(
  'the tiles beside a line hold every cell that a sight line or a profile reads between its ends',
  { tags: ['hot:los'] },
  () => {
    const ints = seededInts(0x6c69_6e65);
    for (let run = 0; run < 400; run += 1) {
      const near = ints.below(3) === 0 ? 3 : 5000;
      const a = [ints.below(FRAME.cols), ints.below(FRAME.rows)] as const;
      const inside = (from: number, cells: number): number =>
        max(0, (from + ints.below(2 * near) - near) % cells);
      const b = [inside(a[0], FRAME.cols), inside(a[1], FRAME.rows)] as const;
      const tiles = new Set(
        tilesOfLine(a, b, [FRAME.cols, FRAME.rows]).map(([x, y]) => `${String(x)},${String(y)}`),
      );
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const steps = max(1, abs(dx), abs(dy));
      // A profile runs between places up to half a cell from the centres.
      const [offX, offY] = [(ints.below(101) - 50) / 100, (ints.below(101) - 50) / 100];
      for (let k = 0; k <= steps; k += 1) {
        for (const [x, y] of [
          [a[0] + (dx * k) / steps, a[1] + (dy * k) / steps],
          [a[0] + offX + (dx * k) / steps, a[1] + offY + (dy * k) / steps],
        ] as const) {
          for (const col of [floor(x), floor(x) + 1]) {
            for (const row of [floor(y), floor(y) + 1]) {
              if (col < 0 || row < 0 || col >= FRAME.cols || row >= FRAME.rows) continue;
              const name = `${String(col >> 9)},${String(row >> 9)}`;
              if (!tiles.has(name)) expect.fail(`${a.join()} to ${b.join()}: no tile ${name}`);
            }
          }
        }
      }
      // It is a strip and not the box between the ends.
      expect(tiles.size).toBeLessThan(40);
    }
  },
);

test(
  'the digest of a window changes with any tile in it, with the ones behind a finer level, and with no other',
  { tags: ['hot:view'] },
  () => {
    // Heights everywhere from level 1 on: 5 by 4 tiles there.
    const map = new PageMap(FRAME, [1, 1, 1, 1]);
    const digestWith = (changed: number, level: number): string => {
      const keys = Uint32Array.from({ length: 20 }, (_, tile) => tileKey(0, 1, tile));
      const zero = new Uint8Array(20);
      const index = {
        ...{ keys, crcs: Uint32Array.from(keys, (_, i) => (i === changed ? 99 : i)) },
        ...{
          flags: zero,
          sourceIxs: zero,
          shifts: zero,
          bases: new Int32Array(20),
          minQs: new Uint16Array(20),
        },
      };
      const file = { header: { layer: 'elevation' }, index, sourceRanks: [2] };
      const files = [file] as unknown as OpenGridFile[];
      // The tile in column 3 and row 2 of level 0 lies in the tile in column 1 and row 1 of level 1.
      const place = level === 0 ? ([3, 2] as const) : ([1, 1] as const);
      return tilesDigest(files, map, tilesOf(map, level, [[0, 0]], [place])).join();
    };
    for (const level of [0, 1]) {
      const own = digestWith(-1, level);
      expect(digestWith(6, level)).not.toBe(own);
      expect(digestWith(13, level)).toBe(own);
    }
    // Interpolation at the east edge of the fine tile reads the tile beside it.
    expect(digestWith(7, 0)).not.toBe(digestWith(-1, 0));
    const tile = map.tile(2, 1, 3, 1, 0);
    expect(unpackTile(map, packTile(tile))).toEqual(tile);
  },
);
