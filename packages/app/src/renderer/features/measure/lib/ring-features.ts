/**
 * Range rings as the GeoJSON features of their overlay (M1 plan 8).
 *
 * @remarks
 * Owns: the circle of a ring, its area down to the next smaller and where its text stands.
 * Does not own: the other drawings (`features.ts`), the layers (`overlay-layers.ts`) or the text (the caller's).
 * Runs in: Electron renderer.
 */
import { geodesicDirect, trueBearingFromDegrees, type Geodetic } from '@miltiadis/domain';
import type { OverlayData, OverlayFeature } from '@/shared/map-adapter/index.ts';
import type { Measurement, Ring } from '../model/measurement.ts';
import { labelLookOf, type DrawnLabel } from './drawn-look.ts';
import {
  collection,
  feature,
  point,
  positionOf,
  written,
  type Part,
  type Position,
} from './features.ts';
import { partOf } from './marks.ts';
import type { Palette } from './paints.ts';

/** Enough corners that a ring of the largest radius still reads as a circle. */
const RING_CORNERS = 96;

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

/** A ring as it is wanted: whole, or as it is while it appears. */
export interface DrawnRing {
  readonly text: string;
  readonly color: string;
  /** How far its circle has come, 0 to 1 of its radius. */
  readonly grown?: number;
  /** The part of its circle that is there, 0 to 1 from north and clockwise. */
  readonly from?: number;
  readonly share?: number;
  readonly opacity?: number;
}

export const ringColor = ({ paint }: Pick<Ring, 'paint'>, palette: Palette): string =>
  paint === null ? palette.ring : palette.paints[paint];

/** The rings of one drawing round each of its centres, each as `drawnOf` gives it. */
export function ringsOfOne(
  { id, points, rings, labelStyle }: Measurement,
  drawnOf: (ring: Ring, index: number) => DrawnRing,
  palette: Palette,
): readonly OverlayFeature[] {
  const label = labelLookOf(labelStyle, palette, palette.ringInk);
  const drawn = rings.map((ring, index) => ({ ring, as: drawnOf(ring, index) }));
  // The centre is there with the first of them.
  const opacity = drawn.reduce((most, { as }) => Math.max(most, as.opacity ?? 1), 0);
  return points
    .flatMap((centre) => [
      ...drawn.flatMap(({ ring, as }) => ringOfAll(centre, ring, rings, as, label)),
      feature({ part: 'point' satisfies Part, role: 'vertex', opacity }, point(positionOf(centre))),
    ])
    .map((each) => ({ ...each, properties: { ...each.properties, id } }));
}

/** The rings of `committed`, each circle with the text that `textOf` gives it. */
export function ringFeatures(
  committed: readonly Measurement[],
  textOf: (ring: Ring) => string,
  palette: Palette,
): OverlayData {
  const drawnOf = (ring: Ring): DrawnRing => ({
    text: textOf(ring),
    color: ringColor(ring, palette),
  });
  return collection(
    committed
      .filter(({ kind }) => kind === 'rings')
      .flatMap((each) => ringsOfOne(each, drawnOf, palette)),
  );
}

/** One of `rings`: its circle, its text and, if it has a paint, its area down to the next smaller. */
function ringOfAll(
  centre: Geodetic,
  { radiusM, paint }: Ring,
  rings: readonly Ring[],
  { text, color, grown = 1, from = 0, share = 1, opacity = 1 }: DrawnRing,
  label: DrawnLabel,
): readonly OverlayFeature[] {
  if (opacity <= 0 || grown <= 0) return [];
  const corners = ringOf(centre, radiusM * grown);
  const isWhole = from <= 0 && share >= 1;
  const places = corners.map(([lonDeg, latDeg]) => ({ lonDeg, latDeg }));
  const line = isWhole ? corners : partOf(places, from, share).map(positionOf);
  const inner = Math.max(0, ...rings.map((ring) => ring.radiusM).filter((r) => r < radiusM));
  const hole = inner === 0 ? [] : [ringOf(centre, inner).toReversed()];
  const area = { type: 'Polygon' as const, coordinates: [corners, ...hole] };
  return [
    // While it grows it has no area until it has passed the next smaller, nor before its line is closed.
    ...(paint === null || !isWhole || radiusM * grown <= inner
      ? []
      : [feature({ part: 'fill' satisfies Part, role: 'fill', color }, area)]),
    ...(line.length < 2
      ? []
      : [
          feature(
            { part: 'line' satisfies Part, role: 'shape', color },
            { type: 'LineString', coordinates: line },
          ),
        ]),
    ...(text === ''
      ? []
      : [written('label', point(corners[0] ?? positionOf(centre)), text, label, -radiusM)]),
  ].map((each) => ({ ...each, properties: { ...each.properties, opacity } }));
}
