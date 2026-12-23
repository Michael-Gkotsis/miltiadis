/**
 * The one map adapter, with the look of the design tokens (M0 plan 7.8; M1 plan 3.4).
 *
 * @remarks
 * Owns: which token colours and label sizes the map draws with.
 * Does not own: MapLibre (`shared/map-adapter`) or when the map is made (`load-map.ts`, which loads
 * this module with a dynamic import, so that it and MapLibre stay out of the entry chunk).
 * Runs in: Electron renderer.
 */
import { createMapAdapter, mapWorkerUrl, type MapAdapter } from '@/shared/map-adapter/index.ts';
import { COLORS, TYPE } from '@/shared/ui/index.ts';

export function createMap(): MapAdapter {
  return createMapAdapter({
    workerUrl: mapWorkerUrl(),
    // The colours of the map are the same in every theme.
    look: {
      palette: COLORS.dark,
      textPx: {
        large: TYPE.title.sizePx,
        medium: TYPE.control.sizePx,
        small: TYPE.caption.sizePx,
        line: TYPE.micro.sizePx,
      },
    },
  });
}
