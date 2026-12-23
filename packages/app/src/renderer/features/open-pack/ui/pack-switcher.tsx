import { useTranslation } from 'react-i18next';
import type { PackState } from '@/entities/terrain-pack/index.ts';
import { Button } from '@/shared/ui/index.ts';
import styles from './open-pack.module.css';

interface PackSwitcherProps {
  readonly pack: PackState;
  readonly onOpen: () => void;
}

/** Which terrain pack is open, and the button to open another. */
export function PackSwitcher({ pack, onOpen }: PackSwitcherProps) {
  const { t } = useTranslation('open-pack');
  const idle = pack.status === 'opening' ? t('switcher.opening') : t('switcher.none');
  return (
    <div className={styles['switcher']}>
      <div className={styles['current']}>
        <span className={styles['caption']}>{t('switcher.label')}</span>
        <span className={styles['name']} aria-live="polite">
          {pack.pack?.manifest.name ?? idle}
        </span>
      </div>
      <Button label={t('switcher.openLabel')} onPress={onOpen}>
        {t('switcher.open')}
      </Button>
    </div>
  );
}
