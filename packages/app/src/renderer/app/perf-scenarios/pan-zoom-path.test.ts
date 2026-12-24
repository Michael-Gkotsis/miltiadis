import { expect, test } from 'vitest';
import { panZoomPose } from './pan-zoom-path.ts';

test(
  'the camera path gives at each time the view that plan 5.5 names, the same on every run',
  { tags: ['determinism'] },
  () => {
    const anchor = { latDeg: 38.5, lonDeg: 24 };
    // Longitude of one pixel at zoom 14 and at zoom 16, with 512-pixel tiles.
    const [px14, px16] = [360 / (512 * 2 ** 14), 360 / (512 * 2 ** 16)];
    // [seconds, longitude, zoom, bearing, pitch]
    const rows = [
      [0, 24 - 2000 * px14, 14, 0, 0],
      [7.5, 24 + 1000 * px14, 14, 0, 0],
      [10, 24, 12, 0, 0],
      [15, 24, 16, 0, 0],
      [17.5, 24, 14, 0, 0],
      [22.5, 24, 14, 45, 45],
      [25, 24 - 1000 * px16, 16, 0, 0],
      [30, 24 + 1000 * px16, 16, 0, 0],
    ] as const;
    for (const [s, lonDeg, zoom, bearingDeg, pitchDeg] of rows) {
      const pose = panZoomPose(s * 1000, anchor);
      expect.soft(pose.center.latDeg, `at ${String(s)} s`).toBe(38.5);
      expect.soft(pose.center.lonDeg, `at ${String(s)} s`).toBeCloseTo(lonDeg, 9);
      expect
        .soft([pose.zoom, pose.bearingDeg, pose.pitchDeg], `at ${String(s)} s`)
        .toEqual([zoom, bearingDeg, pitchDeg]);
    }
    expect(panZoomPose(31_000, anchor)).toEqual(panZoomPose(30_000, anchor));
  },
);
