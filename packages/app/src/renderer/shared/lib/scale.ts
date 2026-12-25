/**
 * The scale of a view, as "1:n".
 *
 * @remarks
 * Owns: the denominator of the scale, as it is written.
 * Does not own: the words round it, or how many metres a pixel shows (`shared/map-adapter`).
 * Runs in: every runtime.
 */

/** A CSS pixel is 1/96 inch, the measure that the scale of a screen is given for. */
const PIXEL_M = 0.0254 / 96;

/** The `n` of "1:n" to three figures, without a group separator. */
export function denominatorOf(metresPerPixel: number): string {
  const exact = metresPerPixel / PIXEL_M;
  const step = 10 ** Math.max(0, Math.floor(Math.log10(exact)) - 2);
  return String(Math.round(exact / step) * step);
}
