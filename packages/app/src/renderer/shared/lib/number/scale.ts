/**
 * The scale of a view, as "1:n" and as a bar.
 *
 * @remarks
 * Owns: the denominator of the scale, as it is written, and the length that a scale bar shows.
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

/**
 * The longest of 1, 2 or 5 times a power of ten metres that is at most `maxPx` pixels long, and its
 * length on the screen. On a tilted map it holds across the middle of the view.
 */
export function scaleLengthOf(
  metresPerPixel: number,
  maxPx = 100,
): { readonly metres: number; readonly widthPx: number } {
  const longest = metresPerPixel * maxPx;
  const power = 10 ** Math.floor(Math.log10(longest));
  const metres = ([5, 2].find((n) => n * power <= longest) ?? 1) * power;
  return { metres, widthPx: metres / metresPerPixel };
}
