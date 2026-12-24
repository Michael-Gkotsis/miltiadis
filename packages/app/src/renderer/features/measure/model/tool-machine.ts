/**
 * The measure tools as a pure transition function over taps, drags and keys (M1 plan 2.5, 8).
 *
 * @remarks
 * Owns: which points the measurement being drawn has, what a drag moves and when a measurement is
 * finished.
 * Does not own: telling gestures apart (`shared/lib`), the figures of a measurement (`../lib`),
 * keeping the finished ones (`measure-session.ts`) or drawing.
 * Runs in: Electron renderer, without the DOM.
 *
 * INVARIANT: `drag` is null or names a point of `points`; with no drag under way no two points in a
 * row are the same place. A committed distance has two points or more, an area three or more, a
 * bearing two, a ring and a text one.
 *
 * A distance goes on leg by leg with every tap until it is finished, so that nothing has to be pressed
 * between two legs. One drag from bare ground is a whole distance and finishes by itself.
 */
import type { Geodetic } from '@miltiadis/domain';
import { isSamePlace } from '../lib/shape.ts';

export type Tool = 'select' | 'distance' | 'bearing' | 'area' | 'rings' | 'text';
export type MeasureKind = Exclude<Tool, 'select'>;

export interface ToolState {
  readonly tool: Tool;
  /** The points of the measurement being drawn. */
  readonly points: readonly Geodetic[];
  /** The point that a drag under way moves, and the points to put back if it is cancelled. */
  readonly drag: { readonly index: number; readonly before: readonly Geodetic[] } | null;
}

export type ToolEvent =
  | { readonly type: 'choose'; readonly tool: Tool }
  | { readonly type: 'tap' | 'doubleTap'; readonly at: Geodetic }
  | { readonly type: 'dragMove' | 'dragEnd'; readonly at: Geodetic }
  | {
      readonly type: 'dragStart';
      /** Where the pointer went down. */
      readonly from: Geodetic;
      readonly at: Geodetic;
      /** The point of the measurement that the pointer went down on, if it went down on one. */
      readonly grab: number | null;
    }
  /** The gesture was taken away, by a second finger or the system. */
  | { readonly type: 'abort' }
  /** `Esc` or "Cancel": what is being drawn goes. */
  | { readonly type: 'cancel' }
  /** `Enter` or "Done". */
  | { readonly type: 'finish' }
  /** `Backspace` or `Ctrl`+`Z`: the last point goes. */
  | { readonly type: 'back' }
  /** "Add leg": a new line of a finished distance is drawn from one of its points. */
  | { readonly type: 'extend'; readonly from: Geodetic };

/** A finished measurement; a ring or a text has one point. */
export interface Commit {
  readonly kind: MeasureKind;
  readonly points: readonly Geodetic[];
}

export interface Transition {
  readonly state: ToolState;
  readonly commit: Commit | null;
}

/** More points than a hand places; the limit keeps the figures cheap. */
export const MAX_POINTS = 200;

const cleared = (tool: Tool): ToolState => ({ tool, points: [], drag: null });

export const INITIAL_STATE: ToolState = cleared('select');

/** Rings and a text are put down whole, at one place. */
const isOnePoint = (tool: Tool): tool is 'rings' | 'text' => tool === 'rings' || tool === 'text';

/** True when "Done" would finish what is drawn. */
export function canFinish({ tool, points, drag }: ToolState): boolean {
  if (drag !== null) return false;
  if (tool === 'area') return points.length >= 3;
  return tool === 'distance' && points.length >= 2;
}

const to = (state: ToolState, commit: Commit | null = null): Transition => ({ state, commit });

const finished = (tool: MeasureKind, points: readonly Geodetic[]): Transition =>
  to(cleared(tool), { kind: tool, points });

/** The state after `points` became what is drawn, by one drag from nothing if `isOneDrag`. */
function settled(state: ToolState, points: readonly Geodetic[], isOneDrag = false): Transition {
  const { tool } = state;
  const isWhole = tool === 'bearing' || (tool === 'distance' && isOneDrag);
  if (isWhole && points.length === 2) return finished(tool, points);
  return to({ ...state, points, drag: null });
}

function add(state: ToolState, at: Geodetic): Transition {
  if (isOnePoint(state.tool)) return finished(state.tool, [at]);
  if (isSamePlace(state.points.at(-1), at) || state.points.length >= MAX_POINTS) return to(state);
  return settled(state, [...state.points, at]);
}

function finish(state: ToolState): Transition {
  const { tool, points } = state;
  return tool !== 'select' && canFinish(state) ? finished(tool, points) : to(state);
}

function startDrag(state: ToolState, event: Extract<ToolEvent, { type: 'dragStart' }>): Transition {
  const { from, at, grab } = event;
  const before = state.points;
  if (grab !== null && grab < before.length) {
    return to({ ...state, points: before.with(grab, at), drag: { index: grab, before } });
  }
  // From bare ground the drag draws a new leg; a ring or a text is only its place.
  let base = before;
  if (isOnePoint(state.tool)) base = [];
  else if (before.length === 0) base = [from];
  if (base.length >= MAX_POINTS) return to(state);
  return to({ ...state, points: [...base, at], drag: { index: base.length, before } });
}

function endDrag(state: ToolState, at: Geodetic): Transition {
  if (state.drag === null) return to(state);
  const { index, before } = state.drag;
  if (isOnePoint(state.tool)) return finished(state.tool, [at]);
  const moved = state.points.with(index, at);
  // A point that was let go on its neighbour is one point.
  const isDoubled = isSamePlace(moved[index - 1], at) || isSamePlace(moved[index + 1], at);
  const points = isDoubled ? moved.toSpliced(index, 1) : moved;
  return settled(state, points, before.length === 0);
}

/** The events that begin something, which nothing does under `select` or during a drag. */
type Beginning = Extract<
  ToolEvent,
  { type: 'tap' | 'doubleTap' | 'dragStart' | 'finish' | 'back' }
>;

function begin(state: ToolState, event: Beginning): Transition {
  switch (event.type) {
    case 'tap':
      return add(state, event.at);
    case 'doubleTap':
      // The first tap of the two has placed the point: the second ends a shape of many points.
      // A second text in the same place would only lie on the first, which is being typed.
      if (state.tool === 'text') return to(state);
      return state.tool === 'area' || state.tool === 'distance'
        ? finish(state)
        : add(state, event.at);
    case 'dragStart':
      return startDrag(state, event);
    case 'finish':
      return finish(state);
    case 'back':
      return to({ ...state, points: state.points.slice(0, -1) });
  }
}

export function transition(state: ToolState, event: ToolEvent): Transition {
  switch (event.type) {
    case 'choose':
      return to(cleared(event.tool));
    case 'extend':
      return to({ tool: 'distance', points: [event.from], drag: null });
    case 'cancel':
      return to(cleared(state.tool));
    case 'abort':
      return to(state.drag === null ? state : { ...state, points: state.drag.before, drag: null });
    case 'dragMove':
      if (state.drag === null) return to(state);
      return to({ ...state, points: state.points.with(state.drag.index, event.at) });
    case 'dragEnd':
      return endDrag(state, event.at);
    case 'tap':
    case 'doubleTap':
    case 'dragStart':
    case 'finish':
    case 'back':
      return state.tool === 'select' || state.drag !== null ? to(state) : begin(state, event);
  }
}
