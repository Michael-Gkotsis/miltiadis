/**
 * The sight-line loop: a Bresenham walk over a height grid that keeps the steepest slope (M0 plan 4.9;
 * the inner loop of the M2 kernel, R2 PERF-SPA-02).
 *
 * @remarks
 * Owns: a seeded grid of 4,096 by 4,096 heights, seeded lines over it, and the walk.
 * Does not own: a line-of-sight answer: no eye height, no target, no early exit.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * DETERMINISM: slopes are compared by cross-multiplication; the products stay below
 * `65,535 x 4,095 < 2^31`, so 32-bit integers are exact.
 */
import { abs, max } from '@miltiadis/domain';
import { fold, seededWords, type ProbeLoop } from './loop.ts';

const SIDE = 4096;
const LINES = 128;
const EXPECTED = 0x948f_99cd;

/** Builds the grid and the lines. */
export function createSightLine(): ProbeLoop {
  const heights = new Uint16Array(SIDE * SIDE);
  const next = seededWords(0x51_9e_71);
  for (let i = 0; i < heights.length; i += 1) heights[i] = next() & 0xffff;
  const lines = Int32Array.from({ length: LINES * 4 }, () => next() % SIDE);
  let opsPerRun = 0;
  for (let i = 0; i < lines.length; i += 4) opsPerRun += steps(lines, i);

  return {
    opsPerRun,
    expected: EXPECTED,
    run() {
      let h = 0;
      for (let line = 0; line < lines.length; line += 4) {
        const x0 = lines[line] ?? 0;
        const y0 = lines[line + 1] ?? 0;
        const dx = (lines[line + 2] ?? 0) - x0;
        const dy = (lines[line + 3] ?? 0) - y0;
        const n = steps(lines, line);
        // The major axis moves every step, the minor one when the error passes half a cell.
        const xMajor = abs(dx) >= abs(dy);
        const major = xMajor ? (dx < 0 ? -1 : 1) : dy < 0 ? -SIDE : SIDE;
        const minor = xMajor ? (dy < 0 ? -SIDE : SIDE) : dx < 0 ? -1 : 1;
        const rise = xMajor ? abs(dy) : abs(dx);
        let at = y0 * SIDE + x0;
        const eye = heights[at] ?? 0;
        let error = n >> 1;
        let bestRise = -65_536;
        let bestRun = 1;
        for (let i = 1; i <= n; i += 1) {
          at += major;
          error -= rise;
          if (error < 0) {
            at += minor;
            error += n;
          }
          const climb = (heights[at] ?? 0) - eye;
          if (climb * bestRun > bestRise * i) {
            bestRise = climb;
            bestRun = i;
          }
        }
        h = fold(fold(h, bestRise), bestRun);
      }
      return h;
    },
  };
}

/** The steps of the line that starts at `line`. */
function steps(lines: Int32Array, line: number): number {
  const dx = (lines[line + 2] ?? 0) - (lines[line] ?? 0);
  const dy = (lines[line + 3] ?? 0) - (lines[line + 1] ?? 0);
  return max(abs(dx), abs(dy));
}
