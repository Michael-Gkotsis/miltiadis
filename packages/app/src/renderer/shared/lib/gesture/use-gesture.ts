/**
 * The gesture recognizer on an element of the page: the browser's events in, gestures out (M1 plan
 * 4.11).
 *
 * @remarks
 * Owns: which pointer and key events are fed to `step`, their places in client coordinates and the
 * one long-press timer.
 * Does not own: what a gesture means; `touch-action` of the surface, which must be `none`, or a drag
 * by touch scrolls the page and the platform takes the pointer; Chromium's own context menu, which
 * `app/input-rules.ts` refuses, so no `contextmenu` event is read here: a right click is told from
 * the right button's own press and release, the same on every system.
 * Runs in: Electron renderer.
 */
import { useEffect, useEffectEvent, type RefObject } from 'react';
import {
  IDLE,
  step,
  timeoutDueAt,
  type Gesture,
  type GestureEvent,
  type PointerKind,
} from './recognizer.ts';

const kindOf = (type: string): PointerKind => (type === 'touch' || type === 'pen' ? type : 'mouse');

/**
 * Calls `onGesture` for what pointers that go down on `surface`, and the context-menu key while
 * focus is in it, do. `x` and `y` are client (viewport) CSS pixels; the key's place is the middle of
 * the surface.
 *
 * @param surface - Where a pointer must go down.
 * @param onGesture - Hears of each gesture.
 * @param isCtrlOurs - Whether this press of the left button with `Ctrl` is a gesture; else it is the camera's.
 * @returns Stops listening; a gesture under way ends without a `cancel`.
 */
export function watchGestures(
  surface: HTMLElement,
  onGesture: (gesture: Gesture) => void,
  isCtrlOurs: (press: PointerEvent) => boolean = () => false,
): () => void {
  let state = IDLE;
  let timer: number | undefined;
  let frame = 0;
  const stopTimer = (): void => {
    window.clearTimeout(timer);
    window.cancelAnimationFrame(frame);
  };
  const feed = (event: GestureEvent): void => {
    const next = step(state, event);
    if (next.state !== state) {
      state = next.state;
      stopTimer();
      const due = timeoutDueAt(state);
      if (due !== null) {
        // `due` comes from `Event.timeStamp`, which is on the clock of `performance.now()`.
        timer = window.setTimeout(() => {
          // The browser hands over moves at the next frame. After work that kept the thread busy the
          // timer comes before them, and a drag that has long begun must not become a long press.
          frame = window.requestAnimationFrame(() => {
            feed({ type: 'timeout', t: due });
          });
        }, due - performance.now());
      }
    }
    if (next.out !== null) onGesture(next.out);
  };
  const motion = (type: 'move' | 'up') => (event: PointerEvent) => {
    const { timeStamp: t, pointerId: id, clientX: x, clientY: y } = event;
    feed({ type, t, id, x, y });
  };

  const listening = new AbortController();
  const { signal } = listening;
  surface.addEventListener(
    'pointerdown',
    (event) => {
      // The left button, a finger or a pen tip is 0; the right button or a pen's barrel button is 2.
      if (event.button !== 0 && event.button !== 2) return;
      // `Ctrl` with the left button mostly is the camera's: it tilts and turns the map.
      if (event.button === 0 && event.ctrlKey && !isCtrlOurs(event)) return;
      const { timeStamp: t, pointerId: id, clientX: x, clientY: y } = event;
      const pointer = kindOf(event.pointerType);
      feed({ type: 'down', t, id, pointer, secondary: event.button === 2, x, y });
    },
    { signal },
  );
  // On the window: a drag leaves the surface, and an overlay may cover it before the release.
  const everywhere = { capture: true, signal };
  window.addEventListener('pointermove', motion('move'), everywhere);
  window.addEventListener('pointerup', motion('up'), everywhere);
  window.addEventListener(
    'pointercancel',
    (event) => {
      feed({ type: 'pointercancel', t: event.timeStamp, id: event.pointerId });
    },
    everywhere,
  );
  window.addEventListener(
    'keydown',
    (event) => {
      // Only while a pointer is down: at other times `Esc` is for whatever has focus.
      const busy = state.name !== 'idle' && state.name !== 'tapped';
      if (event.key === 'Escape' && busy) feed({ type: 'escape', t: event.timeStamp });
    },
    everywhere,
  );
  // Not in the capture phase, so only the window's own `blur` arrives, not that of an element.
  window.addEventListener(
    'blur',
    (event) => {
      feed({ type: 'blur', t: event.timeStamp });
    },
    { signal },
  );
  surface.addEventListener(
    'keydown',
    (event) => {
      const isMenuKey = event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey);
      if (!isMenuKey || event.repeat) return;
      event.preventDefault();
      const box = surface.getBoundingClientRect();
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
      feed({ type: 'menukey', t: event.timeStamp, x, y });
    },
    { signal },
  );
  return () => {
    listening.abort();
    stopTimer();
  };
}

/**
 * `watchGestures` on the element of `surface` while the component is mounted. The element must be
 * there when the component mounts.
 */
export function useGesture(
  surface: RefObject<HTMLElement | null>,
  onGesture: (gesture: Gesture) => void,
): void {
  const deliver = useEffectEvent(onGesture);
  useEffect(() => {
    if (surface.current === null) return undefined;
    return watchGestures(surface.current, (gesture) => {
      deliver(gesture);
    });
  }, [surface]);
}
