import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton } from 'react-aria-components/Button';
import type { MapSettingsStore } from '@/shared/config/index.ts';
import { Popover, RadioGroup } from '@/shared/ui/index.ts';
import styles from './status-bar.module.css';

/** The north that bearings count from, and the way to change it. */
export function BearingChoice({ settings }: { readonly settings: MapSettingsStore }) {
  const { t } = useTranslation('status-bar');
  const { bearing } = useSyncExternalStore(settings.store.subscribe, settings.store.getState);
  // A key is written out where it is used.
  const words = {
    grid: t('reference.grid'),
    true: t('reference.true'),
    magnetic: t('reference.magnetic'),
  };
  return (
    <Popover
      label={t('bearings.label')}
      placement="top"
      trigger={
        <AriaButton className={styles['button'] ?? ''}>
          <span className={styles['face']}>
            {t('bearings.button', { reference: words[bearing] })}
          </span>
        </AriaButton>
      }
    >
      <RadioGroup
        label={t('bearings.label')}
        value={bearing}
        onChange={settings.setBearing}
        options={[
          { value: 'grid', label: t('bearings.grid') },
          { value: 'true', label: t('bearings.true') },
          { value: 'magnetic', label: t('bearings.magnetic') },
        ]}
      />
    </Popover>
  );
}
