/**
 * The pointer of the map: gestures with their places on the ground, the latest position and at most
 * one call per frame when either that or the view under it changed (M1 plan 2.5, 4.11, 7.2).
 *
 * @remarks
 * Owns: `MapPointer`, the latest position, the frame that follows it, and what a one-pointer drag
 * does: pan the map (`navigate`) or belong to the caller (`draw`).
 * Does not own: telling gestures apart (`shared/lib/gesture`), what a gesture means (the tools) or
 * the text of a position.
 * Runs in: Electron renderer.
 *
 * A mouse or a pen that hovers is a place on the screen: the ground under it changes as the map
 * moves. A finger leaves no hover, so what it last touched is kept as a place on the ground, until a
 * finger pans the map or a second finger comes down.
 *
 * There is no loop: a frame is asked for only when something changed (PERF-REN-12).
 *
 * PERF: an event only records the position and asks for one frame, so what follows the pointer runs
 * once a frame. Bench: measure.drag.input-latency
 */
import type { Geodetic } from '@miltiadis/domain';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { panByMiddleButton } from './middle-pan.ts';
import { watchGestures, type Gesture, type PointerKind } from '../lib/index.ts';

/** A gesture of the recognizer with its place in client pixels and on the ground. */
export type MapGesture =
  | { readonly type: 'cancel' }
  | {
      readonly type: Exclude<Gesture['type'], 'cancel'>;
      /** Client (viewport) CSS pixels. */
      readonly x: number;
      readonly y: number;
      readonly pointer: PointerKind | 'keyboard';
      readonly at: Geodetic;
      /** Where the pointer went down, for `dragStart`; otherwise `at`. */
      readonly from: Geodetic;
    };

/** `draw`: a one-pointer drag is the caller's; two fingers and the middle button still pan. */
export type PointerMode = 'navigate' | 'draw';

export interface MapPointer {
  onGesture(listener: (gesture: MapGesture) => void): () => void;
  /** UNITS: `out` is [longitude, latitude] in degrees; false when there is no position on the map. */
  latest(out: Float64Array): boolean;
  /** Calls `listener` at the next frame after the position or the view changed; returns the stop. */
  onChange(listener: () => void): () => void;
  setMode(mode: PointerMode): void;
}

type Position =
  | { readonly kind: 'screen'; readonly x: number; readonly y: number }
  | { readonly kind: 'ground'; readonly at: Geodetic }
  | null;

/** The pointer of `map`. */
export function createPointer(map: MapLibreMap): MapPointer & { destroy(): void } {
  // The container: MapLibre's canvas container has no height of its own.
  const surface = map.getContainer();
  const gestureListeners = new Set<(gesture: MapGesture) => void>();
  const changeListeners = new Set<() => void>();
  let position: Position = null;
  let mode: PointerMode = 'navigate';
  let frame: number | null = null;

  const changed = (): void => {
    if (frame !== null || changeListeners.size === 0) return;
    frame = requestAnimationFrame(() => {
      frame = null;
      for (const listener of changeListeners) listener();
    });
  };
  const groundAt = (x: number, y: number): Geodetic => {
    const box = surface.getBoundingClientRect();
    const { lng, lat } = map.unproject([x - box.left, y - box.top]).wrap();
    return { latDeg: lat, lonDeg: lng };
  };
  const stand = (next: Position): void => {
    position = next;
    changed();
  };

  const listening = new AbortController();
  const { signal } = listening;
  const hover = (event: PointerEvent): void => {
    if (event.pointerType !== 'touch') {
      stand({ kind: 'screen', x: event.clientX, y: event.clientY });
    }
  };
  surface.addEventListener('pointermove', hover, { signal });
  surface.addEventListener('pointerdown', hover, { signal });
  surface.addEventListener(
    'pointerleave',
    (event) => {
      if (event.pointerType !== 'touch' && position?.kind === 'screen') stand(null);
    },
    { signal },
  );

  const stopGestures = watchGestures(surface, (gesture) => {
    if (gesture.type === 'cancel') {
      if (position?.kind === 'ground' && mode === 'navigate') stand(null);
      for (const listener of gestureListeners) listener(gesture);
      return;
    }
    const at = groundAt(gesture.x, gesture.y);
    const from = gesture.type === 'dragStart' ? groundAt(gesture.fromX, gesture.fromY) : at;
    if (gesture.pointer === 'touch') {
      const isPan = mode === 'navigate' && gesture.type.startsWith('drag');
      stand(isPan ? null : { kind: 'ground', at });
    }
    const { type, x, y, pointer } = gesture;
    for (const listener of gestureListeners) listener({ type, x, y, pointer, at, from });
  });

  // MapLibre pans by the left button and by one finger. While drawing, it is not told of either, and
  // still hears of two fingers, the right button, `Ctrl` + drag and the wheel. The middle button pans in
  // both modes (`middle-pan.ts`).
  const keepFromMap = (event: MouseEvent | TouchEvent): void => {
    if (mode !== 'draw') return;
    const isOthers =
      'touches' in event ? event.touches.length !== 1 : event.button !== 0 || event.ctrlKey;
    if (!isOthers) event.stopPropagation();
  };
  for (const type of ['mousedown', 'touchstart', 'touchmove'] as const) {
    surface.addEventListener(type, keepFromMap, { capture: true, passive: true, signal });
  }
  panByMiddleButton(map, signal);
  map.on('move', changed);

  return {
    onGesture(listener) {
      gestureListeners.add(listener);
      return () => gestureListeners.delete(listener);
    },
    latest(out) {
      if (position === null) return false;
      let at: Geodetic;
      if (position.kind === 'ground') at = position.at;
      else {
        const box = surface.getBoundingClientRect();
        const { x, y } = position;
        if (x < box.left || x >= box.right || y < box.top || y >= box.bottom) return false;
        at = groundAt(x, y);
      }
      out[0] = at.lonDeg;
      out[1] = at.latDeg;
      return true;
    },
    onChange(listener) {
      changeListeners.add(listener);
      return () => changeListeners.delete(listener);
    },
    setMode(next) {
      mode = next;
      // A double click or a double tap ends a shape, so it does not zoom while drawing.
      if (next === 'draw') map.doubleClickZoom.disable();
      else map.doubleClickZoom.enable();
    },
    destroy() {
      listening.abort();
      stopGestures();
      gestureListeners.clear();
      changeListeners.clear();
      if (frame !== null) cancelAnimationFrame(frame);
    },
  };
}
