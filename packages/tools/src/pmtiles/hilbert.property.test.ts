import { tileIdFromZxy, zoomOfTileId } from '@miltiadis/domain/pmtiles';
import { seededInts } from '@miltiadis/domain/testing';
import { zxyToTileId } from 'pmtiles';
import { expect, test } from 'vitest';

test(
  'every tile has the id and the zoom that the pmtiles reader looks it up by, at every zoom',
  { tags: ['format'] },
  () => {
    const random = seededInts(30);
    for (let i = 0; i < 100; i += 1) {
      const z = i % 27;
      const [x, y] = [random.below(2 ** z), random.below(2 ** z)];
      const row = `${String(z)}/${String(x)}/${String(y)}`;
      const id = tileIdFromZxy(z, x, y);
      expect.soft(id, row).toBe(zxyToTileId(z, x, y));
      expect.soft(zoomOfTileId(id), row).toBe(z);
    }
  },
);
