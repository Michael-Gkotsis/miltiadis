/**
 * The gesture recognizer: tap, double tap, long press and drag from time-stamped pointer events
 * (M1 plan 4.11; STD-PAT-04).
 *
 * @remarks
 * Owns: the states, their transitions and the thresholds (slop, long-press time, double-tap time and
 * distance). `step` is a pure function: no timer, no clock, no DOM.
 * Does not own: the browser's events and the long-press timer (`use-gesture.ts`), what a gesture
 * means (its consumer) and the two-finger gestures, which are MapLibre's.
 * Runs in: any JavaScript runtime.
 *
 * INVARIANT: after one `down`, at most one of `tap`, `doubleTap`, `longPress` and `dragStart`
 * follows; a `dragStart` is followed by one `dragEnd` or `cancel`; a second pointer during a press
 * gives `cancel`. Consumers rely on these to end what a gesture began.
 */

/** A press this long without moving is a long press, for a finger or a pen. */
const LONG_PRESS_MS = 500;
/** The longest pause between the two presses of a double tap, and how far apart they may be. */
const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_PX = 24;
/** How far a pointer may move and still not drag: a mouse is steadier than a finger or a pen. */
const MOUSE_SLOP_PX = 3;
const TOUCH_SLOP_PX = 8;

export type PointerKind = 'mouse' | 'touch' | 'pen';

/**
 * One input. `t` is in milliseconds on any clock that does not go back, the same for all events of
 * one machine; `x` and `y` are CSS pixels in any one frame; `id` tells pointers apart.
 */
export type GestureEvent = { readonly t: number } & (
  | {
      readonly type: 'down';
      readonly id: number;
      readonly pointer: PointerKind;
      /** The right mouse button or a pen's barrel button. */
      readonly secondary: boolean;
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly type: 'move' | 'up';
      readonly id: number;
      readonly x: number;
      readonly y: number;
    }
  /** The platform took the pointer away. */
  | { readonly type: 'pointercancel'; readonly id: number }
  /** The time that `timeoutDueAt` named has come. */
  | { readonly type: 'timeout' }
  /** `Esc`: the pointers stay down and what they do next means nothing. */
  | { readonly type: 'escape' }
  /** The window lost focus: releases may never arrive, so every pointer is forgotten. */
  | { readonly type: 'blur' }
  /** The context-menu key or `Shift+F10`, at the place the menu belongs. */
  | { readonly type: 'menukey'; readonly x: number; readonly y: number }
);

/**
 * What the planner did, at a place in the frame of the events. A `tap` or `longPress` is where the
 * pointer went down; a drag names that point as `fromX`, `fromY`. A right click and the
 * context-menu key are a `longPress`, so one menu serves mouse, touch and keyboard.
 */
export type Gesture =
  | {
      readonly type: 'tap' | 'doubleTap' | 'dragMove' | 'dragEnd';
      readonly x: number;
      readonly y: number;
      readonly pointer: PointerKind;
    }
  | {
      readonly type: 'longPress';
      readonly x: number;
      readonly y: number;
      readonly pointer: PointerKind | 'keyboard';
    }
  | {
      readonly type: 'dragStart';
      readonly x: number;
      readonly y: number;
      readonly fromX: number;
      readonly fromY: number;
      readonly pointer: PointerKind;
    }
  | { readonly type: 'cancel' };

/** A pointer that went down and whose meaning is still open or still running. */
interface Press {
  readonly id: number;
  readonly pointer: PointerKind;
  readonly secondary: boolean;
  readonly x: number;
  readonly y: number;
  readonly t: number;
  /** It followed a tap closely enough to complete a double tap. */
  readonly second: boolean;
}

export type GestureState =
  /** `ignored`: pointers still down whose gesture was cancelled; no new one starts before they lift. */
  | { readonly name: 'idle'; readonly ignored: readonly number[] }
  /** `held`: the press has had its say and waits for the release. */
  | { readonly name: 'pressed' | 'held' | 'dragging'; readonly press: Press }
  /** After a first tap; `t` is its release. */
  | { readonly name: 'tapped'; readonly t: number; readonly x: number; readonly y: number };

export interface GestureStep {
  /** The same object when the event changed nothing. */
  readonly state: GestureState;
  readonly out: Gesture | null;
}

export const IDLE: GestureState = { name: 'idle', ignored: [] };

const CANCEL: Gesture = { type: 'cancel' };

/** A held mouse button or a right button does not: it may still drag, and a right click is a menu. */
const becomesLongPress = (press: Press): boolean => press.pointer !== 'mouse' && !press.secondary;

/**
 * When the caller has to feed `timeout`, on the clock of the events, or `null` for never. It changes
 * only when the state does.
 */
export function timeoutDueAt(state: GestureState): number | null {
  return state.name === 'pressed' && becomesLongPress(state.press)
    ? state.press.t + LONG_PRESS_MS
    : null;
}

const pointersDown = (state: GestureState): readonly number[] => {
  if (state.name === 'idle') return state.ignored;
  return state.name === 'tapped' ? [] : [state.press.id];
};

