import { REFERENCE_SYSTEMS } from '@miltiadis/domain';
import { systemName } from '@/shared/lib/index.ts';
import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton } from 'react-aria-components/Button';
import type { MapSettingsStore } from '@/shared/config/index.ts';
import { Popover, RadioGroup, VisuallyHidden } from '@/shared/ui/index.ts';
import styles from './status-bar.module.css';

/**
 * The coordinate reference system, named beside the reference under the pointer, and the way to
 * change it: each choice says what it is for.
 */
export function SystemChoice({ settings }: { readonly settings: MapSettingsStore }) {
  const { t, i18n } = useTranslation('status-bar');
  const { system } = useSyncExternalStore(settings.store.subscribe, settings.store.getState);
  // The accuracy is the one of the registry, not one that is written into the text.
  const accuracyOf = (id: 'ed50-mgrs' | 'ggrs87-tm87'): number => REFERENCE_SYSTEMS[id].accuracyM;
  return (
    <Popover
      label={t('systems.label')}
      placement="top"
      trigger={
        <AriaButton className={styles['button'] ?? ''}>
          <span className={styles['face']}>
            <VisuallyHidden>{t('systems.label')}: </VisuallyHidden>
            {systemName(system, i18n.language)}
            <svg className={styles['chevron']} viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 15l6-6 6 6" />
            </svg>
          </span>
        </AriaButton>
      }
    >
      <RadioGroup
        label={t('systems.label')}
        value={system}
        onChange={settings.setSystem}
        options={[
          {
            value: 'wgs84-mgrs',
            label: t('systems.wgs84.name'),
            description: t('systems.wgs84.use'),
          },
          {
            value: 'ed50-mgrs',
            label: t('systems.ed50.name'),
            description: t('systems.ed50.use', { accuracy: accuracyOf('ed50-mgrs') }),
          },
          {
            value: 'ggrs87-tm87',
            label: t('systems.tm87.name'),
            description: t('systems.tm87.use', { accuracy: accuracyOf('ggrs87-tm87') }),
          },
        ]}
      />
    </Popover>
  );
}
