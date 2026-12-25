/**
 * The line and the places of the terrain tools on the map.
 *
 * @remarks
 * Owns: their layers, and the features for what the tools have.
 * Does not own: the overlay (`shared/map-adapter`) or the classes of a view (`looks.ts`).
 * Runs in: Electron renderer.
 */
import type { Geodetic } from '@miltiadis/domain';
import type { OverlayData, OverlayFeature, OverlayLayerSpec } from '@/shared/map-adapter/index.ts';
import { COLORS } from '@/shared/ui/index.ts';

const color = COLORS.dark;

/** `open`: seen from A up to here; `blocked`: what lies behind the first thing in the way. */
export type Part = 'open' | 'blocked' | 'plain';

export const TOOL_LAYERS: readonly OverlayLayerSpec[] = [
  {
    id: 'terrain-line-edge',
    type: 'line',
    filter: ['==', ['get', 'role'], 'line'],
    layout: { 'line-cap': 'round' },
    paint: { 'line-color': color['paper-ink'], 'line-width': 6 },
  },
  {
    id: 'terrain-line',
    type: 'line',
    filter: ['all', ['==', ['get', 'role'], 'line'], ['!=', ['get', 'part'], 'blocked']],
    layout: { 'line-cap': 'round' },
    paint: {
      'line-color': ['match', ['get', 'part'], 'open', color.success, color.accent],
      'line-width': 3,
    },
  },
  {
    id: 'terrain-line-blocked',
    type: 'line',
    filter: ['all', ['==', ['get', 'role'], 'line'], ['==', ['get', 'part'], 'blocked']],
    paint: { 'line-color': color['map-viewshed'], 'line-width': 3, 'line-dasharray': [2, 1.5] },
  },
  {
    id: 'terrain-place',
    type: 'circle',
    filter: ['==', ['get', 'role'], 'place'],
    paint: {
      'circle-radius': ['case', ['get', 'isHeld'], 11, 7],
      'circle-color': color.accent,
      'circle-stroke-color': color['paper-ink'],
      'circle-stroke-width': 2,
    },
  },
  {
    id: 'terrain-block',
    type: 'circle',
    filter: ['==', ['get', 'role'], 'mark'],
    paint: {
      'circle-radius': 5,
      'circle-color': color['map-halo'],
      'circle-stroke-color': color['map-viewshed'],
      'circle-stroke-width': 3,
    },
  },
  {
    id: 'terrain-name',
    type: 'symbol',
    filter: ['has', 'name'],
    layout: {
      'text-field': ['get', 'name'],
      'text-size': 14,
      'text-anchor': 'bottom',
      'text-offset': [0, -0.8],
      'text-allow-overlap': true,
      'text-ignore-placement': true,
    },
    paint: {
      'text-color': color['paper-ink'],
      'text-halo-color': color['map-halo'],
      'text-halo-width': 2,
    },
  },
];

type Properties = OverlayFeature['properties'];

const point = ({ lonDeg, latDeg }: Geodetic, properties: Properties): OverlayFeature => ({
  type: 'Feature',
  properties,
  geometry: { type: 'Point', coordinates: [lonDeg, latDeg] },
});

const segment = (from: Geodetic, to: Geodetic, part: Part): OverlayFeature => ({
  type: 'Feature',
  properties: { role: 'line', part },
  geometry: {
    type: 'LineString',
    coordinates: [from, to].map(({ lonDeg, latDeg }) => [lonDeg, latDeg] as const),
  },
});

export interface Drawn {
  readonly line: { readonly a: Geodetic; readonly b: Geodetic | null } | null;
  /** What is known of the line: where it is blocked, or null for a line without a sight line. */
  readonly sight: { readonly isSeen: boolean; readonly blockedAt: Geodetic | null } | null;
  readonly observer: Geodetic | null;
  /** The end that was picked up. */
  readonly held: 'a' | 'b' | null;
  readonly names: { readonly a: string; readonly b: string; readonly observer: string };
}

export function featuresOf({ line, sight, observer, held, names }: Drawn): OverlayData {
  const features: OverlayFeature[] = [];
  if (line !== null) {
    const { a, b } = line;
    if (b !== null) {
      const blockedAt = sight?.blockedAt ?? null;
      if (blockedAt !== null) {
        features.push(segment(a, blockedAt, 'open'), segment(blockedAt, b, 'blocked'));
        features.push(point(blockedAt, { role: 'mark' }));
      } else features.push(segment(a, b, sight?.isSeen === true ? 'open' : 'plain'));
      features.push(point(b, { role: 'place', name: names.b, isHeld: held === 'b' }));
    }
    features.push(point(a, { role: 'place', name: names.a, isHeld: held === 'a' }));
  }
  if (observer !== null) {
    features.push(point(observer, { role: 'place', name: names.observer, isHeld: false }));
  }
  return { type: 'FeatureCollection', features };
}
