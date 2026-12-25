import type { Geodetic } from '@miltiadis/domain';
import { useEffect } from 'react';
import { shortcutOf } from '@/shared/lib/index.ts';
import type { MapAdapter, MapGesture } from '@/shared/map-adapter/index.ts';
import { pixelOf } from '../lib/draw-live.ts';
import { centreOf } from '../lib/places.ts';
import { ringAround, turned } from '../lib/radii.ts';
import { JOIN_PX } from '../lib/join.ts';
import { isSamePlace, type Leg } from '../lib/shape.ts';
import { GRAB_PX } from '../lib/under-pointer.ts';
import type { MeasureSession } from '../model/measure-session.ts';

/** The point of the drawing that `at` is on, if it is on one. */
function grabbed(map: MapAdapter, points: readonly Geodetic[], at: Geodetic): number | null {
  const [x, y] = pixelOf(map.camera, at);
  const index = points.findIndex((point) => {
    const [px, py] = pixelOf(map.camera, point);
    return Math.hypot(px - x, py - y) <= GRAB_PX;
  });
  return index === -1 ? null : index;
}

/**
 * The point of the shown drawing under `at`, which a drag from there moves. With a tool in hand that is
 * so only for a drawing that was chosen: from the points of any other a drag draws.
 */
function heldPoint({ store, under, isLocked }: MeasureSession, at: Geodetic): Geodetic | undefined {
  const { shownId, draft, picked, several } = store.getState();
  if (several.length > 0 || isLocked(shownId)) return undefined;
  const isChosen = draft.points.length === 0 && picked !== null;
  if (shownId === null || (draft.tool !== 'select' && !isChosen)) return undefined;
  const found = under(at);
  return found?.id === shownId ? found.at : undefined;
}

/** Whether `at` is on a drawing that was chosen before: a drag from there takes along all that are. */
function isOnChosen({ under, chosenIds, isLocked }: MeasureSession, at: Geodetic): boolean {
  const id = under(at)?.id;
  return id !== undefined && !isLocked(id) && chosenIds().includes(id);
}

/** Chooses what is tapped, and lets go of what was chosen by a tap on bare ground. */
function choose(session: MeasureSession, at: Geodetic): void {
  const { store, under, pick, pickAlso, dismiss, chosenIds } = session;
  const { isCtrlHeld, isChoosingSeveral } = store.getState();
  const found = under(at);
  if (isCtrlHeld || isChoosingSeveral) {
    if (found !== null) pickAlso(found.id);
  } else if (found !== null) pick(found);
  else if (chosenIds().length > 0) dismiss();
}

/** How near a point must come to another to join it: a finger is less exact. */
const reachOf = (gesture: Exclude<MapGesture, { type: 'cancel' }>): number =>
  gesture.pointer === 'touch' ? GRAB_PX : JOIN_PX;

/** Without a tool: a tap chooses a drawing or a point of it, and a drag moves a point. */
function selectBy(session: MeasureSession, gesture: MapGesture, held: Held): void {
  const { type } = gesture;
  if (type === 'cancel') return;
  const reachPx = reachOf(gesture);
  if (held.leg !== undefined) {
    if (type.startsWith('drag')) session.bend(held.leg.id, held.leg, gesture.at);
    if (type === 'dragEnd') session.endBend(true);
    if (type === 'dragEnd' || type === 'tap') held.leg = undefined;
    if (type !== 'tap') return;
  }
  if (held.carried !== undefined) {
    // Let go of with `Esc`, they stay where they were for the rest of the drag.
    const isLetGo = type !== 'dragStart' && session.store.getState().carrying === null;
    if (type.startsWith('drag') && !isLetGo) session.carry(held.carried, gesture.at);
    if (type === 'dragEnd') session.endCarry(true);
    if (type === 'dragEnd' || type === 'tap') held.carried = undefined;
    if (type !== 'tap') return;
  }
  if (type === 'tap') choose(session, gesture.at);
  else if (type === 'dragStart') {
    held.from = held.claimed;
    if (held.from !== undefined) session.move(held.from, gesture.at, reachPx);
  } else if (held.from !== undefined && type === 'dragMove') {
    session.move(held.from, gesture.at, reachPx);
  } else if (held.from !== undefined && type === 'dragEnd') {
    session.move(held.from, gesture.at, reachPx);
    session.endMove(true);
    held.from = undefined;
  }
}

