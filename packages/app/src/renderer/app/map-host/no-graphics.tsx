import { useTranslation } from 'react-i18next';
import { Callout } from '@/shared/ui/index.ts';
import styles from './no-graphics.module.css';

interface NoGraphicsProps {
  readonly onRetry: () => void;
}

/** Takes the place of the map. */
export function NoGraphics({ onRetry }: NoGraphicsProps) {
  const { t } = useTranslation('shell');
  return (
    <div className={styles['blocked']}>
      <div className={styles['column']}>
        <Callout
          tone="danger"
          role="alert"
          title={t('graphics.blocked.title')}
          actions={[{ label: t('graphics.retry'), onPress: onRetry }]}
        >
          {t('graphics.blocked.text')}
        </Callout>
        <p className={styles['detail']}>{t('graphics.blocked.detail')}</p>
      </div>
    </div>
  );
}
