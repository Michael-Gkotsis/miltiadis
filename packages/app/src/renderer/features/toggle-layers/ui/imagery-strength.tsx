import type { Settings } from '@miltiadis/domain';
import { useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { LEAST_STRENGTH, strengthsOf } from '@/shared/config/index.ts';
import { Slider } from '@/shared/ui/index.ts';

/** How much the imagery covers the ground below it. */
export function ImageryStrength({ settings }: { readonly settings: Settings }) {
  const { t } = useTranslation('toggle-layers');
  const [strengths] = useState(() => strengthsOf(settings));
  const { imagery } = useSyncExternalStore(strengths.store.subscribe, strengths.store.getState);
  return (
    <Slider
      label={t('imagery.strength')}
      value={imagery}
      min={LEAST_STRENGTH}
      max={100}
      valueText={t('imagery.percent', { percent: String(imagery) })}
      onChange={(percent) => {
        strengths.set('imagery', percent);
      }}
    />
  );
}
