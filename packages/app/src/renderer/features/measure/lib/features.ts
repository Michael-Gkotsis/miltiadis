/**
 * Finished measurements as the GeoJSON features of their overlays (M1 plan 8).
 *
 * @remarks
 * Owns: the geometry of each kind and where a label stands.
 * Does not own: range rings (`ring-features.ts`), the look (`drawn-look.ts`), the layers (`overlay-layers.ts`)
 * or the text of a label (the caller's).
 * Runs in: Electron renderer.
 */
import type { Geodetic } from '@miltiadis/domain';
import type { OverlayData, OverlayFeature } from '@/shared/map-adapter/index.ts';
import type { Measurement } from '../model/measurement.ts';
import { coursePaths } from './course.ts';
import { fillPictureOf } from './fill-pictures.ts';
import { edgesOf, gripsOf } from './figures.ts';
import { MARKER_PX, markerPictureOf } from './marker-pictures.ts';
import { cutAt, marksOf, partOf } from './marks.ts';
import { EDGE_PX, lookOf, type DrawnLabel, type DrawnLook } from './drawn-look.ts';
import { edgeOf, type Palette } from './paints.ts';

export type Position = readonly [number, number];

export const positionOf = ({ lonDeg, latDeg }: Geodetic): Position => [lonDeg, latDeg];

/** What part of a drawing a feature is, so that a part can be shown before another. */
export type Part = 'fill' | 'line' | 'point' | 'label';

export const point = (coordinates: Position) => ({ type: 'Point' as const, coordinates });

/** More than a session has drawings. */
const UNNAMED = 1_000_000;

type Properties = OverlayFeature['properties'];
type Geometry = OverlayFeature['geometry'];

