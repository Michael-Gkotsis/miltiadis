/**
 * Finished measurements and range rings as the GeoJSON features of their overlays (M1 plan 8).
 *
 * @remarks
 * Owns: the geometry of each kind, the circle of a ring and where a label stands.
 * Does not own: the look (`overlay-layers.ts`) or the text of a label (the caller's).
 * Runs in: Electron renderer.
 */
import { geodesicDirect, trueBearingFromDegrees, type Geodetic } from '@miltiadis/domain';
import type { OverlayData, OverlayFeature } from '@/shared/map-adapter/index.ts';
import { COLORS } from '@/shared/ui/index.ts';
import type { LabelStyle, Measurement, Paint, Ring } from '../model/measurement.ts';
import { coursePaths } from './course.ts';
import { isOfOne } from '../model/kinds.ts';
import type { Look } from '../model/look.ts';
import { fillPictureOf } from './fill-pictures.ts';
import { edgesOf, gripsOf } from './figures.ts';
import { MARKER_PX, markerPictureOf } from './marker-pictures.ts';
import { cutAt, marksOf } from './marks.ts';
import { edgeOf, PAINT_COLORS, PLAIN_COLOR } from './paints.ts';

/** Enough corners that a ring of the largest radius still reads as a circle. */
const RING_CORNERS = 96;

type Position = readonly [number, number];

export const positionOf = ({ lonDeg, latDeg }: Geodetic): Position => [lonDeg, latDeg];

/** The circle of `radiusM` round `centre`, closed, from north and clockwise. */
export function ringOf(centre: Geodetic, radiusM: number): readonly Position[] {
  const corners: Position[] = [];
  for (let i = 0; i <= RING_CORNERS; i += 1) {
    const bearing = trueBearingFromDegrees((i * 360) / RING_CORNERS);
    const at = geodesicDirect(centre, bearing, radiusM);
    if (at.ok) corners.push(positionOf(at.value));
  }
  return corners;
}

/** What part of a drawing a feature is, so that a part can be shown before another. */
type Part = 'fill' | 'line' | 'point' | 'label';

const colorOf = (paint: Paint | null, otherwise: string): string =>
  paint === null ? otherwise : PAINT_COLORS[paint];

const point = (coordinates: Position) => ({ type: 'Point' as const, coordinates });

const INK = COLORS.dark['paper-ink'];
const LIGHT = COLORS.dark['map-halo'];
const OUTLINE_PX = 1.5;
/** More than a session has drawings. */
const UNNAMED = 1_000_000;

/** How far the edge of a line stands out on each side. */
const EDGE_PX = 1;

/** The widths that `look` is drawn with: two thin lines and what lies between them, or one. */
function widthsOf({ line, widthPx }: Look) {
  if (line !== 'double') return { px: widthPx, gapPx: 0, edgePx: widthPx + 2 * EDGE_PX };
  const px = Math.max(1, widthPx / 3);
  const gapPx = Math.max(2, widthPx - 2 * px);
  return { px, gapPx, edgePx: gapPx + 2 * px + 2 * EDGE_PX };
}

type Properties = OverlayFeature['properties'];
type Geometry = OverlayFeature['geometry'];

const feature = (properties: Properties, geometry: Geometry): OverlayFeature => ({
  type: 'Feature',
  properties: { opacity: 1, ...properties },
  geometry,
});

const lineOf = (path: readonly Geodetic[]): Geometry => ({
  type: 'LineString',
  coordinates: path.map(positionOf),
});
const areaOf = (edge: readonly Geodetic[]): Geometry => ({
  type: 'Polygon',
  coordinates: [edge.map(positionOf)],
});

