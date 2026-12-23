/**
 * Style fragments of the names on the map: places, summits and roads, from the `basemap` archive
 * (M1 plan 3.4, 8).
 *
 * @remarks
 * Owns: the layers of the group `labels` and which name of a place each language shows.
 * Does not own: the glyphs: MapLibre draws them on this computer from the bundled font, since the
 * style names no glyph URL.
 * Runs in: Electron renderer.
 *
 * A place in Greek shows `name_el`, else `name`, else `name_en`; in English `name_en`, else `name`.
 */
import type { ExpressionSpecification, LayerSpecification } from 'maplibre-gl';
import { inGroup } from '../group.ts';
import type { MapLook } from '../look.ts';

export type LabelLocale = 'en' | 'el';

const NAME: Record<LabelLocale, ExpressionSpecification> = {
  el: ['coalesce', ['get', 'name_el'], ['get', 'name'], ['get', 'name_en']],
  en: ['coalesce', ['get', 'name_en'], ['get', 'name']],
};

export function labelLayers(
  { palette, textPx }: MapLook,
  font: string[],
  locale: LabelLocale,
): LayerSpecification[] {
  const halo = { 'text-halo-color': palette['map-halo'], 'text-halo-width': 1.5 };
  const name = NAME[locale];
  return inGroup('labels', [
    {
      id: 'road-name',
      type: 'symbol',
      source: 'basemap',
      'source-layer': 'road',
      minzoom: 13,
      layout: {
        'symbol-placement': 'line',
        'symbol-spacing': 400,
        'text-field': ['coalesce', ['get', 'name'], ['get', 'ref'], ''],
        'text-font': font,
        'text-size': textPx.small,
      },
      paint: { 'text-color': palette['map-label'], ...halo },
    },
    {
      id: 'place-name',
      type: 'symbol',
      source: 'basemap',
      'source-layer': 'place',
      layout: {
        // A summit has its height beside its name.
        'text-field': [
          'case',
          ['has', 'ele_m'],
          ['concat', name, ' ', ['to-string', ['get', 'ele_m']]],
          name,
        ],
        'text-font': font,
        'text-size': [
          'match',
          ['get', 'class'],
          ['city', 'town', 'village'],
          textPx.large,
          'hamlet',
          textPx.medium,
          textPx.small,
        ],
        // The larger place keeps its name where two names meet.
        'symbol-sort-key': [
          'match',
          ['get', 'class'],
          'city',
          0,
          'town',
          1,
          'village',
          2,
          'hamlet',
          3,
          'peak',
          4,
          5,
        ],
        'text-max-width': 12,
      },
      paint: {
        'text-color': [
          'match',
          ['get', 'class'],
          'peak',
          palette['map-label-relief'],
          palette['map-label'],
        ],
        ...halo,
      },
    },
  ]);
}
