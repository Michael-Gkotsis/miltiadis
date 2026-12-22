import { useTranslation } from 'react-i18next';
import { Callout } from '@/shared/ui/index.ts';
import styles from './no-graphics.module.css';

interface NoGraphicsProps {
  readonly onRetry: () => void;
  readonly onExport: () => void;
}

/** The export glyph of the design system's icon set. */
const exportIcon = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 3v12" />
    <path d="M7 8l5-5 5 5" />
    <path d="M4 15v5h16v-5" />
  </svg>
);

/** Takes the place of the map. */
export function NoGraphics({ onRetry, onExport }: NoGraphicsProps) {
  const { t } = useTranslation('shell');
  return (
    <div className={styles['blocked']}>
      <div className={styles['column']}>
        <Callout
          tone="danger"
          role="alert"
          title={t('graphics.blocked.title')}
          actions={[
            { label: t('graphics.blocked.export'), icon: exportIcon, onPress: onExport },
            { label: t('graphics.retry'), onPress: onRetry },
          ]}
        >
          {t('graphics.blocked.text')}
        </Callout>
        <p className={styles['detail']}>{t('graphics.blocked.detail')}</p>
      </div>
    </div>
  );
}
