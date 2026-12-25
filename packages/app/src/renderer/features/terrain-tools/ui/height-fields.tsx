import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { AnalysisSettingsStore } from '../model/analysis-settings.ts';
import { NumberField } from '@/shared/ui/index.ts';

/** The highest eye that the settings take, and the highest target that a cell of a viewshed can tell, in metres. */
const MAX_EYE_M = 500;
const MAX_TARGET_M = 300;

interface HeightFieldsProps {
  readonly settings: AnalysisSettingsStore;
  /** False where each eye has a height of its own. */
  readonly hasEye?: boolean;
}

/** The heights of the eye and of the target above the ground. */
export function HeightFields({ settings, hasEye = true }: HeightFieldsProps) {
  const { t } = useTranslation('terrain-tools');
  const { observerMm, targetMm } = useSyncExternalStore(
    settings.store.subscribe,
    settings.store.getState,
  );
  const upTo = (max: number) => ({ min: 0, max, error: t('fields.heightError', { max }) });
  return (
    <>
      {hasEye && (
        <NumberField
          {...upTo(MAX_EYE_M)}
          label={t('fields.eye')}
          value={observerMm / 1000}
          onChange={(metres) => {
            settings.change({ observerMm: Math.round(metres * 1000) });
          }}
        />
      )}
      <NumberField
        {...upTo(MAX_TARGET_M)}
        label={t('fields.target')}
        value={targetMm / 1000}
        onChange={(metres) => {
          settings.change({ targetMm: Math.round(metres * 1000) });
        }}
      />
    </>
  );
}
