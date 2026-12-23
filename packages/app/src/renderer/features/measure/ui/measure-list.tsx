/**
 * Every finished measurement and ring as text, each with a way to remove it (M1 plan 8).
 *
 * @remarks
 * Owns: the rows. What is drawn on the map is in them as words, for those who do not see the map.
 * Does not own: the measurements (`../model`) or their figures (`../lib`).
 * Runs in: Electron renderer.
 */
import { useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { mapSettingsOf } from '@/shared/config/index.ts';
import type { Api } from '@/shared/api/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { Button, List, ListRow } from '@/shared/ui/index.ts';
import { metresText, readoutOf } from '../lib/readout.ts';
import type { Measurement } from '../model/measurement.ts';
import { measureSessionOf } from '../model/measure-session.ts';
import { useWording } from './use-wording.ts';
import styles from './measure-list.module.css';

export interface MeasureListProps {
  readonly map: MapAdapter;
  readonly api: Pick<Api, 'settings'>;
}

export function MeasureList({ map, api }: MeasureListProps) {
  const { t } = useTranslation('measure');
  const [session] = useState(() => measureSessionOf(map, api.settings));
  const words = useWording(mapSettingsOf(api.settings));
  const committed = useSyncExternalStore(
    session.store.subscribe,
    () => session.store.getState().committed,
  );

  const nameOf = ({ kind, id }: Measurement): string => {
    const number = String(id);
    const names = {
      distance: t('list.distance', { number }),
      bearing: t('list.bearing', { number }),
      area: t('list.area', { number }),
      rings: t('list.rings', { number }),
    };
    return names[kind];
  };
  const figuresOf = ({ kind, points, radiiM }: Measurement): string => {
    if (kind === 'rings') return radiiM.map((radiusM) => metresText(words, radiusM)).join(' · ');
    const readout = readoutOf(words, kind, points);
    return readout === null ? '' : `${readout.main} · ${readout.detail}`;
  };

  if (committed.length === 0) return <p className={styles['empty']}>{t('list.empty')}</p>;
  return (
    <List label={t('list.label')}>
      {committed.map((measurement) => {
        const name = nameOf(measurement);
        return (
          <ListRow key={measurement.id} label={name} detail={figuresOf(measurement)}>
            <Button
              variant="ghost"
              label={t('list.removeLabel', { name })}
              onPress={() => {
                session.remove(measurement.id);
              }}
            >
              {t('list.remove')}
            </Button>
          </ListRow>
        );
      })}
    </List>
  );
}