const within = (ax: number, ay: number, bx: number, by: number, radius: number): boolean =>
  (ax - bx) * (ax - bx) + (ay - by) * (ay - by) <= radius * radius;

const unchanged = (state: GestureState): GestureStep => ({ state, out: null });

const longPress = (press: Press, next: GestureState): GestureStep => ({
  state: next,
  out: { type: 'longPress', x: press.x, y: press.y, pointer: press.pointer },
});

type Down = Extract<GestureEvent, { type: 'down' }>;
type Motion = Extract<GestureEvent, { type: 'move' | 'up' }>;

function pressedBy(event: Down, second: boolean): GestureState {
  const { id, pointer, secondary, x, y, t } = event;
  return { name: 'pressed', press: { id, pointer, secondary, x, y, t, second } };
}

function onDown(state: GestureState, event: Down): GestureStep {
  if (state.name === 'idle') {
    // An id that comes down again was released without a word; a mouse always has the same one.
    const others = state.ignored.filter((id) => id !== event.id);
    if (others.length > 0) return unchanged({ name: 'idle', ignored: [...others, event.id] });
    return unchanged(pressedBy(event, false));
  }
  if (state.name === 'tapped') {
    const second =
      !event.secondary &&
      event.t - state.t <= DOUBLE_TAP_MS &&
      within(event.x, event.y, state.x, state.y, DOUBLE_TAP_PX);
    return unchanged(pressedBy(event, second));
  }
  // The same pointer again: its release was lost, so the old gesture ends and this press starts.
  if (event.id === state.press.id) return { state: pressedBy(event, false), out: CANCEL };
  return { state: { name: 'idle', ignored: [state.press.id, event.id] }, out: CANCEL };
}

function onMove(state: GestureState, event: Motion): GestureStep {
  if (state.name !== 'pressed' && state.name !== 'dragging') return unchanged(state);
  const { press } = state;
  if (event.id !== press.id) return unchanged(state);
  const { x, y } = event;
  const { pointer } = press;
  if (state.name === 'dragging') return { state, out: { type: 'dragMove', x, y, pointer } };
  const slop = pointer === 'mouse' ? MOUSE_SLOP_PX : TOUCH_SLOP_PX;
  if (within(x, y, press.x, press.y, slop)) return unchanged(state);
  // A right-button drag rotates the map; it is no gesture of ours, and no menu follows it.
  if (press.secondary) return unchanged({ name: 'held', press });
  return {
    state: { name: 'dragging', press },
    out: { type: 'dragStart', x, y, fromX: press.x, fromY: press.y, pointer },
  };
}

function onUp(state: GestureState, event: Motion): GestureStep {
  if (state.name === 'idle') return onPointerCancel(state, event.id);
  if (state.name === 'tapped' || event.id !== state.press.id) return unchanged(state);
  const { press } = state;
  const { pointer } = press;
  if (state.name === 'held') return unchanged(IDLE);
  if (state.name === 'dragging') {
    return { state: IDLE, out: { type: 'dragEnd', x: event.x, y: event.y, pointer } };
  }
  // The time stamps decide, also when a busy thread let the release overtake the timer.
  const held = becomesLongPress(press) && event.t - press.t >= LONG_PRESS_MS;
  if (press.secondary || held) return longPress(press, IDLE);
  const at = { x: press.x, y: press.y, pointer };
  if (press.second) return { state: IDLE, out: { type: 'doubleTap', ...at } };
  return {
    state: { name: 'tapped', t: event.t, x: press.x, y: press.y },
    out: { type: 'tap', ...at },
  };
}

function onPointerCancel(state: GestureState, id: number): GestureStep {
  if (state.name === 'idle') {
    if (!state.ignored.includes(id)) return unchanged(state);
    return unchanged({ name: 'idle', ignored: state.ignored.filter((other) => other !== id) });
  }
  if (state.name === 'tapped' || id !== state.press.id) return unchanged(state);
  return { state: IDLE, out: CANCEL };
}

/** The state after `event`, and the gesture it completed or continued, if any. */
export function step(state: GestureState, event: GestureEvent): GestureStep {
  switch (event.type) {
    case 'down':
      return onDown(state, event);
    case 'move':
      return onMove(state, event);
    case 'up':
      return onUp(state, event);
    case 'pointercancel':
      return onPointerCancel(state, event.id);
    case 'timeout': {
      const due = timeoutDueAt(state);
      if (state.name !== 'pressed' || due === null || event.t < due) return unchanged(state);
      return longPress(state.press, { name: 'held', press: state.press });
    }
    case 'escape':
      return { state: { name: 'idle', ignored: pointersDown(state) }, out: CANCEL };
    case 'blur':
      // Between gestures there is nothing to cancel: switching windows must not end a tool's work.
      return { state: IDLE, out: pointersDown(state).length > 0 ? CANCEL : null };
    case 'menukey': {
      if (pointersDown(state).length > 0) return unchanged(state);
      const { x, y } = event;
      return { state: IDLE, out: { type: 'longPress', x, y, pointer: 'keyboard' } };
    }
  }
}
