import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { hasEstimates } from '@/entities/terrain-pack/index.ts';
import { Callout, Switch } from '@/shared/ui/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import { hasObjects } from '../lib/sources.ts';
import type { AnalysisSettingsStore } from '../model/analysis-settings.ts';

interface BlockSwitchProps {
  readonly terrain: TerrainClient;
  readonly settings: AnalysisSettingsStore;
  /** Whether the card is about an area, which takes time to work out. */
  readonly isOfArea?: boolean;
  /** Whether the card shows heights alone, where nothing can be hidden. */
  readonly isOfHeights?: boolean;
  /** Whether the card shows what is seen, which estimates make look better than it is. */
  readonly doesWarn?: boolean;
}

/** Whether buildings and trees hide what lies behind them; nothing for a pack that does not know them. */
export function BlockSwitch({
  terrain,
  settings,
  isOfArea = false,
  isOfHeights = false,
  doesWarn = false,
}: BlockSwitchProps) {
  const { t } = useTranslation('terrain-tools');
  const state = useSyncExternalStore(terrain.store.subscribe, terrain.store.getState);
  const { blockMode } = useSyncExternalStore(settings.store.subscribe, settings.store.getState);
  if (state.status !== 'ready' || !hasObjects(state.manifest)) return null;
  const isOn = blockMode !== 'bare';
  const isEstimate = hasEstimates(state.manifest);
  const off = isOfHeights ? t('block.offHeights') : t('block.off');
  const cost = isEstimate ? t('block.costEstimated') : t('block.costMeasured');
  return (
    <>
      <Switch
        label={isOfHeights ? t('block.labelHeights') : t('block.label')}
        description={isOfArea ? `${off} ${cost}` : off}
        isSelected={isOn}
        onChange={(isSelected) => {
          settings.change({ blockMode: isSelected ? 'surface' : 'bare' });
        }}
      />
      {doesWarn && isOn && isEstimate && <Callout tone="warning">{t('block.estimated')}</Callout>}
    </>
  );
}
