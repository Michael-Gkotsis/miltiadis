import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { rowsOnMap, wordsOf } from '../lib/sheet-rows.ts';
import type { MapSheets } from '../model/map-sheets.ts';
import styles from './map-sheets.module.css';

/** The topmost sheet on the map, whose it is and its marking, for the status bar. */
export function SheetsStatus({ sheets }: { readonly sheets: MapSheets }) {
  const { t } = useTranslation('map-sheets');
  const { isShown, rows } = useSyncExternalStore(sheets.store.subscribe, sheets.store.getState);
  const [first, ...others] = rowsOnMap(isShown, rows);
  if (first?.sheet == null) return null;
  const { name, source } = first.sheet;
  const sheet = source === '' ? t('status.sheet', { name }) : t('status.sourced', { name, source });
  const text = others.length === 0 ? sheet : t('status.more', { sheet, count: others.length });
  const markings = wordsOf([first, ...others], 'marking').join(' · ');
  return (
    <>
      {markings !== '' && (
        <strong className={styles['statusMarking']} title={markings}>
          {markings}
        </strong>
      )}
      <span className={styles['status']} title={text}>
        {text}
      </span>
    </>
  );
}
