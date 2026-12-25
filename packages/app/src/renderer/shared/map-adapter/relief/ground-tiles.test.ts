import { expect, test, vi } from 'vitest';
import {
  decodeHeights,
  deepestZoom,
  encodeHeights,
  enlarged,
  heightsInTime,
} from './ground-tiles.ts';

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

test(
  'better heights that cannot be had now are asked for again, until nobody waits for the tile',
  { tags: ['hot:tiles'] },
  async () => {
    vi.useFakeTimers();
    try {
      const heights = Float64Array.of(41);
      const heightsAt = vi.fn(() =>
        Promise.resolve(heightsAt.mock.calls.length < 4 ? null : heights),
      );
      const waiting = new AbortController();
      const answer = heightsInTime({ heightsAt }, Float64Array.of(24, 38), waiting.signal);
      await vi.runAllTimersAsync();
      expect(await answer).toBe(heights);

      const never = vi.fn(() => Promise.resolve(null));
      const given = heightsInTime({ heightsAt: never }, Float64Array.of(24, 38), waiting.signal);
      await vi.advanceTimersByTimeAsync(20_000);
      const asked = never.mock.calls.length;
      waiting.abort();
      await vi.runAllTimersAsync();
      expect(await given).toBeNull();
      expect([asked, never.mock.calls.length]).toEqual([7, 7]);
    } finally {
      vi.useRealTimers();
    }
  },
);
