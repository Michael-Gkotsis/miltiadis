/**
 * The graphics class of the machine, from what two WebGL2 context requests report (M0 plan 4.10).
 *
 * @remarks
 * Owns: `GraphicsClass` and the decision as a function of the two answers.
 * Does not own: asking for the contexts (`detect-graphics.ts`) or what the shell does with the class
 * (`app/map-host`).
 * Runs in: Electron renderer. No DOM.
 */

/** `software` draws, slowly; `none` cannot draw the map at all. */
export type GraphicsClass = 'hardware' | 'software' | 'none';

/** What one WebGL2 context says of itself. */
export interface ContextReport {
  /** The adapter's name as the driver gives it. */
  readonly renderer: string;
}

/** The answers to the two context requests; `null` where no context was given. */
export interface GraphicsReport {
  /** Asked with `failIfMajorPerformanceCaveat`. */
  readonly strict: ContextReport | null;
  /** Asked without it. */
  readonly lenient: ContextReport | null;
}

const SOFTWARE_RENDERER = /swiftshader|llvmpipe|basic render/i;

/** `hardware` needs the strict context and an adapter that is not a known software renderer. */
export function graphicsClassOf({ strict, lenient }: GraphicsReport): GraphicsClass {
  if (strict !== null && !SOFTWARE_RENDERER.test(strict.renderer)) return 'hardware';
  return strict !== null || lenient !== null ? 'software' : 'none';
}
