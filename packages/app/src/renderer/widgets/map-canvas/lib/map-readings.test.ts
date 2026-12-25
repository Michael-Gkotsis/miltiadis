import { expect, test } from 'vitest';
import { scaleLengthOf } from '@/shared/lib/index.ts';
import { nextTiltDeg } from './map-readings.ts';

test(
  'the tilt button goes 0, 45, 60, on the raised map 75 too, and the scale bar shows a round length that fits',
  { tags: ['hot:view'] },
  () => {
    // From a tilt that a gesture left, the next step is the one above it.
    expect([0, 45, 60, 20, 45.4, 52].map((pitchDeg) => nextTiltDeg(pitchDeg))).toEqual([
      45, 60, 0, 45, 60, 60,
    ]);
    expect([60, 75].map((pitchDeg) => nextTiltDeg(pitchDeg, true))).toEqual([75, 0]);
    for (const [metresPerPixel, metres] of [
      [0.94, 50],
      [1, 100],
      [1.99, 100],
      [2, 200],
      [5.5, 500],
      [61, 5000],
    ] as const) {
      const bar = scaleLengthOf(metresPerPixel);
      expect.soft(bar.metres, `${String(metresPerPixel)} m a pixel`).toBe(metres);
      expect.soft(bar.widthPx).toBeCloseTo(metres / metresPerPixel, 9);
      expect.soft(bar.widthPx).toBeLessThanOrEqual(100);
    }
  },
);
