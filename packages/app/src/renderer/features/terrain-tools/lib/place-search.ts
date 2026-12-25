/**
 * Finding a named place by what was typed (M2 plan, T61).
 *
 * @remarks
 * Owns: which places match and in what order.
 * Does not own: reading the places (`../model/place-names.ts`) or words (`../ui/found-places.tsx`).
 * Runs in: Electron renderer.
 */
import { geodesicInverse, type Geodetic } from '@miltiadis/domain';
import { foldText } from '@/shared/lib/index.ts';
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

/** 0 for the whole name, 1 for its start, 2 for the start of a word in it, 3 for a part of one. */
function fitOf(name: string, wanted: string): number | null {
  if (name === wanted) return 0;
  const at = name.indexOf(wanted);
  if (at < 0) return null;
  if (at === 0) return 1;
  return name.split(/[^\p{L}\p{N}]+/u).some((word) => word.startsWith(wanted)) ? 2 : 3;
}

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
    const fits = folded.map((name) => fitOf(name, wanted)).filter((fit) => fit !== null);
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
