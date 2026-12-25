/**
 * What heights count from: the choice, for the popover of the status bar (M2 plan, T36).
 *
 * @remarks
 * Owns: the three choices, the name of the spot and the height that is typed.
 * Does not own: the choice itself (`../model/height-origin.ts`) or the popover (`widgets/status-bar`).
 * Runs in: Electron renderer.
 */
import type { Settings } from '@miltiadis/domain';
import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { formatMeasure } from '@/shared/lib/index.ts';
import { NumberField, RadioGroup, TextField } from '@/shared/ui/index.ts';
import { heightOriginOf } from '../model/height-origin.ts';
import styles from './origin-choice.module.css';

/** Above every place on land. */
const MAX_M = 9000;
const MAX_NAME = 40;

export function OriginChoice({ settings }: { readonly settings: Settings }) {
  const { t, i18n } = useTranslation('height-origin');
  const origin = heightOriginOf(settings);
  const { choice, spot, typedMm } = useSyncExternalStore(
    origin.store.subscribe,
    origin.store.getState,
  );
  const spotName = spot?.name.trim() ?? '';
  return (
    <div className={styles['origin']}>
      <RadioGroup
        label={t('label')}
        value={choice}
        onChange={origin.choose}
        options={[
          { value: 'sea', label: t('sea'), description: t('seaHint') },
          {
            value: 'spot',
            label: spotName === '' ? t('spot') : spotName,
            description:
              spot === null
                ? t('spotHint')
                : t('elevation', {
                    metres: formatMeasure(i18n.language, spot.elevationMm / 1000),
                  }),
            isDisabled: spot === null,
          },
          { value: 'typed', label: t('typed') },
        ]}
      />
      {choice === 'spot' && spot !== null && (
        <TextField
          label={t('name')}
          value={spot.name}
          onChange={(name) => {
            origin.name(name.slice(0, MAX_NAME));
          }}
        />
      )}
      {choice === 'typed' && (
        <NumberField
          label={t('typedField')}
          value={typedMm / 1000}
          min={0}
          max={MAX_M}
          error={t('typedError', { max: MAX_M })}
          onChange={(metres) => {
            origin.type(Math.round(metres * 1000));
          }}
        />
      )}
      <p className={styles['detail']}>{t('same')}</p>
    </div>
  );
}
