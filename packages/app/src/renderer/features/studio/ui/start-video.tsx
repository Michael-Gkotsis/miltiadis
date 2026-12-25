import { useTranslation } from 'react-i18next';
import { Button } from '@/shared/ui/index.ts';
import type { Studio } from '../model/studio.ts';
import styles from './start-video.module.css';
import { useThings } from './use-studio.ts';

/** What the studio shows while there is no video. */
export function StartVideo({ studio }: { readonly studio: Studio }) {
  const { t } = useTranslation('studio');
  const hasThings = useThings(studio).length > 0;
  return (
    <section className={styles['start']} aria-label={t('start.title')}>
      <h2 className={styles['heading']}>{t('start.title')}</h2>
      <p className={styles['text']}>{hasThings ? t('start.text') : t('list.empty')}</p>
      <div className={styles['choices']}>
        <Button
          variant="primary"
          isDisabled={!hasThings}
          onPress={() => {
            studio.make('', true);
          }}
        >
          {t('start.all')}
        </Button>
        <Button
          onPress={() => {
            studio.make('', false);
          }}
        >
          {t('start.empty')}
        </Button>
      </div>
    </section>
  );
}
