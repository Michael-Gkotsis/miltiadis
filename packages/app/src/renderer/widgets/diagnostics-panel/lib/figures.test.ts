import { expect, test } from 'vitest';
import { framePercentiles, kneeOf, sustainedFigures } from './figures.ts';

test(
  'the knee, the frame percentiles and the sustained figures follow their rules',
  { tags: ['exit:M00-X08'] },
  () => {
    // M0 plan 4.9: the largest n whose ratio gained at least 0.5 over n - 1; one worker if none did.
    const scaling = [1, 1.9, 2.7, 3.2, 3.4, 4].map((throughputRatio, i) => ({
      workers: i + 1,
      throughputRatio,
    }));
    expect(kneeOf(scaling)).toBe(6);
    expect(kneeOf(scaling.slice(0, 5))).toBe(4);
    expect(kneeOf(scaling.slice(0, 1))).toBe(1);

    // Nearest rank over 600 intervals of 1 to 600 ms, in any order.
    const intervals = Float32Array.from({ length: 600 }, (_, i) => 600 - i);
    expect(framePercentiles(intervals)).toEqual({
      emptyMapP50Ms: 300,
      emptyMapP95Ms: 570,
      emptyMapP99Ms: 594,
    });

    // 30 windows of three workers: minutes 4 to 5 are windows 25 to 30, shared by the three.
    const worker = (rate: number): number[] =>
      Array.from({ length: 30 }, (_, i) => (i < 24 ? 2 * rate : rate));
    const figures = sustainedFigures([worker(10), worker(11), worker(12)], [6, 8, 7, 7, 7, 7]);
    expect(figures.windowOpsPerS).toEqual(Array.from({ length: 30 }, (_, i) => (i < 24 ? 66 : 33)));
    expect(figures.perWorkerLastMinuteOpsPerS).toBe(11);
    expect(figures.singleSustainedOpsPerS).toBe(7);
  },
);
