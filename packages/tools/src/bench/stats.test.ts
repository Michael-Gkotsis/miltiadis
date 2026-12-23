import { expect, test } from 'vitest';
import { compareRatio, statOf } from './stats.ts';

/** Ten runs of which the first `lows` took `low` and the others `high`. */
const runs = (low: number, high: number, lows: number): number[] =>
  Array.from({ length: 10 }, (_, i) => (i < lows ? low : high));

// `slow` (test-strategy Rule 4): about 70 ms in a whole run against the 50 ms cap of a unit test; five
// bootstrap comparisons draw their resamples.
test(
  'a ratio gate fails a clear regression, and neither noise nor an interval that only touches 1.05',
  { tags: ['exit:M00-X09', 'slow'] },
  () => {
    const forty = Array.from({ length: 40 }, (_, i) => 40 - i);
    // Nearest rank: the 38th of 40 values is the p95; the median of four is the mean of the middle two.
    expect([statOf(forty, 'p95'), statOf([4, 1, 3, 2], 'p50')]).toEqual([38, 2.5]);

    const base = Array.from({ length: 10 }, (_, i) => 100 + i);
    const slower = (factor: number) => base.map((ms) => ms * factor);
    const time = { higherIsBetter: false, regress: 0.15 };
    // Each pair is 1.3 apart, so every resample gives 1.3.
    const clear = compareRatio(base, slower(1.3), time);
    expect(clear.isRegression).toBe(true);
    expect([clear.ratio, clear.low, clear.high]).toEqual([1.3, 1.3, 1.3].map((r) => near(r)));
    // Certain, but inside the 15 % that a budget allows.
    expect(compareRatio(base, slower(1.1), time).isRegression).toBe(false);
    // A throughput falls when the code gets slower: 100 against 70 MB/s.
    const rate = compareRatio(runs(100, 100, 0), runs(70, 70, 0), {
      higherIsBetter: true,
      regress: 0.15,
    });
    expect(rate).toMatchObject({ ratio: near(100 / 70), isRegression: true });

    // Six of ten runs are 1.35 and four are 0.95 of the base: the median says 1.35, but one resample
    // in six has a median of 0.95 (6 or more low runs of 10), far above the 2.5 % of the lower bound.
    const flat = runs(100, 100, 0);
    const noise = compareRatio(flat, runs(95, 135, 4), time);
    expect(noise).toMatchObject({ ratio: near(1.35), low: near(0.95), isRegression: false });
    // The same with a lower bound of exactly 1.05, then just above it.
    expect(compareRatio(flat, runs(105, 130, 4), time)).toMatchObject({
      low: 1.05,
      isRegression: false,
    });
    expect(compareRatio(flat, runs(106, 130, 4), time).isRegression).toBe(true);
  },
);

/** A value equal to `expected` up to rounding. */
function near(expected: number): unknown {
  return expect.closeTo(expected, 9) as unknown;
}
