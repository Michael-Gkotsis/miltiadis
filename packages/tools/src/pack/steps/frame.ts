/**
 * Step `frame`: the working zone of the pack, its rectangle snapped to 512 m, the grid figures of the
 * manifest and the WGS 84 box around the rectangle (M1 plan 4.4, 4.9).
 *
 * @remarks
 * Owns: `FrameGeodesy` (what the step takes from `domain`), the frame of an extent and its box.
 * Does not own: zones, the projection, or the convergence fit and the scale error, which are `domain`'s
 * (`geo`); the step is given them.
 * Runs in: Node 24 and 26 only.
 *
 * DETERMINISM: the same extent, zone and `domain` give the same integers: points are taken along the
 * edges at fixed positions, and every result is rounded outward. Test: `frame.test.ts`.
 */
import { DataError, err, ok, type PackManifest, type Result } from '@miltiadis/domain';
import type { PackBuildConfig } from '../config.ts';

/** The rectangle of a pack in its working zone, as the manifest holds it. */
export type Frame = PackManifest['frame'];

/**
 * The geodesy of `domain` that the step needs, with the signatures of M1 plan 7.1. A status of 0 is
 * success (`GeoStatus.Ok`).
 */
export interface FrameGeodesy {
  /** The UTM zone of a position, with the exceptions of the zone rules. */
  readonly utmZoneOf: (position: {
    readonly latDeg: number;
    readonly lonDeg: number;
  }) => { readonly ok: true; readonly value: number } | { readonly ok: false };
  /** UNITS: `out` is [easting m, northing m, convergence rad, point scale]. */
  readonly tmForward: (
    lon0Deg: number,
    south: boolean,
    latDeg: number,
    lonDeg: number,
    out: Float64Array,
  ) => number;
  /** UNITS: `out` is [latitude deg, longitude deg, convergence rad, point scale]. */
  readonly tmInverse: (
    lon0Deg: number,
    south: boolean,
    eastingM: number,
    northingM: number,
    out: Float64Array,
  ) => number;
  /** The convergence fit and the largest scale error over the frame (M1 plan 4.4). */
  readonly fitGrid: (frame: Frame) => PackManifest['grid'];
}

/** What the step makes. */
export interface PackFraming {
  readonly frame: Frame;
  readonly grid: PackManifest['grid'];
  readonly extentE7: PackManifest['extentE7'];
}

/** The frame's origin and sides are multiples of this (M1 plan 3.2). */
const LATTICE_M = 512;

/** UTM coordinates of the pack fit 32 bits in millimetres, with room to spare (M1 plan 4.4). */
const MAX_SIDE_M = 100_000;

/** The points taken along one edge, besides its first: an edge is a curve in the other system. */
const EDGE_STEPS = 64;

/** The central meridian of a UTM zone, in degrees. */
const centralMeridian = (zone: number): number => zone * 6 - 183;

/** `0, 1/n, ... 1`, and `also` when it lies between: where a line of the other system turns. */
function positions(from: number, to: number, also: number): number[] {
  const all = Array.from(
    { length: EDGE_STEPS + 1 },
    (_, i) => from + ((to - from) * i) / EDGE_STEPS,
  );
  return also > from && also < to ? [...all, also] : all;
}

/** The smallest and largest of each of two coordinates. */
class Bounds {
  minX = Infinity;
  minY = Infinity;
  maxX = -Infinity;
  maxY = -Infinity;

  add(x: number, y: number): void {
    this.minX = Math.min(this.minX, x);
    this.minY = Math.min(this.minY, y);
    this.maxX = Math.max(this.maxX, x);
    this.maxY = Math.max(this.maxY, y);
  }
}

function invalid(code: string, message: string): Result<never, DataError> {
  return err(new DataError(code, { field: 'extent' }, { message: `extent: ${message}` }));
}

/** The frame, grid figures and WGS 84 box of the extent of `config`. */
export function frame(
  config: PackBuildConfig,
  geodesy: FrameGeodesy,
): Result<PackFraming, DataError> {
  const { minLon, minLat, maxLon, maxLat } = config.extent;
  const centre = { latDeg: (minLat + maxLat) / 2, lonDeg: (minLon + maxLon) / 2 };
  let zone: number;
  if (config.utmZone === 'auto') {
    const found = geodesy.utmZoneOf(centre);
    if (!found.ok) return invalid('pack.extent-out-of-zone', 'its centre lies in no UTM zone');
    zone = found.value;
  } else {
    zone = config.utmZone;
  }
  const lon0 = centralMeridian(zone);
  const south = centre.latDeg < 0;
  const out = new Float64Array(4);

  // The box in the zone. Along a parallel the northing turns at the central meridian.
  const grid = new Bounds();
  const corners = [
    ...positions(minLon, maxLon, lon0).flatMap((lon) => [
      [minLat, lon],
      [maxLat, lon],
    ]),
    ...positions(minLat, maxLat, 0).flatMap((lat) => [
      [lat, minLon],
      [lat, maxLon],
    ]),
  ];
  for (const [lat = 0, lon = 0] of corners) {
    if (geodesy.tmForward(lon0, south, lat, lon, out) !== 0) {
      return invalid('pack.extent-out-of-zone', `it does not lie near zone ${String(zone)}`);
    }
    grid.add(out[0] ?? 0, out[1] ?? 0);
  }
  const originEastingM = Math.floor(grid.minX / LATTICE_M) * LATTICE_M;
  const originNorthingM = Math.floor(grid.minY / LATTICE_M) * LATTICE_M;
  const made: Frame = {
    utmZone: zone,
    hemisphere: south ? 'S' : 'N',
    originEastingM,
    originNorthingM,
    widthM: Math.ceil(grid.maxX / LATTICE_M) * LATTICE_M - originEastingM,
    heightM: Math.ceil(grid.maxY / LATTICE_M) * LATTICE_M - originNorthingM,
  };
  if (made.widthM > MAX_SIDE_M || made.heightM > MAX_SIDE_M) {
    return invalid('pack.extent-too-large', 'a side of the pack is over 100 km');
  }

  // The frame back in WGS 84: along a line of constant northing the latitude turns at the central
  // meridian, whose easting is 500 km.
  const geodetic = new Bounds();
  const east = originEastingM + made.widthM;
  const north = originNorthingM + made.heightM;
  const edges = [
    ...positions(originEastingM, east, 500_000).flatMap((e) => [
      [e, originNorthingM],
      [e, north],
    ]),
    ...positions(originNorthingM, north, 0).flatMap((n) => [
      [originEastingM, n],
      [east, n],
    ]),
  ];
  for (const [easting = 0, northing = 0] of edges) {
    if (geodesy.tmInverse(lon0, south, easting, northing, out) !== 0) {
      return invalid('pack.extent-out-of-zone', `it does not lie near zone ${String(zone)}`);
    }
    geodetic.add(out[1] ?? 0, out[0] ?? 0);
  }
  return ok({
    frame: made,
    grid: geodesy.fitGrid(made),
    extentE7: {
      minLonE7: Math.floor(geodetic.minX * 1e7),
      minLatE7: Math.floor(geodetic.minY * 1e7),
      maxLonE7: Math.ceil(geodetic.maxX * 1e7),
      maxLatE7: Math.ceil(geodetic.maxY * 1e7),
    },
  });
}
