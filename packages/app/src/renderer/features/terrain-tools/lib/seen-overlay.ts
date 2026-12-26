/**
 * The parts of a drawn line that are seen from a place, on the map (M2 plan, T62).
 *
 * @remarks
 * Owns: their layers and features, with the place and the point of the line that is read.
 * Does not own: the line itself (`features/measure`), its runs (`seen-runs.ts`) or the overlay
 * (`shared/map-adapter`).
 * Runs in: Electron renderer.
 */
import type { Geodetic } from '@miltiadis/domain';
import type {
  MapPalette,
  OverlayData,
  OverlayFeature,
  OverlayLayerSpec,
} from '@/shared/map-adapter/index.ts';
import type { SeenRun } from './seen-runs.ts';

const ID = 'seen-from';

const runs = (id: string, of: string, paint: OverlayLayerSpec['paint'], isRound = false) =>
  ({
    id: `${ID}-${id}`,
    type: 'line',
    filter: ['==', ['get', 'class'], of],
    layout: { 'line-cap': isRound ? 'round' : 'butt', 'line-join': 'round' },
    paint,
  }) as OverlayLayerSpec;

/** Solid, dotted and dashed, on an edge that hides the line below. */
export const seenLayers = (color: MapPalette): readonly OverlayLayerSpec[] => [
  runs('edge', 'edge', { 'line-color': color['map-halo'], 'line-width': 10 }),
  runs('hidden', 'hidden', {
    'line-color': color['map-dead-ground'],
    'line-width': 4,
    'line-dasharray': [2.2, 1.3],
  }),
  // Dashes as those of what is hidden, broken once more.
  runs('probably-hidden', 'probablyHidden', {
    'line-color': color['map-dead-ground'],
    'line-width': 4,
    'line-dasharray': [0.8, 0.6, 0.8, 1.9],
  }),
  runs(
    'uncertain',
    'uncertain',
    { 'line-color': color['map-hazard'], 'line-width': 6, 'line-dasharray': [0.01, 1.4] },
    true,
  ),
  runs('seen', 'seen', { 'line-color': color['map-viewshed'], 'line-width': 7 }),
  {
    id: `${ID}-read`,
    type: 'circle',
    filter: ['==', ['get', 'class'], 'read'],
    paint: {
      'circle-radius': 7,
      'circle-color': color['map-halo'],
      'circle-stroke-color': color['map-ink'],
      'circle-stroke-width': 2,
    },
  },
  {
    id: `${ID}-place`,
    type: 'circle',
    filter: ['==', ['get', 'class'], 'place'],
    paint: {
      'circle-radius': 8,
      'circle-color': color['map-drawing'],
      'circle-stroke-color': color['map-edge'],
      'circle-stroke-width': 2,
    },
  },
  {
    id: `${ID}-name`,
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
      'text-color': color['map-ink'],
      'text-halo-color': color['map-halo'],
      'text-halo-width': 2,
    },
  },
];

interface SeenOnMap {
  /** Of each station. */
  readonly places: readonly Geodetic[];
  readonly runs: readonly SeenRun[];
  readonly eye: { readonly at: Geodetic; readonly name: string } | null;
  readonly read: Geodetic | null;
}

const point = (
  { lonDeg, latDeg }: Geodetic,
  properties: OverlayFeature['properties'],
): OverlayFeature => ({
  type: 'Feature',
  properties,
  geometry: { type: 'Point', coordinates: [lonDeg, latDeg] },
});

export function seenFeaturesOf({ places, runs: all, eye, read }: SeenOnMap): OverlayData {
  const last = places.length - 1;
  const line = (of: string, from: number, to: number): OverlayFeature[] => {
    const [start, end] = [from * last, to * last];
    // Ends lie half way between two stations; the course between them is straight.
    const at = (station: number): readonly [number, number] => {
      const [a, b] = [places[Math.floor(station)], places[Math.ceil(station)]];
      const part = station % 1;
      return [
        (a?.lonDeg ?? 0) * (1 - part) + (b?.lonDeg ?? 0) * part,
        (a?.latDeg ?? 0) * (1 - part) + (b?.latDeg ?? 0) * part,
      ];
    };
    const coordinates = [at(start)];
    for (let i = Math.floor(start) + 1; i < end; i += 1) coordinates.push(at(i));
    coordinates.push(at(end));
    return [
      {
        type: 'Feature',
        properties: { class: of },
        geometry: { type: 'LineString', coordinates },
      },
    ];
  };
  return {
    type: 'FeatureCollection',
    features: [
      ...(last > 0 && all.length > 0 ? line('edge', 0, 1) : []),
      ...(last > 0 ? all.flatMap(({ from, to, class: of }) => line(of, from, to)) : []),
      ...(read === null ? [] : [point(read, { class: 'read' })]),
      ...(eye === null ? [] : [point(eye.at, { class: 'place', name: eye.name })]),
    ],
  };
}
