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
 * bearing two, a ring and a text one; the other kinds go with these (`kinds.ts`).
 *
 * A distance goes on leg by leg with every tap until it is finished, so that nothing has to be pressed
 * between two legs. One drag from bare ground is a whole distance and finishes by itself.
 */
import type { Geodetic } from '@miltiadis/domain';
import { isSamePlace } from '../lib/shape.ts';
import { isEdge, isOfOne, isOfTwo, isPath, isStroke, type MeasureKind } from './kinds.ts';

export type { MeasureKind } from './kinds.ts';
export type Tool = 'select' | MeasureKind;

export interface ToolState {
  readonly tool: Tool;
  /** The points of the measurement being drawn. */
  readonly points: readonly Geodetic[];
  /** The point that a drag under way moves, and the points to put back if it is cancelled. */
  readonly drag: {
    readonly index: number;
    readonly before: readonly Geodetic[];
    /** The drag leaves a point wherever it goes, as a pen does. */
    readonly isStroke?: true;
  } | null;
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
  /** "Add leg": a new line of a finished distance, or a line of that `kind`, is drawn from a point of it. */
  | { readonly type: 'extend'; readonly from: Geodetic; readonly kind?: MeasureKind };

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
/** Of a stroke before it is made simple; a hand that draws for minutes leaves fewer. */
export const MAX_STROKE_POINTS = 20_000;

const cleared = (tool: Tool): ToolState => ({ tool, points: [], drag: null });

export const INITIAL_STATE: ToolState = cleared('select');

/** True when "Done" would finish what is drawn. */
export function canFinish({ tool, points, drag }: ToolState): boolean {
  if (drag !== null) return false;
  if (isEdge(tool)) return points.length >= 3;
  return isPath(tool) && points.length >= 2;
}

const to = (state: ToolState, commit: Commit | null = null): Transition => ({ state, commit });

const finished = (tool: MeasureKind, points: readonly Geodetic[]): Transition =>
  to(cleared(tool), { kind: tool, points });

/** The state after `points` became what is drawn, by one drag from nothing if `isOneDrag`. */
function settled(state: ToolState, points: readonly Geodetic[], isOneDrag = false): Transition {
  const { tool } = state;
  const isWhole = isOfTwo(tool) || (isPath(tool) && isOneDrag);
  if (tool !== 'select' && isWhole && points.length === 2) return finished(tool, points);
  return to({ ...state, points, drag: null });
}

function add(state: ToolState, at: Geodetic): Transition {
  const { tool } = state;
  if (tool !== 'select' && isOfOne(tool)) return finished(tool, [at]);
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
  if (isStroke(state.tool) && before.length === 0) {
    return to({ ...state, points: [from, at], drag: { index: 1, before, isStroke: true } });
  }
  // From bare ground the drag draws a new leg; a ring or a text is only its place.
  let base = before;
  if (isOfOne(state.tool)) base = [];
  else if (before.length === 0) base = [from];
  if (base.length >= MAX_POINTS) return to(state);
  return to({ ...state, points: [...base, at], drag: { index: base.length, before } });
}

/** The stroke under way, on to `at`. */
function stroked(state: ToolState, at: Geodetic): ToolState {
  const { points } = state;
  if (isSamePlace(points.at(-1), at) || points.length >= MAX_STROKE_POINTS) return state;
  return { ...state, points: [...points, at] };
}

function endDrag(state: ToolState, at: Geodetic): Transition {
  if (state.drag === null) return to(state);
  const { tool } = state;
  const { index, before } = state.drag;
  if (tool !== 'select' && isOfOne(tool)) return finished(tool, [at]);
  if (tool !== 'select' && state.drag.isStroke === true) {
    const { points } = stroked(state, at);
    // Too short to be a stroke: nothing was drawn.
    return points.length > 2
      ? finished(tool, points)
      : to({ ...state, points: before, drag: null });
  }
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
      // The first tap of the two has placed the point: the second ends a shape of many points, and
      // is no second point of a bearing, nor a second text or set of rings on the first.
      return isEdge(state.tool) || isPath(state.tool) ? finish(state) : to(state);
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
      return to({ tool: event.kind ?? 'distance', points: [event.from], drag: null });
    case 'cancel':
      return to(cleared(state.tool));
    case 'abort':
      return to(state.drag === null ? state : { ...state, points: state.drag.before, drag: null });
    case 'dragMove':
      if (state.drag === null) return to(state);
      if (state.drag.isStroke === true) return to(stroked(state, event.at));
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
