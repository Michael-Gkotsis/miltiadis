/**
 * The place of the eye while a drawn line is looked along from one place of it (M2 plan, T64).
 *
 * @remarks
 * Owns: putting the eye on a place of the line, and telling whether somebody moved it along the line or
 * took it elsewhere.
 * Does not own: which line that is and what is shown (`overview.ts`), or the view (`terrain-tools.ts`).
 * Runs in: Electron renderer.
 */
import type { Geodetic } from '@miltiadis/domain';
import type { PathAnswer } from './drawn-lines.ts';
import type { TerrainTools } from './terrain-tools.ts';
import type { Places } from './tool-points.ts';

/** A slider that rests this long is where it was meant to go: the exact view follows. */
const REST_MS = 150;
/** An eye that was moved by a key, and not taken elsewhere, is this near: in cells of the heights. */
const NEAR_STATIONS = 12;

export interface EyeOnLine {
  /** Puts it at `part` of the line, 0 to 1. */
  readonly put: (part: number, ask: 'quick' | 'full' | null) => void;
  /** The same for a slider that may move on: a quick view now, the exact one when it rests. */
  readonly slide: (part: number) => void;
  /**
   * Where the eye is after a change of the tools: the part of the line that it was moved to, `left` when
   * somebody looks from elsewhere or no more, `same` when nothing changed. `part` is where it was; null
   * when no line is looked along from one place.
   */
  readonly follow: (now: Places, before: Places, part: number | null) => number | 'left' | 'same';
  /** Forgets the eye; the view from it stays. */
  readonly forget: () => void;
  /** Takes the view from it away, if it is still there. */
  readonly remove: () => void;
}

/** The station whose place is nearest to `at`. */
function nearestStation({ places }: PathAnswer, at: Geodetic): number {
  const east = Math.cos((at.latDeg * Math.PI) / 180);
  let nearest = 0;
  let least = Infinity;
  for (const [i, { lonDeg, latDeg }] of places.entries()) {
    const square = ((lonDeg - at.lonDeg) * east) ** 2 + (latDeg - at.latDeg) ** 2;
    if (square < least) [nearest, least] = [i, square];
  }
  return nearest;
}

/** `pathOf` answers the line that is looked along, with its heights. */
export function createEyeOnLine(tools: TerrainTools, pathOf: () => PathAnswer | null): EyeOnLine {
  /** The place where this module put it. */
  let eye: Geodetic | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const put: EyeOnLine['put'] = (part, ask) => {
    const path = pathOf();
    const at = path?.places[Math.round(part * (path.places.length - 1))];
    if (at === undefined) return;
    eye = at;
    tools.moveView(at, ask);
  };
  const forget = (): void => {
    clearTimeout(timer);
    eye = null;
  };

  return {
    put,
    forget,
    slide(part) {
      put(part, 'quick');
      clearTimeout(timer);
      timer = setTimeout(() => {
        put(part, 'full');
      }, REST_MS);
    },
    follow({ observer, drag }, before, part) {
      if (observer === before.observer || observer === eye) return 'same';
      const path = part === null ? null : pathOf();
      if (part === null || path === null || observer === null || eye === null) {
        return observer === null && eye === null ? 'same' : 'left';
      }
      const last = path.places.length - 1;
      const station = nearestStation(path, observer);
      const isDragged = drag !== null || before.drag !== null;
      if (!isDragged && Math.abs(station - Math.round(part * last)) > NEAR_STATIONS) {
        forget();
        return 'left';
      }
      return station / Math.max(1, last);
    },
    remove() {
      const isThere = eye !== null && tools.store.getState().places.observer === eye;
      forget();
      if (isThere) tools.clearView();
    },
  };
}
