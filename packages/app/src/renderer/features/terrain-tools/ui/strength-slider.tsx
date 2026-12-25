import type { Settings } from '@miltiadis/domain';
import { useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { LEAST_STRENGTH, strengthsOf } from '@/shared/config/index.ts';
import { Slider } from '@/shared/ui/index.ts';

interface StrengthSliderProps {
  readonly settings: Settings;
  readonly of: 'slopes' | 'viewshed';
}

/** How strongly the slopes, or every viewshed, cover the map. */
export function StrengthSlider({ settings, of }: StrengthSliderProps) {
  const { t } = useTranslation('terrain-tools');
  const [strengths] = useState(() => strengthsOf(settings));
  const percent = useSyncExternalStore(
    strengths.store.subscribe,
    () => strengths.store.getState()[of],
  );
  return (
    <Slider
      label={of === 'slopes' ? t('strength.slopes') : t('strength.viewshed')}
      value={percent}
      min={LEAST_STRENGTH}
      max={100}
      valueText={t('strength.percent', { percent: String(percent) })}
      onChange={(next) => {
        strengths.set(of, next);
      }}
    />
  );
}
