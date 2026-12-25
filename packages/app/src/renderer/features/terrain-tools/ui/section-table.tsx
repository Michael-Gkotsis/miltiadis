import { useTranslation } from 'react-i18next';
import { distanceMmAt, stationsOf, type Section } from '../lib/section.ts';
import styles from './terrain-tools.module.css';
import type { Heights } from './use-heights.ts';
import { useMetres } from './use-metres.ts';

/** Rows of the table. */
const TABLE_ROWS = 21;

/** The figures of a section as a table, for those who do not see the chart. */
export function SectionTable({
  section,
  heights,
}: {
  readonly section: Section;
  readonly heights: Heights;
}) {
  const { t } = useTranslation('terrain-tools');
  const metres = useMetres();
  return (
    <div className={styles['tableBox']}>
      <table className={styles['table']}>
        <thead>
          <tr>
            <th scope="col">{t('table.distance')}</th>
            <th scope="col">{t('table.ground')}</th>
            {heights.from !== '' && <th scope="col">{t('origin.from', { from: heights.from })}</th>}
            {section.lineMm !== null && <th scope="col">{t('table.line')}</th>}
          </tr>
        </thead>
        <tbody>
          {stationsOf(section, TABLE_ROWS).map((station) => {
            const ground = section.groundMm[station] ?? null;
            const line = section.lineMm?.[station];
            return (
              <tr key={station}>
                <th scope="row">{metres(distanceMmAt(section, station))}</th>
                <td>{ground === null ? '—' : metres(ground, 1)}</td>
                {heights.from !== '' && <td>{ground === null ? '—' : heights.short(ground, 1)}</td>}
                {line !== undefined && <td>{heights.full(line, 1)}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