export const feature = (properties: Properties, geometry: Geometry): OverlayFeature => ({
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

/** The part of a line that is there, 0 to 1 of its length. */
interface Shown {
  readonly from: number;
  readonly share: number;
}

/** One line of a drawing with its marks; an edge has no ends, nor has a line whose start is not there. */
function lineFeatures(
  { look }: Measurement,
  { stroke }: DrawnLook,
  path: readonly Geodetic[],
  isEdge: boolean,
  { from, share }: Shown,
  metresPerPx: number,
): readonly OverlayFeature[] {
  const places = partOf(path, from, share);
  if (places.length < 2) return [];
  const { color, edge, px, gapPx, edgePx } = stroke;
  const start = isEdge || from > 0 ? 'none' : look.start;
  const end = isEdge ? 'none' : look.end;
  const { line, filled, open } = marksOf(places, { ...look, start, end }, metresPerPx);
  const all = { part: 'line' satisfies Part, color, edge, edgePx, px, gapPx };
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
  { paint }: Measurement,
  { fill }: DrawnLook,
  edge: readonly Geodetic[],
): readonly OverlayFeature[] {
  if (fill === null || edge.length < 4) return [];
  const { pattern, color, strength } = fill;
  const part: Part = 'fill';
  if (pattern === 'even') return [feature({ part, role: 'fill', color, strength }, areaOf(edge))];
  const picture = fillPictureOf(pattern, paint);
  return [feature({ part, role: 'pattern', picture, strength }, areaOf(edge))];
}

/** Where a text stands to its place. */
type TextRole = 'label' | 'area-label' | 'along-label' | 'text' | 'marker-label' | 'note';

/**
 * A text at `at`, `turnDeg` clockwise from level. Of texts in the same place the one of the least `rank`
 * is shown.
 */
export function written(
  role: TextRole,
  at: Geometry,
  text: string,
  { ink, halo, haloPx, sizePx, isBold, isItalic }: DrawnLabel,
  rank: number,
  turnDeg = 0,
): OverlayFeature {
  return feature(
    {
      part: 'label' satisfies Part,
      role,
      text,
      size: sizePx,
      face: `${isBold ? 'bold' : ''}${isItalic ? 'italic' : ''}`,
      ink,
      halo,
      haloPx,
      turn: turnDeg,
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

export const collection = (features: readonly OverlayFeature[]): OverlayData => ({
  type: 'FeatureCollection',
  features,
});

/** How a drawing is wanted: whole, or as it is while it appears. */
export interface Drawn {
  /** Its label and its figures, as they are written on the map. */
  readonly text: string;
  /** The scale that the marks of its line are as large as they should be at. */
  readonly metresPerPx: number;
  readonly palette: Palette;
  /** Where the line begins to be there, 0 to 1 from its start. */
  readonly from?: number;
  /** Up to where it is there; the head of an arrow is at the tip. */
  readonly share?: number;
  /** How much of all of it is there, 0 to 1. */
  readonly opacity?: number;
  /** How many drawings lie under it. */
  readonly height?: number;
  /** Its colours and widths, where they are on the way from one look to another. */
  readonly seen?: DrawnLook;
}

/** The places that are marked: along a road, where a point mostly lies beside the line, its ends. */
function marked(measurement: Measurement): readonly Geodetic[] {
  if (measurement.shape !== 'roads') return gripsOf(measurement);
  return coursePaths(measurement).flatMap((path) => [...path.slice(0, 1), ...path.slice(-1)]);
}

/** Those of `places` that the lines have come to, where only a part of them is there. */
function reached(
  places: readonly Geodetic[],
  lines: readonly (readonly Geodetic[])[],
  { from, share }: Shown,
): readonly Geodetic[] {
  if (from <= 0 && share >= 1) return places;
  const keyOf = ({ latDeg, lonDeg }: Geodetic): string => `${String(latDeg)} ${String(lonDeg)}`;
  const there = new Set(lines.flatMap((line) => partOf(line, from, share)).map(keyOf));
  return places.filter((place) => there.has(keyOf(place)));
}

/** The words of a note at its second point, and the line to what it points to. */
function noteFeatures(
  { points, paint }: Measurement,
  { label }: DrawnLook,
  { text, palette }: Drawn,
  rank: number,
): readonly OverlayFeature[] {
  const [to, from] = points;
  if (to === undefined || from === undefined) return [];
  const color = paint === null ? palette.ink : palette.paints[paint];
  const stroke = { color, edge: edgeOf(paint, palette), px: 2, gapPx: 0, edgePx: 4 };
  return [
    feature(
      { part: 'line' satisfies Part, role: 'shape', line: 'solid', ...stroke },
      lineOf([from, to]),
    ),
    feature({ part: 'point' satisfies Part, role: 'vertex', color }, point(positionOf(to))),
    // On paper of its own, a text needs no edge.
    written('note', point(positionOf(from)), text, { ...label, haloPx: 0 }, rank),
  ];
}

function markerFeatures(
  { marker, paint }: Measurement,
  { label }: DrawnLook,
  at: Geodetic,
  { text, palette }: Drawn,
  rank: number,
): readonly OverlayFeature[] {
  if (marker === null) return [];
  const { icon, sizePx, number } = marker;
  const place = point(positionOf(at));
  const symbol = {
    part: 'point' satisfies Part,
    role: 'marker',
    picture: markerPictureOf(icon, paint),
    scale: sizePx / MARKER_PX,
    number: icon === 'number' ? String(number) : '',
    size: sizePx * 0.5,
    rank,
    ink: edgeOf(paint, palette),
  };
  return [
    feature(symbol, place),
    ...(text === '' ? [] : [written('marker-label', place, text, label, rank)]),
  ];
}

/** Where the label of a line stands, and as what. */
function lineLabel(
  { labelStyle }: Measurement,
  { label }: DrawnLook,
  course: readonly Geodetic[],
  text: string,
  rank: number,
): OverlayFeature | null {
  const { place } = labelStyle;
  if (place === 'along') return written('along-label', lineOf(course), text, label, rank);
  const at = place === 'middle' ? cutAt(course, 0.5).at(-1) : course.at(-1);
  return at === undefined ? null : written('label', point(positionOf(at)), text, label, rank);
}

/**
 * One drawing but range rings, as features; every one says of which drawing it is (`id`) and what `part`.
 *
 * INVARIANT: it depends on nothing but what it is given, so that any moment of a drawing that appears can
 * be asked for, in any order.
 */
export function drawingFeatures(measurement: Measurement, drawn: Drawn): readonly OverlayFeature[] {
  const { id, kind, points, label, look, extent } = measurement;
  const { text, metresPerPx, palette, from = 0, share = 1, opacity = 1, height = 0 } = drawn;
  // A name of the planner's own goes before a mere length, and what lies higher before what is under it.
  const rank = (label === '' ? UNNAMED : 0) - height;
  const place = points.at(-1);
  if (place === undefined) return [];
  const { seen = lookOf(measurement, palette) } = drawn;
  const named = (features: readonly OverlayFeature[]): readonly OverlayFeature[] =>
    features.map((each) => ({ ...each, properties: { ...each.properties, id, opacity } }));
  if (kind === 'text') {
    const { turnDeg } = measurement.labelStyle;
    return named([written('text', point(positionOf(place)), text, seen.label, rank, turnDeg)]);
  }
  if (kind === 'note') return named(noteFeatures(measurement, seen, drawn, rank));
  if (kind === 'marker') return named(markerFeatures(measurement, seen, place, drawn, rank));
  const edges = edgesOf(measurement);
  // A corridor is told by the line in its middle; of what else covers ground the edge is drawn.
  const isLine = edges.length === 0 || kind === 'corridor';
  const lines = isLine ? coursePaths(measurement) : edges;
  const [first = []] = lines;
  const middle = extent?.kind === 'strip' ? cutAt(coursePaths(measurement)[0] ?? [], 0.5) : [];
  const words = isLine
    ? lineLabel(measurement, seen, first, text, rank)
    : written(
        'area-label',
        point(positionOf(middle.at(-1) ?? middleOf(edges[0]?.slice(1) ?? points))),
        text,
        seen.label,
        rank,
      );
  const { color } = seen.stroke;
  return named([
    ...edges.flatMap((edge) => fillFeatures(measurement, seen, edge)),
    ...lines.flatMap((path) =>
      lineFeatures(measurement, seen, path, !isLine, { from, share }, metresPerPx),
    ),
    ...(look.hasPoints ? reached(marked(measurement), lines, { from, share }) : []).map((at) =>
      feature({ part: 'point' satisfies Part, role: 'vertex', color }, point(positionOf(at))),
    ),
    ...(words === null || text === '' ? [] : [words]),
  ]);
}

/**
 * The drawings of `committed` but its rings, each with the text that `textOf` gives it; the marks of
 * their lines are as large as the scale of `scene` makes them.
 */
export function measureFeatures(
  committed: readonly Measurement[],
  textOf: (measurement: Measurement) => string,
  scene: Omit<Drawn, 'text' | 'height'>,
): OverlayData {
  return collection(
    committed
      .filter(({ kind }) => kind !== 'rings')
      .flatMap((each, height) => drawingFeatures(each, { ...scene, text: textOf(each), height })),
  );
}
