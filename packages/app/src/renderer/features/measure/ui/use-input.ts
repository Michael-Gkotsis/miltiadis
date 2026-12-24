import type { Geodetic } from '@miltiadis/domain';
import { useEffect } from 'react';
import { shortcutOf } from '@/shared/lib/index.ts';
import type { MapAdapter, MapGesture } from '@/shared/map-adapter/index.ts';
import { pixelOf } from '../lib/draw-live.ts';
import { centreOf, pointerOf } from '../lib/places.ts';
import { ringAround, turned } from '../lib/radii.ts';
import { GRAB_PX } from '../lib/under-pointer.ts';
import { extendable, type MeasureSession } from '../model/measure-session.ts';

/** The point of the drawing that `at` is on, if it is on one. */
function grabbed(map: MapAdapter, points: readonly Geodetic[], at: Geodetic): number | null {
  const [x, y] = pixelOf(map.camera, at);
  const index = points.findIndex((point) => {
    const [px, py] = pixelOf(map.camera, point);
    return Math.hypot(px - x, py - y) <= GRAB_PX;
  });
  return index === -1 ? null : index;
}

/** The point of the shown drawing under `at`, which a drag from there moves. */
function heldPoint({ store, under }: MeasureSession, at: Geodetic): Geodetic | undefined {
  const { shownId, draft } = store.getState();
  if (draft.tool !== 'select' || shownId === null) return undefined;
  const found = under(at);
  return found?.id === shownId ? found.at : undefined;
}

/** Chooses what is tapped, and lets go of what was chosen by a tap on bare ground. */
function choose({ store, under, pick, dismiss }: MeasureSession, at: Geodetic): void {
  const found = under(at);
  if (found !== null) pick(found);
  else if (store.getState().picked !== null) dismiss();
}

/** Without a tool: a tap chooses a drawing or a point of it, and a drag moves a point. */
function selectBy(session: MeasureSession, gesture: MapGesture, held: Held): void {
  const { type } = gesture;
  if (type === 'tap') choose(session, gesture.at);
  else if (type === 'dragStart') {
    held.from = held.claimed;
    if (held.from !== undefined) session.move(held.from, gesture.at);
  } else if (held.from !== undefined && type === 'dragMove') session.move(held.from, gesture.at);
  else if (held.from !== undefined && type === 'dragEnd') {
    session.move(held.from, gesture.at);
    session.endMove(true);
    held.from = undefined;
  }
}

/** The point that a drag has hold of, where it was before the drag. */
interface Held {
  /** What the press was on: asked once, since a claimed drag must not move the map as well. */
  claimed: Geodetic | undefined;
  from: Geodetic | undefined;
}

/** Feeds the tools from the gestures of the map. */
function followGestures(map: MapAdapter, session: MeasureSession): () => void {
  const held: Held = { claimed: undefined, from: undefined };
  map.pointer.setClaim((at) => {
    held.claimed = heldPoint(session, at);
    return held.claimed !== undefined;
  });
  return map.pointer.onGesture((gesture) => {
    if (gesture.type === 'cancel') {
      held.from = undefined;
      session.endMove(false);
      session.send({ type: 'abort' });
      return;
    }
    const { draft, onto } = session.store.getState();
    const { type, at } = gesture;
    // A long press is the menu's.
    if (type === 'longPress') return;
    if (draft.tool === 'select') selectBy(session, gesture, held);
    else if (type === 'dragStart') {
      const grab = grabbed(map, draft.points, gesture.from);
      // The point that a leg goes on from is the finished distance's: a drag from it draws.
      const isStart = grab === 0 && onto !== null;
      session.send({ type, from: gesture.from, at, grab: isStart ? null : grab }, false);
    } else session.send({ type, at }, false);
  });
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

/** Starts a leg at the point nearest to the pointer; who draws by key goes on at the last one. */
function addLeg(map: MapAdapter, session: MeasureSession): void {
  const { draft, isByKeys } = session.store.getState();
  const at = isByKeys && draft.tool !== 'select' ? null : pointerOf(map);
  if (at === null) {
    session.extend();
    return;
  }
  session.extend(session.startNear(at));
  session.store.setState({ isByKeys: false });
}

/**
 * The keys of the tools: a letter chooses one; `Enter` finishes what the pointer draws; `Backspace`
 * or `Ctrl`+`Z` takes the last point; `L` draws a leg from the point nearest to the pointer, or from
 * the chosen one; `Delete` removes the chosen leg or the drawing that is shown; `Esc` lets go of what is drawn, then of the readout, then of the
 * tool. Who draws by key puts a point at the centre of the map with `Enter`, and finishes with a
 * second `Enter` at the same place or with `Shift`+`Enter`.
 */
function followKeys(map: MapAdapter, session: MeasureSession): () => void {
  const onEnter = (event: KeyboardEvent): void => {
    const { draft, isByKeys } = session.store.getState();
    const { target } = event;
    // `Enter` on a button is the button's.
    const isOnMap = target === document.body || target instanceof HTMLCanvasElement;
    if (!isOnMap || draft.tool === 'select') return;
    event.preventDefault();
    const at = centreOf(map);
    const last = draft.points.at(-1);
    const isAtLast = last?.latDeg === at.latDeg && last.lonDeg === at.lonDeg;
    const isEnd = event.shiftKey || (last !== undefined && (!isByKeys || isAtLast));
    if (isEnd) session.send({ type: 'finish' });
    else session.send({ type: 'tap', at }, true);
  };
  const onKey = (event: KeyboardEvent): void => {
    const shortcut = shortcutOf(event);
    const { draft, shownId } = session.store.getState();
    const isDrawing = draft.points.length > 0;
    switch (shortcut) {
      case 'select':
      case 'distance':
      case 'bearing':
      case 'area':
      case 'rings':
      case 'text':
        event.preventDefault();
        session.send({ type: 'choose', tool: shortcut }, true);
        map.focus();
        return;
      case 'finish':
        onEnter(event);
        return;
      case 'undoPoint':
        if (!isDrawing) return;
        event.preventDefault();
        session.send({ type: 'back' });
        return;
      case 'addLeg':
        if (extendable(session.store.getState()) === undefined) return;
        event.preventDefault();
        addLeg(map, session);
        map.focus();
        return;
      case 'remove':
        // Held down it would go on from the leg to the whole distance.
        if (isDrawing || event.repeat) return;
        event.preventDefault();
        session.removeShown();
        return;
      case 'cancel':
        if (isDrawing) session.send({ type: 'cancel' });
        else if (shownId !== null) session.dismiss();
        else if (draft.tool !== 'select') session.send({ type: 'choose', tool: 'select' });
        return;
      case 'wholeMap':
      case 'help':
      case null:
    }
  };
  window.addEventListener('keydown', onKey);
  return () => {
    window.removeEventListener('keydown', onKey);
  };
}

export function useInput(map: MapAdapter, session: MeasureSession): void {
  useEffect(() => followGestures(map, session), [map, session]);
  useEffect(() => followKeys(map, session), [map, session]);
  useEffect(() => followWheel(map, session), [map, session]);
}
