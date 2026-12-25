import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { measureSessionOf } from '@/features/measure/index.ts';
import type { Api } from '@/shared/api/index.ts';
import { formatMeasure, say } from '@/shared/lib/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';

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
      const what =
        block.kind === 'building' ? t('block.building', { height }) : t('block.trees', { height });
      const how = {
        withHeight: t('block.withHeight'),
        withFloors: t('block.withFloors'),
        withTypical: t('block.withTypical'),
      };
      say(`${what} ${block.basis === null ? t('block.canopy') : how[block.basis]}`);
    });
  }, [map, settings, t, i18n]);
}
