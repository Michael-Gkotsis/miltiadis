/**
 * The pointer of the map: gestures with their places on the ground, the latest position and at most
 * one call per frame when either that or the view under it changed (M1 plan 2.5, 4.11, 7.2).
 *
 * @remarks
 * Owns: `MapPointer`, the latest position, the frame that follows it, and what a one-pointer drag
 * does: pan the map (`navigate`) or belong to the caller (`draw`, or where the caller claims it).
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
import { panByHeldButton } from './held-pan.ts';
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

/** `draw`: a one-pointer drag is the caller's; two fingers, the middle button and `Space` still pan. */
export type PointerMode = 'navigate' | 'draw';

export interface MapPointer {
  onGesture(listener: (gesture: MapGesture) => void): () => void;
  /** UNITS: `out` is [longitude, latitude] in degrees; false when there is no position on the map. */
  latest(out: Float64Array): boolean;
  /** Calls `listener` at the next frame after the position or the view changed; returns the stop. */
  onChange(listener: () => void): () => void;
  setMode(mode: PointerMode): void;
  getMode(): PointerMode;
  /**
   * While `navigate`, a one-pointer drag that starts where `claims` says yes is the caller's, such as
   * one that moves a point. All are asked, in the order they came; `isTaken` says that one before has
   * claimed the press. Returns the stop.
   */
  addClaim(claims: (at: Geodetic, isTaken: boolean) => boolean): () => void;
  /**
   * Offers each turn of the wheel to `listener`, in notches of a mouse, positive for away from the
   * hand; a trackpad sends parts of one. Where it says yes the map does not zoom. Returns the stop.
   */
  onWheel(listener: (at: Geodetic, notches: number) => boolean): () => void;
}

/** The pixels of a notch, and of a line where the system counts in lines. */
const NOTCH_PX = 100;
const LINE_PX = 33;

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
  const claimants = new Set<Parameters<MapPointer['addClaim']>[0]>();
  let isClaimed = false;
  const wheelListeners = new Set<Parameters<MapPointer['onWheel']>[0]>();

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
  const claims = (at: Geodetic): boolean => {
    let isTaken = false;
    for (const claim of claimants) isTaken = claim(at, isTaken) || isTaken;
    return isTaken;
  };
  const stand = (next: Position): void => {
    position = next;
    changed();
  };

  const listening = new AbortController();
  const { signal } = listening;
  // First of all listeners: what it takes, nothing else hears of.
  panByHeldButton(map, signal);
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

  const stopGestures = watchGestures(
    surface,
    (gesture) => {
      if (gesture.type === 'cancel') {
        if (position?.kind === 'ground' && mode === 'navigate') stand(null);
        for (const listener of gestureListeners) listener(gesture);
        return;
      }
      const at = groundAt(gesture.x, gesture.y);
      const from = gesture.type === 'dragStart' ? groundAt(gesture.fromX, gesture.fromY) : at;
      if (gesture.pointer === 'touch') {
        const isPan = mode === 'navigate' && !isClaimed && gesture.type.startsWith('drag');
        stand(isPan ? null : { kind: 'ground', at });
      }
      const { type, x, y, pointer } = gesture;
      for (const listener of gestureListeners) listener({ type, x, y, pointer, at, from });
    },
    // Pressed on a point that can be moved, `Ctrl` holds it to fixed angles as well.
    ({ clientX, clientY }) => mode === 'draw' || claims(groundAt(clientX, clientY)),
  );

  // MapLibre pans by the left button and by one finger. While drawing, it is not told of either, and
  // still hears of two fingers, the right button and the wheel; `Ctrl` + drag turns it only while
  // nothing is drawn or moved, since `Ctrl` then holds a leg to fixed angles. The middle button pans in
  // both modes (`held-pan.ts`).
  const keepFromMap = (event: MouseEvent | TouchEvent): void => {
    const [touch] = 'touches' in event ? event.touches : [event];
    const isOthers = 'touches' in event ? event.touches.length !== 1 : event.button !== 0;
    if (event.type !== 'touchmove') {
      isClaimed =
        mode === 'navigate' &&
        !isOthers &&
        touch !== undefined &&
        claims(groundAt(touch.clientX, touch.clientY));
    }
    if (!isOthers && (mode === 'draw' || isClaimed)) event.stopPropagation();
  };
  for (const type of ['mousedown', 'touchstart', 'touchmove'] as const) {
    surface.addEventListener(type, keepFromMap, { capture: true, passive: true, signal });
  }
  surface.addEventListener(
    'wheel',
    (event) => {
      // `Ctrl` is a pinch on a trackpad, which is always the map's.
      if (event.ctrlKey || wheelListeners.size === 0) return;
      const px = event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? 1 : LINE_PX;
      const at = groundAt(event.clientX, event.clientY);
      const notches = (-event.deltaY * px) / NOTCH_PX;
      if (![...wheelListeners].some((listener) => listener(at, notches))) return;
      event.preventDefault();
      event.stopPropagation();
    },
    { capture: true, passive: false, signal },
  );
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
    getMode: () => mode,
    addClaim(next) {
      claimants.add(next);
      return () => claimants.delete(next);
    },
    onWheel(listener) {
      wheelListeners.add(listener);
      return () => wheelListeners.delete(listener);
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
