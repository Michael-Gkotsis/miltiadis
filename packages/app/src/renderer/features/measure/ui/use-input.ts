import type { Geodetic } from '@miltiadis/domain';
import { useEffect } from 'react';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { pixelOf } from '../lib/draw-live.ts';
import type { MeasureSession } from '../model/measure-session.ts';
import type { Tool } from '../model/tool-machine.ts';

/** A finger takes a point from this far off: half of the minimum target. */
const GRAB_PX = 22;

/** By `KeyboardEvent.code`, so that the keys stand where they are on a Greek layout too. */
const TOOL_KEYS: Readonly<Record<string, Tool>> = {
  KeyV: 'select',
  KeyD: 'distance',
  KeyB: 'bearing',
  KeyA: 'area',
  KeyR: 'rings',
};

/** Where a key belongs to what has focus and not to the tools. */
const TAKEN = 'input, textarea, [contenteditable], [role="dialog"], [role="menu"]';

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
      session.send({ type, from: gesture.from, at, grab });
    } else session.send({ type, at });
  });
}

/**
 * The keys of the tools: a letter chooses one; `Enter` puts a point at the centre of the map and
 * `Shift`+`Enter` finishes; `Backspace` takes the last point; `Esc` lets go of what is drawn, then
 * of the readout, then of the tool.
 */
function followKeys(map: MapAdapter, session: MeasureSession): () => void {
  const onKey = (event: KeyboardEvent): void => {
    const { target, code, key } = event;
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    if (!(target instanceof Element) || target.closest(TAKEN) !== null) return;
    const { draft, shownId } = session.store.getState();
    const tool = TOOL_KEYS[code];
    if (tool !== undefined) {
      event.preventDefault();
      session.send({ type: 'choose', tool }, true);
      map.focus();
      return;
    }
    // `Enter` on a button is the button's.
    const isOnMap = target === document.body || target instanceof HTMLCanvasElement;
    if (key === 'Enter' && isOnMap && draft.tool !== 'select') {
      event.preventDefault();
      if (event.shiftKey) session.send({ type: 'finish' }, true);
      else session.send({ type: 'tap', at: centreOf(map) }, true);
    } else if (key === 'Backspace' && draft.points.length > 0) {
      event.preventDefault();
      session.send({ type: 'back' }, true);
    } else if (key === 'Escape') {
      if (draft.points.length > 0) session.send({ type: 'cancel' }, true);
      else if (shownId !== null) session.dismiss();
      else if (draft.tool !== 'select') session.send({ type: 'choose', tool: 'select' }, true);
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