/** One line of a drawing with its marks; an edge has no ends. */
function lineFeatures(
  { look, paint }: Measurement,
  path: readonly Geodetic[],
  isEdge: boolean,
  metresPerPx: number,
): readonly OverlayFeature[] {
  const { px, gapPx, edgePx } = widthsOf(look);
  const ends = isEdge ? ({ start: 'none', end: 'none' } as const) : {};
  const { line, filled, open } = marksOf(path, { ...look, ...ends }, metresPerPx);
  const color = colorOf(paint, PLAIN_COLOR);
  const all = { part: 'line' satisfies Part, color, edge: edgeOf(paint), edgePx, px, gapPx };
  const { widthPx } = look;
  const isWhole = isEdge && line.length > 3 && line[0] === line.at(-1);
  const plain = { line: 'solid', gapPx: 0, px: widthPx, edgePx: widthPx + 2 * EDGE_PX };
  return [
    // Joined at its first corner as at any other.
    feature({ ...all, role: 'shape', line: look.line }, isWhole ? areaOf(line) : lineOf(line)),
    ...open.map((mark) => feature({ ...all, ...plain, role: 'mark' }, lineOf(mark))),
    ...filled.map((mark) => feature({ ...all, role: 'head', edgePx: 2 * EDGE_PX }, areaOf(mark))),
  ];
}

/** What fills the area with the edge `edge`, if anything does. */
function fillFeatures(
  { look, paint }: Measurement,
  edge: readonly Geodetic[],
): readonly OverlayFeature[] {
  const { fill, strengthPct } = look;
  if (fill === 'none' || edge.length < 4) return [];
  const part: Part = 'fill';
  if (fill === 'even') {
    const color = colorOf(paint, PLAIN_COLOR);
    return [feature({ part, role: 'fill', color, strength: strengthPct / 100 }, areaOf(edge))];
  }
  // A stripe covers little of the ground, so that a faint one would not be seen.
  const strength = Math.min(1, 0.4 + (0.75 * strengthPct) / 100);
  const picture = fillPictureOf(fill, paint);
  return [feature({ part, role: 'pattern', picture, strength }, areaOf(edge))];
}

/** Where a text stands to its place. */
type TextRole = 'label' | 'area-label' | 'along-label' | 'text' | 'marker-label' | 'note';

/**
 * A text at `at`, written as `style` says; without a colour of its own it has `ink`. Of texts in the same
 * place the one of the least `rank` is shown.
 */
function written(
  role: TextRole,
  at: Geometry,
  text: string,
  { sizePx, isBold, isItalic, outline, paint, turnDeg }: LabelStyle,
  rank: number,
  ink: string = INK,
): OverlayFeature {
  return feature(
    {
      part: 'label' satisfies Part,
      role,
      text,
      size: sizePx,
      face: `${isBold ? 'bold' : ''}${isItalic ? 'italic' : ''}`,
      ink: colorOf(paint, outline === 'dark' ? LIGHT : ink),
      halo: outline === 'dark' ? INK : LIGHT,
      // Larger letters need a wider edge to stand off the ground.
      haloPx: outline === 'none' ? 0 : Math.max(OUTLINE_PX, sizePx / 8),
      turn: role === 'text' ? turnDeg : 0,
      rank,
    },
    at,
  );
}

/** The middle of the corners of a shape: where an area says its size. */
function middleOf(points: readonly Geodetic[]): Geodetic {
  let lonDeg = 0;
  let latDeg = 0;
  for (const each of points) {
    lonDeg += each.lonDeg / points.length;
    latDeg += each.latDeg / points.length;
  }
  return { lonDeg, latDeg };
}

const collection = (features: readonly OverlayFeature[]): OverlayData => ({
  type: 'FeatureCollection',
  features,
});

/** How a drawing is wanted: whole, or as it is while it appears. */
export interface Drawn {
  /** Its label and its figures, as they are written on the map. */
  readonly text: string;
  /** The scale that the marks of its line are as large as they should be at. */
  readonly metresPerPx: number;
  /** How much of its line is there, 0 to 1 from its start; the head of an arrow is at the tip. */
  readonly share?: number;
}

