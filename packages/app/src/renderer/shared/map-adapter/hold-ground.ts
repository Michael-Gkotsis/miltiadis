/**
 * Keeps the ground where it is on the screen while the left edge of the map moves
 * (`docs/plans/left-panel.md` section 2).
 *
 * @remarks
 * Owns: following the size of the map's element, in place of MapLibre's `trackResize`, which waits up to
 * 50 ms and keeps the centre, so that the ground would slide while a panel is dragged wider.
 * Does not own: a change of the right or lower edge, which keeps the centre as MapLibre does.
 * Runs in: Electron renderer.
 *
 * In a tilted view the place at the centre is exact and the rest nearly so: the perspective turns with it.
 */
import type { Map as MapLibreMap } from 'maplibre-gl';

/** A left edge and a width, in CSS pixels. */
interface Span {
  readonly left: number;
  readonly width: number;
}

/** How far the view has to move to the right, in pixels, so that the ground stays. */
export const shiftOf = (before: Span, after: Span): number =>
  before.left === after.left ? 0 : after.left - before.left + (after.width - before.width) / 2;

/** On a `moveend` it says that the view does not stand yet; the adapter tells nobody of it. */
const UNDER_WAY = { isUnderWay: true };

/**
 * Follows the size of `map` for as long as it lives. Call the answer when the map is put into another place
 * of the window: its edges have then not moved, and the view stays the one that is asked for there.
 */
export function holdGround(map: MapLibreMap): () => void {
  const element = map.getContainer();
  let last: Span | null = null;
  // The first picture tells the application that the map is there, and it lays out what stands round it. From
  // inside the observer Chromium would report that as a loop, so until then the map paints when it is ready.
  let isPainted = false;
  void map.once('load', () => {
    isPainted = true;
  });
  // What hears that the view stands lays the page out anew. Inside the observer that would be the same loop, so
  // it hears in the next frame, and a movement that has begun by then tells of its own end.
  let telling = 0;
  const tellNextFrame = (): void => {
    cancelAnimationFrame(telling);
    telling = requestAnimationFrame(() => {
      if (!map.isMoving()) map.fire('moveend');
    });
  };
  // Once a frame, after the layout and before it is painted.
  const watching = new ResizeObserver(() => {
    const { left, width } = element.getBoundingClientRect();
    if (width === 0) return;
    // Until the first picture the panel that was open last time comes back, and the view with it: that one was
    // kept with the panel open, so its centre stays.
    const isNew = last === null || last.width === 0 || !isPainted;
    const shift = isNew || last === null ? 0 : shiftOf(last, { left, width });
    last = { left, width };
    // A flight goes on to where it is bound.
    const isFlying = map.isMoving();
    map.resize(UNDER_WAY);
    if (shift !== 0 && !isFlying) map.panBy([shift, 0], { duration: 0 }, UNDER_WAY);
    tellNextFrame();
    if (isPainted) map.redraw();
  });
  watching.observe(element);
  map.once('remove', () => {
    cancelAnimationFrame(telling);
    watching.disconnect();
  });
  return () => {
    last = null;
  };
}
