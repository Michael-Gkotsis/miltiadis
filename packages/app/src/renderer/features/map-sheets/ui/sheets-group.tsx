import {
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { useTranslation } from 'react-i18next';
import { LEAST_POINTS, modelOf } from '@miltiadis/domain/georef';
import type { MapSheet } from '@miltiadis/domain';
import { formatMeasure } from '@/shared/lib/index.ts';
import { Button, FoldGroup, IconButton, Slider, Switch } from '@/shared/ui/index.ts';
import { datumOf } from '../lib/sheet-points.ts';
import type { SheetRow } from '../lib/sheet-rows.ts';
import type { MapSheets } from '../model/map-sheets.ts';
import type { Placing } from '../model/placing.ts';
import styles from './map-sheets.module.css';
import { MORE, SheetMenu, type Asked } from './sheet-menu.tsx';

const GRIP = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" strokeWidth="3" />
  </svg>
);

/** How well a sheet lies, in a few words. */
function useFit(): (sheet: MapSheet) => string {
  const { t, i18n } = useTranslation('map-sheets');
  return ({ placed }) => {
    if (placed.by === 'file') return t('row.byFile');
    const count = placed.points.filter(({ isUsed }) => isUsed).length;
    const distance = formatMeasure(i18n.language, Math.max(1, Math.ceil(placed.offMm / 1000)));
    const datum = datumOf(placed.grid);
    if (count <= LEAST_POINTS[modelOf(placed.paper, count)]) {
      if (datum === null) return t('row.untested', { count });
      const accuracy = formatMeasure(i18n.language, datum.accuracyM);
      const system = datum.name === 'ed50' ? t('system.ed50') : t('system.greek');
      return t('row.untestedInDatum', { count, system, accuracy });
    }
    if (datum === null) return t('row.fits', { distance });
    const accuracy = formatMeasure(i18n.language, datum.accuracyM);
    return t('row.fitsInDatum', {
      distance,
      system: datum.name === 'ed50' ? t('system.ed50') : t('system.greek'),
      accuracy,
    });
  };
}

interface RowProps {
  readonly sheets: MapSheets;
  readonly row: SheetRow;
  readonly at: number;
  readonly onMenu: (element: Element) => void;
  /** Dragging tells where it would be put; the answer is the place in the list. */
  readonly placeAt: (yPx: number) => number;
  readonly onDrop: (to: number | null) => void;
}

/** A sheet of the list, with its strength under it while it is shown. */
function Row({ sheets, row: { shown, sheet }, at, onMenu, placeAt, onDrop }: RowProps) {
  const { t } = useTranslation('map-sheets');
  const fit = useFit();
  const more = useRef<HTMLSpanElement>(null);
  const [isDragged, setIsDragged] = useState(false);
  const { sheetId, name, strengthPct } = shown;
  const isOnMap = sheet !== null && shown.isShown;
  const detail =
    sheet === null
      ? t('row.missing')
      : !shown.isShown
        ? t('row.hidden')
        : [fit(sheet), sheet.isWhiteClear ? t('row.clear') : sheet.source]
            .filter((part) => part !== '')
            .join(' · ');
  const drag = {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      if (event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      setIsDragged(true);
    },
    onPointerMove({ clientY }: PointerEvent) {
      if (isDragged) onDrop(placeAt(clientY));
    },
    onPointerUp({ clientY }: PointerEvent) {
      if (!isDragged) return;
      setIsDragged(false);
      onDrop(null);
      const to = placeAt(clientY);
      sheets.move(sheetId, to > at ? to - 1 : to);
    },
    onPointerCancel() {
      setIsDragged(false);
      onDrop(null);
    },
    onKeyDown(event: KeyboardEvent) {
      const by = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
      if (by === 0) return;
      event.preventDefault();
      sheets.move(sheetId, at + by);
    },
  };
  return (
    <li data-entry className={styles['entry']} data-dragged={isDragged || undefined}>
      <div className={styles['row']}>
        <button
          type="button"
          className={styles['grip']}
          aria-label={t('row.move', { name })}
          {...drag}
        >
          {GRIP}
        </button>
        <span className={styles['text']} data-faded={!isOnMap || undefined}>
          <span className={styles['name']}>{name}</span>
          <span className={styles['detail']}>{detail}</span>
          {isOnMap && sheet.marking !== '' && (
            <span className={styles['marking']}>{sheet.marking}</span>
          )}
        </span>
        {sheet !== null && (
          <Switch
            isLabelHidden
            label={t('row.show', { name })}
            isSelected={shown.isShown}
            onChange={(isShown) => {
              sheets.change(sheetId, { isShown });
            }}
          />
        )}
        <span ref={more}>
          <IconButton
            label={t('row.more', { name })}
            words=""
            icon={MORE}
            onPress={() => {
              if (more.current !== null) onMenu(more.current);
            }}
          />
        </span>
      </div>
      {isOnMap && (
        <div className={styles['strength']}>
          <Slider
            label={t('row.strength')}
            value={strengthPct}
            min={0}
            max={100}
            valueText={t('row.percent', { percent: String(strengthPct) })}
            onChange={(percent) => {
              sheets.change(sheetId, { strengthPct: percent });
            }}
          />
        </div>
      )}
    </li>
  );
}

