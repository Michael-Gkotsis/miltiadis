/**
 * Loading the map library and making the one map (M0 plan 5.1, 8).
 *
 * @remarks
 * Owns: the dynamic import that keeps MapLibre in a chunk of its own, the empty style's colour, and
 * the `first-map-frame` mark (M0 plan 2.7).
 * Does not own: MapLibre itself (`shared/map-adapter`) or when this runs (`host-store.ts`).
 */
import type { Api } from '@/shared/api/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { COLORS } from '@/shared/ui/index.ts';

/** Creates the map with the empty style and reports its first frame to main. */
export async function loadMap(perf: Api['perf']): Promise<MapAdapter> {
  const { createMapAdapter, mapWorkerUrl } = await import('@/shared/map-adapter/index.ts');
  const map = createMapAdapter({
    workerUrl: mapWorkerUrl(),
    style: { backgroundColor: COLORS.dark['map-ground'] },
  });
  map.onFirstFrame(() => {
    void perf.mark('first-map-frame', performance.now());
  });
  return map;
}
