import { useTranslation } from 'react-i18next';
import { useCommands } from '@/shared/lib/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import { slopeLayerOf } from '../model/slope-layer.ts';
import { useUnready } from './use-unready.ts';

/** The key of the slopes, which works while their switch is not on the page. */
export function useSlopeCommand(map: MapAdapter, terrain: TerrainClient): void {
  const { t } = useTranslation('terrain-tools');
  const unready = useUnready(terrain);
  useCommands({
    slopesLayer() {
      if (unready !== null) return unready;
      const layer = slopeLayerOf(map, terrain);
      const isOn = !layer.store.getState().isOn;
      layer.setOn(isOn);
      return isOn ? t('slope.on') : t('slope.off');
    },
  });
}
