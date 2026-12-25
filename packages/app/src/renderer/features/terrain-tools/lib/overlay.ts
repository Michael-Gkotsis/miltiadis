/**
 * The line and the places of the terrain tools on the map.
 *
 * @remarks
 * Owns: their layers, and the features for what the tools have and for what is kept.
 * Does not own: the overlay (`shared/map-adapter`) or the classes of a view (`looks.ts`).
 * Runs in: Electron renderer.
 */
import type { Geodetic } from '@miltiadis/domain';
import type {
  MapPalette,
  OverlayData,
  OverlayFeature,
  OverlayLayerSpec,
} from '@/shared/map-adapter/index.ts';
import type { PlaceName } from '../model/tool-points.ts';
import type { LineAnswer } from '../model/answers.ts';

/** `open`: seen from A up to here; `blocked`: what lies behind the first thing in the way. */
export type Part = 'open' | 'blocked' | 'plain';

const LABEL_LAYOUT = {
  'text-size': 13,
  'text-allow-overlap': true,
  'text-ignore-placement': true,
} as const;
const labelPaint = (color: MapPalette) => ({
  'text-color': color['map-ink'],
  'text-halo-color': color['map-halo'],
  'text-halo-width': 2,
});

export const toolLayers = (color: MapPalette): readonly OverlayLayerSpec[] => [
  {
    id: 'terrain-line-edge',
    type: 'line',
    filter: ['==', ['get', 'role'], 'line'],
    layout: { 'line-cap': 'round' },
    paint: { 'line-color': color['map-edge'], 'line-width': 6 },
  },
  {
    id: 'terrain-line',
    type: 'line',
    filter: ['all', ['==', ['get', 'role'], 'line'], ['!=', ['get', 'part'], 'blocked']],
    layout: { 'line-cap': 'round' },
    paint: {
      'line-color': ['match', ['get', 'part'], 'open', color['map-seen'], color['map-drawing']],
      'line-width': 3,
    },
  },
  {
    id: 'terrain-line-blocked',
    type: 'line',
    filter: ['all', ['==', ['get', 'role'], 'line'], ['==', ['get', 'part'], 'blocked']],
    paint: { 'line-color': color['map-blocked'], 'line-width': 3, 'line-dasharray': [2, 1.5] },
  },
  {
    id: 'terrain-beyond-edge',
    type: 'line',
    filter: ['==', ['get', 'role'], 'beyond'],
    paint: { 'line-color': color['map-halo'], 'line-width': 5, 'line-opacity': 0.8 },
  },
  {
    id: 'terrain-beyond',
    type: 'line',
    filter: ['==', ['get', 'role'], 'beyond'],
    paint: { 'line-color': color['map-viewshed'], 'line-width': 2.5, 'line-dasharray': [3, 2] },
  },
  {
    id: 'terrain-place',
    type: 'circle',
    filter: ['==', ['get', 'role'], 'place'],
    paint: {
      'circle-radius': ['case', ['get', 'isHeld'], 11, 7],
      'circle-color': color['map-drawing'],
      'circle-stroke-color': color['map-edge'],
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
      'circle-stroke-color': color['map-blocked'],
      'circle-stroke-width': 3,
    },
  },
  {
    id: 'terrain-hit',
    type: 'symbol',
    filter: ['all', ['==', ['get', 'role'], 'mark'], ['has', 'label']],
    layout: {
      ...LABEL_LAYOUT,
      'text-field': ['get', 'label'],
      'text-anchor': 'top',
      'text-offset': [0, 0.9],
    },
    paint: labelPaint(color),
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
    paint: labelPaint(color),
  },
  {
    id: 'terrain-line-label',
    type: 'symbol',
    filter: ['==', ['get', 'role'], 'label'],
    layout: {
      ...LABEL_LAYOUT,
      'text-field': ['get', 'label'],
      'symbol-placement': 'line-center',
      'text-offset': [0, -0.9],
    },
    paint: labelPaint(color),
  },
  {
    id: 'terrain-view-label',
    type: 'symbol',
    filter: ['==', ['get', 'role'], 'spot'],
    layout: {
      ...LABEL_LAYOUT,
      'text-field': ['get', 'label'],
      'text-anchor': 'top',
      'text-offset': [0, 0.8],
    },
    paint: labelPaint(color),
  },
];

