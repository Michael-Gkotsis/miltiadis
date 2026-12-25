/**
 * The figures of the map controls and the scale bar (M1 plan 8).
 *
 * @remarks
 * Owns: the steps of the tilt button and the lengths that the scale bar shows.
 * Does not own: the camera (`shared/map-adapter`) or the texts.
 * Runs in: Electron renderer; no DOM.
 */

/** The tilts that the button goes through, in degrees from straight down (M1 plan 8). */
const TILTS_DEG = [0, 45, 60, 75] as const;

/** The tilt after the next press: the next step above the present one, and from the last one 0. */
export const nextTiltDeg = (pitchDeg: number): number =>
  TILTS_DEG.find((step) => step > pitchDeg + 0.5) ?? 0;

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
