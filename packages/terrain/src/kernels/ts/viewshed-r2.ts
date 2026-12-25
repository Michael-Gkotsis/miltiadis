/**
 * Viewshed by rays to the edge of the circle, R2: for each cell the height from which a target is seen. The
 * TypeScript twin of `crates/tk-core/src/viewshed_r2.rs` (M2 plan 4.7).
 *
 * @remarks
 * Owns: `octantRays`, how the circle is cut; `walkRaysTs`, the walk over a window; `observerCellTs`; the
 * texel of a cell.
 * Does not own: the window (`window.ts`); the class of a cell, which follows from its height and that of
 * the target; who walks which part.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * ASSUMPTION(TER-SAMPLE-V1): a ray is sampled where it crosses the grid lines of its longer axis, between
 * the two cells beside it; in a window of highest cells the higher of the two counts.
 * ASSUMPTION(TER-R2-OWNER-V1): a cell takes its answer from the one ray that is nearest its direction.
 * ASSUMPTION(TER-BANDS-V1): a coarser window answers only for the cells from `inner` on.
 * Beyond the edge of the window the ground goes on as at the edge.
 *
 * UNITS: millimetres in the window, centimetres in a texel. Inside the walk heights above the eye are
 * multiplied by the radius `r`, so that no step divides.
 * DETERMINISM: integers. A cell belongs to one ray, `round(j r / k)`, so the result does not depend on how
 * the rays are shared out. Every product is below 2^53: heights above the eye are below 1.2e7 and r at most
 * 2,048, so S k stays below 5.1e13. Test: `viewshed-r2.parity.test.ts`.
 */
import { abs, max, min } from '@miltiadis/domain';
import { clampInt, divCeil, divFloor } from '@miltiadis/domain/det-math';
import { NO_HEIGHT, OBJECT_MM } from './tile-cursor.ts';
import type { WindowPlace } from './window.ts';

/** Largest radius in cells. */
export const MAX_RADIUS = 2048;
/** Largest part of a limit vector. */
export const MAX_LIMIT = 0x10_0000;

/** Required heights with a meaning of their own, in centimetres: the low 16 bits of a texel, signed. */
export const REQUIRED_CM = {
  /** Nothing is known of the cell, or of the way to it. */
  unknown: -32_768,
  /** Nothing can block; also for all that is lower. */
  lowest: -32_767,
  /** For all that is higher. */
  highest: 32_766,
  /** No ray answers for the cell. */
  notComputed: 32_767,
} as const;

const TILE_BITS = 9;

/** A window and what it says of its cells, row by row from the south-west. */
export interface ViewWindow {
  readonly place: WindowPlace;
  readonly blocking: Int32Array;
  /** As in `WindowRow`; the ground itself when the window holds the highest of each cell. */
  readonly under: Uint8Array | Int32Array;
  /** Largest source rank of each tile that the window touches. */
  readonly ranks: Uint8Array;
}

/** A vector east and north. */
export type Limit = readonly [east: number, north: number];

/** What is asked for. */
export interface View {
  readonly eyeMm: number;
  /** Radius in cells, at least 1. */
  readonly radius: number;
  /** Cells nearer than this are left out. */
  readonly inner: number;
  /** The left and the right limit; the view goes clockwise from left to right. */
  readonly limits: readonly [left: Limit, right: Limit] | null;
}

/** What a walk did. */
export interface ViewCounts {
  samples: number;
  cells: number;
  horizonUpdates: number;
}

/**
 * Directions along and across of each octant, counter-clockwise from the east. Even ones have the axis, odd
 * ones the diagonal.
 */
const OCTANTS = [
  [1, 0, 0, 1],
  [0, 1, 1, 0],
  [0, 1, -1, 0],
  [-1, 0, 0, 1],
  [-1, 0, 0, -1],
  [0, -1, -1, 0],
  [0, -1, 1, 0],
  [1, 0, 0, -1],
] as const;

/** The octant of `sector` and the first and the end of its rays, for circles cut in 8 `perOctant` sectors. */
export function octantRays(
  sector: number,
  perOctant: number,
  radius: number,
): readonly [octant: number, from: number, end: number] {
  const octant = divFloor(sector, perOctant);
  const part = sector - octant * perOctant;
  const from = (n: number): number => divFloor(radius * n, perOctant) + (octant % 2);
  return [octant, from(part), from(part + 1)];
}

/** The word of a cell. */
export const texel = (requiredCm: number, crit: number, rank: number): number =>
  ((requiredCm & 0xffff) | (crit << 16) | (rank << 24)) >>> 0;

