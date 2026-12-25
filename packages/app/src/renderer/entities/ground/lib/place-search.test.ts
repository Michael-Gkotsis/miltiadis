import { expect, test } from 'vitest';
import type { NamedPlace, PlaceKind } from './ground-kinds.ts';
import { foundPlaces, searchedOf } from './place-search.ts';

const place = (kind: PlaceKind, lonDeg: number, el: string, en: string): NamedPlace => ({
  kind,
  names: new Map([
    ['name_el', el],
    ['name_en', en],
  ]),
  at: { latDeg: 38, lonDeg },
  reachM: 0,
});

test(
  'a place is found without its accents and in either language; the whole name comes first, then the ' +
    'larger place, then the nearer one, and a place out of two tiles once',
  { tags: ['hot:geo'] },
  () => {
    const far = place('village', 24, 'Άνω Λίμνη', 'Ano Limni');
    const near = place('village', 23.1, 'Κάτω Λίμνη', 'Kato Limni');
    const town = place('town', 24, 'Λιμνούλα', 'Limnoula');
    const lake = place('hamlet', 24, 'Λίμνη', 'Limni');
    const peak = place('peak', 23, 'Προφήτης Ηλίας', 'Profitis Ilias');
    const all = searchedOf([far, near, town, lake, lake, peak]);
    const find = (text: string, most = 9): string[] =>
      foundPlaces(all, text, { latDeg: 38, lonDeg: 23 }, most).map(({ names }) =>
        String(names.get('name_en')),
      );
    expect.soft(find('ΛΙΜΝΗ')).toEqual(['Limni', 'Kato Limni', 'Ano Limni']);
    expect.soft(find('limn')).toEqual(['Limnoula', 'Limni', 'Kato Limni', 'Ano Limni']);
    expect.soft(find('limn', 2)).toHaveLength(2);
    expect.soft(find('προφητης η')).toEqual(['Profitis Ilias']);
    expect.soft(find('  ')).toEqual([]);
    expect.soft(find('34S GH 12345')).toEqual([]);
  },
);