/** The places that are marked: along a road, where a point mostly lies beside the line, its ends. */
function marked(measurement: Measurement): readonly Geodetic[] {
  if (measurement.shape !== 'roads') return gripsOf(measurement);
  return coursePaths(measurement).flatMap((path) => [...path.slice(0, 1), ...path.slice(-1)]);
}

/** The words of a note at its second point, and the line to what it points to. */
function noteFeatures(measurement: Measurement, text: string, rank: number) {
  const { points, labelStyle, paint } = measurement;
  const [to, from] = points;
  if (to === undefined || from === undefined) return [];
  const color = colorOf(paint, INK);
  const line = { part: 'line' satisfies Part, color, edge: edgeOf(paint), line: 'solid' };
  return [
    feature({ ...line, role: 'shape', px: 2, gapPx: 0, edgePx: 4 }, lineOf([from, to])),
    feature({ part: 'point' satisfies Part, role: 'vertex', color }, point(positionOf(to))),
    // On paper of its own, a text needs no edge.
    written('note', point(positionOf(from)), text, { ...labelStyle, outline: 'none' }, rank),
  ];
}

function markerFeatures(measurement: Measurement, at: Geodetic, text: string, rank: number) {
  const { marker, paint, labelStyle } = measurement;
  if (marker === null) return [];
  const { icon, sizePx, number } = marker;
  const place = point(positionOf(at));
  const picture = markerPictureOf(icon, paint);
  const symbol = {
    ...{ part: 'point' satisfies Part, role: 'marker', picture, scale: sizePx / MARKER_PX },
    ...{ number: icon === 'number' ? String(number) : '', size: sizePx * 0.5, rank },
    ink: edgeOf(paint),
  };
  return [
    feature(symbol, place),
    ...(text === '' ? [] : [written('marker-label', place, text, labelStyle, rank)]),
  ];
}

/** Where the label of a line stands, and as what. */
function lineLabel(
  { labelStyle }: Measurement,
  course: readonly Geodetic[],
  text: string,
  rank: number,
): OverlayFeature | null {
  const { place } = labelStyle;
  if (place === 'along') return written('along-label', lineOf(course), text, labelStyle, rank);
  const at = place === 'middle' ? cutAt(course, 0.5).at(-1) : course.at(-1);
  return at === undefined ? null : written('label', point(positionOf(at)), text, labelStyle, rank);
}

/**
 * One drawing but range rings, as features; every one says of which drawing it is (`id`) and what `part`.
 *
 * INVARIANT: it depends on nothing but what it is given, so that any moment of a drawing that appears can
 * be asked for, in any order.
 */
export function drawingFeatures(
  measurement: Measurement,
  { text, metresPerPx, share = 1 }: Drawn,
): readonly OverlayFeature[] {
  const { id, kind, points, paint, label, labelStyle, look, extent } = measurement;
  // A name of the planner's own goes before a mere length, and the newer drawing before the older.
  const rank = (label === '' ? UNNAMED : 0) - id;
  const place = points.at(-1);
  if (place === undefined) return [];
  const named = (features: readonly OverlayFeature[]): readonly OverlayFeature[] =>
    features.map((each) => ({ ...each, properties: { ...each.properties, id } }));
  if (kind === 'text') {
    return named([written('text', point(positionOf(place)), text, labelStyle, rank)]);
  }
  if (kind === 'note') return named(noteFeatures(measurement, text, rank));
  if (kind === 'marker') return named(markerFeatures(measurement, place, text, rank));
  const edges = edgesOf(measurement);
  const isCorridor = kind === 'corridor';
  // A corridor is told by the line in its middle; of what else covers ground the edge is drawn.
  const isLine = edges.length === 0 || isCorridor;
  const lines = isLine ? coursePaths(measurement) : edges;
  const [first = []] = lines;
  const middle = extent?.kind === 'strip' ? cutAt(coursePaths(measurement)[0] ?? [], 0.5) : [];
  const words = isLine
    ? lineLabel(measurement, first, text, rank)
    : written(
        'area-label',
        point(positionOf(middle.at(-1) ?? middleOf(edges[0]?.slice(1) ?? points))),
        text,
        labelStyle,
        rank,
      );
  const color = colorOf(paint, PLAIN_COLOR);
  return named([
    ...edges.flatMap((edge) => fillFeatures(measurement, edge)),
    ...lines.flatMap((path) => lineFeatures(measurement, cutAt(path, share), !isLine, metresPerPx)),
    ...(look.hasPoints ? marked(measurement) : []).map((at) =>
      feature({ part: 'point' satisfies Part, role: 'vertex', color }, point(positionOf(at))),
    ),
    ...(words === null || text === '' ? [] : [words]),
  ]);
}

