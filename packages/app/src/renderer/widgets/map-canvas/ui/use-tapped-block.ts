import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { measureSessionOf } from '@/features/measure/index.ts';
import type { Api } from '@/shared/api/index.ts';
import { formatMeasure, say } from '@/shared/lib/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';

/** Higher objects are cut to this in a pack, on the map as in calculations. */
const MOST_HEIGHT_M = 63.5;

/** Says what an estimated block is, and how its height was found, when it is tapped with no tool in hand. */
export function useTappedBlock(map: MapAdapter | null, { settings }: Pick<Api, 'settings'>): void {
  const { t, i18n } = useTranslation('map-canvas');
  useEffect(() => {
    if (map === null) return undefined;
    const session = measureSessionOf(map, settings);
    return map.pointer.onGesture((gesture) => {
      if (gesture.type !== 'tap') return;
      const { draft, isSuspended } = session.store.getState();
      // A tool places a point there, and a drawing that lies there is chosen.
      if (isSuspended || draft.tool !== 'select' || session.under(gesture.at) !== null) return;
      const block = map.blockAt(gesture.x, gesture.y);
      if (block === null) return;
      const height = formatMeasure(i18n.language, Math.round(block.heightM));
      const most = formatMeasure(i18n.language, MOST_HEIGHT_M, 1);
      const what =
        block.kind === 'trees'
          ? t('block.trees', { height })
          : block.heightM >= MOST_HEIGHT_M
            ? t('block.highBuilding', { height: most })
            : t('block.building', { height });
      const how = {
        withHeight: t('block.withHeight'),
        withFloors: t('block.withFloors'),
        withTypical: t('block.withTypical'),
      };
      say(`${what} ${block.basis === null ? t('block.canopy') : how[block.basis]}`);
    });
  }, [map, settings, t, i18n]);
}
