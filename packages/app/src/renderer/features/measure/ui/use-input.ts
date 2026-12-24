import type { Geodetic } from '@miltiadis/domain';
import { useEffect } from 'react';
import { shortcutOf } from '@/shared/lib/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { pixelOf } from '../lib/draw-live.ts';
import { extendable, type MeasureSession } from '../model/measure-session.ts';

/** A finger takes a point from this far off: half of the minimum target. */
const GRAB_PX = 22;

/** The point of the drawing that `at` is on, if it is on one. */
function grabbed(map: MapAdapter, points: readonly Geodetic[], at: Geodetic): number | null {
  const [x, y] = pixelOf(map.camera, at);
  const index = points.findIndex((point) => {
    const [px, py] = pixelOf(map.camera, point);
    return Math.hypot(px - x, py - y) <= GRAB_PX;
  });
  return index === -1 ? null : index;
}

function centreOf(map: MapAdapter): Geodetic {
  const { latE7, lonE7 } = map.getCenterE7();
  return { latDeg: latE7 / 1e7, lonDeg: lonE7 / 1e7 };
}

/** Feeds the tools from the gestures of the map. */
function followGestures(map: MapAdapter, session: MeasureSession): () => void {
  return map.pointer.onGesture((gesture) => {
    if (gesture.type === 'cancel') {
      session.send({ type: 'abort' });
      return;
    }
    const { draft } = session.store.getState();
    const { type, at } = gesture;
    // A long press is the menu's.
    if (draft.tool === 'select' || type === 'longPress') return;
    if (type === 'dragStart') {
      const grab = grabbed(map, draft.points, gesture.from);
      session.send({ type, from: gesture.from, at, grab }, false);
    } else session.send({ type, at }, false);
  });
}

/**
 * The keys of the tools: a letter chooses one; `Enter` finishes what the pointer draws; `Backspace`
 * or `Ctrl`+`Z` takes the last point; `L` goes on with the last distance; `Delete` removes the
 * measurement whose readout is open; `Esc` lets go of what is drawn, then of the readout, then of the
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
        session.extend();
        map.focus();
        return;
      case 'remove':
        if (isDrawing || shownId === null) return;
        event.preventDefault();
        session.remove(shownId);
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
}
