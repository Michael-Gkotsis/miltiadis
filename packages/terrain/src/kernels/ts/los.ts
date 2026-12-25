/**
 * Sight line between two cells: what stands in it, by how much, and how high a target must be. The
 * TypeScript twin of `crates/tk-core/src/los.rs` (M2 plan 4.3 to 4.6).
 *
 * @remarks
 * Owns: `isRay`, the limits of a ray; `sightTs`, the walk that answers for both ends at once; `profileTs`,
 * the same walk step by step for a chart.
 * Does not own: where heights come from (`Heights`); which pairs are asked for.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * ASSUMPTION(TER-SAMPLE-V1): the surface is bilinear through the centres of the cells; a ray between two
 * centres is sampled where it crosses the grid lines of its longer axis.
 * ASSUMPTION(TER-CURV-V1): the curved earth stands above the chord between the ends, rounded to 1 mm.
 * ASSUMPTION(TER-MARGIN-V1): a gap within the margin of the worst source on the ray is marginal.
 *
 * UNITS: millimetres. Inside the walk everything is multiplied by the number of steps `n`, so that no
 * step divides.
 * DETERMINISM: integers, every product below 2^53: heights lie between -1,000 and 9,064 m and eyes up to
 * 1,000 m above them, so S stays below 1.2e7 n, and S k below 5.1e15 for n up to 20,480. Test:
 * `los.parity.test.ts`.
 */
import { abs, max, sign } from '@miltiadis/domain';
import { clampInt, divCeil, divFloor, dropUm } from '@miltiadis/domain/det-math';
import { NO_HEIGHT, type Heights } from './tile-cursor.ts';

const MIN_STEPS = 2;
export const MAX_STEPS = 20_480;
const MAX_LENGTH_MM = 30_000_000;
const MAX_ABOVE_MM = 1_000_000;

/** The rank of a source whose error is not stated. */
export const RANK_NOT_STATED = 15;

/** The bits of `Sight.flags`. */
export const LOS_FLAG = {
  visible: 1,
  /** The gap is within the margin of the worst source on the ray. */
  marginal: 2,
  /** A height on the ray is not known; nothing else is said. */
  unknown: 4,
  /** The walk stopped early: the gap is an upper bound. */
  stopped: 8,
  /** A source on the ray does not state its error, so nothing is called marginal. */
  errorNotStated: 16,
} as const;

/** Two cells and what is above them, in millimetres above the ground. */
export interface LosPair {
  readonly ax: number;
  readonly ay: number;
  readonly bx: number;
  readonly by: number;
  readonly eyeAMm: number;
  readonly tgtBMm: number;
  /** Below 0 when B does not look back. */
  readonly eyeBMm: number;
  readonly tgtAMm: number;
}

/** What holds for every ray of a call. */
export interface LosRules {
  readonly cellMm: number;
  readonly isCurved: boolean;
  /** Whether a walk may stop when nothing that follows can change the class. */
  readonly stopsEarly: boolean;
  /** Margin of each source rank, 16 of them. */
  readonly margins: ArrayLike<number>;
}

/** What one end sees of the other. */
export interface Sight {
  /** Smallest gap between line and terrain, rounded down; at least 0 means visible. */
  readonly minClearMm: number;
  /** Height above the ground from which a target is seen. */
  readonly requiredMm: number;
  /** Step of the smallest gap from the eye; of equal ones the first. */
  readonly critStep: number;
  /** First step that stands in the line; 0 for none. */
  readonly firstBlockStep: number;
  /** Step of the sample that `requiredMm` clears; of equal ones the first that the walk met. */
  readonly steepStep: number;
  /** `LOS_FLAG` bits. */
  readonly flags: number;
  /** Largest source rank on the ray. */
  readonly rank: number;
  /** Step at which the walk ended, counted from A. */
  readonly steps: number;
}

/** Steps from A to B: the cells along the longer axis. */
export const stepsOf = ({ ax, ay, bx, by }: LosPair): number => max(abs(bx - ax), abs(by - ay));

/** Whether the ray of `pair` is inside the limits, for cells inside the frame. */
export function isRay(pair: LosPair, { cellMm }: LosRules): boolean {
  const n = stepsOf(pair);
  const [dx, dy] = [(pair.bx - pair.ax) * cellMm, (pair.by - pair.ay) * cellMm];
  const isAbove = (mm: number): boolean => mm >= 0 && mm <= MAX_ABOVE_MM;
  return (
    n >= MIN_STEPS &&
    n <= MAX_STEPS &&
    n * cellMm <= MAX_LENGTH_MM &&
    dx * dx + dy * dy <= MAX_LENGTH_MM * MAX_LENGTH_MM &&
    isAbove(pair.eyeAMm) &&
    isAbove(pair.tgtBMm) &&
    pair.eyeBMm <= MAX_ABOVE_MM &&
    isAbove(pair.tgtAMm)
  );
}

