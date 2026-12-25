/**
 * The frames of packs as ground on a Web Mercator map, and which of several gives which part of a tile
 * (M16 plan T03, T04, T10).
 *
 * @remarks
 * Owns: the frame as convex pieces in the square of the world, the box of an overview pack there, and the ground of a tile that is left to each
 * pack by those before it.
 * Does not own: cutting ground (`convex.ts`), the order of the packs or their layers (the caller).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * A frame is a rectangle of its UTM zone, and on the map its sides are bent: by about 165 m in the middle of a
 * side of 100 km. Two packs that touch would show a blank strip of that width between straight sides. So a
 * frame is a few pieces side by side, each as good as straight.
 *
 * INVARIANT: a place belongs to the first pack whose frame holds it. So nothing is drawn twice, and heights,
 * roads and photo of one place come from one pack.
 *
 * UNITS: the square of the world, 0 to 1 eastward and southward, or that of one tile.
 */
import { abs, ceil, max, min, round, sqrt } from '../det-math/exact.ts';
import { log } from '../det-math/exp-log.ts';
import { sin } from '../det-math/trig.ts';
import { InvariantError } from '../core/errors.ts';
import { GeoStatus } from '../geo/transverse-mercator.ts';
import { geodeticFromGridMm, packFrameOf } from '../geo/pack-frame.ts';
import type { ExtentE7 } from '../ports/pack-catalogue.ts';
import type { PackManifest } from '../schemas/pack-manifest-v4.ts';
import { boxShape, cut, type Convex, type SquarePoint } from './convex.ts';
import { TILE_MARGIN } from './join-vector.ts';

/** UNITS: metres that a side may differ from its bent line. */
const NEAR_ENOUGH_M = 2;
/** Of 100 km, the longest side, some nine are needed. */
const MOST_PIECES = 16;
const PI = 3.141592653589793;

type Framed = Pick<PackManifest, 'frame'>;

/** The place on the map of a longitude and latitude in degrees. */
function onMap(lon: number, lat: number): SquarePoint {
  const up = sin((lat * PI) / 180);
  return [(lon + 180) / 360, 0.5 - log((1 + up) / (1 - up)) / (4 * PI)];
}

/** The place on the map of a point of the frame, given in shares of its width and height from the south-west. */
function placer(manifest: Framed): (east: number, north: number) => SquarePoint {
  const frame = packFrameOf(manifest);
  const at = new Float64Array(2);
  return (east, north) => {
    const xMm = round(east * frame.widthM * 1000);
    const yMm = round(north * frame.heightM * 1000);
    // A parsed frame lies in its zone, so a failure here is a bug.
    if (geodeticFromGridMm(frame, xMm, yMm, at) !== GeoStatus.Ok) {
      throw new InvariantError('map.frame-corner');
    }
    return onMap(at[1] ?? 0, at[0] ?? 0);
  };
}

/** Pieces that a side needs, from how far its middle lies off the straight line. */
function piecesFor(
  [from, middle, to]: readonly [SquarePoint, SquarePoint, SquarePoint],
  sideM: number,
): number {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const squared = dx * dx + dy * dy;
  const off = abs(dx * (middle[1] - from[1]) - dy * (middle[0] - from[0])) / squared;
  // Half as long a piece is a quarter as far off.
  return min(MOST_PIECES, max(1, ceil(sqrt((off * sideM) / NEAR_ENOUGH_M))));
}

/** The frame of a pack in the square of the world. */
export function frameGround(manifest: Framed): readonly Convex[] {
  const place = placer(manifest);
  const { widthM, heightM } = manifest.frame;
  const columns = max(
    piecesFor([place(0, 0), place(0.5, 0), place(1, 0)], widthM),
    piecesFor([place(0, 1), place(0.5, 1), place(1, 1)], widthM),
  );
  const rows = max(
    piecesFor([place(0, 0), place(0, 0.5), place(0, 1)], heightM),
    piecesFor([place(1, 0), place(1, 0.5), place(1, 1)], heightM),
  );
  const pieces: Convex[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const [west, east] = [column / columns, (column + 1) / columns];
      const [south, north] = [row / rows, (row + 1) / rows];
      pieces.push([place(west, south), place(east, south), place(east, north), place(west, north)]);
    }
  }
  return pieces;
}

/** The box of an overview pack in the square of the world: its sides are straight on this map. */
export function boxGround({ minLonE7, minLatE7, maxLonE7, maxLatE7 }: ExtentE7): readonly Convex[] {
  const [west, south] = onMap(minLonE7 / 1e7, minLatE7 / 1e7);
  const [east, north] = onMap(maxLonE7 / 1e7, maxLatE7 / 1e7);
  return [boxShape({ west, north, east, south })];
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

/** The packs that have ground in the tile z/x/y; `frames` in the order in which they count. */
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
