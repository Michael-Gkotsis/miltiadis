import type { SheetGridId } from '@miltiadis/domain';
import { groundPixelM, LEAST_POINTS, modelOf } from '@miltiadis/domain/georef';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { PreparedSheet } from '@/shared/api/index.ts';
import { formatMeasure } from '@/shared/lib/index.ts';
import {
  Button,
  Callout,
  Checkbox,
  CLOSE_GLYPH,
  IconButton,
  Select,
  TextField,
} from '@/shared/ui/index.ts';
import {
  firstMargin,
  gridOf,
  textOf,
  valueOf,
  type GridChoice,
  type Paper,
  type SheetPoint,
  datumOf,
} from '../lib/sheet-points.ts';
import { readPointsFile } from '../lib/points-file.ts';
import type { Placing, PlacingState } from '../model/placing.ts';
import styles from './map-sheets.module.css';

const MOST_ZONES = 60;
/** UNITS: bytes. A file of points is small. */
const MOST_FILE_BYTES = 1_000_000;

interface PartProps {
  readonly placing: Placing;
  readonly state: PlacingState;
}

/** A grid with its zone as the value of a list. */
const keyOf = ({ id, utmZone }: GridChoice): string => `${id}:${String(utmZone ?? '')}`;

/** Which grid the sheet bears: the zones round that of the pack, and the grids without zones. */
function GridField({ placing, state, packZone }: PartProps & { readonly packZone: number }) {
  const { t } = useTranslation('map-sheets');
  const { grid } = state;
  const near = [packZone, packZone - 1, packZone + 1].map(
    (zone) => ((zone + MOST_ZONES - 1) % MOST_ZONES) + 1,
  );
  const zones =
    grid.utmZone === null || near.includes(grid.utmZone) ? near : [...near, grid.utmZone];
  const inZones = (id: SheetGridId, label: (zone: string) => string) =>
    zones.map((zone) => ({ choice: { id, utmZone: zone }, label: label(String(zone)) }));
  const all: readonly { readonly choice: GridChoice; readonly label: string }[] = [
    ...inZones('wgs84-utm', (zone) => t('place.utm', { zone })),
    ...inZones('ed50-utm', (zone) => t('place.ed50', { zone })),
    { choice: { id: 'ggrs87-tm87', utmZone: null }, label: t('place.greek') },
    { choice: { id: 'wgs84-geo', utmZone: null }, label: t('place.degrees') },
    { choice: { id: 'pack-frame', utmZone: packZone }, label: t('place.unknown') },
  ];
  return (
    <div className={styles['field']}>
      <Select
        label={t('place.grid')}
        value={keyOf(grid)}
        options={all.map(({ choice, label }) => ({ value: keyOf(choice), label }))}
        onChange={(key) => {
          const chosen = all.find(({ choice }) => keyOf(choice) === key);
          if (chosen !== undefined) placing.setGrid(chosen.choice);
        }}
      />
      <p className={styles['hint']}>
        {grid.id === 'pack-frame' ? t('place.unknownHow') : t('place.gridAlso')}
      </p>
    </div>
  );
}

function PointRow({ placing, state, point }: PartProps & { readonly point: SheetPoint }) {
  const { t, i18n } = useTranslation('map-sheets');
  const { id, said, isUsed } = point;
  const grid = gridOf(state.grid);
  const value = valueOf(point, grid);
  const off = isUsed && state.judged.isTested ? state.judged.offM.get(id) : undefined;
  const isEmpty = said.by === 'text' && said.text.trim() === '';
  const how =
    said.by === 'map'
      ? t('place.pressed')
      : isEmpty
        ? t('place.asking')
        : said.isSuggested
          ? t('place.suggested')
          : t('place.typed');
  const text = said.by === 'text' ? said.text : value === null ? '' : textOf(value, grid);
  return (
    <li
      className={styles['pointRow']}
      data-odd={state.judged.odd?.id === id || undefined}
      data-active={state.active === id || undefined}
      onFocus={() => {
        if (state.active !== id) placing.activate(id);
      }}
    >
      <Checkbox
        label={String(id)}
        isSelected={isUsed}
        onChange={(next) => {
          placing.usePoint(id, next);
        }}
      />
      <TextField
        isLabelHidden
        isMono
        label={t('place.valueOf', { id })}
        value={text}
        placeholder={t(grid.id === 'wgs84-geo' ? 'place.exampleDegrees' : 'place.example')}
        {...(!isEmpty && value === null ? { error: t('place.unread') } : { description: how })}
        // A new point is typed at once.
        autoFocus={isEmpty && state.active === id}
        onChange={(next) => {
          placing.say(id, next);
        }}
      />
      <strong className={styles['off']}>
        {off === undefined
          ? ''
          : t('place.metres', { metres: formatMeasure(i18n.language, Math.ceil(off)) })}
      </strong>
      <IconButton
        label={t('place.removePoint', { id })}
        words=""
        icon={CLOSE_GLYPH}
        onPress={() => {
          placing.removePoint(id);
        }}
      />
    </li>
  );
}

