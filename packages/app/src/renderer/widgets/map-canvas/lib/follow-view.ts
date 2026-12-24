import type { MapAdapter, ViewState } from '@/shared/map-adapter/index.ts';

/**
 * Calls `write` with the view now, in each frame of a movement and as it ends; returns the stop.
 * `write` changes the page itself: no number that changes in every frame goes through React.
 */
export function followView(map: MapAdapter, write: (view: ViewState) => void): () => void {
  const read = (): void => {
    write(map.camera.view());
  };
  read();
  const stops = [map.onFrame(read), map.onMoveEnd(write)];
  return () => {
    for (const stop of stops) stop();
  };
}
