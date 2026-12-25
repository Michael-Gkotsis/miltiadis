/**
 * Shows the drawings of a map on it, whatever else stands on the page.
 *
 * @remarks
 * Owns: joining the one session of the map with what paints it.
 * Does not own: the drawings or how they look (`features/measure`).
 * Runs in: Electron renderer. `ui/map-canvas.tsx` loads it with a dynamic import, so that the drawing stays
 * out of the entry chunk.
 */
import type { Settings } from '@miltiadis/domain';
import type { i18n as I18n } from 'i18next';
import { momentOnMapOf } from '@/entities/moment/index.ts';
import { followDrawings, measureSessionOf } from '@/features/measure/index.ts';
import { mapSettingsOf } from '@/shared/config/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';

export const showDrawings = (map: MapAdapter, settings: Settings, i18n: I18n): (() => void) =>
  followDrawings(
    map,
    measureSessionOf(map, settings),
    mapSettingsOf(settings),
    i18n,
    momentOnMapOf(map),
  );
