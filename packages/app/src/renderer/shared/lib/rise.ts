/**
 * Climb and descent as they are said (M2 plan, T32).
 *
 * @remarks
 * Owns: `roundedRise`.
 * Does not own: the sum itself or its words.
 * Runs in: Electron renderer.
 */

/**
 * `metres` of climb or descent, rounded to 5 m, and to 10 m from 100 m on. The small errors of the
 * heights add up along a line, so that a finer figure would say more than is known.
 */
export function roundedRise(metres: number): number {
  const step = metres < 100 ? 5 : 10;
  return Math.round(metres / step) * step;
}
