/**
 * The places of the terrain tools as a pure transition function over taps and drags (M2 plan 8).
 *
 * @remarks
 * Owns: which places a tool has and what a tap or a drag does to them.
 * Does not own: telling gestures apart (`shared/lib`), or what is worked out for the places
 * (`terrain-tools.ts`).
 * Runs in: Electron renderer, without the DOM.
 *
 * INVARIANT: a line has its second place only after its first.
 */
import type { Geodetic } from '@miltiadis/domain';

/** `sight` and `profile` have a line from A to B, `view` one place. */
export type TerrainTool = 'sight' | 'profile' | 'view';

export interface Line {
  readonly a: Geodetic;
  readonly b: Geodetic | null;
}

/** What can be moved: an end of the line, or the place of the view. */
export type PlaceName = 'a' | 'b' | 'observer';

export interface Places {
  readonly line: Line | null;
  readonly observer: Geodetic | null;
  /** The place that was picked up: the next tap puts it down. */
  readonly held: PlaceName | null;
  /** What a drag under way moves, and what to put back if it is taken away. */
  readonly drag: {
    readonly end: PlaceName;
    readonly before: Pick<Places, 'line' | 'observer'>;
  } | null;
}

export type PlaceEvent =
  | {
      readonly type: 'tap';
      readonly at: Geodetic;
      /** Whether `place` is under the pointer. */
      readonly isOn?: (place: Geodetic) => boolean;
    }
  | {
      readonly type: 'dragStart';
      readonly from: Geodetic;
      readonly at: Geodetic;
      /** Whether `place` is under the pointer. */
      readonly isOn: (place: Geodetic) => boolean;
    }
  | { readonly type: 'dragMove' | 'dragEnd'; readonly at: Geodetic }
  | { readonly type: 'abort' }
  | { readonly type: 'hold'; readonly end: PlaceName | null };

export const NO_PLACES: Places = { line: null, observer: null, held: null, drag: null };

/** The places with `end` at `at`; the same places where there is no such end. */
export function withEndAt(places: Places, end: PlaceName, at: Geodetic): Places {
  const { line } = places;
  if (end === 'observer') return { ...places, observer: at };
  if (line?.[end] == null) return places;
  return { ...places, line: { ...line, [end]: at } };
}

function moved(places: Places, at: Geodetic): Places {
  return places.drag === null ? places : withEndAt(places, places.drag.end, at);
}

/** The end of a whole line that is under the pointer. */
function endUnder(line: Line | null, isOn: (place: Geodetic) => boolean): 'a' | 'b' | null {
  if (line?.b == null) return null;
  if (isOn(line.b)) return 'b';
  return isOn(line.a) ? 'a' : null;
}

/** The places after `event` for the tool in use. */
export function withEvent(places: Places, tool: TerrainTool, event: PlaceEvent): Places {
  const { line, observer, held, drag } = places;
  switch (event.type) {
    case 'tap': {
      if (tool === 'view') {
        return { ...places, observer: event.at, held: held === 'observer' ? null : held };
      }
      if (held !== null && held !== 'observer')
        return { ...withEndAt(places, held, event.at), held: null };
      const end = event.isOn === undefined ? null : endUnder(line, event.isOn);
      if (end !== null) return { ...places, held: end };
      // A third tap elsewhere starts a new line.
      return line?.b !== null
        ? { ...places, line: { a: event.at, b: null } }
        : { ...places, line: { ...line, b: event.at } };
    }
    case 'dragStart': {
      const before = { line, observer };
      if (tool === 'view')
        return { ...places, observer: event.at, drag: { end: 'observer', before } };
      const end = endUnder(line, event.isOn);
      if (end !== null) return moved({ ...places, held: null, drag: { end, before } }, event.at);
      return {
        ...places,
        line: { a: event.from, b: event.at },
        held: null,
        drag: { end: 'b', before },
      };
    }
    case 'dragMove':
      return moved(places, event.at);
    case 'dragEnd':
      return { ...moved(places, event.at), drag: null };
    case 'abort':
      return drag === null ? places : { ...places, ...drag.before, drag: null };
    case 'hold':
      return held === event.end ? places : { ...places, held: event.end };
  }
}
