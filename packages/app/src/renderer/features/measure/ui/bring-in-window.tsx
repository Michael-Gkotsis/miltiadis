/**
 * The window that shows what a file of another map program holds, before any of it is on the map.
 *
 * @remarks
 * Owns: the list with a box for each thing, what is outside the map or left out and why, and the reason when
 * a file was refused.
 * Does not own: reading the file or putting drawings on the map (`../model/exchange.ts`).
 * Runs in: Electron renderer.
 */
import type { Geodetic } from '@miltiadis/domain';
import { useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { MapSettingsStore } from '@/shared/config/index.ts';
import { Button, Callout, Checkbox, Dialog } from '@/shared/ui/index.ts';
import { summaryOf } from '../lib/readout.ts';
import type {
  BroughtIn,
  DrawingExchange,
  ExchangeRefusal,
  ExchangeWindow,
} from '../model/exchange.ts';
import { hasFill, isWords } from '../model/kinds.ts';
import type { Measurement } from '../model/measurement.ts';
import styles from './bring-in-window.module.css';
import { FillPicture, LinePicture } from './look-picture.tsx';
import { MarkerPicture } from './marker-picture.tsx';
import { useWording } from './use-wording.ts';

/** More rows than this nobody reads one by one; the rest comes in with those that are listed. */
const MOST_LISTED = 300;

export interface BringInProps {
  readonly exchange: DrawingExchange;
  readonly settings: MapSettingsStore;
  /** Whether a place is on the open map pack. */
  readonly isOnMap: (at: Geodetic) => boolean;
}

function Picture({ drawing }: { readonly drawing: Measurement }) {
  const { kind, look, paint, marker } = drawing;
  if (marker !== null) return <MarkerPicture icon={marker.icon} paint={paint} />;
  if (kind === 'text' || kind === 'note') return null;
  if (hasFill(kind)) return <FillPicture fill={look.fill} paint={paint} />;
  return <LinePicture look={look} paint={paint} />;
}

function useReasons() {
  const { t } = useTranslation('exchange');
  const reasons: Readonly<Record<ExchangeRefusal, string>> = {
    'too-large': t('refused.tooLarge'),
    encoding: t('refused.encoding'),
    damaged: t('refused.damaged'),
    doctype: t('refused.doctype'),
    'not-this-format': t('refused.format'),
    'other-system': t('refused.system'),
    'no-kml': t('refused.noKml'),
    empty: t('refused.empty'),
    'not-read': t('refused.notRead'),
    'not-written': t('refused.notWritten'),
  };
  return reasons;
}

function LeftOut({ leftOut }: Pick<BroughtIn, 'leftOut'>) {
  const { t } = useTranslation('exchange');
  const why: Readonly<Record<BroughtIn['leftOut'][number]['why'], string>> = {
    picture: t('why.picture'),
    link: t('why.link'),
    model: t('why.model'),
    'no-place': t('why.noPlace'),
  };
  return leftOut.slice(0, MOST_LISTED).map((each, i) => (
    // Two may have the same name; the list never changes while it is shown.
    <li key={i} className={styles['row']}>
      <Checkbox
        label={each.name === '' ? t('noName') : each.name}
        description={why[each.why]}
        picture={null}
        isSelected={false}
        isDisabled
      />
      <span className={styles['chip']}>{t('leftOut')}</span>
    </li>
  ));
}

function Preview({ exchange, settings, isOnMap, found }: BringInProps & { found: BroughtIn }) {
  const { t } = useTranslation('exchange');
  const words = useWording(settings);
  const { file, drawings, leftOut, hasHoles } = found;
  const [chosen, setChosen] = useState<ReadonlySet<number>>(
    () => new Set(drawings.map(({ id }) => id)),
  );
  const detailOf = (drawing: Measurement): string => {
    const { kind, points } = drawing;
    if (isWords(kind)) return t('words');
    if (kind === 'marker') return t('point');
    const figures = summaryOf(words, drawing)?.main ?? '';
    return hasFill(kind) || kind === 'rings'
      ? t('area', { figures })
      : t('line', { figures, count: points.length });
  };
  const more = drawings.length - MOST_LISTED;
  const all = drawings.length + leftOut.length;
  return (
    <Dialog
      isOpen
      onOpenChange={exchange.close}
      size="wide"
      title={t('title')}
      headerNote={t('count', { file, found: drawings.length, all })}
      closeLabel={t('close')}
      footer={
        <>
          <Button onPress={exchange.close}>{t('cancel')}</Button>
          <Button
            variant="primary"
            isDisabled={chosen.size === 0}
            onPress={() => {
              void exchange.accept(chosen);
            }}
          >
            {t('accept', { count: chosen.size })}
          </Button>
        </>
      }
    >
      <ul className={styles['list']}>
        {drawings.slice(0, MOST_LISTED).map((drawing) => (
          <li key={drawing.id} className={styles['row']}>
            <Checkbox
              label={drawing.label === '' ? t('noName') : drawing.label}
              description={detailOf(drawing)}
              picture={<Picture drawing={drawing} />}
              isSelected={chosen.has(drawing.id)}
              onChange={(isSelected) => {
                const next = new Set(chosen);
                if (isSelected) next.add(drawing.id);
                else next.delete(drawing.id);
                setChosen(next);
              }}
            />
            {!drawing.points.some(isOnMap) && (
              <span className={styles['outside']}>{t('outside')}</span>
            )}
          </li>
        ))}
        <LeftOut leftOut={leftOut} />
      </ul>
      {more > 0 && <p className={styles['note']}>{t('more', { count: more })}</p>}
      {hasHoles && <p className={styles['note']}>{t('holes')}</p>}
      <p className={styles['note']}>{t('keeps')}</p>
    </Dialog>
  );
}

function Refused({
  exchange,
  file,
  why,
}: Pick<BringInProps, 'exchange'> & Omit<ExchangeWindow & { kind: 'refused' }, 'kind'>) {
  const { t } = useTranslation('exchange');
  const reasons = useReasons();
  const isOut = why === 'not-written';
  return (
    <Dialog
      isOpen
      onOpenChange={exchange.close}
      title={isOut ? t('refused.out') : t('title')}
      closeLabel={t('close')}
      footer={<Button onPress={exchange.close}>{t('close')}</Button>}
    >
      <Callout
        tone="danger"
        role="alert"
        {...(isOut || file === '' ? {} : { title: t('refused.in', { file }) })}
      >
        {reasons[why]}
      </Callout>
    </Dialog>
  );
}

/** The preview of a file, or why it was refused; nothing while neither is there. */
export function BringInWindow(props: BringInProps) {
  const { store } = props.exchange;
  const { window } = useSyncExternalStore(store.subscribe, store.getState);
  if (window === null) return null;
  if (window.kind === 'refused') {
    return <Refused exchange={props.exchange} file={window.file} why={window.why} />;
  }
  // Another file is another list to choose from.
  return <Preview key={window.found.file} {...props} found={window.found} />;
}