/** Whether the way to a cell lies between the limits. */
function isInside([left, right]: readonly [Limit, Limit], x: number, y: number): boolean {
  const isRightOfLeft = left[0] * y - left[1] * x <= 0;
  const isLeftOfRight = x * right[1] - y * right[0] <= 0;
  return left[0] * right[1] - left[1] * right[0] < 0
    ? isRightOfLeft && isLeftOfRight
    : isRightOfLeft || isLeftOfRight; // Half a turn or more.
}

/** The ground of a cell of the window, or `NO_HEIGHT`. */
export const groundAt = ({ blocking, under }: ViewWindow, cell: number): number => {
  const below = under[cell] ?? 0;
  if (under instanceof Int32Array) return below;
  const height = blocking[cell] ?? 0;
  // 32 bits, as in the kernel, also for a window that nobody built.
  return height === NO_HEIGHT ? NO_HEIGHT : (height - OBJECT_MM * below) | 0;
};

/** Ranks by cell of the frame, and the rank itself when every tile has the same. */
export function ranksOf({ place, ranks }: ViewWindow): {
  readonly only: number | null;
  at(col: number, row: number): number;
} {
  const [west, south] = [place.winCol >> TILE_BITS, place.winRow >> TILE_BITS];
  const cols = ((place.winCol + place.winCols - 1) >> TILE_BITS) - west + 1;
  const head = ranks[0] ?? 0;
  return {
    only: ranks.every((rank) => rank === head) ? head : null,
    at: (col, row) => ranks[((row >> TILE_BITS) - south) * cols + (col >> TILE_BITS) - west] ?? 0,
  };
}

/** The height in a texel for a target that is seen from `mm` above the ground: rounded up, within limits. */
const requiredCmOf = (mm: number): number =>
  clampInt(divCeil(mm, 10), REQUIRED_CM.lowest, REQUIRED_CM.highest);

/**
 * Where the critical sample lies: `step` of the steps whose number `inverse` is 65,536 divided by, in parts
 * of 255, rounded up.
 */
export const critOf = (step: number, inverse: number): number =>
  min((step * inverse * 255 + 65_535) >> 16, 255);

/**
 * The texel of a cell whose target is seen from `mm` above the ground. When the height lies outside the limits,
 * `crit` grows by as much as the height is cut, so that the gap that is estimated from the two stays what it was.
 */
export function answerOf(mm: number, crit: number, rank: number): number {
  const cm = requiredCmOf(mm);
  if (cm !== REQUIRED_CM.lowest && cm !== REQUIRED_CM.highest) return texel(cm, crit, rank);
  const limit = abs(cm);
  // More than this times any `crit` gives 255.
  const all = min(abs(divCeil(mm, 10)), 255 * limit);
  return texel(cm, min(divCeil(crit * all, limit), 255), rank);
}

/** Whether the view asks for the cell `x` east and `y` north of the observer. */
export function isAsked({ radius, inner, limits }: View, x: number, y: number): boolean {
  const square = x * x + y * y;
  return (
    square >= inner * inner &&
    square <= radius * radius &&
    (square === 0 || limits === null || isInside(limits, x, y))
  );
}

const observerIn = ({ winCol, winRow, winCols, obsCol, obsRow }: WindowPlace): number =>
  (obsRow - winRow) * winCols + obsCol - winCol;

/** Answers for the cell of the observer, which no ray owns; gives the number of cells written. */
export function observerCellTs(window: ViewWindow, view: View, out: Uint32Array): number {
  if (view.inner > 0) return 0;
  const { place } = window;
  const cell = observerIn(place);
  const rank = ranksOf(window).at(place.obsCol, place.obsRow);
  out[cell] =
    groundAt(window, cell) === NO_HEIGHT
      ? texel(REQUIRED_CM.unknown, 0, 0)
      : texel(REQUIRED_CM.lowest, 0, rank);
  return 1;
}

