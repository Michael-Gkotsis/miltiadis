/**
 * Finding a named place by what was typed (M2 plan, T61).
 *
 * @remarks
 * Owns: which places match and in what order.
 * Does not own: reading the places (`../model/place-names.ts`) or words (`../ui/found-places.tsx`).
 * Runs in: Electron renderer.
 */
import { geodesicInverse, type Geodetic } from '@miltiadis/domain';
import { foldText, textFit } from '@/shared/lib/index.ts';
import { PLACE_KINDS, type NamedPlace } from './ground-kinds.ts';

const NAME_KEYS = ['name', 'name_el', 'name_en'] as const;

export interface SearchedPlace {
  readonly place: NamedPlace;
  /** Its names in every language, folded. */
  readonly folded: readonly string[];
}

/** Folded once for every search. A place on the edge of two tiles stands in both and is taken once. */
export function searchedOf(places: readonly NamedPlace[]): readonly SearchedPlace[] {
  const known = new Map<string, SearchedPlace>();
  for (const place of places) {
    const folded = NAME_KEYS.flatMap((key) => {
      const name = place.names.get(key);
      return name === undefined ? [] : [foldText(String(name))];
    });
    const { latDeg, lonDeg } = place.at;
    known.set([place.kind, ...folded, latDeg.toFixed(3), lonDeg.toFixed(3)].join('|'), {
      place,
      folded,
    });
  }
  return [...known.values()];
}

/** UNITS: zoom. About 1:35,000: a town fills the view, a village stands with the ground round it. */
export const PLACE_ZOOM = 12.5;

/** The best `most` places for `text`: by how well the name fits, then the larger, then the nearer to `from`. */
export function foundPlaces(
  places: readonly SearchedPlace[],
  text: string,
  from: Geodetic,
  most: number,
): readonly NamedPlace[] {
  const wanted = foldText(text).trim();
  if (wanted === '') return [];
  const found = places.flatMap(({ place, folded }) => {
    const fits = folded.map((name) => textFit(name, wanted)).filter((fit) => fit !== null);
    if (fits.length === 0) return [];
    const line = geodesicInverse(from, place.at);
    return [
      {
        place,
        fit: Math.min(...fits),
        size: PLACE_KINDS.indexOf(place.kind),
        distanceM: line.ok ? line.value.distanceM : Infinity,
      },
    ];
  });
  return found
    .sort((a, b) => a.fit - b.fit || a.size - b.size || a.distanceM - b.distanceM)
    .slice(0, most)
    .map(({ place }) => place);
}
