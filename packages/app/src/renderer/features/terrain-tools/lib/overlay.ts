/**
 * The line and the places of the terrain tools on the map.
 *
 * @remarks
 * Owns: their layers, and the features for what the tools have and for what is kept, also when only a part of
 * a line is there or all of it faintly, as in a video.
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
import { piecesOf, type Part } from './pieces.ts';

const LABEL_LAYOUT = {
  'text-size': 13,
  'text-allow-overlap': true,
  'text-ignore-placement': true,
} as const;
const labelPaint = (
  color: MapPalette,
): NonNullable<Extract<OverlayLayerSpec, { type: 'symbol' }>['paint']> => ({
  'text-color': color['map-ink'],
  'text-halo-color': color['map-halo'],
  'text-halo-width': 2,
  'text-opacity': ['get', 'opacity'],
});

export const toolLayers = (color: MapPalette): readonly OverlayLayerSpec[] => [
  {
    id: 'terrain-line-edge',
    type: 'line',
    filter: ['==', ['get', 'role'], 'line'],
    layout: { 'line-cap': 'round' },
    paint: { 'line-color': color['map-edge'], 'line-width': 6, 'line-opacity': ['get', 'opacity'] },
  },
  {
    id: 'terrain-line',
    type: 'line',
    filter: ['all', ['==', ['get', 'role'], 'line'], ['!=', ['get', 'part'], 'blocked']],
    layout: { 'line-cap': 'round' },
    paint: {
      'line-color': ['match', ['get', 'part'], 'open', color['map-seen'], color['map-drawing']],
      'line-width': 3,
      'line-opacity': ['get', 'opacity'],
    },
  },
  {
    id: 'terrain-line-blocked',
    type: 'line',
    filter: ['all', ['==', ['get', 'role'], 'line'], ['==', ['get', 'part'], 'blocked']],
    paint: {
      'line-color': color['map-blocked'],
      'line-width': 3,
      'line-dasharray': [2, 1.5],
      'line-opacity': ['get', 'opacity'],
    },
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
      'circle-opacity': ['get', 'opacity'],
      'circle-stroke-opacity': ['get', 'opacity'],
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
      'circle-opacity': ['get', 'opacity'],
      'circle-stroke-opacity': ['get', 'opacity'],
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

const placed = (
  coordinates: readonly [number, number],
  properties: Properties,
): OverlayFeature => ({
  type: 'Feature',
  properties,
  geometry: { type: 'Point', coordinates },
});
const point = ({ lonDeg, latDeg }: Geodetic, properties: Properties): OverlayFeature =>
  placed([lonDeg, latDeg], properties);

const segment = (from: Geodetic, to: Geodetic, properties: Properties): OverlayFeature => ({
  type: 'Feature',
  properties,
  geometry: {
    type: 'LineString',
    coordinates: [from, to].map(({ lonDeg, latDeg }) => [lonDeg, latDeg] as const),
  },
});

/** How much of it a video shows at a moment. UNITS: 0 to 1; `from` and `to` are parts of the line. */
export interface PartShown {
  readonly opacity: number;
  readonly from: number;
  readonly to: number;
  /** Whether the rest of the line is there faintly. */
  readonly hasRest: boolean;
  /** At the tip of the line while it runs; empty for none. */
  readonly tipLabel: string;
}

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
  /** All of it when left out. */
  readonly shown?: PartShown;
}

export const ALL_SHOWN: PartShown = { opacity: 1, from: 0, to: 1, hasRest: false, tipLabel: '' };
/** How strongly the part of a line that is still to come is there. */
const REST = 0.45;

/** Where the first thing in the way stands, as a part of the length; null for a line that is free. */
export function blockShareOf({
  sight,
  section,
}: Pick<LineAnswer, 'sight' | 'section'>): number | null {
  const block = sight?.firstBlockDistMm ?? null;
  if (block === null) return null;
  return section.lengthMm === 0 ? 0 : Math.min(1, block / section.lengthMm);
}

/** The features of a line from `a` to `b`, but for its places. */
function lineFeatures(
  { a, b }: { readonly a: Geodetic; readonly b: Geodetic },
  { answer, lineLabel, hitLabel, mastLabel, shown = ALL_SHOWN }: Drawn,
): readonly OverlayFeature[] {
  const { opacity, from, to, hasRest, tipLabel } = shown;
  const blockShare = answer === null ? null : blockShareOf(answer);
  const blockedAt = answer?.blockedAt ?? null;
  const usual: Part = answer !== null && isSeen(answer) ? 'open' : 'plain';
  const block = blockedAt === null || blockShare === null ? null : { at: blockedAt, blockShare };
  const pieces = (first: number, last: number, strength: number): OverlayFeature[] =>
    piecesOf({ a, b, block, usual }, first, last).map((piece) =>
      segment(piece.from, piece.to, { role: 'line', part: piece.part, opacity: strength }),
    );
  const drawn = pieces(from, to, opacity);
  const isWhole = from <= 0 && to >= 1;
  const tip = drawn.at(-1)?.geometry.coordinates.at(-1);
  const isHitThere = block !== null && from <= block.blockShare && block.blockShare <= to;
  return [
    ...(hasRest && !isWhole ? pieces(0, 1, opacity * REST) : []),
    ...drawn,
    ...(isHitThere
      ? [point(block.at, { role: 'mark', opacity, ...(hitLabel && { label: hitLabel }) })]
      : []),
    ...(isHitThere && isWhole && mastLabel !== undefined
      ? [point(b, { role: 'spot', label: mastLabel, opacity })]
      : []),
    ...(isWhole && lineLabel !== ''
      ? [segment(a, b, { role: 'label', label: lineLabel, opacity })]
      : []),
    ...(tipLabel !== '' && Array.isArray(tip)
      ? [placed([Number(tip[0]), Number(tip[1])], { role: 'spot', label: tipLabel, opacity })]
      : []),
  ];
}

/** The features of all of `drawn`; a place that several share, by one name, is drawn once. */
export function featuresOf(drawn: readonly Drawn[]): OverlayData {
  const lines: OverlayFeature[] = [];
  const places = new Map<string, { readonly opacity: number; readonly feature: OverlayFeature }>();
  const place = (at: Geodetic, name: string, isHeld: boolean, opacity: number): void => {
    const key = `${String(at.lonDeg)} ${String(at.latDeg)} ${name}`;
    const before = places.get(key);
    if (before !== undefined && !isHeld && before.opacity >= opacity) return;
    places.set(key, { opacity, feature: point(at, { role: 'place', name, isHeld, opacity }) });
  };
  for (const each of drawn) {
    const { line, observer, held, names, viewLabel, shown = ALL_SHOWN } = each;
    const { opacity, from, to } = shown;
    if (opacity <= 0) continue;
    if (line !== null) {
      const { a, b } = line;
      if (b !== null) {
        lines.push(...lineFeatures({ a, b }, each));
        if (to >= 1) place(b, names.b, held === 'b', opacity);
      }
      if (from <= 0) place(a, names.a, held === 'a', opacity);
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
      place(observer, names.observer, held === 'observer', opacity);
      if (viewLabel !== '')
        lines.push(point(observer, { role: 'spot', label: viewLabel, opacity }));
    }
  }
  const features = [...lines, ...[...places.values()].map(({ feature }) => feature)];
  return { type: 'FeatureCollection', features };
}