/** How many more points it takes until they can speak against each other: a third one changes the model. */
function untilTested({ points, grid, paper }: PlacingState): number {
  const on = gridOf(grid);
  const known = points.filter((point) => point.isUsed && valueOf(point, on) !== null).length;
  let count = known + 1;
  while (count <= LEAST_POINTS[modelOf(paper, count)]) count += 1;
  return count - known;
}

/** What the points say of the place: what is missing, what does not fit, or how well they fit. */
function Verdict({ placing, state, sheet }: PartProps & { readonly sheet: PreparedSheet }) {
  const { t, i18n } = useTranslation('map-sheets');
  const { judged, paper, points } = state;
  const { placement, odd, isTested, fitsM } = judged;
  const metres = (value: number): string =>
    formatMeasure(i18n.language, Math.max(1, Math.ceil(value)));
  if (placement === null) {
    if (points.length === 0) return <p className={styles['hint']}>{t('place.first')}</p>;
    if (judged.error === 'mirrored') return <Callout tone="warning">{t('place.mirrored')}</Callout>;
    if (judged.error === 'points-in-line')
      return <Callout tone="warning">{t('place.inLine')}</Callout>;
    if (judged.error === 'outside-grid')
      return <Callout tone="warning">{t('place.outside')}</Callout>;
    const grid = gridOf(state.grid);
    const known = points.filter((point) => point.isUsed && valueOf(point, grid) !== null).length;
    const count = LEAST_POINTS[modelOf(paper, known)] - known;
    return <p className={styles['hint']}>{t('place.needsMore', { count })}</p>;
  }
  const pixelM = groundPixelM(placement.fit, [sheet.widthPx / 2, sheet.heightPx / 2]);
  const datum = datumOf(state.grid.id);
  const pixels = Math.max(1, Math.round(fitsM / pixelM));
  return (
    <>
      {odd !== null && (
        <Callout
          tone="warning"
          role="status"
          title={t('place.oddTitle', { id: odd.id })}
          actions={[
            {
              label: t('place.oddUse'),
              onPress() {
                placing.say(odd.id, odd.text);
              },
            },
            {
              label: t('place.oddLeave', { id: odd.id }),
              onPress() {
                placing.usePoint(odd.id, false);
              },
            },
          ]}
        >
          {t('place.oddText', { others: odd.others, text: odd.text })}
        </Callout>
      )}
      <div className={styles['box']} role="status">
        {isTested ? (
          <>
            <strong>
              {odd === null
                ? t('place.fits', { metres: metres(fitsM) })
                : t('place.fitsWithout', { id: odd.id, metres: metres(fitsM) })}
            </strong>
            <p className={styles['hint']}>{t('place.pixels', { pixels })}</p>
          </>
        ) : (
          <>
            <strong>{t('place.untested')}</strong>
            <p className={styles['hint']}>
              {t('place.untestedText', { count: untilTested(state) })}
            </p>
          </>
        )}
        {datum !== null && (
          <p className={styles['hint']}>
            {t('place.datum', {
              system: datum.name === 'ed50' ? t('system.ed50') : t('system.greek'),
              metres: metres(datum.accuracyM),
            })}
          </p>
        )}
      </div>
    </>
  );
}

interface OpenPointsProps {
  readonly placing: Placing;
  readonly sheet: PreparedSheet;
}

