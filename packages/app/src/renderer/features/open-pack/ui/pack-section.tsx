import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { datumName, type PackState } from '@/entities/terrain-pack/index.ts';
import { Button, Popover } from '@/shared/ui/index.ts';
import styles from './open-pack.module.css';

interface PackSectionProps {
  readonly pack: PackState;
  readonly onOpen: () => void;
  /** Buttons beside "Open…". */
  readonly actions?: ReactNode;
}

/** Which terrain pack is open, what it credits and measures heights from, and the way to another. */
export function PackSection({ pack, onOpen, actions }: PackSectionProps) {
  const { t } = useTranslation('open-pack');
  const headingId = useId();
  const idle = pack.status === 'opening' ? t('switcher.opening') : t('switcher.none');
  const manifest = pack.pack?.manifest;
  return (
    <section className={styles['current']} aria-labelledby={headingId}>
      <h3 id={headingId} className={styles['heading']}>
        {t('switcher.label')}
      </h3>
      <div className={styles['nameRow']}>
        <span className={styles['name']} aria-live="polite">
          {manifest?.name ?? idle}
        </span>
        {manifest !== undefined && (
          <Popover
            label={t('switcher.sources')}
            placement="top"
            trigger={<Button variant="ghost">{t('switcher.sources')}</Button>}
          >
            <div className={styles['sources']}>
              <p className={styles['detail']}>{manifest.attribution}</p>
              <p className={styles['detail']}>
                {t('switcher.datum', { datum: datumName(manifest.verticalDatum) })}
              </p>
            </div>
          </Popover>
        )}
      </div>
      <div className={styles['open']}>
        <Button label={t('switcher.openLabel')} onPress={onOpen}>
          {t('switcher.open')}
        </Button>
        {actions}
      </div>
    </section>
  );
}