/** The samples of a ray, one after the other. */
class Ray {
  readonly n: number;
  readonly #m: number;
  readonly #isXMajor: boolean;
  readonly #along: number;
  readonly #across: number;
  readonly #ax: number;
  readonly #ay: number;
  /** Steps across so far, and what is left over, in parts of `n`. */
  #j = 0;
  #acc = 0;
  /** The height of the curved earth above the chord, carried from step to step (`bulgeMm`). */
  readonly #dropUm: number;
  readonly #denominator: number;
  #bulgeMm = 0;
  #rest: number;

  constructor(pair: LosPair, { cellMm, isCurved }: LosRules) {
    const [dx, dy] = [pair.bx - pair.ax, pair.by - pair.ay];
    this.#isXMajor = abs(dx) >= abs(dy);
    const [major, minor] = this.#isXMajor ? [dx, dy] : [dy, dx];
    this.n = abs(major);
    this.#m = abs(minor);
    this.#along = sign(major);
    this.#across = sign(minor);
    this.#ax = pair.ax;
    this.#ay = pair.ay;
    this.#dropUm = isCurved ? dropUm((dx * dx + dy * dy) * cellMm * cellMm) : 0;
    this.#denominator = 1000 * this.n * this.n;
    this.#rest = 500 * this.n * this.n;
  }

