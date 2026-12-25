import { expect, test } from 'vitest';
import { decodeHeights, deepestZoom, encodeHeights, enlarged } from './ground-tiles.ts';

test(
  'a tile deeper than the archive has the heights of its part, and finer heights ask for deeper tiles',
  { tags: ['hot:tiles'] },
  () => {
    // A slope that rises one metre with each pixel to the east and ten with each to the south.
    const size = 8;
    const slope = Float32Array.from(
      { length: size * size },
      (_, i) => 100 + (i % size) + 10 * Math.floor(i / size),
    );
    expect(decodeHeights(encodeHeights(slope))).toEqual(slope);
    expect(enlarged(slope, size, 0, [5, 3])).toEqual(slope);

    // The south-east quarter: its pixels are half as wide, and lie half a pixel off those of the whole.
    const part = enlarged(slope, size, 1, [3, 7]);
    expect(part[0]).toBeCloseTo(100 + 3.75 + 37.5);
    expect((part[1] ?? 0) - (part[0] ?? 0)).toBeCloseTo(0.5);
    expect((part[size] ?? 0) - (part[0] ?? 0)).toBeCloseTo(5);
    // Its last pixel has no neighbour in this tile, so the slope ends flat there.
    expect(part.at(-1)).toBeCloseTo(177);

    const areas = [[24, -1, 25, 1]] as const;
    const heightsAt = () => Promise.resolve(null);
    const zooms = [30, 5, 1, 0.05].map((cellM) => deepestZoom(12, { areas, cellM, heightsAt }));
    // On the equator, 256 corners of zoom 18 lie 0.6 m apart.
    expect(zooms).toEqual([13, 15, 18, 19]);
  },
);
