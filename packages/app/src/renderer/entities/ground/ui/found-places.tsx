/**
 * The places whose name fits what was typed, as a list to choose from (M2 plan, T61).
 *
 * @remarks
 * Owns: the search as the text changes, and the rows with what each place is and where it lies.
 * Does not own: which places fit (`../lib/place-search.ts`) or the field (`widgets/status-bar`).
 * Runs in: Electron renderer.
 */
import type { Geodetic, PackManifest } from '@miltiadis/domain';
import type { TFunction } from 'i18next';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatMeasure } from '@/shared/lib/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { nameOf, nearestOf, type NamedPlace, type PlaceKind } from '../lib/ground-kinds.ts';
import { windWord } from '../lib/ground-words.ts';
import { foundPlaces, type SearchedPlace } from '../lib/place-search.ts';
import { placesOfPack } from '../model/pack-places.ts';
import styles from './found-places.module.css';

/** As many rows as stand over the field without scrolling on a small screen. */
const MOST = 5;

const centreOf = (map: MapAdapter): Geodetic => {
  const { west, south, east, north } = map.camera.view();
  return { latDeg: (south + north) / 2, lonDeg: (west + east) / 2 };
};

export interface PlaceSearch {
  readonly found: readonly NamedPlace[];
  readonly isReading: boolean;
}

/** The places of `pack` for `text`, the best first; empty while the names are being read. */
export function usePlaceSearch(
  map: MapAdapter | null,
  pack: PackManifest | null,
  text: string,
): PlaceSearch {
  const [places, setPlaces] = useState<readonly SearchedPlace[] | null>(null);
  useEffect(() => {
    if (map === null || pack === null) return undefined;
    let isGone = false;
    void placesOfPack(map, pack).then((read) => {
      if (!isGone) setPlaces(read);
    });
    return () => {
      isGone = true;
    };
  }, [map, pack]);
  return useMemo(() => {
    if (map === null || pack === null) return { found: [], isReading: false };
    return {
      found: foundPlaces(places ?? [], text, centreOf(map), MOST),
      isReading: places === null,
    };
  }, [map, pack, places, text]);
}

function kindOf(t: TFunction<'ground'>, kind: PlaceKind): string {
  switch (kind) {
    case 'city':
      return t('places.city');
    case 'town':
      return t('places.town');
    case 'village':
      return t('places.village');
    case 'hamlet':
      return t('places.hamlet');
    case 'peak':
      return t('places.peak');
  }
}

interface FoundPlacesProps {
  readonly map: MapAdapter;
  readonly found: readonly NamedPlace[];
  readonly onChoose: (place: NamedPlace) => void;
  /** False where something else stands first in the list, which `Enter` takes. */
  readonly isFirst?: boolean;
}

/** The arrow keys move between the rows and the field above them; `Enter` in the field takes the first. */
export function FoundPlaces({ map, found, onChoose, isFirst = true }: FoundPlacesProps) {
  const { t, i18n } = useTranslation('ground');
  const locale = i18n.language;
  const from = centreOf(map);
  const whereOf = (place: NamedPlace): string => {
    // Seen from the middle of the view.
    const line = nearestOf([{ ...place, at: from }], place.at);
    if (line === null) return kindOf(t, place.kind);
    const km = line.distanceM / 1000;
    return t('places.where', {
      kind: kindOf(t, place.kind),
      km: formatMeasure(locale, km, km < 10 ? 1 : 0),
      wind: windWord(t, line.eighth),
    });
  };
  return (
    <ul className={styles['places']} aria-label={t('places.found')}>
      {found.map((place, i) => (
        <li key={i}>
          <button
            type="button"
            className={styles['place']}
            data-first={(isFirst && i === 0) || undefined}
            onClick={() => {
              onChoose(place);
            }}
          >
            <span>{nameOf(place, locale)}</span>{' '}
            <span className={styles['where']}>{whereOf(place)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
