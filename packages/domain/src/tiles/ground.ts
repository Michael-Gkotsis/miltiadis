/**
 * The frames of packs as ground on a Web Mercator map, and which of several gives which part of a tile
 * (M16 plan T03, T04, T10).
 *
 * @remarks
 * Owns: the frame as convex pieces in the square of the world, the box of an overview pack there, and the ground of
 * a tile that is left to each pack by those before it.
 * Does not own: cutting ground (`convex.ts`), the order of the packs or their layers (the caller).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * A frame is a rectangle of its UTM zone, and on the map its sides are bent: by about 165 m in the middle of a
 * side of 100 km. Two packs that touch would show a blank strip of that width between straight sides. So a
 * frame is cut into pieces at round coordinates of its zone: two packs that share a side have the same corners on
 * it, and nothing shows between them. Where only one has a corner, because the other goes on, the strip is less
 * than a pixel wide, also once a road of zoom 15, the deepest there is, is enlarged to zoom 18. Further out a pixel is more ground, so there are fewer corners: thousands of pieces would
 * else be cut out of one coarse tile.
 *
 * INVARIANT: a place belongs to the first pack whose frame holds it. So nothing is drawn twice, and heights,
 * roads and photo of one place come from one pack.
 *
 * UNITS: the square of the world, 0 to 1 eastward and southward, or that of one tile.
 */
import { floor, max } from '../det-math/exact.ts';
import { log } from '../det-math/exp-log.ts';
import { sin } from '../det-math/trig.ts';
import { InvariantError } from '../core/errors.ts';
import { GeoStatus } from '../geo/transverse-mercator.ts';
import { geodeticFromGridMm, packFrameOf } from '../geo/pack-frame.ts';
import type { ExtentE7 } from '../ports/pack-catalogue.ts';
import type { PackManifest } from '../schemas/pack-manifest-v4.ts';
import { boxShape, cut, type Convex, type SquarePoint } from './convex.ts';
import { TILE_MARGIN } from './join-vector.ts';

/** The ground of a pack in the square of the world, as exact as a tile of the zoom `z` shows it. */
export type Ground = (z: number) => readonly Convex[];

/**
 * UNITS: metres of the zone between two corners, at zoom 16 and beyond; twice as many for each two zooms further
 * out, where a pixel is four times as wide. A side that runs east lies some 165 m off a straight line on
 * 100 km, one that runs north less than 20 m, and on a part of it by the square of that part less.
 */
const CORNERS_EVERY = { east: 5000, north: 16_000 } as const;
const FINEST_ZOOM = 16;
const PI = 3.141592653589793;

type Framed = Pick<PackManifest, 'frame'>;

/** The place on the map of a longitude and latitude in degrees. */
function onMap(lon: number, lat: number): SquarePoint {
  const up = sin((lat * PI) / 180);
  return [(lon + 180) / 360, 0.5 - log((1 + up) / (1 - up)) / (4 * PI)];
}

/** Where a side of `lengthM` from the coordinate `originM` has its corners, in metres from its start. */
function cornersOf(originM: number, lengthM: number, everyM: number): readonly number[] {
  const corners = [0];
  for (let at = (floor(originM / everyM) + 1) * everyM - originM; at < lengthM; at += everyM) {
    corners.push(at);
  }
  return [...corners, lengthM];
}

/** The frame of a pack as ground. */
export function frameGround(manifest: Framed): Ground {
  const known = new Map<number, readonly Convex[]>();
  return (z) => {
    const times = 1 << floor(max(0, FINEST_ZOOM - z) / 2);
    const pieces = known.get(times) ?? piecesOf(manifest, times);
    known.set(times, pieces);
    return pieces;
  };
}

/** The frame in pieces, with corners `times` as far apart as the nearest. */
function piecesOf(manifest: Framed, times: number): readonly Convex[] {
  const frame = packFrameOf(manifest);
  const { originEastingM, originNorthingM, widthM, heightM } = manifest.frame;
  const at = new Float64Array(2);
  const place = (eastM: number, northM: number): SquarePoint => {
    // A parsed frame lies in its zone, so a failure here is a bug.
    if (geodeticFromGridMm(frame, eastM * 1000, northM * 1000, at) !== GeoStatus.Ok) {
      throw new InvariantError('map.frame-corner');
    }
    return onMap(at[1] ?? 0, at[0] ?? 0);
  };
  const columns = cornersOf(originEastingM, widthM, CORNERS_EVERY.east * times);
  const rows = cornersOf(originNorthingM, heightM, CORNERS_EVERY.north * times).map((northM) =>
    columns.map((eastM) => place(eastM, northM)),
  );
  return rows.slice(1).flatMap((north, i) => {
    const south = rows[i] ?? north;
    return north.slice(1).map((northEast, j): Convex => {
      const [southWest = northEast, southEast = northEast] = south.slice(j, j + 2);
      return [southWest, southEast, northEast, north[j] ?? northEast];
    });
  });
}

/** The box of an overview pack in the square of the world: its sides are straight on this map. */
export function boxGround({ minLonE7, minLatE7, maxLonE7, maxLatE7 }: ExtentE7): Ground {
  const [west, south] = onMap(minLonE7 / 1e7, minLatE7 / 1e7);
  const [east, north] = onMap(maxLonE7 / 1e7, maxLatE7 / 1e7);
  const box = [boxShape({ west, north, east, south })];
  return () => box;
}

/** A tile with what is drawn over its edges. */
const WIDE_TILE = boxShape({
  west: -TILE_MARGIN,
  north: -TILE_MARGIN,
  east: 1 + TILE_MARGIN,
  south: 1 + TILE_MARGIN,
});
const TILE = boxShape({ west: 0, north: 0, east: 1, south: 1 });

/** What one of several packs has of a tile. */
export interface TileShare {
  /** The position of the pack among those that were asked about. */
  readonly index: number;
  /** Its ground in the square of the tile; `null` for all of it. */
  readonly areas: readonly Convex[] | null;
}

/** The packs that have ground in the tile z/x/y; `frames`, their ground at one zoom, in the order in which they count. */
export function sharesOf(
  frames: readonly (readonly Convex[])[],
  [z, x, y]: readonly [z: number, x: number, y: number],
): readonly TileShare[] {
  const n = 1 << z;
  const shares: TileShare[] = [];
  let left: readonly Convex[] = [WIDE_TILE];
  for (const [index, pieces] of frames.entries()) {
    const frame = pieces.map((piece) =>
      piece.map(([px, py]): SquarePoint => [px * n - x, py * n - y]),
    );
    const { inside, outside } = cut(left, frame);
    if (inside.length === 0) continue;
    const isWhole = shares.length === 0 && cut([TILE], frame).outside.length === 0;
    shares.push({ index, areas: isWhole ? null : inside });
    if (isWhole || outside.length === 0) break;
    left = outside;
  }
  return shares;
}
