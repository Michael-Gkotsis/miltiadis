import { useEffect, useEffectEvent, useRef, type RefObject } from 'react';

/** What a surface hears. UNITS: CSS pixels from its upper left corner. */
export interface SurfaceDeeds {
  readonly onPan: (dxPx: number, dyPx: number) => void;
  /** Above 1 is closer; the place at `x`, `y` stays where it is. */
  readonly onZoom: (factor: number, x: number, y: number) => void;
  readonly onPress: (x: number, y: number) => void;
}

/** A press may move by this much and is still one: a mouse is steadier than a finger. */
const SLOP_PX = { mouse: 3, other: 8 } as const;
/** UNITS: how much closer one pixel of a wheel brings the sheet, as a power of 2. */
const PER_WHEEL_PX = 1 / 300;
const LINE_PX = 20;
/** UNITS: CSS pixels for one press of an arrow key; more with `Shift`. */
const KEY_PX = 40;
const FAR = 5;
const KEY_ZOOM = 1.5;

const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [1, 0],
  ArrowRight: [-1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
};

/**
 * Moving what lies on `surface`: by a drag, two fingers, the wheel and the keys; a press that did not move
 * is one, and `Enter` presses the middle.
 *
 * A control on the surface that is pressed keeps the press to itself.
 */
export function useSurface(surface: RefObject<HTMLElement | null>, deeds: SurfaceDeeds): void {
  const onPan = useEffectEvent(deeds.onPan);
  const onZoom = useEffectEvent(deeds.onZoom);
  const onPress = useEffectEvent(deeds.onPress);
  const down = useRef(new Map<number, { x: number; y: number }>());
  useEffect(() => {
    const element = surface.current;
    if (element === null) return undefined;
    const pointers = down.current;
    /** Null once the press has become a movement. */
    let press: { readonly x: number; readonly y: number; readonly slop: number } | null = null;
    const listening = new AbortController();
    const { signal } = listening;
    const at = ({ clientX, clientY }: MouseEvent) => {
      const { left, top } = element.getBoundingClientRect();
      return { x: clientX - left, y: clientY - top };
    };
    element.addEventListener(
      'pointerdown',
      (event) => {
        if (event.button !== 0 || event.target !== element) return;
        element.setPointerCapture(event.pointerId);
        const place = at(event);
        pointers.set(event.pointerId, place);
        const slop = event.pointerType === 'mouse' ? SLOP_PX.mouse : SLOP_PX.other;
        press = pointers.size === 1 ? { ...place, slop } : null;
      },
      { signal },
    );
    element.addEventListener(
      'pointermove',
      (event) => {
        const before = pointers.get(event.pointerId);
        if (before === undefined) return;
        const place = at(event);
        if (press !== null && Math.hypot(place.x - press.x, place.y - press.y) <= press.slop)
          return;
        press = null;
        const other = [...pointers].find(([id]) => id !== event.pointerId)?.[1];
        pointers.set(event.pointerId, place);
        if (other === undefined) {
          onPan(place.x - before.x, place.y - before.y);
          return;
        }
        const [was, is] = [before, place].map((each) =>
          Math.hypot(each.x - other.x, each.y - other.y),
        );
        onPan((place.x - before.x) / 2, (place.y - before.y) / 2);
        if (was && is) onZoom(is / was, (place.x + other.x) / 2, (place.y + other.y) / 2);
      },
      { signal },
    );
    const end = (event: PointerEvent): void => {
      if (!pointers.delete(event.pointerId) || press === null) return;
      const { x, y } = press;
      press = null;
      if (event.type === 'pointerup') onPress(x, y);
    };
    element.addEventListener('pointerup', end, { signal });
    element.addEventListener('pointercancel', end, { signal });
    element.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        const { x, y } = at(event);
        const px =
          event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? event.deltaY : event.deltaY * LINE_PX;
        onZoom(2 ** (-px * PER_WHEEL_PX), x, y);
      },
      { signal, passive: false },
    );
    element.addEventListener(
      'keydown',
      (event) => {
        if (event.target !== element) return;
        const [middleX, middleY] = [element.clientWidth / 2, element.clientHeight / 2];
        const way = ARROWS[event.key];
        const step = KEY_PX * (event.shiftKey ? FAR : 1);
        if (way !== undefined) onPan(way[0] * step, way[1] * step);
        else if (event.key === '+' || event.key === '=') onZoom(KEY_ZOOM, middleX, middleY);
        else if (event.key === '-') onZoom(1 / KEY_ZOOM, middleX, middleY);
        else if (event.key === 'Enter') onPress(middleX, middleY);
        else return;
        event.preventDefault();
      },
      { signal },
    );
    return () => {
      listening.abort();
      pointers.clear();
    };
  }, [surface]);
}
