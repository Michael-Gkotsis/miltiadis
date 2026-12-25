/**
 * The point paths of one map, and keeping them through a new style or a lost context: `setStyle` and
 * the loss drop what was only added to the map (M1 plan 4.12).
 *
 * @remarks
 * Owns: the ids of the paths, and attaching each of them to a loaded style that lacks it.
 * Does not own: what a path draws (`geojson-path.ts`, `instanced-layer.ts`) or when the style is set
 * (`../index.ts`).
 * Runs in: Electron renderer.
 */
import type { Map as MapLibreMap } from 'maplibre-gl';
import type { MapPalette } from '../style/look.ts';
import { createGeoJsonPath } from './geojson-path.ts';
import { createInstancedPath } from './instanced-layer.ts';
import type { AttachedPointPath, PointPath, PointPathOptions } from './point-path.ts';

/** Which of the two paths of plan section 4.12. */
export type PointPathKind = 'geojson' | 'instanced';

/** The point paths of `map`; `isStyleLoaded` says whether its style takes sources and layers now. */
export function createPointPaths(
  map: MapLibreMap,
  palette: () => MapPalette,
  isStyleLoaded: () => boolean,
) {
  const all = new Set<AttachedPointPath>();
  let made = 0;
  const restore = (): void => {
    if (!isStyleLoaded()) return;
    for (const path of all) path.attach();
  };
  return {
    /** Call after every change of the style. */
    restore,
    lost(): void {
      for (const path of all) path.lost();
    },
    add: (kind: PointPathKind, options: PointPathOptions): PointPath => {
      made += 1;
      const create = kind === 'geojson' ? createGeoJsonPath : createInstancedPath;
      const path = create(map, `point-path-${String(made)}`, palette(), options);
      all.add(path);
      restore();
      return {
        publish: (tick) => path.publish(tick),
        setAlpha(alpha) {
          path.setAlpha(alpha);
        },
        counters: () => path.counters(),
        remove() {
          if (all.delete(path)) path.remove();
        },
      };
    },
  };
}
