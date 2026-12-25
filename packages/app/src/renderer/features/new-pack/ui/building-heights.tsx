import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Callout, TextField } from '@/shared/ui/index.ts';
import { estimatesOf, objectMm } from '../model/building-heights.ts';
import type { NewPackModel, NewPackState } from '../model/new-pack.ts';
import styles from './new-pack.module.css';

/** The heights of buildings and trees that the pack estimates; nothing where it estimates none. */
export function BuildingHeights({
  model,
  state,
}: {
  readonly model: Pick<NewPackModel, 'setBuildingHeight'>;
  readonly state: NewPackState;
}) {
  const { t } = useTranslation('new-pack');
  const titleId = useId();
  const estimates = estimatesOf(state.files, state.roles, state.area);
  if (estimates === null) return null;
  const { hasBuildings, counts, trees } = estimates;
  const field = (key: 'typicalHeight' | 'floorHeight', label: string, description: string) => (
    <TextField
      label={label}
      value={state[key]}
      onChange={(text) => {
        model.setBuildingHeight(key, text);
      }}
      {...(objectMm(state[key]) === null ? { error: t('objects.invalid') } : { description })}
    />
  );
  return (
    <section className={styles['objects']} aria-labelledby={titleId}>
      <h3 id={titleId} className={styles['heading']}>
        {t('objects.title')}
      </h3>
      {hasBuildings && (
        <>
          <p className={styles['muted']}>
            {counts === null
              ? t('objects.notCounted')
              : t('objects.counts', {
                  count: counts.withHeight + counts.withFloors + counts.withNeither,
                  ...counts,
                })}
          </p>
          {field('typicalHeight', t('objects.typical'), t('objects.typicalText'))}
          {field('floorHeight', t('objects.floor'), t('objects.floorText'))}
        </>
      )}
      <p className={styles['muted']}>
        {trees.length === 0
          ? t('objects.noTrees')
          : t('objects.trees', { names: trees.join(', ') })}
      </p>
      <Callout tone="info">{t('objects.more')}</Callout>
    </section>
  );
}
