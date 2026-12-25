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
  /** Whether the card shows what is seen, which estimates make look better than it is. */
  readonly doesWarn?: boolean;
}

/** Whether buildings and trees hide what lies behind them; nothing for a pack that does not know them. */
export function BlockSwitch({ terrain, settings, doesWarn = false }: BlockSwitchProps) {
  const { t } = useTranslation('terrain-tools');
  const state = useSyncExternalStore(terrain.store.subscribe, terrain.store.getState);
  const { blockMode } = useSyncExternalStore(settings.store.subscribe, settings.store.getState);
  if (state.status !== 'ready' || !hasObjects(state.manifest)) return null;
  const isOn = blockMode !== 'bare';
  const isEstimate = hasEstimates(state.manifest);
  return (
    <>
      <Switch
        label={t('block.label')}
        description={`${t('block.off')} ${isEstimate ? t('block.costEstimated') : t('block.costMeasured')}`}
        isSelected={isOn}
        onChange={(isSelected) => {
          settings.change({ blockMode: isSelected ? 'surface' : 'bare' });
        }}
      />
      {doesWarn && isOn && isEstimate && <Callout tone="warning">{t('block.estimated')}</Callout>}
    </>
  );
}
