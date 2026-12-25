/**
 * The figures of the map controls (M1 plan 8).
 *
 * @remarks
 * Owns: the steps of the tilt button.
 * Does not own: the camera (`shared/map-adapter`) or the texts.
 * Runs in: Electron renderer; no DOM.
 */

/** The tilts that the button goes through, in degrees from straight down (M1 plan 8). */
const TILTS_DEG = [0, 45, 60] as const;
/** The same on the raised map: from low down a ridge stands out against what lies behind it. */
const RAISED_TILTS_DEG = [...TILTS_DEG, 75] as const;
/** The tilt with which the raised map begins: from straight above no height is seen. */
export const RAISED_TILT_DEG = 60;

/** The tilt after the next press: the next step above the present one, and from the last one 0. */
export const nextTiltDeg = (pitchDeg: number, isRaised = false): number =>
  (isRaised ? RAISED_TILTS_DEG : TILTS_DEG).find((step) => step > pitchDeg + 0.5) ?? 0;