interface SheetsGroupProps {
  readonly sheets: MapSheets;
  readonly placing: Placing;
  readonly hasPack: boolean;
  readonly isFolded: boolean;
  readonly onToggle: () => void;
  readonly onAsk: (asked: Asked) => void;
  readonly onSavePoints: (sheet: MapSheet) => void;
}

/** The map sheets as a group of the panel Layers, the topmost first. */
export function SheetsGroup(props: SheetsGroupProps) {
  const { sheets, placing, hasPack, isFolded, onToggle, onAsk, onSavePoints } = props;
  const { t } = useTranslation('map-sheets');
  const { isShown, rows } = useSyncExternalStore(sheets.store.subscribe, sheets.store.getState);
  const list = useRef<HTMLUListElement>(null);
  const [drop, setDrop] = useState<{ readonly topPx: number } | null>(null);
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const on = isShown ? rows.filter(({ sheet, shown }) => sheet && shown.isShown).length : 0;
  const entries = (): readonly HTMLElement[] => [
    ...(list.current?.querySelectorAll<HTMLElement>('[data-entry]') ?? []),
  ];
  const placeAt = (yPx: number): number =>
    entries().filter((entry) => {
      const { top, height } = entry.getBoundingClientRect();
      return top + height / 2 < yPx;
    }).length;
  /** Where a line stands before the sheet at the place `to`, or after the last one. */
  const topOf = (to: number): number => {
    const all = entries();
    const last = all.at(-1);
    return all[to]?.offsetTop ?? (last === undefined ? 0 : last.offsetTop + last.offsetHeight);
  };
  const chosen = rows.find(({ shown }) => shown.sheetId === menu?.id);
  return (
    <FoldGroup
      label={t('title')}
      {...(rows.length === 0 ? {} : { detail: t('count', { on, all: rows.length }) })}
      isFolded={isFolded}
      onToggle={onToggle}
      actions={
        rows.length > 0 && (
          <Switch
            isLabelHidden
            label={t('showAll')}
            isSelected={isShown}
            onChange={sheets.showAll}
          />
        )
      }
    >
      {rows.length === 0 ? (
        <p className={styles['note']}>{t('empty')}</p>
      ) : (
        <ul ref={list} aria-label={t('title')} className={styles['list']}>
          {rows.map((row, at) => (
            <Row
              key={row.shown.sheetId}
              sheets={sheets}
              row={row}
              at={at}
              placeAt={placeAt}
              onDrop={(to) => {
                setDrop(to === null ? null : { topPx: topOf(to) });
              }}
              onMenu={(element) => {
                const { left, bottom } = element.getBoundingClientRect();
                setMenu({ id: row.shown.sheetId, x: left, y: bottom });
              }}
            />
          ))}
          {drop !== null && (
            <li role="presentation" className={styles['drop']} style={{ top: drop.topPx }} />
          )}
        </ul>
      )}
      <div className={styles['import']}>
        <Button isDisabled={!hasPack} onPress={placing.open}>
          {t('import')}
        </Button>
        {!hasPack && <p className={styles['hint']}>{t('noPack')}</p>}
      </div>
      {chosen !== undefined && (
        <SheetMenu
          sheets={sheets}
          placing={placing}
          onAsk={onAsk}
          onSavePoints={onSavePoints}
          row={chosen}
          at={menu}
          onClose={() => {
            setMenu(null);
          }}
        />
      )}
    </FoldGroup>
  );
}
