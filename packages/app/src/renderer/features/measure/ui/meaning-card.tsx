/**
 * The card "What it means": of the chosen drawing, or of the signs of the map (ADR-0074).
 *
 * @remarks
 * Owns: what is said of each part of a drawing, and that what a planner wrote is never shown as official.
 * Does not own: the official meanings (`../config/official-meanings.json`) or the planner's own types
 * (`../model/own-types.ts`).
 * Runs in: Electron renderer.
 */
import { useId, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { Api } from '@/shared/api/index.ts';
import { mapSettingsOf } from '@/shared/config/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { Button } from '@/shared/ui/index.ts';
import { officialMeaningOf, signsOf, type Sign } from '../config/official-meanings.ts';
import { nameOf } from '../lib/readout.ts';
import { hasFill, isStroke, isWords } from '../model/kinds.ts';
import type { Measurement } from '../model/measurement.ts';
import { measureSessionOf } from '../model/measure-session.ts';
import { FillPicture, LinePicture } from './look-picture.tsx';
import { MarkerPicture } from './marker-picture.tsx';
import styles from './meaning-card.module.css';
import { SignPicture } from './sign-picture.tsx';
import { useLookNames } from './use-look-names.ts';
import { useWording } from './use-wording.ts';

interface RowProps {
  readonly picture: ReactNode;
  readonly name: string;
  readonly children?: ReactNode;
}

function Row({ picture, name, children }: RowProps) {
  return (
    <li className={styles['row']}>
      <span aria-hidden="true">{picture}</span>
      <span>
        <span className={styles['name']}>{name}</span>
        {children}
      </span>
    </li>
  );
}

function Official({ sign }: { readonly sign: Sign | null }) {
  const { t } = useTranslation('drawing');
  const official = sign === null ? null : officialMeaningOf(sign);
  if (official === null) return <span className={styles['help']}>{t('meaning.notGiven')}</span>;
  const { meaning, source, edition } = official;
  return (
    <>
      <span className={styles['official']}>{meaning}</span>
      <span className={styles['help']}>{t('meaning.source', { source, edition })}</span>
    </>
  );
}

const PLAIN = { line: 'solid', start: 'none', end: 'none', widthPx: 3 } as const;

/** What each part of the look of a drawing means on official overlays. */
function Parts({ measurement }: { readonly measurement: Measurement }) {
  const { t } = useTranslation('drawing');
  const { lines, fills, markers, paints } = useLookNames();
  const { kind, look, paint, marker } = measurement;
  const signs = signsOf(measurement);
  const hasLine = marker === null && !isWords(kind) && kind !== 'rings';
  return (
    <ul className={styles['rows']}>
      {hasLine && (
        <Row
          picture={<LinePicture look={{ ...PLAIN, line: look.line }} paint={paint} />}
          name={t('meaning.part', { part: t('look.line'), name: lines[look.line] })}
        >
          <Official sign={signs.line} />
        </Row>
      )}
      {hasFill(kind) && look.fill !== 'none' && (
        <Row
          picture={<FillPicture fill={look.fill} paint={paint} />}
          name={t('meaning.part', { part: t('look.fill'), name: fills[look.fill] })}
        >
          <Official sign={signs.fill} />
        </Row>
      )}
      {marker !== null && (
        <Row
          picture={<MarkerPicture icon={marker.icon} paint={paint} />}
          name={t('meaning.part', { part: t('meaning.marker'), name: markers[marker.icon] })}
        >
          <Official sign={signs.marker} />
        </Row>
      )}
      {paint !== null && !isWords(kind) && (
        <Row
          picture={<LinePicture look={{ ...PLAIN, widthPx: 4 }} paint={paint} />}
          name={t('meaning.part', { part: t('meaning.colour'), name: paints[paint] })}
        >
          <Official sign={signs.paint} />
        </Row>
      )}
    </ul>
  );
}

/** The signs that the map itself is drawn with (`shared/map-adapter/style/fragments`). */
function MapSigns() {
  const { t } = useTranslation('drawing');
  const water = 'map-water';
  const grounds = [
    ['map-wood', t('signs.wood')],
    ['map-scrub', t('signs.scrub')],
    ['map-field', t('signs.field')],
    ['map-built', t('signs.built')],
    ['map-rock', t('signs.rock')],
    ['map-sand', t('signs.sand')],
    ['map-wetland', t('signs.wetland')],
    [water, t('signs.water')],
    ['map-building', t('signs.building')],
  ] as const;
  const road = [
    { color: 'map-road-casing', px: 9 },
    { color: 'map-road', px: 6 },
  ] as const;
  const lines = [
    { name: t('signs.road'), help: t('signs.roadHelp'), strokes: road },
    {
      ...{ name: t('signs.bridge'), help: t('signs.bridgeHelp') },
      strokes: [{ color: 'paper-ink', px: 11 }, ...road],
    },
    {
      ...{ name: t('signs.track'), help: t('signs.trackHelp') },
      strokes: [{ color: 'map-track', px: 2.4, dash: '9.6 4.8' }],
    },
    {
      ...{ name: t('signs.stream'), help: t('signs.streamHelp') },
      strokes: [{ color: water, px: 3.5 }],
    },
    {
      ...{ name: t('signs.dry'), help: t('signs.dryHelp') },
      strokes: [{ color: water, px: 3.5, dash: '10.5 7' }],
    },
    {
      ...{ name: t('signs.contour'), help: t('signs.contourHelp') },
      strokes: [{ color: 'map-contour', px: 0.8 }],
    },
    {
      ...{ name: t('signs.index'), help: t('signs.indexHelp') },
      strokes: [{ color: 'map-contour-index', px: 1.8 }],
    },
    {
      ...{ name: t('signs.grid'), help: t('signs.gridHelp') },
      strokes: [{ color: 'map-grid', px: 1 }],
    },
  ] as const;
  return (
    <>
      <ul className={styles['rows']}>
        {lines.map(({ name, help, strokes }) => (
          <Row key={name} picture={<SignPicture strokes={strokes} />} name={name}>
            <span className={styles['help']}>{help}</span>
          </Row>
        ))}
        {grounds.map(([ground, name]) => (
          <Row key={name} picture={<SignPicture ground={ground} />} name={name} />
        ))}
        <Row picture={<SignPicture ground="map-viewshed" />} name={t('signs.seen')}>
          <span className={styles['help']}>{t('signs.seenHelp')}</span>
        </Row>
      </ul>
      <p className={styles['help']}>{t('signs.slopes')}</p>
    </>
  );
}

export interface MeaningCardProps {
  readonly map: MapAdapter;
  readonly api: Pick<Api, 'settings'>;
}

/** Nothing until it is asked for, in the editor of a drawing or in the menu of the map. */
export function MeaningCard({ map, api }: MeaningCardProps) {
  const { t } = useTranslation('drawing');
  const [session] = useState(() => measureSessionOf(map, api.settings));
  const words = useWording(mapSettingsOf(api.settings));
  const titleId = useId();
  const { subscribe, getState, setState } = session.store;
  const meaningOf = useSyncExternalStore(subscribe, () => getState().meaningOf);
  const picked = useSyncExternalStore(subscribe, () => {
    const { committed, shownId } = getState();
    return committed.find(({ id }) => id === shownId);
  });
  const ownTypes = useSyncExternalStore(subscribe, () => getState().ownTypes);
  if (meaningOf === null) return null;
  const isOfMap = meaningOf === 'map';
  const type = ownTypes.find(({ id }) => id === picked?.typeId);
  const byHand = picked !== undefined && isStroke(picked.kind) && type === undefined;
  return (
    <section className={styles['card']} aria-labelledby={titleId}>
      <h2 id={titleId} className={styles['title']}>
        {t('meaning.title')}
      </h2>
      {isOfMap ? (
        <MapSigns />
      ) : picked === undefined ? (
        <p className={styles['help']}>{t('meaning.chosen')}</p>
      ) : (
        <>
          <p className={styles['name']}>{type?.name ?? nameOf(words, picked)}</p>
          <p className={styles['own']}>
            {type === undefined && (byHand ? t('meaning.hand') : t('meaning.noType'))}
            {type !== undefined &&
              (type.meaning === '' ? t('meaning.noMeaning') : type.meaning)}{' '}
            {type !== undefined && <span className={styles['help']}>{t('meaning.yours')}</span>}
          </p>
          {!byHand && <Parts measurement={picked} />}
        </>
      )}
      <span className={styles['buttons']}>
        <Button
          variant="ghost"
          onPress={() => {
            setState({ meaningOf: isOfMap ? 'chosen' : 'map' });
          }}
        >
          {isOfMap ? t('look.label') : t('meaning.signs')}
        </Button>
        <Button
          onPress={() => {
            setState({ meaningOf: null });
          }}
        >
          {t('meaning.close')}
        </Button>
      </span>
    </section>
  );
}