/** Takes the points of a file of QGIS in the place of those that are there. */
function OpenPoints({ placing, sheet }: OpenPointsProps) {
  const { t } = useTranslation('map-sheets');
  const [fault, setFault] = useState<string | null>(null);
  const [toCheck, setToCheck] = useState<readonly string[]>([]);
  const read = async (file: File | undefined): Promise<void> => {
    if (file === undefined) return;
    const isTooLarge = file.size > MOST_FILE_BYTES;
    const found = isTooLarge ? 'no-points' : readPointsFile(await file.text(), sheet);
    setToCheck([]);
    if (typeof found === 'string') {
      setFault(found === 'no-points' ? t('place.openFailed') : t('place.openOther'));
      return;
    }
    setFault(null);
    const { points, grid, isSizeKnown } = found;
    setToCheck([
      ...(grid === null ? [t('place.openGrid')] : []),
      ...(!isSizeKnown ? [t('place.openSize')] : []),
    ]);
    placing.takePoints(points, grid);
  };
  const choose = (): void => {
    // Not part of the page: nothing of it is to be seen or reached there.
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.points';
    input.addEventListener('change', () => void read(input.files?.[0]));
    input.click();
  };
  return (
    <>
      <Button variant="ghost" onPress={choose}>
        {t('place.open')}
      </Button>
      {fault !== null && (
        <Callout tone="danger" role="alert">
          {fault}
        </Callout>
      )}
      {toCheck.length > 0 && (
        <Callout tone="warning" role="status" title={t('place.openUnchecked')}>
          {toCheck.join(' ')}
        </Callout>
      )}
    </>
  );
}

function PaperAndMargin({ placing, state, sheet }: PartProps & { readonly sheet: PreparedSheet }) {
  const { t } = useTranslation('map-sheets');
  const { paper, margin, isCutting, isByFile } = state;
  const papers: readonly { readonly value: Paper; readonly label: string }[] = [
    { value: 'flat', label: t('place.flat') },
    { value: 'angled', label: t('place.angled') },
    { value: 'bent', label: t('place.bent') },
  ];
  return (
    <div className={styles['pair']}>
      {!isByFile && (
        <Select
          label={t('place.paper')}
          value={paper}
          options={papers}
          onChange={placing.setPaper}
        />
      )}
      <div className={styles['labelled']}>
        <span>{t('place.margin')}</span>
        <Button
          isPressed={isCutting}
          onPress={() => {
            if (!isCutting && margin === null) placing.setMargin(firstMargin(sheet));
            placing.set({ isCutting: !isCutting });
          }}
        >
          {isCutting ? t('place.cutDone') : t('place.cut')}
        </Button>
        {margin !== null && (
          <Button
            variant="ghost"
            onPress={() => {
              placing.setMargin(null);
              placing.set({ isCutting: false });
            }}
          >
            {t('place.keepAll')}
          </Button>
        )}
      </div>
    </div>
  );
}

interface PointsPanelProps extends PartProps {
  readonly sheet: PreparedSheet;
  readonly packZone: number;
}

/** Everything that is said of the place of the sheet. */
export function PointsPanel({ placing, state, sheet, packZone }: PointsPanelProps) {
  const { t } = useTranslation('map-sheets');
  const { points, isByFile, canUndo, grid } = state;
  const { own } = sheet;
  const undo = (
    <Button isDisabled={!canUndo} onPress={placing.undo}>
      {t('place.undo')}
    </Button>
  );
  return (
    <div className={styles['side']}>
      {sheet.isReduced && <Callout tone="info">{t('place.reduced')}</Callout>}
      {own?.by === 'file' && isByFile ? (
        <>
          <Callout
            tone="info"
            title={t('place.stated')}
            actions={[
              {
                label: t('place.ownPoints'),
                onPress() {
                  placing.set({ isByFile: false });
                },
              },
            ]}
          >
            {t('place.statedText', { crs: own.crs })}
          </Callout>
          {canUndo && <div>{undo}</div>}
        </>
      ) : (
        <>
          {own?.by === 'file' && (
            <Button
              onPress={() => {
                placing.set({ isByFile: true });
              }}
            >
              {t('place.statedAgain')}
            </Button>
          )}
          <GridField placing={placing} state={state} packZone={packZone} />
          {points.length > 0 && (
            <div>
              <p className={styles['heads']} aria-hidden="true">
                <span>
                  {grid.id === 'wgs84-geo' ? t('place.valuesDegrees') : t('place.values')}
                </span>
                <span>{t('place.off')}</span>
              </p>
              <ul className={styles['points']} aria-label={t('place.points')}>
                {points.map((point) => (
                  <PointRow key={point.id} placing={placing} state={state} point={point} />
                ))}
              </ul>
            </div>
          )}
          <div className={styles['buttons']}>
            {undo}
            <OpenPoints placing={placing} sheet={sheet} />
          </div>
          <Verdict placing={placing} state={state} sheet={sheet} />
        </>
      )}
      <PaperAndMargin placing={placing} state={state} sheet={sheet} />
    </div>
  );
}