/** The point that a drag has hold of, where it was before the drag. */
interface Held {
  /** What the press was on: asked once, since a claimed drag must not move the map as well. */
  claimed: Geodetic | undefined;
  from: Geodetic | undefined;
  /** The leg that a drag bends. */
  leg: (Leg & { readonly id: number }) | undefined;
  /** Where it has hold of whole drawings. */
  carried: Geodetic | undefined;
}

/** Feeds the tools from the gestures of the map. */
function followGestures(map: MapAdapter, session: MeasureSession): () => void {
  const held: Held = { claimed: undefined, from: undefined, leg: undefined, carried: undefined };
  const stopClaim = map.pointer.addClaim((at) => {
    const { draft, isBending, isSuspended } = session.store.getState();
    if (isSuspended) return false;
    held.claimed = isBending ? undefined : heldPoint(session, at);
    held.leg =
      draft.tool !== 'select' || held.claimed !== undefined
        ? undefined
        : (session.bendAt(at) ?? undefined);
    const isFree = draft.tool === 'select' && held.claimed === undefined && held.leg === undefined;
    held.carried = isFree && isOnChosen(session, at) ? at : undefined;
    return [held.claimed, held.leg, held.carried].some((each) => each !== undefined);
  });
  const stopGestures = map.pointer.onGesture((gesture) => {
    if (session.store.getState().isSuspended) return;
    if (gesture.type === 'cancel') {
      held.from = undefined;
      held.leg = undefined;
      held.carried = undefined;
      session.endCarry(false);
      session.endMove(false);
      session.endBend(false);
      session.send({ type: 'abort' });
      return;
    }
    const { draft, onto } = session.store.getState();
    const { type, at } = gesture;
    // A long press is the menu's.
    if (type === 'longPress') return;
    const reach = reachOf(gesture);
    // While a tool draws, the press is the tool's and was not asked about.
    if (type === 'dragStart' && draft.tool !== 'select') {
      held.claimed = heldPoint(session, gesture.from);
    }
    const isMoved = type.startsWith('drag') && (held.from ?? held.claimed) !== undefined;
    if (draft.tool === 'select' || isMoved) selectBy(session, gesture, held);
    else if (type === 'dragStart') {
      const grab = grabbed(map, draft.points, gesture.from);
      // The point that a leg goes on from is the finished distance's: a drag from it draws.
      const isStart = grab === 0 && onto !== null;
      const from = grab === null ? session.join(gesture.from, reach) : gesture.from;
      session.send({ type, from, at, grab: isStart ? null : grab }, false);
    } else if (type === 'tap') session.place(at, false, reach);
    else session.send({ type, at: session.join(at, reach) }, false);
  });
  return () => {
    stopClaim();
    stopGestures();
  };
}

/** `Ctrl` holds legs to fixed angles and `Alt` keeps points from joining, while they are held. */
function followHeldKeys({ store }: MeasureSession): () => void {
  const listening = new AbortController();
  const options = { capture: true, signal: listening.signal };
  const hold = (isCtrlHeld: boolean, isAltHeld: boolean): void => {
    const state = store.getState();
    if (state.isCtrlHeld === isCtrlHeld && state.isAltHeld === isAltHeld) return;
    store.setState({ isCtrlHeld, isAltHeld });
  };
  const follow = (event: KeyboardEvent | PointerEvent): void => {
    hold(event.ctrlKey, event.altKey);
    // Let go alone, `Alt` would give the keyboard to the window's menu in the middle of a drawing.
    const { draft, moving } = store.getState();
    const isBusy = draft.points.length > 0 || moving !== null;
    if (isBusy && event.type === 'keyup' && 'key' in event && event.key === 'Alt') {
      event.preventDefault();
    }
  };
  for (const type of ['keydown', 'keyup', 'pointermove', 'pointerdown'] as const) {
    window.addEventListener(type, follow, options);
  }
  // Released in another window, a key says nothing here.
  window.addEventListener(
    'blur',
    () => {
      hold(false, false);
    },
    options,
  );
  return () => {
    listening.abort();
  };
}

