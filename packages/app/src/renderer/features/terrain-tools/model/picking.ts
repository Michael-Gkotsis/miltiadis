/**
 * A place that a part of the terrain tools asks somebody for: the next tap answers (M2 plan, T62).
 *
 * @remarks
 * Owns: who asked, and answering once, also with nothing.
 * Does not own: the pointer of the map and the tool in use (`terrain-tools.ts`), or what was tapped (`../ui`).
 * Runs in: Electron renderer.
 */
import type { Geodetic } from '@miltiadis/domain';
import type { Kept } from './kept.ts';

/** The place that was given. */
export interface Picked {
  readonly at: Geodetic;
  /** The kept view that was tapped, if it was one. */
  readonly kept: Kept | null;
}

type Then = (picked: Picked | null) => void;

export interface Picking {
  /** Asks; who asked before must have been answered. */
  readonly ask: (then: Then) => void;
  /** Answers whoever asked; null calls it off. `before` runs first, and only if somebody asked. */
  readonly answer: (picked: Picked | null, before?: () => void) => void;
}

/** `onChange` hears whether a place is asked for. */
export function createPicking(onChange: (isPicking: boolean) => void): Picking {
  let asked: Then | null = null;
  return {
    ask(then) {
      asked = then;
      onChange(true);
    },
    answer(picked, before) {
      const then = asked;
      if (then === null) return;
      asked = null;
      before?.();
      onChange(false);
      then(picked);
    },
  };
}
