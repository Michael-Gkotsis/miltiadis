import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/shared/ui/index.ts';
import type { BegunArea } from '../model/begun-areas.ts';
import type { NewPackModel } from '../model/new-pack.ts';
import styles from './new-pack.module.css';

/** The large areas whose packs are not all built, to go on with; nothing while there is none. */
export function BegunAreas({
  model,
  areas,
}: {
  readonly model: NewPackModel;
  readonly areas: readonly BegunArea[];
}) {
  const { t } = useTranslation('new-pack');
  const titleId = useId();
  if (areas.length === 0) return null;
  return (
    <section>
      <h3 id={titleId} className={styles['heading']}>
        {t('begun.title')}
      </h3>
      <ul className={styles['files']} aria-labelledby={titleId}>
        {areas.map((area) => {
          const { id, name, built, parts } = area;
          return (
            <li key={id} className={styles['begun']}>
              <div className={styles['fileText']}>
                <span className={styles['fileName']}>{name}</span>
                <span className={styles['muted']}>{t('begun.built', { built, count: parts })}</span>
              </div>
              <Button
                aria-label={t('begun.forgetNamed', { name })}
                variant="ghost"
                onPress={() => {
                  void model.forgetArea(id);
                }}
              >
                {t('begun.forget')}
              </Button>
              <Button
                aria-label={t('begun.goOnNamed', { name })}
                onPress={() => {
                  void model.resume(area);
                }}
              >
                {t('begun.goOn')}
              </Button>
            </li>
          );
        })}
      </ul>
      <p className={styles['muted']}>{t('begun.text')}</p>
    </section>
  );
}
