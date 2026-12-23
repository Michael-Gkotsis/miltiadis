/**
 * The statistics of the benchmarks (M0 plan 4.8; R2 PERF-MSR-01, -02).
 *
 * @remarks
 * Owns: the median, the statistic a budget names, and the ratio test of the `ci-ratio` gate with its
 * bootstrap interval.
 * Does not own: taking the samples (`harness.ts`, the cases) or the verdict on a budget (`gate.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * The bootstrap draws the 10 alternating pairs, not the two sides apart: the runs of one pair share
 * the state of the machine, and drawing them together keeps that out of the interval.
 */
import type { PerfBudget } from '@miltiadis/domain';
import { seededInts } from '@miltiadis/domain/testing';

/** The resamples of one interval, and the seed they are drawn with: the gate answers the same twice. */
const RESAMPLES = 2000;
const SEED = 0x6d30;
/** The lower bound of the interval must be above this for a regression to be one (M0 plan 4.8). */
const FLOOR = 1.05;

const ascending = (values: readonly number[]): number[] => values.toSorted((a, b) => a - b);

/** The middle value, or the mean of the two middle ones; `NaN` of nothing. */
export function median(values: readonly number[]): number {
  const sorted = ascending(values);
  const upper = sorted.length >> 1;
  return ((sorted[upper] ?? NaN) + (sorted[sorted.length - 1 - upper] ?? NaN)) / 2;
}

/** The value at `quantile` (0 to 1) of sorted values, by the nearest-rank rule. */
function rank(sorted: readonly number[], quantile: number): number {
  return sorted[Math.max(0, Math.ceil(quantile * sorted.length) - 1)] ?? NaN;
}

/** The statistic `stat` of the samples; `value` and `p50` are the median. */
export function statOf(samples: readonly number[], stat: PerfBudget['stat']): number {
  switch (stat) {
    case 'value':
    case 'p50':
      return median(samples);
    case 'p95':
      return rank(ascending(samples), 0.95);
    case 'p99':
      return rank(ascending(samples), 0.99);
    case 'max':
      return Math.max(...samples);
    case 'min':
      return Math.min(...samples);
  }
}

/** How two series of paired runs compare. A ratio above 1 means that the head is worse. */
export interface RatioVerdict {
  /** The ratio of the medians. */
  readonly ratio: number;
  /** The 95 % interval of the ratio. */
  readonly low: number;
  readonly high: number;
  /** Worse by more than the budget allows, and certainly worse than by 5 %. */
  readonly isRegression: boolean;
}

/**
 * Compares the runs of a base and of a head build, taken in pairs.
 *
 * @throws When the series are empty or differ in length.
 */
export function compareRatio(
  base: readonly number[],
  head: readonly number[],
  options: { readonly higherIsBetter: boolean; readonly regress: number },
): RatioVerdict {
  const pairs = base.length;
  if (pairs === 0 || head.length !== pairs) throw new Error('bench: a ratio needs paired runs');
  const ratioOf = (from: readonly number[], to: readonly number[]): number =>
    options.higherIsBetter ? median(from) / median(to) : median(to) / median(from);
  const random = seededInts(SEED);
  const ratios: number[] = [];
  const drawnBase = [...base];
  const drawnHead = [...head];
  for (let resample = 0; resample < RESAMPLES; resample += 1) {
    for (let i = 0; i < pairs; i += 1) {
      const pair = random.below(pairs);
      drawnBase[i] = base[pair] ?? NaN;
      drawnHead[i] = head[pair] ?? NaN;
    }
    ratios.push(ratioOf(drawnBase, drawnHead));
  }
  const sorted = ascending(ratios);
  const ratio = ratioOf(base, head);
  const low = rank(sorted, 0.025);
  return {
    ratio,
    low,
    high: rank(sorted, 0.975),
    isRegression: ratio > 1 + options.regress && low > FLOOR,
  };
}
