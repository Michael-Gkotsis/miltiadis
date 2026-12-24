/**
 * The height at any point, and along a line: the TypeScript twin of `crates/tk-core/src/sample.rs`, which
 * explains the rules (M2 plan 4.13).
 *
 * @remarks
 * Owns: `sampleTs`, `stationTs`, `SAMPLE_FLAG`.
 * Does not own: where tiles lie (`surface-calls.ts`), reading them (`tile-cursor.ts`).
 * Runs in: every runtime that runs kernels. No DOM, no Node imports.
 *
 * ASSUMPTION(TER-SAMPLE-V1): the ground is the bilinear surface through the heights at the centres of the
 * cells; beyond the outermost centres it goes on level. What stands on it is that of the cell.
 *
 * UNITS: millimetres, points from the south-west corner of the frame.
 * DETERMINISM: integers, every product below 2^53. Test: `surface.parity.test.ts`.
 */
import { max, min } from '@miltiadis/domain';
import { divFloor } from '@miltiadis/domain/det-math';
import { NO_HEIGHT, type Heights } from './tile-cursor.ts';

/** The bits of `SampleOut.flags`: a height that is not known is 0. */
export const SAMPLE_FLAG = { noGround: 1, noObject: 2 } as const;

/** Where the cells lie. */
export interface SampleGrid {
  readonly cols: number;
  readonly rows: number;
  readonly cellMm: number;
}

/** What is at a point. */
export interface Sample {
  /** Height of the ground, rounded half up. */
  readonly groundMm: number;
  /** Height above the ground of what stands there. */
  readonly objectMm: number;
  readonly flags: number;
  /** Largest source rank of what was read. */
  readonly rank: number;
}

/** The two cells beside a coordinate, and the weight of the second in half cells of a millimetre. */
function beside(mm: number, cellMm: number, count: number): [number, number, number] {
  const from = 2 * mm - cellMm;
  const first = divFloor(from, 2 * cellMm);
  const on = (cell: number): number => max(0, min(count - 1, cell));
  return [on(first), on(first + 1), from - 2 * cellMm * first];
}

/** The mean of `a` and `b` with the weights `side - w` and `w`, as quotient and remainder of `side`. */
function mix(a: number, b: number, w: number, side: number): [number, number] {
  const sum = a * (side - w) + b * w;
  const whole = divFloor(sum, side);
  return [whole, sum - whole * side];
}

/** What is at the point `x`, `y`, which lies on the frame. */
export function sampleTs(heights: Heights, grid: SampleGrid, x: number, y: number): Sample {
  const side = 2 * grid.cellMm;
  const [west, east, dx] = beside(x, grid.cellMm, grid.cols);
  const [south, north, dy] = beside(y, grid.cellMm, grid.rows);
  // A corner without weight says nothing, so it may be unknown.
  const sw = heights.groundMm(0, west, south);
  const se = dx === 0 ? 0 : heights.groundMm(1, east, south);
  const nw = dy === 0 ? 0 : heights.groundMm(0, west, north);
  const ne = dx === 0 || dy === 0 ? 0 : heights.groundMm(1, east, north);
  let [groundMm, objectMm, flags] = [0, 0, 0];
  if (sw === NO_HEIGHT || se === NO_HEIGHT || nw === NO_HEIGHT || ne === NO_HEIGHT) {
    flags += SAMPLE_FLAG.noGround;
  } else {
    const [low, lowRest] = mix(sw, se, dx, side);
    const [high, highRest] = mix(nw, ne, dx, side);
    const [whole, rest] = mix(low, high, dy, side);
    const small = rest * side + lowRest * (side - dy) + highRest * dy + (side * side) / 2;
    groundMm = whole + divFloor(small, side * side);
  }
  const col = min(divFloor(x, grid.cellMm), grid.cols - 1);
  const row = min(divFloor(y, grid.cellMm), grid.rows - 1);
  const lane = col === west ? 0 : 1;
  const under = heights.groundMm(lane, col, row);
  const top = heights.blockingMm(lane, col, row);
  if (top === NO_HEIGHT || under === NO_HEIGHT) flags += SAMPLE_FLAG.noObject;
  else objectMm = top - under;
  return { groundMm, objectMm, flags, rank: heights.takeRank() };
}

/** Coordinate of station `i` of the `count` at equal distances from `a` to `b`, both included. */
export const stationTs = (a: number, b: number, i: number, count: number): number =>
  a + divFloor((b - a) * i, count - 1);
