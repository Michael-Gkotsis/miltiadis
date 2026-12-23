import { useState, useSyncExternalStore, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { MapSettingsStore } from '@/shared/config/index.ts';
import { Button, TextField } from '@/shared/ui/index.ts';
import { radiiOf } from '../lib/radii.ts';
import styles from './measure-tools.module.css';

/** The radii that the next rings are put with, beside the tool while it is in use. */
export function RingsCard({ settings }: { readonly settings: MapSettingsStore }) {
  const { t } = useTranslation('measure');
  const { radiiM } = useSyncExternalStore(settings.store.subscribe, settings.store.getState);
  // `null` while the field follows the setting.
  const [typed, setTyped] = useState<string | null>(null);
  const [isWrong, setIsWrong] = useState(false);
  const set = (): void => {
    if (typed === null) return;
    const radii = radiiOf(typed);
    setIsWrong(radii === null);
    if (radii === null) return;
    settings.setRadii(radii);
    setTyped(null);
  };
  return (
    <form
      className={styles['card']}
      onSubmit={(event: SubmitEvent) => {
        event.preventDefault();
        set();
      }}
    >
      <TextField
        label={t('radii.label')}
        value={typed ?? radiiM.join(', ')}
        onChange={(next) => {
          setTyped(next);
          setIsWrong(false);
        }}
        {...(isWrong ? { error: t('radii.error') } : {})}
        isMono
      />
      <Button onPress={set}>{t('radii.set')}</Button>
    </form>
  );
}
