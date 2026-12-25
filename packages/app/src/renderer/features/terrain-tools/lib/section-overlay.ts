/**
 * What an open section marks on the map (M2 plan, T32, T60).
 *
 * @remarks
 * Owns: the layers and the features of its steepest part, its chosen part and the place that is read.
 * Does not own: the line itself (`overlay.ts`, `features/measure`) or the overlay (`shared/map-adapter`).
 * Runs in: Electron renderer.
 */
import type { Geodetic } from '@miltiadis/domain';
import type {
  MapPalette,
  OverlayData,
  OverlayFeature,
  OverlayLayerSpec,
} from '@/shared/map-adapter/index.ts';
import type { PathMarks } from './paint-section.ts';
import type { Section } from './section.ts';

/** Over the line itself; `overlayId` starts the ids, since two sections can be open at once. */
export const sectionLayersOf =
  (overlayId: string) =>
  (color: MapPalette): readonly OverlayLayerSpec[] => [
    {
      id: `${overlayId}-part`,
      type: 'line',
      filter: ['==', ['get', 'role'], 'part'],
      layout: { 'line-cap': 'butt' },
      paint: { 'line-color': color['map-drawing'], 'line-width': 11, 'line-opacity': 0.55 },
    },
    {
      id: `${overlayId}-steepest`,
      type: 'line',
      filter: ['==', ['get', 'role'], 'steepest'],
      layout: { 'line-cap': 'round' },
      paint: { 'line-color': color['map-blocked'], 'line-width': 5 },
    },
    {
      id: `${overlayId}-read`,
      type: 'circle',
      filter: ['==', ['get', 'role'], 'read'],
      paint: {
        'circle-radius': 7,
        'circle-color': color['map-halo'],
        'circle-stroke-color': color['map-ink'],
        'circle-stroke-width': 2,
      },
    },
  ];

interface Marked {
  readonly section: Section;
  readonly placeAt: (part: number) => Geodetic | null;
  readonly along: readonly [string, string] | PathMarks;
}

/** More points than this along a mark would not show on the screen. */
const MOST_POINTS = 200;

/** `read` and `part` are parts of the length, 0 to 1. */
export function sectionMarksOf(
  marked: Marked | null,
  read: number | null,
  part: readonly [number, number] | null,
): OverlayData {
  const features: OverlayFeature[] = [];
  if (marked !== null) {
    const { section, placeAt, along } = marked;
    const last = section.groundMm.length - 1;
    const line = (role: string, from: number, to: number): void => {
      const steps = Math.min(MOST_POINTS, Math.max(1, Math.round((to - from) * last)));
      const coordinates = Array.from({ length: steps + 1 }, (_, i) =>
        placeAt(from + ((to - from) * i) / steps),
      ).flatMap((place) => (place === null ? [] : [[place.lonDeg, place.latDeg] as const]));
      if (coordinates.length < 2) return;
      features.push({
        type: 'Feature',
        properties: { role },
        geometry: { type: 'LineString', coordinates },
      });
    };
    if (part !== null) line('part', ...part);
    if ('stops' in along && along.steepest !== null) {
      line('steepest', along.steepest.from / last, along.steepest.to / last);
    }
    const at = read === null ? null : placeAt(Math.round(read * last) / last);
    if (at !== null) {
      features.push({
        type: 'Feature',
        properties: { role: 'read' },
        geometry: { type: 'Point', coordinates: [at.lonDeg, at.latDeg] },
      });
    }
  }
  return { type: 'FeatureCollection', features };
}