/** Walks the rays `from` to `end` of `octant`, writes the texel of each cell that they own and counts. */
export function walkRaysTs(
  window: ViewWindow,
  view: View,
  octant: number,
  from: number,
  end: number,
  out: Uint32Array,
  counts: ViewCounts,
): void {
  const { place, blocking, under } = window;
  const [ax, ay, bx, by] = OCTANTS[octant] ?? OCTANTS[0];
  const { radius: r, limits } = view;
  const [square, inner] = [r * r, view.inner * view.inner];
  const { obsCol, obsRow } = place;
  /** Cells between the observer and the edge of the window. */
  const reach = (x: number, y: number): number => {
    if (x !== 0) return x > 0 ? place.winCol + place.winCols - 1 - obsCol : obsCol - place.winCol;
    return y > 0 ? place.winRow + place.winRows - 1 - obsRow : obsRow - place.winRow;
  };
  const [kEnd, jEnd] = [min(reach(ax, ay), r), reach(bx, by)];
  const next = ay * place.winCols + ax;
  const beside = by * place.winCols + bx;
  const origin = observerIn(place);
  const isHighest = under instanceof Int32Array;
  const observer = groundAt(window, origin);
  const eye = observer + view.eyeMm;
  const aboveEye = eye * r;
  const ranks = ranksOf(window);
  const rankAt = (k: number, j: number): number =>
    ranks.only ?? ranks.at(obsCol + k * ax + j * bx, obsRow + k * ay + j * by);
  const inverse = new Uint32Array(r + 1);
  for (let k = 1; k <= r; k += 1) inverse[k] = divFloor(65_536, k);

  let [samples, cells, horizonUpdates] = [0, 0, 0];
  for (let p = from; p < end; p += 1) {
    let [acc, j, at] = [0, 0, origin];
    // The steepest sample so far, times r, and its step; 0 for none.
    let [steep, steepStep] = [0, 0];
    // The sight line over it, as height above the eye rounded up, and the rest in parts of `denominator`;
    // it is carried from step to step and divided only when the steepest sample changes.
    let [lineMm, lineRest, stepMm, stepRest, denominator] = [0, 0, 0, 0, 1];
    let isKnown = observer !== NO_HEIGHT;
    let rank = rankAt(0, 0);
    for (let k = 1; k <= kEnd; k += 1) {
      lineMm += stepMm;
      lineRest += stepRest;
      if (lineRest >= denominator) {
        lineRest -= denominator;
        lineMm += 1;
      }
      acc += p;
      at += next;
      if (acc >= r) {
        acc -= r;
        j += 1;
        at += beside;
      }
      if (k * k + j * j > square || j > jEnd) break;
      samples += 1;
      const low = blocking[at] ?? 0;
      const hasHigh = acc > 0 && j < jEnd;
      const high = hasHigh ? (blocking[at + beside] ?? 0) : low;

      const isFar = 2 * acc >= r;
      const near = isFar ? j + 1 : j;
      const fromAxis = 2 * near * r;
      const distance = k * k + near * near;
      if (
        (2 * p - 1) * k <= fromAxis &&
        fromAxis < (2 * p + 1) * k &&
        distance <= square &&
        distance >= inner &&
        near <= jEnd &&
        (limits === null || isInside(limits, k * ax + near * bx, k * ay + near * by))
      ) {
        const cell = isFar ? at + beside : at;
        cells += 1;
        const ground = isKnown ? groundAt(window, cell) : NO_HEIGHT;
        if (ground === NO_HEIGHT) {
          out[cell] = texel(REQUIRED_CM.unknown, 0, 0);
        } else if (steepStep === 0) {
          out[cell] = texel(REQUIRED_CM.lowest, 0, max(rank, rankAt(k, near)));
        } else {
          const crit = critOf(steepStep, inverse[k] ?? 0);
          out[cell] = answerOf(eye + lineMm - ground, crit, max(rank, rankAt(k, near)));
        }
      }

      // What follows a height that is not known is not known either.
      isKnown = isKnown && low !== NO_HEIGHT && high !== NO_HEIGHT;
      if (isKnown) {
        const height = isHighest ? max(low, high) * r : low * (r - acc) + high * acc;
        const above = height - aboveEye;
        // Compared by multiplying across; both steps are above 0.
        if (steepStep === 0 || above * steepStep > steep * k) {
          steep = above;
          steepStep = k;
          denominator = r * k;
          stepMm = divFloor(above, denominator);
          stepRest = above - stepMm * denominator;
          // Rounding up is rounding down with the largest rest added.
          const sum = stepRest * k + denominator - 1;
          const more = divFloor(sum, denominator);
          lineMm = stepMm * k + more;
          lineRest = sum - more * denominator;
          horizonUpdates += 1;
        }
      }
      if (ranks.only === null) {
        rank = max(rank, rankAt(k, j));
        if (hasHigh) rank = max(rank, rankAt(k, j + 1));
      }
    }
  }
  counts.samples += samples;
  counts.cells += cells;
  counts.horizonUpdates += horizonUpdates;
}
