import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { datumName, type PackState } from '@/entities/terrain-pack/index.ts';
import { Button } from '@/shared/ui/index.ts';
import styles from './open-pack.module.css';

interface PackSectionProps {
  readonly pack: PackState;
  readonly onOpen: () => void;
}

/** Which terrain pack is open, what it credits and measures heights from, and the way to another. */
export function PackSection({ pack, onOpen }: PackSectionProps) {
  const { t } = useTranslation('open-pack');
  const headingId = useId();
  const idle = pack.status === 'opening' ? t('switcher.opening') : t('switcher.none');
  const manifest = pack.pack?.manifest;
  return (
    <section className={styles['current']} aria-labelledby={headingId}>
      <h3 id={headingId} className={styles['heading']}>
        {t('switcher.label')}
      </h3>
      <span className={styles['name']} aria-live="polite">
        {manifest?.name ?? idle}
      </span>
      {manifest !== undefined && (
        <>
          <p className={styles['detail']}>{manifest.attribution}</p>
          <p className={styles['detail']}>
            {t('switcher.datum', { datum: datumName(manifest.verticalDatum) })}
          </p>
        </>
      )}
      <div className={styles['open']}>
        <Button label={t('switcher.openLabel')} onPress={onOpen}>
          {t('switcher.open')}
        </Button>
      </div>
    </section>
  );
}
