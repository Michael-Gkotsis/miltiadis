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
import type {
  ExpressionSpecification,
  LayerSpecification,
  LineLayerSpecification,
} from 'maplibre-gl';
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

/** The share of `most` that a road shows; a tunnel shows half of it. */
const roadOpacity = (most: number): ExpressionSpecification => [
  'case',
  ['to-boolean', ['get', 'tunnel']],
  most / 2,
  most,
];

/**
 * The roads. Over a photo they are thin lines that let the real road show; the paint has the same
 * properties either way, so that a map can go from one to the other without a new style.
 */
export function roadLayers(palette: MapPalette, isOverPhoto = false): LineLayerSpecification[] {
  const road = { source: 'basemap', 'source-layer': 'road' } as const;
  const [thin, casing, line] = isOverPhoto ? [0.35, 0.4, 0.75] : [1, 1, 1];
  return inGroup('roads', [
    {
      ...road,
      id: 'road-track',
      type: 'line',
      filter: ['match', ['get', 'class'], ['track', 'path'], true, false],
      paint: {
        'line-color': palette[isOverPhoto ? 'map-road' : 'map-track'],
        'line-opacity': line,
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
        'line-width': byClass(11 * thin, 9 * thin, 7.5 * thin, 5.5 * thin),
        'line-opacity': roadOpacity(casing),
      },
    },
    {
      ...road,
      id: 'road-bridge',
      type: 'line',
      filter: ['all', CARRIAGEWAY, ['to-boolean', ['get', 'bridge']]],
      layout: { 'line-join': 'round' },
      paint: {
        'line-color': palette['map-ink'],
        'line-width': byClass(13, 11, 9.5, 7.5),
        // A photo shows the bridge itself.
        'line-opacity': isOverPhoto ? 0 : 1,
      },
    },
    {
      ...road,
      id: 'road',
      type: 'line',
      filter: CARRIAGEWAY,
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': palette['map-road'],
        'line-width': byClass(8 * thin, 6 * thin, 4.8 * thin, 3.2 * thin),
        'line-opacity': roadOpacity(line),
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