/** Whether the second place is seen, certain or not. */
export const isSeen = ({ sight }: LineAnswer): boolean =>
  sight?.class === 'visible' || sight?.class === 'marginal-visible';

type Properties = OverlayFeature['properties'];

const point = ({ lonDeg, latDeg }: Geodetic, properties: Properties): OverlayFeature => ({
  type: 'Feature',
  properties,
  geometry: { type: 'Point', coordinates: [lonDeg, latDeg] },
});

const segment = (from: Geodetic, to: Geodetic, properties: Properties): OverlayFeature => ({
  type: 'Feature',
  properties,
  geometry: {
    type: 'LineString',
    coordinates: [from, to].map(({ lonDeg, latDeg }) => [lonDeg, latDeg] as const),
  },
});

export interface Drawn {
  readonly line: { readonly a: Geodetic; readonly b: Geodetic | null } | null;
  readonly answer: LineAnswer | null;
  readonly observer: Geodetic | null;
  /** The place that was picked up. */
  readonly held: PlaceName | null;
  readonly names: { readonly a: string; readonly b: string; readonly observer: string };
  /** Along the line, and under the place of a view; empty for none. */
  readonly lineLabel: string;
  readonly viewLabel: string;
  /** What the edge of the pack leaves out of the circle of a view. */
  readonly beyond?: readonly (readonly Geodetic[])[];
  /** In 3D: what the place says where the line meets the ground, and under B. */
  readonly hitLabel?: string;
  readonly mastLabel?: string;
}

/** The features of all of `drawn`; a place that several share, by one name, is drawn once. */
export function featuresOf(drawn: readonly Drawn[]): OverlayData {
  const lines: OverlayFeature[] = [];
  const places = new Map<string, OverlayFeature>();
  const place = (at: Geodetic, name: string, isHeld: boolean): void => {
    const key = `${String(at.lonDeg)} ${String(at.latDeg)} ${name}`;
    if (isHeld || !places.has(key)) places.set(key, point(at, { role: 'place', name, isHeld }));
  };
  for (const each of drawn) {
    const { line, answer, observer, held, names, lineLabel, viewLabel } = each;
    if (line !== null) {
      const { a, b } = line;
      if (b !== null) {
        const blockedAt = answer?.blockedAt ?? null;
        const piece = (from: Geodetic, to: Geodetic, part: Part): void => {
          lines.push(segment(from, to, { role: 'line', part }));
        };
        if (blockedAt !== null) {
          piece(a, blockedAt, 'open');
          piece(blockedAt, b, 'blocked');
          lines.push(
            point(blockedAt, {
              role: 'mark',
              ...(each.hitLabel === undefined ? {} : { label: each.hitLabel }),
            }),
          );
          if (each.mastLabel !== undefined) {
            lines.push(point(b, { role: 'spot', label: each.mastLabel }));
          }
        } else piece(a, b, answer !== null && isSeen(answer) ? 'open' : 'plain');
        if (lineLabel !== '') lines.push(segment(a, b, { role: 'label', label: lineLabel }));
        place(b, names.b, held === 'b');
      }
      place(a, names.a, held === 'a');
    }
    for (const arc of each.beyond ?? []) {
      const coordinates = arc.map(({ lonDeg, latDeg }) => [lonDeg, latDeg] as const);
      lines.push({
        type: 'Feature',
        properties: { role: 'beyond' },
        geometry: { type: 'LineString', coordinates },
      });
    }
    if (observer !== null) {
      place(observer, names.observer, held === 'observer');
      if (viewLabel !== '') lines.push(point(observer, { role: 'spot', label: viewLabel }));
    }
  }
  return { type: 'FeatureCollection', features: [...lines, ...places.values()] };
}
