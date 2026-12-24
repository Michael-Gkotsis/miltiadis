/**
 * A canvas over the map for what changes with every movement of a pointer, such as the line of a drag
 * (M1 plan 2.5, 7.2; PERF-REN-12).
 *
 * @remarks
 * Owns: the canvas, which is in the page from a `draw` to the next `clear`, its size and when it is
 * painted: at the frame after `draw`, and after a movement or a resize of the map.
 * Does not own: what is painted (the caller's `paint`) or what stays on the map (`style/overlay.ts`).
 * Runs in: Electron renderer.
 *
 * There is no loop: a frame is asked for only when the paint or the view changed.
 */
import type { Map as MapLibreMap } from 'maplibre-gl';
import type { MapCamera } from './camera.ts';

export interface LiveOverlay {
  /** Paints in CSS pixels of the map, now and after each movement, until `clear` or another paint. */
  draw(paint: (ctx: CanvasRenderingContext2D, camera: MapCamera) => void): void;
  clear(): void;
}

/** A finer grid than this is not seen on a line, and costs its pixels. */
const MAX_PIXEL_RATIO = 2;

export function createLiveOverlay(
  map: MapLibreMap,
  camera: MapCamera,
): LiveOverlay & { destroy(): void } {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.position = 'absolute';
  canvas.style.inset = '0 auto auto 0';
  canvas.style.pointerEvents = 'none';
  let current: Parameters<LiveOverlay['draw']>[0] | null = null;
  let frame: number | null = null;

  const paint = (): void => {
    frame = null;
    if (current === null) return;
    const { clientWidth: width, clientHeight: height } = map.getCanvas();
    const ratio = Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO);
    if (
      canvas.width !== Math.round(width * ratio) ||
      canvas.height !== Math.round(height * ratio)
    ) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      canvas.style.width = `${String(width)}px`;
      canvas.style.height = `${String(height)}px`;
    }
    const context = canvas.getContext('2d');
    if (context === null) return;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    current(context, camera);
  };
  const clear = (): void => {
    current = null;
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    canvas.remove();
  };
  // In the frame of the map, so that the line does not trail the ground.
  map.on('render', paint);

  return {
    draw(next) {
      current = next;
      if (!canvas.isConnected) map.getCanvasContainer().append(canvas);
      frame ??= requestAnimationFrame(paint);
    },
    clear,
    destroy() {
      clear();
      map.off('render', paint);
    },
  };
}
