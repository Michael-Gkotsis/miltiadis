import type { Settings } from '@miltiadis/domain';
import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { Heights } from '@/entities/height-origin/index.ts';
import { useKindWord } from '@/entities/ground/index.ts';
import { mapSettingsOf } from '@/shared/config/index.ts';
import { formatMeasure, positionText } from '@/shared/lib/index.ts';
import { groundAt } from '../lib/ground-runs.ts';
import { distanceMmAt, stationsOf } from '../lib/section.ts';
import styles from './terrain-tools.module.css';
import { useMetres } from './use-metres.ts';
import type { SectionViewState, ShownSection } from './use-section-view.ts';

/** Rows of the table. */
const TABLE_ROWS = 21;

interface SectionTableProps {
  readonly shown: ShownSection;
  readonly view: SectionViewState;
  readonly heights: Heights;
  readonly settings: Settings;
}

/** The figures of a section as a table, for those who do not see the chart. */
export function SectionTable({ shown, view, heights, settings }: SectionTableProps) {
  const { t, i18n } = useTranslation('terrain-tools');
  const metres = useMetres();
  const kindWord = useKindWord();
  const { store } = mapSettingsOf(settings);
  const { system } = useSyncExternalStore(store.subscribe, store.getState);
  const { section, placeAt } = shown;
  const { grades, runs } = view;
  const last = section.groundMm.length - 1;
  return (
    <div className={styles['tableBox']}>
      <table className={styles['table']}>
        <thead>
          <tr>
            <th scope="col">{t('table.distance')}</th>
            <th scope="col">{t('table.ground')}</th>
            {heights.from !== '' && <th scope="col">{t('origin.from', { from: heights.from })}</th>}
            {section.objects !== undefined && <th scope="col">{t('table.object')}</th>}
            {section.lineMm !== null && <th scope="col">{t('table.line')}</th>}
            <th scope="col">{t('table.slope')}</th>
            <th scope="col">{t('table.kind')}</th>
            <th scope="col">{t('table.reference')}</th>
          </tr>
        </thead>
        <tbody>
          {stationsOf(section, TABLE_ROWS).map((station) => {
            const ground = section.groundMm[station] ?? null;
            const line = section.lineMm?.[station];
            const slope = grades[Math.min(station, last - 1)] ?? null;
            const kind = groundAt(runs, station / last);
            const place = placeAt(station / last);
            return (
              <tr key={station}>
                <th scope="row">{metres(distanceMmAt(section, station))}</th>
                <td>{ground === null ? '—' : metres(ground, 1)}</td>
                {heights.from !== '' && <td>{ground === null ? '—' : heights.short(ground, 1)}</td>}
                {section.objects !== undefined && (
                  <td>{metres(section.objects[station]?.heightMm ?? 0, 1)}</td>
                )}
                {line !== undefined && <td>{heights.full(line, 1)}</td>}
                <td>{slope === null ? '—' : `${formatMeasure(i18n.language, slope)}°`}</td>
                <td>{kind == null ? '—' : kindWord(kind)}</td>
                <td>{place === null ? '—' : (positionText(system, place, 5).text ?? '—')}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
