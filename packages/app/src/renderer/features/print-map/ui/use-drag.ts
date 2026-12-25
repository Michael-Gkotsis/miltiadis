import { useRef, type KeyboardEvent, type PointerEvent } from 'react';

/** UNITS: CSS pixels. One press of an arrow key; ten times as far with `Shift`. */
const KEY_STEP_PX = 8;
const FAR = 10;

const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [1, 0],
  ArrowRight: [-1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
};

/** Hears how far what lies under the pointer was moved, in CSS pixels to the right and down. */
export type OnDrag = (dxPx: number, dyPx: number, isDone: boolean) => void;

/** Dragging by mouse, pen or one finger, and the arrow keys, which move the view as on the map. */
export function useDrag(onDrag: OnDrag) {
  const from = useRef<{ readonly id: number; x: number; y: number } | null>(null);
  const end = (event: PointerEvent): void => {
    if (from.current?.id !== event.pointerId) return;
    from.current = null;
    onDrag(0, 0, true);
  };
  return {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      if (event.button !== 0 || from.current !== null) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      from.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
    },
    onPointerMove(event: PointerEvent) {
      const last = from.current;
      if (last?.id !== event.pointerId) return;
      const [dx, dy] = [event.clientX - last.x, event.clientY - last.y];
      [last.x, last.y] = [event.clientX, event.clientY];
      onDrag(dx, dy, false);
    },
    onPointerUp: end,
    onPointerCancel: end,
    onKeyDown(event: KeyboardEvent) {
      const way = ARROWS[event.key];
      if (way === undefined) return;
      event.preventDefault();
      const step = KEY_STEP_PX * (event.shiftKey ? FAR : 1);
      onDrag(way[0] * step, way[1] * step, true);
    },
  };
}
