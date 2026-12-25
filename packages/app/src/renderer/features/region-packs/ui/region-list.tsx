import { useId, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { PackStore } from '@/entities/terrain-pack/index.ts';
import { Button, EyeGlyph, IconButton, List, ListRow } from '@/shared/ui/index.ts';
import type { RegionPack } from '../model/near-packs.ts';
import type { Region } from '../model/region.ts';
import styles from './region-packs.module.css';

export interface RegionListProps {
  readonly region: Region;
  readonly packs: PackStore;
}

/** The packs that make up the map, each with its eye. Nothing while there is only one. */
export function RegionList({ region, packs }: RegionListProps) {
  const { t } = useTranslation('region-packs');
  const headingId = useId();
  const { rows, overviews, hidden, chosen } = useSyncExternalStore(
    region.store.subscribe,
    region.store.getState,
  );
  const working = useSyncExternalStore(
    packs.store.subscribe,
    () => packs.store.getState().pack?.item,
  );
  if (rows.length + overviews.length < 2) return null;
  const eyeOf = (row: RegionPack, isHidden: boolean) => (
    <IconButton
      label={isHidden ? t('show', { name: row.name }) : t('hide', { name: row.name })}
      words=""
      icon={<EyeGlyph isCrossed={isHidden} />}
      onPress={() => {
        region.setHidden(row, !isHidden);
      }}
    />
  );
  return (
    <section className={styles['region']} aria-labelledby={headingId}>
      <h3 id={headingId} className={styles['heading']}>
        {t('title')}
      </h3>
      <div className={styles['rows']}>
        <List label={t('title')}>
          {rows.map((row) => {
            const { item, uid, name } = row;
            const isWorking = item === working;
            const isHidden = !isWorking && hidden.has(uid);
            return (
              <ListRow
                key={item}
                label={name}
                {...(isWorking ? { detail: t('working') } : {})}
                mark={<span className={styles['mark']} data-working={isWorking || undefined} />}
                isSelected={item === chosen}
                isFaded={isHidden}
                onPress={() => {
                  region.choose(item === chosen ? null : item);
                }}
              >
                {!isWorking && eyeOf(row, isHidden)}
              </ListRow>
            );
          })}
          {overviews.map((row) => (
            <ListRow
              key={row.item}
              label={row.name}
              detail={t('overview')}
              mark={<span className={styles['mark']} data-overview />}
              isFaded={hidden.has(row.uid)}
            >
              {eyeOf(row, hidden.has(row.uid))}
            </ListRow>
          ))}
        </List>
      </div>
      {working !== undefined && rows.length > 1 && (
        <Button
          onPress={() => {
            region.join({ beside: null, round: null });
          }}
        >
          {t('join')}
        </Button>
      )}
    </section>
  );
}
