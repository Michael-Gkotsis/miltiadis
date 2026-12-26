/**
 * Step `frame`: the working zone of the pack, its rectangle snapped to 512 m, the grid figures of the
 * manifest and the WGS 84 box around the rectangle (M1 plan 4.4, 4.9).
 *
 * @remarks
 * Owns: the choice of the zone, the rectangle that holds an extent, and the extent of a rectangle.
 * Does not own: zones, the projection, the box of a rectangle, the convergence fit and the scale error,
 * which are `domain`'s (`geo`).
 * Runs in: Node 24 and 26 only.
 *
 * DETERMINISM: the same extent, zone and `domain` give the same integers: points are taken along the
 * edges at fixed positions, and the rectangle is rounded outward. Test: `frame.test.ts`.
 */
import {
  DataError,
  err,
  frameExtentE7,
  frameGrid,
  GeoStatus,
  ok,
  type PackManifest,
  packFrameOf,
  type Result,
  tmForward,
  tmInverse,
  utmZoneOf,
} from '@miltiadis/domain';
import type { PackBuildConfig } from '../config.ts';

/** The rectangle of a pack in its working zone, as the manifest holds it. */
export type Frame = PackManifest['frame'];

/** What the step makes. */
export interface PackFraming {
  readonly frame: Frame;
  readonly grid: PackManifest['grid'];
  readonly extentE7: PackManifest['extentE7'];
}

/** The frame's origin and sides are multiples of this (M1 plan 3.2). */
export const LATTICE_M = 512;

/** UTM coordinates of the pack fit 32 bits in millimetres, with room to spare (M1 plan 4.4). */
export const MAX_SIDE_M = 100_000;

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

type Extent = PackBuildConfig['extent'];

/** The bounds of `extent` in the UTM zone `zone`, or null when it does not lie near it. */
export function boundsIn(
  { minLon, minLat, maxLon, maxLat }: Extent,
  zone: number,
  isSouth: boolean,
): Bounds | null {
  const lon0 = centralMeridian(zone);
  const out = new Float64Array(4);
  // Along a parallel the northing turns at the central meridian.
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
    if (tmForward(lon0, isSouth, lat, lon, out) !== GeoStatus.Ok) return null;
    grid.add(out[0] ?? 0, out[1] ?? 0);
  }
  return grid;
}

/**
 * Whether a place of `frame`, in metres from its south-west corner, lies in `extent`, which the frame
 * rounds up.
 */
export function isInside(
  { minLon, minLat, maxLon, maxLat }: Extent,
  { originEastingM, originNorthingM, utmZone, hemisphere }: Frame,
): (eastM: number, northM: number) => boolean {
  const out = new Float64Array(4);
  const lon0 = centralMeridian(utmZone);
  return (eastM, northM) => {
    const [easting, northing] = [originEastingM + eastM, originNorthingM + northM];
    if (tmInverse(lon0, hemisphere === 'S', easting, northing, out) !== GeoStatus.Ok) return false;
    const [lat = 0, lon = 0] = out;
    return lon >= minLon && lon <= maxLon && lat >= minLat && lat <= maxLat;
  };
}

/** Metres that `extentOf` stays inside the frame: far below the lattice, far above any rounding. */
const INSIDE_M = 5;
/** Nearer than this to the wanted edge is near enough. */
const CLOSE_M = 0.01;

/**
 * An area whose frame is `wanted` again. The WGS 84 box of a frame is larger than the frame, because the two
 * are turned against each other: its own frame would grow by a step on some sides.
 *
 * @param wanted - The frame of a pack.
 * @param start - The WGS 84 box of the frame, which is moved until its bounds are those of the frame.
 */
export function extentOf(wanted: Frame, start: Extent): Extent {
  const { originEastingM: west, originNorthingM: south, widthM, heightM } = wanted;
  const degreesUp = 1 / 111_195;
  const degreesAcross = degreesUp / Math.cos((((start.minLat + start.maxLat) / 2) * Math.PI) / 180);
  let extent = start;
  // Each round leaves the part of an error by which the axes are turned: a few hundredths.
  for (let round = 0; round < 12; round += 1) {
    const now = boundsIn(extent, wanted.utmZone, wanted.hemisphere === 'S');
    if (now === null) return start;
    const off = [
      west + INSIDE_M - now.minX,
      south + INSIDE_M - now.minY,
      west + widthM - INSIDE_M - now.maxX,
      south + heightM - INSIDE_M - now.maxY,
    ] as const;
    if (off.every((metres) => Math.abs(metres) < CLOSE_M)) break;
    extent = {
      minLon: extent.minLon + off[0] * degreesAcross,
      minLat: extent.minLat + off[1] * degreesUp,
      maxLon: extent.maxLon + off[2] * degreesAcross,
      maxLat: extent.maxLat + off[3] * degreesUp,
    };
  }
  return extent;
}

/** The frame, grid figures and WGS 84 box of the extent of `config`. */
export function frame(
  config: Pick<PackBuildConfig, 'extent' | 'utmZone'>,
): Result<PackFraming, DataError> {
  const { minLon, minLat, maxLon, maxLat } = config.extent;
  const centre = { latDeg: (minLat + maxLat) / 2, lonDeg: (minLon + maxLon) / 2 };
  let zone: number;
  if (config.utmZone === 'auto') {
    const found = utmZoneOf(centre);
    if (!found.ok) return invalid('pack.extent-out-of-zone', 'its centre lies in no UTM zone');
    zone = found.value;
  } else {
    zone = config.utmZone;
  }
  const south = centre.latDeg < 0;
  const grid = boundsIn(config.extent, zone, south);
  if (grid === null) {
    return invalid('pack.extent-out-of-zone', `it does not lie near zone ${String(zone)}`);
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

  const packFrame = packFrameOf({ frame: made });
  const extentE7 = frameExtentE7(packFrame);
  const figures = frameGrid(packFrame);
  if (!extentE7.ok || !figures.ok) {
    return invalid('pack.extent-out-of-zone', `it does not lie near zone ${String(zone)}`);
  }
  return ok({ frame: made, grid: figures.value, extentE7: extentE7.value });
}

/** The EPSG code of the frame's zone on WGS 84. */
export const utmEpsg = (frame: Pick<Frame, 'utmZone' | 'hemisphere'>): string =>
  `EPSG:${String((frame.hemisphere === 'N' ? 32600 : 32700) + frame.utmZone)}`;
