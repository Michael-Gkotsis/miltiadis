/**
 * Style fragments of what people built: roads, tracks, paths and buildings, from the `basemap`
 * archive (M1 plan 3.4; PERF-FLY-06).
 *
 * @remarks
 * Owns: the layers of the groups `roads` and `buildings`.
 * Does not own: the classes in the tiles (the pack builder) or the sources (`../build-style.ts`).
 * Runs in: Electron renderer.
 *
 * One layer for each kind of line, not one for each road class: fewer layers cost less to draw.
 */
import type { ExpressionSpecification, LayerSpecification } from 'maplibre-gl';
import { inGroup } from '../group.ts';
import type { MapPalette } from '../look.ts';

const CARRIAGEWAY: ExpressionSpecification = [
  'match',
  ['get', 'class'],
  ['motorway', 'primary', 'secondary', 'minor'],
  true,
  false,
];

/** A width in pixels by road class at zoom 16, and a third of it at zoom 11. */
function byClass(motorway: number, primary: number, secondary: number, minor: number) {
  const at = (scale: number): ExpressionSpecification => [
    'match',
    ['get', 'class'],
    'motorway',
    motorway * scale,
    'primary',
    primary * scale,
    'secondary',
    secondary * scale,
    minor * scale,
  ];
  const width: ExpressionSpecification = [
    'interpolate',
    ['exponential', 1.4],
    ['zoom'],
    11,
    at(1 / 3),
    16,
    at(1),
    19,
    at(2.5),
  ];
  return width;
}

const TUNNEL_OPACITY: ExpressionSpecification = ['case', ['to-boolean', ['get', 'tunnel']], 0.5, 1];

export function roadLayers(palette: MapPalette): LayerSpecification[] {
  const road = { source: 'basemap', 'source-layer': 'road' } as const;
  return inGroup('roads', [
    {
      ...road,
      id: 'road-track',
      type: 'line',
      filter: ['match', ['get', 'class'], ['track', 'path'], true, false],
      paint: {
        'line-color': palette['map-track'],
        'line-width': [
          'interpolate',
          ['linear'],
          ['zoom'],
          12,
          ['match', ['get', 'class'], 'track', 1, 0.6],
          16,
          ['match', ['get', 'class'], 'track', 2.4, 1.4],
        ],
        'line-dasharray': [4, 2],
      },
    },
    {
      ...road,
      id: 'road-casing',
      type: 'line',
      filter: CARRIAGEWAY,
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': palette['map-road-casing'],
        'line-width': byClass(11, 9, 7.5, 5.5),
        'line-opacity': TUNNEL_OPACITY,
      },
    },
    {
      ...road,
      id: 'road-bridge',
      type: 'line',
      filter: ['all', CARRIAGEWAY, ['to-boolean', ['get', 'bridge']]],
      layout: { 'line-join': 'round' },
      paint: { 'line-color': palette['paper-ink'], 'line-width': byClass(13, 11, 9.5, 7.5) },
    },
    {
      ...road,
      id: 'road',
      type: 'line',
      filter: CARRIAGEWAY,
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': palette['map-road'],
        'line-width': byClass(8, 6, 4.8, 3.2),
        'line-opacity': TUNNEL_OPACITY,
      },
    },
  ]);
}

export function buildingLayers(palette: MapPalette): LayerSpecification[] {
  return inGroup('buildings', [
    {
      id: 'building',
      type: 'fill',
      source: 'basemap',
      'source-layer': 'building',
      paint: { 'fill-color': palette['map-building'] },
    },
  ]);
}
