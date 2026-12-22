/**
 * The state the shell takes from the graphics class of the machine (M0 plan 4.10, 6, 8).
 *
 * @remarks
 * Owns: the graphics state union with its pure `transition` (STD-PAT-04).
 * Does not own: asking for the contexts or the class decision (`shared/graphics`) or showing the
 * messages (`map-host.tsx`).
 */
import type { GraphicsClass } from '@/shared/graphics/index.ts';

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
