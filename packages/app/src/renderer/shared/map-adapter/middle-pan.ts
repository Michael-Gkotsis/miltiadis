/**
 * Panning by the middle mouse button, the wheel held down, in every pointer mode (M1 plan 8).
 *
 * @remarks
 * Owns: the drag of the middle button, from its press to its release.
 * Does not own: the other ways to pan (MapLibre's handlers) or what a drag of the left button does
 * (`pointer.ts`).
 * Runs in: Electron renderer.
 *
 * MapLibre pans by the left button only, and that one draws while a tool is chosen. This listens to
 * mouse events, not pointer events: a second button that goes down while the first is held sends no
 * `pointerdown`, and the map has to move in the middle of a drawing drag too.
 *
 * INVARIANT: the ground that was under the pointer at the press stays under it, at any turn and tilt.
 */
import { MercatorCoordinate, type Map as MapLibreMap } from 'maplibre-gl';

const MIDDLE = 1;
/** The bit of the middle button in `MouseEvent.buttons`. */
const MIDDLE_HELD = 4;

/** Lets the middle button pan `map` until `signal` is aborted. */
export function panByMiddleButton(map: MapLibreMap, signal: AbortSignal): void {
  const surface = map.getContainer();
  /** The ground under the pointer at the press; null when the button is up. */
  let grabbed: MercatorCoordinate | null = null;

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

  surface.addEventListener(
    'mousedown',
    (event) => {
      if (event.button !== MIDDLE) return;
      // Windows would start its own scrolling by the middle button.
      event.preventDefault();
      event.stopPropagation();
      map.stop();
      grabbed = groundAt(event);
    },
    { capture: true, signal },
  );
  // On the window, so that the drag goes on over the panels and ends wherever the button comes up.
  window.addEventListener(
    'mousemove',
    (event) => {
      if (grabbed === null) return;
      if ((event.buttons & MIDDLE_HELD) === 0) {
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
      if (event.button === MIDDLE) end();
    },
    { signal },
  );
  window.addEventListener('blur', end, { signal });
}
