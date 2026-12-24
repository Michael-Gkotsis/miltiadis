import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { AnalysisSettingsStore } from '../model/analysis-settings.ts';
import { NumberField } from './number-field.tsx';

/** The highest eye or target that the settings take, in metres. */
const MAX_HEIGHT_M = 500;

/** The heights of the eye and of the target above the ground. */
export function HeightFields({ settings }: { readonly settings: AnalysisSettingsStore }) {
  const { t } = useTranslation('terrain-tools');
  const { observerMm, targetMm } = useSyncExternalStore(
    settings.store.subscribe,
    settings.store.getState,
  );
  const limits = { min: 0, max: MAX_HEIGHT_M, error: t('fields.heightError') };
  return (
    <>
      <NumberField
        {...limits}
        label={t('fields.eye')}
        value={observerMm / 1000}
        onChange={(metres) => {
          settings.change({ observerMm: Math.round(metres * 1000) });
        }}
      />
      <NumberField
        {...limits}
        label={t('fields.target')}
        value={targetMm / 1000}
        onChange={(metres) => {
          settings.change({ targetMm: Math.round(metres * 1000) });
        }}
      />
    </>
  );
}