  /**
   * Height of what blocks at step `k` with the earth's bulge, times `n`, or null. The steps are asked in
   * order.
   */
  sample(heights: Heights, k: number): number | null {
    const { n } = this;
    this.#acc += this.#m;
    if (this.#acc >= n) {
      this.#acc -= n;
      this.#j += 1;
    }
    // k (n - k) grows by n - 2k + 1.
    this.#rest += this.#dropUm * (n - 2 * k + 1);
    if (this.#rest < 0 || this.#rest >= this.#denominator) {
      const whole = divFloor(this.#rest, this.#denominator);
      this.#bulgeMm += whole;
      this.#rest -= whole * this.#denominator;
    }
    const low = this.#blocking(heights, 0, k, this.#j);
    if (low === NO_HEIGHT) return null;
    // On a centre the cell beside it has no part, and may lie outside the frame.
    if (this.#acc === 0) return (low + this.#bulgeMm) * n;
    const high = this.#blocking(heights, 1, k, this.#j + 1);
    if (high === NO_HEIGHT) return null;
    return low * (n - this.#acc) + high * this.#acc + this.#bulgeMm * n;
  }

  #blocking(heights: Heights, lane: 0 | 1, k: number, j: number): number {
    const [along, across] = [this.#along * k, this.#across * j];
    return this.#isXMajor
      ? heights.blockingMm(lane, this.#ax + along, this.#ay + across)
      : heights.blockingMm(lane, this.#ax + across, this.#ay + along);
  }
}

/** What the walk has found so far for one end. */
class Side {
  /** Smallest gap times n. */
  min = Infinity;
  readonly #eye: number;
  readonly #rise: number;
  readonly #ground: number;
  #crit = 0;
  #firstBlock = 0;
  /** The steepest sample as height above the eye, times n, and its step. */
  #steep = -1;
  #steepStep = 0;

  constructor(eye: number, top: number, ground: number) {
    this.#eye = eye;
    this.#rise = top - eye;
    this.#ground = ground;
  }

  /**
   * Takes the sample `z` (times `n`) at step `k` from this end. `isReversed` when the steps come from the
   * far end: then the last of equal ones is the first from here.
   */
  take(z: number, k: number, n: number, isReversed: boolean): void {
    const above = z - this.#eye * n;
    const gap = this.#rise * k - above;
    if (gap < this.min || (isReversed && gap === this.min)) {
      this.min = gap;
      this.#crit = k;
    }
    if (gap < 0 && (isReversed || this.#firstBlock === 0)) this.#firstBlock = k;
    if (above * this.#steepStep > this.#steep * k) {
      this.#steep = above;
      this.#steepStep = k;
    }
  }

  finish(n: number, rank: number, { margins }: LosRules, stoppedAt: number | null): Sight {
    const minClearMm = divFloor(this.min, n);
    let flags = this.min >= 0 ? LOS_FLAG.visible : 0;
    if (rank === RANK_NOT_STATED) flags |= LOS_FLAG.errorNotStated;
    else if (abs(minClearMm) <= (margins[rank] ?? 0)) flags |= LOS_FLAG.marginal;
    if (stoppedAt !== null) flags |= LOS_FLAG.stopped;
    const required = this.#eye + divCeil(this.#steep, this.#steepStep) - this.#ground;
    return {
      minClearMm,
      // Beyond any target; a first step up a cliff can ask for more than 32 bits.
      requiredMm: clampInt(required, -0x8000_0000, 0x7fff_ffff),
      critStep: this.#crit,
      firstBlockStep: this.#firstBlock,
      steepStep: this.#steepStep,
      flags,
      rank,
      steps: stoppedAt ?? n,
    };
  }
}

/** The answer when a height at step `at` is not known. */
const unknown = (at: number): Sight => ({
  minClearMm: 0,
  requiredMm: 0,
  critStep: 0,
  firstBlockStep: 0,
  steepStep: 0,
  flags: LOS_FLAG.unknown,
  rank: 0,
  steps: at,
});

/**
 * Walks the ray of `pair`, which `isRay` accepted, and answers for A and, if it looks back, for B.
 *
 * A height that is not known ends the walk, and both answers are unknown.
 */
export function sightTs(
  heights: Heights,
  pair: LosPair,
  rules: LosRules,
): readonly [fromA: Sight, fromB: Sight | null] {
  heights.takeRank();
  const ray = new Ray(pair, rules);
  const { n } = ray;
  const looksBack = pair.eyeBMm >= 0;
  const both = (sight: Sight): readonly [Sight, Sight | null] => [sight, looksBack ? sight : null];
  const groundA = heights.groundMm(0, pair.ax, pair.ay);
  if (groundA === NO_HEIGHT) return both(unknown(0));
  const groundB = heights.groundMm(1, pair.bx, pair.by);
  if (groundB === NO_HEIGHT) return both(unknown(0));
  const fromA = new Side(groundA + pair.eyeAMm, groundB + pair.tgtBMm, groundB);
  const fromB = new Side(groundB + pair.eyeBMm, groundA + pair.tgtAMm, groundA);
  // No source on the rest of the ray can have a larger margin than this.
  let widest = 0;
  for (let rank = 0; rank <= RANK_NOT_STATED; rank += 1)
    widest = max(widest, rules.margins[rank] ?? 0);
  const hidden = -widest * n;
  let stoppedAt: number | null = null;
  for (let k = 1; k < n; k += 1) {
    const z = ray.sample(heights, k);
    if (z === null) return both(unknown(k));
    fromA.take(z, k, n, false);
    if (looksBack) fromB.take(z, n - k, n, true);
    if (rules.stopsEarly && fromA.min < hidden && (!looksBack || fromB.min < hidden)) {
      stoppedAt = k;
      break;
    }
  }
  const rank = heights.takeRank();
  return [
    fromA.finish(n, rank, rules, stoppedAt),
    looksBack ? fromB.finish(n, rank, rules, stoppedAt) : null,
  ];
}

/**
 * Writes, for each step from A to B, the height of what blocks with the earth's bulge, and the height of the
 * line from the eye at A to the top of the target at B; both rounded so that their difference is the gap
 * rounded down, as `minClearMm` is. `out` has two words for each of the n + 1 steps.
 *
 * The ends stand on their ground. Where a height is not known, and for the whole line when that of an end is
 * not, the value is `NO_HEIGHT`.
 */
export function profileTs(heights: Heights, pair: LosPair, rules: LosRules, out: Int32Array): void {
  const ray = new Ray(pair, rules);
  const { n } = ray;
  const groundA = heights.groundMm(0, pair.ax, pair.ay);
  const groundB = heights.groundMm(1, pair.bx, pair.by);
  const hasLine = groundA !== NO_HEIGHT && groundB !== NO_HEIGHT;
  const eye = groundA + pair.eyeAMm;
  const rise = groundB + pair.tgtBMm - eye;
  for (let k = 0; k <= n; k += 1) {
    const end = k === 0 ? groundA : groundB;
    const endBlock = end === NO_HEIGHT ? null : end * n;
    const block = k === 0 || k === n ? endBlock : ray.sample(heights, k);
    const line = eye * n + rise * k;
    const lineMm = hasLine ? divFloor(line, n) : NO_HEIGHT;
    let blockMm = NO_HEIGHT;
    if (block !== null) {
      blockMm = hasLine ? lineMm - divFloor(line - block, n) : divFloor(block, n);
    }
    out[2 * k] = blockMm;
    out[2 * k + 1] = lineMm;
  }
}
