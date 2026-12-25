/**
 * The frame of a pack as ground on the map (M16 plan T03).
 *
 * @remarks
 * Owns: the frame as convex pieces in the square of the world, and the archives of several packs seen as one.
 * Does not own: cutting ground (`@miltiadis/domain/tiles`) or the cover outside (`style/fragments/frame.ts`).
 * Runs in: Electron renderer. Pure.
 *
 * A frame is a rectangle of its UTM zone, and on the map, which is Web Mercator, its sides are bent: by
 * about 165 m in the middle of a side of 100 km. Two packs that touch would show a blank strip of that
 * width between straight sides. So a frame is a few pieces side by side, each as good as straight.
 */
import {
  geodeticFromGridMm,
  GeoStatus,
  InvariantError,
  packFrameOf,
  type PackLayer,
  type PackManifest,
} from '@miltiadis/domain';
import type { Convex, SquarePoint } from '@miltiadis/domain/tiles';
import { MercatorCoordinate } from 'maplibre-gl';
import { layerOf, type TileLayer } from './pmtiles/pack-ground.ts';
import type { TilePack } from './pmtiles/protocol.ts';
import type { BasePack } from './style/build-style.ts';

/** UNITS: metres that a side may differ from its bent line. */
const NEAR_ENOUGH_M = 2;
/** Of 100 km, the longest side, some nine are needed. */
const MOST_PIECES = 16;

/** The place on the map of a point of the frame, given in shares of its width and height from the south-west. */
function placer(manifest: PackManifest): (east: number, north: number) => SquarePoint {
  const frame = packFrameOf(manifest);
  const at = new Float64Array(2);
  return (east, north) => {
    const xMm = Math.round(east * frame.widthM * 1000);
    const yMm = Math.round(north * frame.heightM * 1000);
    // A parsed frame lies in its zone, so a failure here is a bug.
    if (geodeticFromGridMm(frame, xMm, yMm, at) !== GeoStatus.Ok) {
      throw new InvariantError('map.frame-corner');
    }
    const { x, y } = MercatorCoordinate.fromLngLat([at[1] ?? 0, at[0] ?? 0]);
    return [x, y];
  };
}

/** Pieces that a side needs, from how far its middle lies off the straight line. */
function piecesFor(
  [from, middle, to]: readonly [SquarePoint, SquarePoint, SquarePoint],
  sideM: number,
) {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const length = Math.hypot(dx, dy);
  const off = Math.abs(dx * (middle[1] - from[1]) - dy * (middle[0] - from[0])) / length;
  const offM = (off / length) * sideM;
  // Half as long a piece is a quarter as far off.
  return Math.min(MOST_PIECES, Math.max(1, Math.ceil(Math.sqrt(offM / NEAR_ENOUGH_M))));
}

/** The frame of a pack in the square of the world. */
export function frameGround(manifest: PackManifest): readonly Convex[] {
  const place = placer(manifest);
  const { widthM, heightM } = manifest.frame;
  const columns = Math.max(
    piecesFor([place(0, 0), place(0.5, 0), place(1, 0)], widthM),
    piecesFor([place(0, 1), place(0.5, 1), place(1, 1)], widthM),
  );
  const rows = Math.max(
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

const packs = new WeakMap<PackManifest, TilePack>();

/** A pack as its tiles are read; the same for the same opening. */
export function tilePackOf({ mountId, manifest }: BasePack): TilePack {
  const known = packs.get(manifest);
  if (known?.mountId === mountId) return known;
  const pack = {
    mountId,
    opening: manifest,
    layers: manifest.layers,
    frame: frameGround(manifest),
  };
  packs.set(manifest, pack);
  return pack;
}

/** One layer of all packs on the map: as deep as the deepest. */
export interface Archive extends Pick<PackLayer, 'minZoom' | 'maxZoom' | 'tileSizePx'> {
  readonly key: TileLayer;
}

const isSurface = ({ key }: PackLayer): boolean => key === 'surface';
const KEYS = ['basemap', 'contours', 'elevation', 'imagery', 'raised'] as const;

/** The layers that at least one of `on` has; `raised` only where it is not the bare ground of every pack. */
export function archivesOf(on: readonly BasePack[]): ReadonlyMap<TileLayer, Archive> {
  const found = new Map<TileLayer, Archive>();
  for (const key of KEYS) {
    const layers = on.flatMap(({ manifest }) => layerOf(manifest.layers, key) ?? []);
    const [first] = layers;
    if (first === undefined || (key === 'raised' && !layers.some(isSurface))) continue;
    found.set(key, {
      key,
      tileSizePx: first.tileSizePx,
      minZoom: Math.min(...layers.map(({ minZoom }) => minZoom)),
      maxZoom: Math.max(...layers.map(({ maxZoom }) => maxZoom)),
    });
  }
  return found;
}

/** The heights to which the map in 3D raises the ground of `archives`. */
export const raisedOf = (archives: ReturnType<typeof archivesOf>): Archive | undefined =>
  archives.get('raised') ?? archives.get('elevation');
