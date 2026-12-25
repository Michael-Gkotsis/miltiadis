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
import { PAINT_COLORS } from './paints.ts';
import { pathsOf } from './shape.ts';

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

const feature = (
  role: 'shape' | 'fill' | 'vertex',
  color: string,
  geometry: OverlayFeature['geometry'],
): OverlayFeature => ({ type: 'Feature', properties: { role, color }, geometry });

const colorOf = (paint: Paint | null, otherwise: string): string =>
  paint === null ? otherwise : PAINT_COLORS[paint];

const point = (coordinates: Position) => ({ type: 'Point' as const, coordinates });

const INK = COLORS.dark['paper-ink'];
const LIGHT = COLORS.dark['map-halo'];
const OUTLINE_PX = 1.5;
/** More than a session has drawings. */
const UNNAMED = 1_000_000;

/**
 * A text at `at`, written as `style` says; without a colour of its own it has `ink`. Of texts in the same
 * place the one of the least `rank` is shown.
 */
function written(
  role: 'label' | 'area-label' | 'text',
  at: Position,
  text: string,
  { sizePx, isBold, isItalic, outline, paint, turnDeg }: LabelStyle,
  rank: number,
  ink: string = INK,
): OverlayFeature {
  const properties = {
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
  };
  return { type: 'Feature', properties, geometry: point(at) };
}

/** The middle of the corners of a shape: where an area says its size. */
function middleOf(points: readonly Geodetic[]): Position {
  let lon = 0;
  let lat = 0;
  for (const { lonDeg, latDeg } of points) {
    lon += lonDeg / points.length;
    lat += latDeg / points.length;
  }
  return [lon, lat];
}

const collection = (features: readonly OverlayFeature[]): OverlayData => ({
  type: 'FeatureCollection',
  features,
});

/** The drawings of `committed` but its rings, each with the text that `textOf` gives it. */
export function measureFeatures(
  committed: readonly Measurement[],
  textOf: (measurement: Measurement) => string,
): OverlayData {
  return collection(
    committed
      .filter(({ kind }) => kind !== 'rings')
      .flatMap((measurement) => {
        const { id, kind, points, paint, label, labelStyle, shape } = measurement;
        // A name of the planner's own goes before a mere length, and the newer drawing before the older.
        const rank = (label === '' ? UNNAMED : 0) - id;
        const text = textOf(measurement);
        const place = points.at(-1);
        if (place === undefined) return [];
        if (kind === 'text') {
          return [written('text', positionOf(place), text, labelStyle, rank)];
        }
        const color = colorOf(paint, COLORS.dark.accent);
        const isArea = kind === 'area';
        const paths = isArea ? pathsOf(measurement) : coursePaths(measurement);
        // Along a road the planner's points mostly lie beside it: the ends of the line are marked.
        const corners = (
          shape === 'roads' ? coursePaths(measurement) : pathsOf(measurement)
        ).flatMap((path) => (shape === 'roads' ? [...path.slice(0, 1), ...path.slice(-1)] : path));
        const shapes = paths
          .map((path) => path.map(positionOf))
          .map((path) =>
            isArea
              ? feature('shape', color, {
                  type: 'Polygon',
                  coordinates: [[...path, ...path.slice(0, 1)]],
                })
              : feature('shape', color, { type: 'LineString', coordinates: path }),
          );
        return [
          ...shapes,
          ...corners.map((corner) => feature('vertex', color, point(positionOf(corner)))),
          isArea
            ? written('area-label', middleOf(points), text, labelStyle, rank)
            : written('label', positionOf(paths[0]?.at(-1) ?? place), text, labelStyle, rank),
        ];
      }),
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
          feature('vertex', COLORS.dark['map-key-terrain'], point(positionOf(centre))),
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
    ...(paint === null ? [] : [feature('fill', color, area)]),
    feature('shape', color, { type: 'LineString', coordinates: corners }),
    written(
      'label',
      corners[0] ?? positionOf(centre),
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
  if (kind === 'area') return [[...points, ...points.slice(0, 1)]];
  if (kind !== 'rings') return coursePaths(measurement);
  return points.flatMap((centre) => [
    [centre],
    ...rings.map(({ radiusM }) =>
      ringOf(centre, radiusM).map(([lonDeg, latDeg]) => ({ lonDeg, latDeg })),
    ),
  ]);
}
