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
import type { Measurement } from '../model/measurement.ts';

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
  role: 'shape' | 'vertex' | 'label' | 'area-label',
  geometry: OverlayFeature['geometry'],
  text = '',
): OverlayFeature => ({ type: 'Feature', properties: { role, text }, geometry });

const point = (coordinates: Position) => ({ type: 'Point' as const, coordinates });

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

/**
 * The lines and areas of `committed`, each with the text that `textOf` gives it. The one of
 * `openId`, whose readout chip stands open beside it, has no label: it would show from under the chip.
 */
export function measureFeatures(
  committed: readonly Measurement[],
  textOf: (measurement: Measurement) => string,
  openId: number | null = null,
): OverlayData {
  return collection(
    committed
      .filter(({ kind }) => kind !== 'rings')
      .flatMap((measurement) => {
        const { kind, points } = measurement;
        const corners = points.map(positionOf);
        const isArea = kind === 'area';
        const shape = isArea
          ? feature('shape', {
              type: 'Polygon',
              coordinates: [[...corners, ...corners.slice(0, 1)]],
            })
          : feature('shape', { type: 'LineString', coordinates: corners });
        const end = corners.at(-1) ?? [0, 0];
        const drawn = [shape, ...corners.map((corner) => feature('vertex', point(corner)))];
        if (measurement.id === openId) return drawn;
        const role = isArea ? 'area-label' : 'label';
        return [
          ...drawn,
          feature(role, point(isArea ? middleOf(points) : end), textOf(measurement)),
        ];
      }),
  );
}

/** The rings of `committed`, each circle with the text that `textOf` gives its radius. */
export function ringFeatures(
  committed: readonly Measurement[],
  textOf: (radiusM: number) => string,
): OverlayData {
  return collection(
    committed
      .filter(({ kind }) => kind === 'rings')
      .flatMap(({ points, radiiM }) =>
        points.flatMap((centre) => [
          feature('vertex', point(positionOf(centre))),
          ...radiiM.flatMap((radiusM) => {
            const corners = ringOf(centre, radiusM);
            return [
              feature('shape', { type: 'LineString', coordinates: corners }),
              feature('label', point(corners[0] ?? positionOf(centre)), textOf(radiusM)),
            ];
          }),
        ]),
      ),
  );
}
