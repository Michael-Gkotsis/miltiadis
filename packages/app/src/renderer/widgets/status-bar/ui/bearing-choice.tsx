import { REFERENCE_SYSTEMS } from '@miltiadis/domain';
import { systemName } from '@/shared/lib/index.ts';
import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton } from 'react-aria-components/Button';
import type { MapSettingsStore } from '@/shared/config/index.ts';
import { Popover, RadioGroup } from '@/shared/ui/index.ts';
import styles from './status-bar.module.css';

/**
 * The north that bearings count from, and the way to change it. Grid north is that of the chosen
 * reference system, so it is named where that is not WGS 84.
 */
export function BearingChoice({ settings }: { readonly settings: MapSettingsStore }) {
  const { t, i18n } = useTranslation('status-bar');
  const { bearing, system } = useSyncExternalStore(
    settings.store.subscribe,
    settings.store.getState,
  );
  const name = systemName(system, i18n.language);
  const isWgs84 = REFERENCE_SYSTEMS[system].datum === 'wgs84';
  // A key is written out where it is used.
  const words = {
    grid: isWgs84 ? t('reference.grid') : t('reference.namedGrid', { system: name }),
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
          {
            value: 'grid',
            label: isWgs84 ? t('bearings.grid') : t('bearings.namedGrid', { system: name }),
          },
          { value: 'true', label: t('bearings.true') },
          { value: 'magnetic', label: t('bearings.magnetic') },
        ]}
      />
    </Popover>
  );
}