/**
 * The drawings of `committed` but its rings, each with the text that `textOf` gives it; the marks of
 * their lines are as large as the scale `metresPerPx` makes them.
 */
export function measureFeatures(
  committed: readonly Measurement[],
  textOf: (measurement: Measurement) => string,
  metresPerPx: number,
): OverlayData {
  return collection(
    committed
      .filter(({ kind }) => kind !== 'rings')
      .flatMap((each) => drawingFeatures(each, { text: textOf(each), metresPerPx })),
  );
}

/** The rings of `committed`, each circle with the text that `textOf` gives it. */
export function ringFeatures(
  committed: readonly Measurement[],
  textOf: (ring: Ring) => string,
): OverlayData {
  return collection(
    committed
      .filter(({ kind }) => kind === 'rings')
      .flatMap(({ points, rings, labelStyle }) =>
        points.flatMap((centre) => [
          ...rings.flatMap((ring) => ringOfAll(centre, ring, rings, textOf(ring), labelStyle)),
          feature({ role: 'vertex' }, point(positionOf(centre))),
        ]),
      ),
  );
}

/** One of `rings`: its circle, its text and, if it has a paint, its area down to the next smaller. */
function ringOfAll(
  centre: Geodetic,
  { radiusM, paint }: Ring,
  rings: readonly Ring[],
  text: string,
  style: LabelStyle,
): readonly OverlayFeature[] {
  const color = colorOf(paint, COLORS.dark['map-key-terrain']);
  const corners = ringOf(centre, radiusM);
  const inner = Math.max(0, ...rings.map((ring) => ring.radiusM).filter((r) => r < radiusM));
  const hole = inner === 0 ? [] : [ringOf(centre, inner).toReversed()];
  const area = { type: 'Polygon' as const, coordinates: [corners, ...hole] };
  return [
    ...(paint === null ? [] : [feature({ role: 'fill', color }, area)]),
    feature({ role: 'shape', color }, { type: 'LineString', coordinates: corners }),
    written(
      'label',
      point(corners[0] ?? positionOf(centre)),
      text,
      style,
      -radiusM,
      COLORS.dark['map-key-terrain-ink'],
    ),
  ];
}

const outlines = new WeakMap<Measurement, readonly (readonly Geodetic[])[]>();

/** `outlineOf`, worked out once for each drawing: it is asked for with every frame. */
export function outlinesOf(measurement: Measurement): readonly (readonly Geodetic[])[] {
  let found = outlines.get(measurement);
  if (found === undefined) {
    found = outlineOf(measurement);
    outlines.set(measurement, found);
  }
  return found;
}

/** What a drawing looks like as lines of places: what lies under the pointer, and what is lit up. */
function outlineOf(measurement: Measurement): readonly (readonly Geodetic[])[] {
  const { kind, points, rings } = measurement;
  if (isOfOne(kind) && kind !== 'rings') return [points];
  const edges = edgesOf(measurement);
  if (kind === 'corridor') return [...coursePaths(measurement), ...edges];
  if (edges.length > 0) return edges;
  if (kind !== 'rings') return coursePaths(measurement);
  return points.flatMap((centre) => [
    [centre],
    ...rings.map(({ radiusM }) =>
      ringOf(centre, radiusM).map(([lonDeg, latDeg]) => ({ lonDeg, latDeg })),
    ),
  ]);
}
