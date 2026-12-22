/**
 * The graphics class of the machine and the state the shell takes from it (M0 plan 4.10, 6, 8).
 *
 * @remarks
 * Owns: the class decision as a function of what two WebGL2 context requests report, and the graphics
 * state union with its pure `transition` (STD-PAT-04).
 * Does not own: asking for the contexts (`detect-graphics.ts`) or showing the messages (`map-host.tsx`).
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

/** Only the software state has a warning to show or dismiss. */
export type GraphicsState =
  | { readonly kind: 'ok' }
  | { readonly kind: 'software'; readonly isWarningShown: boolean }
  | { readonly kind: 'blocked' };

/** What can change the state after the check. */
export type GraphicsEvent =
  /** The check was run again. */
  | { readonly kind: 'checked'; readonly graphicsClass: GraphicsClass }
  | { readonly kind: 'warning-dismissed' }
  /** The map library was refused the context it draws with. */
  | { readonly kind: 'context-unavailable' };

/** The state the shell starts in. */
export function initialGraphicsState(graphicsClass: GraphicsClass): GraphicsState {
  switch (graphicsClass) {
    case 'hardware':
      return { kind: 'ok' };
    case 'software':
      return { kind: 'software', isWarningShown: true };
    case 'none':
      return { kind: 'blocked' };
  }
}

/** The next state; `blocked` is left only by a new check. */
export function transition(state: GraphicsState, event: GraphicsEvent): GraphicsState {
  switch (event.kind) {
    case 'checked':
      return initialGraphicsState(event.graphicsClass);
    case 'warning-dismissed':
      return state.kind === 'software' ? { kind: 'software', isWarningShown: false } : state;
    case 'context-unavailable':
      return { kind: 'blocked' };
  }
}
