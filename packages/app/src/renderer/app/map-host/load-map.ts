/**
 * Loading the map library and making the one map (M0 plan 5.1, 8).
 *
 * @remarks
 * Owns: the dynamic import that keeps MapLibre in a chunk of its own, the
 * `first-map-frame` mark (M0 plan 2.7), what waits for that frame, the `map.load` span and feeding the
 * map's frame times to the frame ring and the counter block, always (PERF-MSR-04).
 * Does not own: MapLibre itself (`shared/map-adapter`), what the map is made with (`create-map.ts`) or
 * when this runs (`host-store.ts`).
 */
import type { Api } from '@/shared/api/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { span, type PerfStats } from '@/shared/perf/index.ts';

/**
 * Creates the map with no pack on it and reports its first frame to main; `afterFirstFrame` is then
 * called for work that must not delay that frame.
 */
export async function loadMap(
  perf: Api['perf'],
  { frames, counters }: PerfStats,
  afterFirstFrame: () => void,
): Promise<MapAdapter> {
  // From asking for the library to the first complete frame.
  const loaded = span('map.load');
  const { createMap } = await import('./create-map.ts');
  const map = createMap();
  map.onFrame((intervalMs) => {
    frames.push(intervalMs);
    counters.add('mapFrames');
  });
  map.onFirstFrame(() => {
    loaded();
    void perf.mark('first-map-frame', performance.now());
    afterFirstFrame();
  });
  return map;
}
