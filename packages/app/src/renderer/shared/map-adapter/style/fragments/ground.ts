/**
 * Style fragments of the ground: imagery, land cover and water, from the `basemap` and `imagery`
 * archives (M1 plan 3.4; PERF-FLY-06).
 *
 * @remarks
 * Owns: the layers of the groups `imagery`, `landcover` and `water`.
 * Does not own: the classes in the tiles (the pack builder) or the sources (`../build-style.ts`).
 * Runs in: Electron renderer.
 *
 * One layer for each kind of feature, which reads `class` through an expression: fewer layers cost
 * less to draw.
 */
import type { ExpressionSpecification, LayerSpecification } from 'maplibre-gl';
import { inGroup } from '../group.ts';
import type { MapPalette } from '../look.ts';

export const IMAGERY_LAYER = 'imagery';

/** `opacity` and `light` from 0 to 1: how little the ground below shows through, and how bright white is. */
export const imageryLayers = (opacity: number, light = 1): LayerSpecification[] =>
  inGroup('imagery', [
    {
      id: IMAGERY_LAYER,
      type: 'raster',
      source: 'imagery',
      paint: { 'raster-opacity': opacity, 'raster-brightness-max': light },
    },
  ]);

export function landcoverLayers(palette: MapPalette): LayerSpecification[] {
  return inGroup('landcover', [
    {
      id: 'landcover',
      type: 'fill',
      source: 'basemap',
      'source-layer': 'landcover',
      paint: {
        'fill-color': [
          'match',
          ['get', 'class'],
          'wood',
          palette['map-wood'],
          'scrub',
          palette['map-scrub'],
          'field',
          palette['map-field'],
          'built',
          palette['map-built'],
          'rock',
          palette['map-rock'],
          'sand',
          palette['map-sand'],
          'wetland',
          palette['map-wetland'],
          // `open`, and a class that a later builder adds, show the ground.
          palette['map-ground'],
        ],
      },
    },
  ]);
}

const STREAM_WIDTH: ExpressionSpecification = [
  'interpolate',
  ['exponential', 1.5],
  ['zoom'],
  11,
  ['match', ['get', 'class'], 'river', 2, 1],
  16,
  ['match', ['get', 'class'], 'river', 8, 3.5],
];

export function waterLayers(palette: MapPalette): LayerSpecification[] {
  const stream = (id: string, isIntermittent: boolean): LayerSpecification => ({
    id,
    type: 'line',
    source: 'basemap',
    'source-layer': 'waterway',
    filter: ['==', ['to-boolean', ['get', 'intermittent']], isIntermittent],
    layout: { 'line-join': 'round', ...(isIntermittent ? {} : { 'line-cap': 'round' }) },
    paint: {
      'line-color': palette['map-water'],
      'line-width': STREAM_WIDTH,
      ...(isIntermittent ? { 'line-dasharray': [3, 2] } : {}),
    },
  });
  return inGroup('water', [
    {
      id: 'water',
      type: 'fill',
      source: 'basemap',
      'source-layer': 'water',
      paint: { 'fill-color': palette['map-water'] },
    },
    stream('waterway', false),
    stream('waterway-intermittent', true),
  ]);
}
