/**
 * The Web Mercator tiles of a pack: which tiles cover its box, where they lie in EPSG:3857 and how
 * deep the zooms of a raster go (M1 plan 3.4).
 *
 * @remarks
 * Owns: the tile arithmetic of the raster steps.
 * Does not own: the warping (`dem-tiler.ts`, `imagery-pack.ts`) or the vector zooms (`../config.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * UNITS: metres of EPSG:3857; tile columns count east from 180 degrees west, rows south from the top.
 */
import type { PackManifest } from '@miltiadis/domain';

/** Half the width of the Web Mercator square, in metres. */
const HALF = Math.PI * 6_378_137;

/** The first zoom of the rasters of a pack: a pack of 100 km is 30 pixels wide there. */
export const RASTER_MIN_ZOOM = 5;

/** However coarse its source, a raster goes on to this zoom at least. */
export const LEAST_LAST_ZOOM = 8;

/** The last zoom of any raster archive, which the manifest allows: pixels of 29 mm at latitude 40. */
export const RASTER_MAX_ZOOM = 24;

/**
 * How much finer than its source a tile pixel may be: a source cell is estimated within 1 %, so a
 * pixel within 2 % of the cell counts as not finer.
 */
const CELL_TOLERANCE = 0.98;

/** A rectangle of tiles of one zoom, both ends included. */
export interface TileRange {
  readonly z: number;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

/** The side of a pixel on the ground at `latDeg`, in metres. */
export function pixelMetres(zoom: number, latDeg: number, tileSizePx: 256 | 512): number {
  return (2 * HALF * Math.cos((latDeg * Math.PI) / 180)) / tileSizePx / 2 ** zoom;
}

/**
 * The largest zoom whose pixel is not finer than the source cell, from `LEAST_LAST_ZOOM` on (M1 plan
 * 3.4): 15 for 1 m data and 512-pixel tiles at latitude 39, 11 for 30 m data.
 */
export function maxZoomFor(cellM: number, latDeg: number, tileSizePx: 256 | 512): number {
  let zoom = LEAST_LAST_ZOOM;
  while (
    zoom < RASTER_MAX_ZOOM &&
    pixelMetres(zoom + 1, latDeg, tileSizePx) >= CELL_TOLERANCE * cellM
  ) {
    zoom += 1;
  }
  return zoom;
}

/** The tiles of zoom `z` that touch the box of a pack. */
export function tileRange(extent: PackManifest['extentE7'], z: number): TileRange {
  const count = 2 ** z;
  const clamp = (i: number): number => Math.min(count - 1, Math.max(0, Math.floor(i)));
  const column = (lonE7: number): number => clamp(((lonE7 / 1e7 + 180) / 360) * count);
  const row = (latE7: number): number => {
    const lat = (latE7 / 1e7) * (Math.PI / 180);
    return clamp(((1 - Math.asinh(Math.tan(lat)) / Math.PI) / 2) * count);
  };
  return {
    z,
    minX: column(extent.minLonE7),
    maxX: column(extent.maxLonE7),
    minY: row(extent.maxLatE7),
    maxY: row(extent.minLatE7),
  };
}

/** The outer edges of a range of tiles: [west, south, east, north] in metres. */
export function mercatorBounds(range: TileRange): [number, number, number, number] {
  const span = (2 * HALF) / 2 ** range.z;
  return [
    -HALF + range.minX * span,
    HALF - (range.maxY + 1) * span,
    -HALF + (range.maxX + 1) * span,
    HALF - range.minY * span,
  ];
}
