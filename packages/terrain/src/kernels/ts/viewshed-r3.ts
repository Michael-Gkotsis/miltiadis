/**
 * Viewshed with a sight line to every cell, over a window: what the viewshed by rays is compared with, and
 * what printed products use. The TypeScript twin of `crates/tk-core/src/viewshed_r3.rs` (M2 plan 4.8).
 *
 * @remarks
 * Owns: `answerRowTs`, the texels of one row of the window.
 * Does not own: the walk along a sight line (`los.ts`), so that both give the same; the window
 * (`window.ts`), which here is built without curvature, because the walk adds the earth's bulge.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * DETERMINISM: integers only. Test: `viewshed-r3.parity.test.ts`.
 */
import { abs, max } from '@miltiadis/domain';
import { divFloor } from '@miltiadis/domain/det-math';
import { classOfSight } from './classify.ts';
import { LOS_FLAG, sightTs, type LosRules } from './los.ts';
import { NO_HEIGHT, type Heights } from './tile-cursor.ts';
import {
  critOf,
  groundAt,
  isAsked,
  ranksOf,
  REQUIRED_CM,
  requiredCmOf,
  texel,
  type View,
  type ViewWindow,
} from './viewshed-r2.ts';

/** What rows took. */
export interface SightCounts {
  /** Sight lines walked. */
  rays: number;
  /** Samples taken. */
  steps: number;
}

/** The heights of a window by the cells of the frame. */
function heightsOf(window: ViewWindow): Heights {
  const { place, blocking } = window;
  const ranks = ranksOf(window);
  let rank = 0;
  const cellOf = (col: number, row: number): number => {
    // Four bits, also in a window that nobody built.
    rank = max(rank, (ranks.only ?? ranks.at(col, row)) & 15);
    return (row - place.winRow) * place.winCols + col - place.winCol;
  };
  return {
    groundMm: (_lane, col, row) => groundAt(window, cellOf(col, row)),
    blockingMm: (_lane, col, row) => blocking[cellOf(col, row)] ?? NO_HEIGHT,
    takeRank() {
      const taken = rank;
      rank = 0;
      return taken;
    },
  };
}

/**
 * Writes the texel of each cell of `row`, a row of the frame, that `view` asks for. `targetMm` is the height
 * above the ground for which each texel gets its class, or null.
 */
export function answerRowTs(
  window: ViewWindow,
  view: View,
  rules: LosRules,
  targetMm: number | null,
  row: number,
  out: Uint32Array,
  counts: SightCounts,
): void {
  const { place } = window;
  const { obsCol, obsRow, winCol, winCols } = place;
  const heights = heightsOf(window);
  const first = (row - place.winRow) * winCols;
  /** Between neighbours nothing can stand. */
  const near = (col: number): number => {
    heights.takeRank();
    const isKnown =
      heights.groundMm(0, obsCol, obsRow) !== NO_HEIGHT &&
      heights.groundMm(1, col, row) !== NO_HEIGHT;
    const flags = isKnown ? LOS_FLAG.visible : LOS_FLAG.unknown;
    const word = isKnown
      ? texel(REQUIRED_CM.lowest, 0, heights.takeRank())
      : texel(REQUIRED_CM.unknown, 0, 0);
    return withClass(word, flags);
  };
  const withClass = (word: number, flags: number): number =>
    targetMm === null ? word : (word | (classOfSight(flags) << 28)) >>> 0;
  for (let i = 0; i < winCols; i += 1) {
    const col = winCol + i;
    const [x, y] = [col - obsCol, row - obsRow];
    if (!isAsked(view, x, y)) continue;
    const n = max(abs(x), abs(y));
    if (n < 2) {
      out[first + i] = near(col);
      continue;
    }
    const pair = {
      ...{ ax: obsCol, ay: obsRow, bx: col, by: row },
      ...{ eyeAMm: view.eyeMm, tgtBMm: targetMm ?? 0, eyeBMm: -1, tgtAMm: 0 },
    };
    const [sight] = sightTs(heights, pair, rules);
    const isUnknown = (sight.flags & LOS_FLAG.unknown) !== 0;
    counts.rays += 1;
    counts.steps += sight.steps - (isUnknown ? 0 : 1);
    const word = isUnknown
      ? texel(REQUIRED_CM.unknown, 0, 0)
      : texel(
          requiredCmOf(sight.requiredMm),
          critOf(sight.steepStep, divFloor(65_536, n)),
          sight.rank,
        );
    out[first + i] = withClass(word, sight.flags);
  }
}