/** The wheel resizes the ring that the pointer is in, of the rings that are chosen. */
function followWheel(map: MapAdapter, session: MeasureSession): () => void {
  let rest = 0;
  return map.pointer.onWheel((at, notches) => {
    const chosen = session.chosenRings();
    const centre = chosen?.points[0];
    if (chosen === undefined || centre === undefined) return false;
    const ring = ringAround(chosen.rings, centre, at);
    if (ring === -1) return false;
    rest += notches;
    const whole = Math.trunc(rest);
    rest -= whole;
    if (whole !== 0) {
      session.update(chosen.id, {
        rings: chosen.rings.map((each, i) =>
          i === ring ? { ...each, radiusM: turned(each.radiusM, whole) } : each,
        ),
      });
    }
    return true;
  });
}

/**
 * The keys of what is being drawn; the others are commands (`use-drawing-commands.ts`). `Enter` finishes
 * what the pointer draws; `Backspace` or `Ctrl`+`Z` takes the last point, and with nothing under way
 * `Ctrl`+`Z` and `Ctrl`+`Y` are left to the project. `Esc` lets go of what is drawn, then of the readout,
 * then of the tool. Who draws by key puts a point at the centre of the map with `Enter`, and finishes with
 * a second `Enter` at the same place or with `Shift`+`Enter`.
 */
function followKeys(map: MapAdapter, session: MeasureSession): () => void {
  /** Where the centre was when `Enter` put the last point, which may have joined one beside it. */
  let put: { readonly centre: Geodetic; readonly point: Geodetic | undefined } | undefined;
  const onEnter = (event: KeyboardEvent): void => {
    const { draft, isByKeys } = session.store.getState();
    const { target } = event;
    // `Enter` on a button is the button's.
    const isOnMap = target === document.body || target instanceof HTMLCanvasElement;
    if (!isOnMap || draft.tool === 'select') return;
    event.preventDefault();
    // Held down it is one press: that which chose the tool in the search box, or put the last point.
    if (event.repeat) return;
    const at = centreOf(map);
    const last = draft.points.at(-1);
    const isAtLast =
      isSamePlace(last, at) || (isSamePlace(put?.point, last) && isSamePlace(put?.centre, at));
    const isEnd = event.shiftKey || (last !== undefined && (!isByKeys || isAtLast));
    if (isEnd) session.send({ type: 'finish' });
    else {
      session.place(at, true);
      put = { centre: at, point: session.store.getState().draft.points.at(-1) };
    }
  };
  const cancel = (): void => {
    const { draft, shownId, ...state } = session.store.getState();
    if (state.isPaletteOpen) {
      session.store.setState({ isPaletteOpen: false });
      map.focus();
    } else if (state.isBending) session.setBending(false);
    else if (state.carrying !== null) session.endCarry(false);
    else if (state.isChoosingSeveral) session.store.setState({ isChoosingSeveral: false });
    else if (draft.points.length > 0) session.send({ type: 'cancel' });
    else if (shownId !== null || session.chosenIds().length > 0) session.dismiss();
    else if (draft.tool !== 'select') session.send({ type: 'choose', tool: 'select' });
  };
  const onKey = (event: KeyboardEvent): void => {
    const { draft, isSuspended } = session.store.getState();
    if (isSuspended) return;
    const isDrawing = draft.points.length > 0;
    const shortcut = shortcutOf(event);
    if (shortcut === 'finish') onEnter(event);
    else if (shortcut === 'cancel') cancel();
    else if (isDrawing && (shortcut === 'undoPoint' || shortcut === 'undo')) {
      event.preventDefault();
      session.send({ type: 'back' });
    } else if (isDrawing && shortcut === 'redo') event.preventDefault();
  };
  // On the document, so that what is being drawn takes a key before the listeners of the window do.
  document.addEventListener('keydown', onKey);
  return () => {
    document.removeEventListener('keydown', onKey);
  };
}

export function useInput(map: MapAdapter, session: MeasureSession): void {
  useEffect(() => followGestures(map, session), [map, session]);
  useEffect(() => followKeys(map, session), [map, session]);
  useEffect(() => followWheel(map, session), [map, session]);
  useEffect(() => followHeldKeys(session), [session]);
}
