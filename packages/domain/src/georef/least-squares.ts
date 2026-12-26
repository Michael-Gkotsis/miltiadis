/**
 * Least squares by Householder reflections, for the few unknowns that place a map sheet (M15-T02).
 *
 * @remarks
 * Owns: `leastSquares`, with the check that the equations fix every unknown.
 * Does not own: which equations a kind of sheet gives (`fit.ts`).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * DETERMINISM: columns and rows in the order given, sums in index order, and only `+ - * /` and `sqrt`.
 * Test: `fit.test.ts`, the order of the points.
 */
import { abs, sqrt } from '../det-math/exact.ts';

/**
 * How little of a column may be left beside the columns before it, as a part of a column of ones. Below
 * this an unknown hangs on the last digit of a point: three points of a sheet that lie on one line do not
 * say how the sheet is turned about that line.
 */
const LEAST_PIVOT = 1e-3;

/**
 * The `columns` unknowns that bring `matrix` times them closest to `target`; null when the equations do not
 * fix all of them.
 *
 * @remarks
 * UNITS: `matrix` is row by row. The caller scales it so that its entries are about 1 at most.
 */
export function leastSquares(
  matrix: Float64Array,
  target: Float64Array,
  columns: number,
): Float64Array | null {
  const rows = target.length;
  if (rows < columns) return null;
  const a = matrix.slice();
  const b = target.slice();
  // SAFETY: every index below is smaller than the length, so no element is missing.
  const at = (row: number, column: number): number => a[row * columns + column] ?? 0;
  const diagonal = new Float64Array(columns);
  for (let k = 0; k < columns; k += 1) {
    let square = 0;
    for (let row = k; row < rows; row += 1) square += at(row, k) * at(row, k);
    const length = sqrt(square);
    if (!(length > LEAST_PIVOT * sqrt(rows))) return null;
    const pivot = at(k, k) > 0 ? -length : length;
    diagonal[k] = pivot;
    a[k * columns + k] = at(k, k) - pivot;
    // Half the square of the reflection vector, whose first element was just set.
    const half = abs(pivot * at(k, k));
    for (let column = k + 1; column < columns; column += 1) {
      let dot = 0;
      for (let row = k; row < rows; row += 1) dot += at(row, k) * at(row, column);
      const part = dot / half;
      for (let row = k; row < rows; row += 1) {
        a[row * columns + column] = at(row, column) - part * at(row, k);
      }
    }
    let dot = 0;
    for (let row = k; row < rows; row += 1) dot += at(row, k) * (b[row] ?? 0);
    const part = dot / half;
    for (let row = k; row < rows; row += 1) b[row] = (b[row] ?? 0) - part * at(row, k);
  }
  const unknowns = new Float64Array(columns);
  for (let k = columns - 1; k >= 0; k -= 1) {
    let rest = b[k] ?? 0;
    for (let column = k + 1; column < columns; column += 1) {
      rest -= at(k, column) * (unknowns[column] ?? 0);
    }
    unknowns[k] = rest / (diagonal[k] ?? 1);
  }
  return unknowns;
}
