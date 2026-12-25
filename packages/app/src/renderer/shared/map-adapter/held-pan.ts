/**
 * Panning in every pointer mode: by the middle mouse button, the wheel held down (M1 plan 8), and by the
 * left button while `Space` is held (ADR-0087).
 *
 * @remarks
 * Owns: the drag, from the press of the button to its release, and whether `Space` is held.
 * Does not own: the other ways to pan (MapLibre's handlers) or what a drag of the left button does
 * (`pointer.ts`).
 * Runs in: Electron renderer.
 *
 * MapLibre pans by the left button only, and that one draws while a tool is chosen. This listens to
 * mouse events, not pointer events: a second button that goes down while the first is held sends no
 * `pointerdown`, and the map has to move in the middle of a drawing drag too. The press of the left button
 * with `Space` is kept from the tools, so this must be the first to listen on the map.
 *
 * `Space` alone does nothing here: it plays and pauses where there is a time line.
 *
 * INVARIANT: the ground that was under the pointer at the press stays under it, at any turn and tilt.
 */
import { MercatorCoordinate, type Map as MapLibreMap } from 'maplibre-gl';

const LEFT = 0;
const MIDDLE = 1;
/** The bits of the two buttons in `MouseEvent.buttons`. */
const HELD: Readonly<Record<number, number>> = { [LEFT]: 1, [MIDDLE]: 4 };

/** Lets the middle button, and the left one with `Space`, pan `map` until `signal` is aborted. */
export function panByHeldButton(map: MapLibreMap, signal: AbortSignal): void {
  const surface = map.getContainer();
  /** The ground under the pointer at the press; null when the button is up. */
  let grabbed: MercatorCoordinate | null = null;
  let button = MIDDLE;
  let isSpaceHeld = false;
  const isOurs = (event: MouseEvent): boolean =>
    event.button === MIDDLE || (event.button === LEFT && isSpaceHeld && !event.ctrlKey);

  const groundAt = (event: MouseEvent): MercatorCoordinate => {
    const box = surface.getBoundingClientRect();
    return MercatorCoordinate.fromLngLat(
      map.unproject([event.clientX - box.left, event.clientY - box.top]),
    );
  };
  const end = (): void => {
    if (grabbed === null) return;
    grabbed = null;
    // One step that is not under way tells the listeners of `onMoveEnd` that the movement is over.
    map.jumpTo({ center: map.getCenter() });
  };

  window.addEventListener(
    'keydown',
    (event) => {
      if (event.code !== 'Space') return;
      const { target } = event;
      // On a button or in a field `Space` is theirs.
      isSpaceHeld = target === document.body || target instanceof HTMLCanvasElement;
    },
    { capture: true, signal },
  );
  window.addEventListener(
    'keyup',
    (event) => {
      if (event.code === 'Space') isSpaceHeld = false;
    },
    { capture: true, signal },
  );
  surface.addEventListener(
    'pointerdown',
    (event) => {
      if (event.pointerType !== 'touch' && event.button === LEFT && isOurs(event)) {
        event.stopImmediatePropagation();
      }
    },
    { capture: true, signal },
  );
  surface.addEventListener(
    'mousedown',
    (event) => {
      if (!isOurs(event)) return;
      // Windows would start its own scrolling by the middle button.
      event.preventDefault();
      event.stopImmediatePropagation();
      map.stop();
      ({ button } = event);
      grabbed = groundAt(event);
    },
    { capture: true, signal },
  );
  // On the window, so that the drag goes on over the panels and ends wherever the button comes up.
  window.addEventListener(
    'mousemove',
    (event) => {
      if (grabbed === null) return;
      if ((event.buttons & (HELD[button] ?? 0)) === 0) {
        end();
        return;
      }
      const now = groundAt(event);
      const centre = MercatorCoordinate.fromLngLat(map.getCenter());
      const to = new MercatorCoordinate(
        centre.x + grabbed.x - now.x,
        centre.y + grabbed.y - now.y,
      ).toLngLat();
      map.jumpTo({ center: to }, { isUnderWay: true });
    },
    { signal },
  );
  window.addEventListener(
    'mouseup',
    (event) => {
      if (event.button === button) end();
    },
    { signal },
  );
  window.addEventListener(
    'blur',
    () => {
      isSpaceHeld = false;
      end();
    },
    { signal },
  );
}
