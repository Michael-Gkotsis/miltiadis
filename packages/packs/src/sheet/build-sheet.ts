/**
 * Puts a map sheet on the ground: from its picture and its place to an archive of map tiles (M15-T06).
 *
 * @remarks
 * Owns: `buildSheet`: the box and the zooms of a sheet, its margin, its see-through white and the warp.
 * Does not own: the fit (`@miltiadis/domain/georef`), cutting tiles (`../raster/tile-archive.ts`), the record
 * of the sheet (the application).
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * GDAL gets places that our own fit has worked out, not the points of the planner: what it makes of them is
 * then the fit that the window showed. Test: `sheet.contract.test.ts`.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  DataError,
  err,
  geodeticFromGrid,
  GeoStatus,
  ok,
  type MapSheet,
  type Result,
  type UserError,
} from '@miltiadis/domain';
import {
  groundPixelM,
  placeSheet,
  type Place,
  type SheetPlacement,
} from '@miltiadis/domain/georef';
import type { Box } from '../from-files/inspect.ts';
import type { GdalRunner } from '../gdal/runner.ts';
import {
  mercatorBounds,
  pixelMetres,
  RASTER_MAX_ZOOM,
  LEAST_LAST_ZOOM,
  tileRange,
} from '../raster/mercator.ts';
import { TILE_PX, writeTileArchive } from '../raster/tile-archive.ts';
import type { OwnPlace, SheetPicture } from './read-sheet.ts';
import { clearerVrt, crsOf, sheetVrt, whiteVrt, type VrtPlace } from './sheet-files.ts';

/** What the planner wants of a sheet. */
export interface SheetWishes extends Pick<MapSheet, 'placed' | 'margin' | 'isWhiteClear'> {
  /** Whether the pack lies south of the equator, where northings have a false northing. */
  readonly isSouth: boolean;
  /** Whether the tiles keep every pixel; false for a photograph, whose file has lost some already. */
  readonly isLossless: boolean;
}

/** What the record of a sheet says of its archive, but for its size and digest. */
export type BuiltSheet = Pick<MapSheet['picture'], 'minZoom' | 'maxZoom' | 'pixelMm' | 'extentE7'>;

/** Places between two corners at which an edge is followed: it is a curve in the other system. */
const EDGE_STEPS = 16;
/** Places along each side that tell GDAL how paper is bent. */
const LATTICE = 5;
/** A sheet as large as a country has points that are wrong. UNITS: degrees. */
const MOST_DEGREES = 12;
/** A pixel of the sheet may be shown this much larger than it is before the next zoom is made too. */
const ZOOM_ROOM = 1.25;

const invalid = (field: string): Result<never, DataError> =>
  err(new DataError('sheet.unusable', { field }));

/** Places along the closed line through `corners`. */
function along(corners: readonly Place[]): Place[] {
  return corners.flatMap(([x, y], i) => {
    const [toX, toY] = corners[(i + 1) % corners.length] ?? [x, y];
    return Array.from({ length: EDGE_STEPS }, (_, step): Place => {
      const share = step / EDGE_STEPS;
      return [x + (toX - x) * share, y + (toY - y) * share];
    });
  });
}

/** How GDAL is told of a place. */
interface GdalPlace {
  readonly place: VrtPlace;
  /** What `gdalwarp` has to be told to read it. */
  readonly args: readonly string[];
  /** The system that `toGround` answers in. */
  readonly crs: string;
  readonly toGround: (place: Place) => Place;
}

function byPoints({ fit, grid }: SheetPlacement, size: Place, isSouth: boolean): GdalPlace {
  const [width, height] = size;
  const steps = fit.model === 'poly2' ? LATTICE : 2;
  const shares = Array.from({ length: steps }, (_, i) => i / (steps - 1));
  const crs = crsOf(grid, isSouth);
  const ties = shares.flatMap((down) =>
    shares.map((across) => {
      const sheet: Place = [across * width, down * height];
      return { sheet, ground: fit.toGrid(sheet) };
    }),
  );
  const order = fit.model === 'poly2' ? '2' : '1';
  const args =
    fit.model === 'projective' ? ['-to', 'SRC_METHOD=GCP_HOMOGRAPHY'] : ['-order', order];
  return { place: { by: 'ties', crs, ties }, args, crs, toGround: fit.toGrid };
}

function byFile({ srs, geoTransform }: Extract<OwnPlace, { by: 'file' }>): GdalPlace {
  const [x0 = 0, xc = 0, xr = 0, y0 = 0, yc = 0, yr = 0] = geoTransform;
  return {
    place: { by: 'transform', srs, geoTransform },
    args: [],
    crs: srs.wkt,
    toGround: ([x, y]) => [x0 + xc * x + xr * y, y0 + yc * x + yr * y],
  };
}

/** The box of places of the grid on WGS 84; null when one of them lies outside the grid. */
function boxOn(
  grid: SheetPlacement['grid'],
  isSouth: boolean,
  places: readonly Place[],
): Box | null {
  const out = new Float64Array(2);
  let [west, south, east, north] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [e, n] of places) {
    if (geodeticFromGrid(grid, e, n, out, isSouth) !== GeoStatus.Ok) return null;
    const [lat = 0, lon = 0] = out;
    [west, east] = [Math.min(west, lon), Math.max(east, lon)];
    [south, north] = [Math.min(south, lat), Math.max(north, lat)];
  }
  return [west, south, east, north];
}

const e7 = ([west, south, east, north]: Box): MapSheet['picture']['extentE7'] => ({
  minLonE7: Math.floor(west * 1e7),
  minLatE7: Math.floor(south * 1e7),
  maxLonE7: Math.ceil(east * 1e7),
  maxLatE7: Math.ceil(north * 1e7),
});

/** The first zoom that shows the pixels of a sheet about as large as they are. */
function lastZoom(pixelM: number, latDeg: number): number {
  let zoom = LEAST_LAST_ZOOM;
  while (zoom < RASTER_MAX_ZOOM && pixelMetres(zoom, latDeg, TILE_PX) > ZOOM_ROOM * pixelM) {
    zoom += 1;
  }
  return zoom;
}

/**
 * Writes the archive `path` of a sheet.
 *
 * @remarks
 * A `DataError` `sheet.unusable` names what is wrong: `placed` for points that give no place, `size` for a
 * sheet that would be as large as a country, `file` for one that shows nothing.
 */
export async function buildSheet(
  picture: SheetPicture,
  wishes: SheetWishes,
  path: string,
  runner: GdalRunner,
  workDir: string,
): Promise<Result<BuiltSheet, UserError | DataError>> {
  const { size, parts, hasAlpha, own } = picture;
  const { placed, margin, isWhiteClear, isSouth, isLossless } = wishes;
  const [width, height] = size;
  const outline: readonly Place[] = margin?.map(
    ({ xMilli, yMilli }) => [xMilli / 1000, yMilli / 1000] as const,
  ) ?? [
    [0, 0],
    [width, 0],
    [width, height],
    [0, height],
  ];

  let gdal: GdalPlace;
  let box: Box | null;
  let pixelM: number;
  if (placed.by === 'points') {
    const found = placeSheet(placed);
    if (!found.ok) return invalid('placed');
    const { fit, grid } = found.value;
    const side = found.value.isSouth ?? isSouth;
    gdal = byPoints(found.value, size, side);
    box = boxOn(grid, side, along(outline).map(fit.toGrid));
    pixelM = groundPixelM(fit, [width / 2, height / 2]);
  } else {
    const stated = own?.by === 'file' ? own : null;
    if (stated === null) return invalid('placed');
    gdal = byFile(stated);
    ({ box } = stated);
    pixelM = ((box[3] - box[1]) * 111_195) / height;
  }
  if (box?.every(Number.isFinite) !== true) return invalid('placed');
  if (box[2] - box[0] > MOST_DEGREES || box[3] - box[1] > MOST_DEGREES) return invalid('size');

  const zoom = lastZoom(pixelM, (box[1] + box[3]) / 2);
  const extentE7 = e7(box);
  const range = tileRange(extentE7, zoom);

  const file = (name: string): string => join(workDir, name);
  const colours = { size, parts, hasAlpha, alphaPath: null };
  let alphaPath: string | null = null;
  if (isWhiteClear) {
    const plain = file('colours.vrt');
    writeFileSync(plain, sheetVrt({ ...colours, place: null }));
    alphaPath = file('white.vrt');
    writeFileSync(alphaPath, whiteVrt(plain, size));
    if (hasAlpha) {
      const both = file('clear.vrt');
      writeFileSync(both, clearerVrt(plain, alphaPath, size));
      alphaPath = both;
    }
  }
  const sheet = file('sheet.vrt');
  writeFileSync(sheet, sheetVrt({ ...colours, alphaPath, place: gdal.place }));
  const cut: string[] = [];
  if (margin !== null) {
    const ring = along(outline).map(gdal.toGround);
    const text = [...ring, ...ring.slice(0, 1)].map(([x, y]) => `${String(x)} ${String(y)}`);
    cut.push('-cutline', `POLYGON((${text.join(',')}))`, '-cutline_srs', gdal.crs);
  }
  const warped = file('placed.vrt');
  const tiles = [range.maxX - range.minX + 1, range.maxY - range.minY + 1];
  const warp = await runner.run('gdalwarp', [
    ...['-q', '-overwrite', '-of', 'VRT', '-r', 'cubic', ...gdal.args, ...cut],
    ...['-t_srs', 'EPSG:3857', '-te', ...mercatorBounds(range).map(String)],
    ...['-ts', ...tiles.map((count) => String(count * TILE_PX)), '-dstalpha', sheet, warped],
  ]);
  if (!warp.ok) return warp;
  const count = await writeTileArchive(runner, {
    picture: warped,
    folder: file('tiles'),
    path,
    name: 'sheet',
    format: 'webp',
    isLossless,
    resampling: 'cubic',
    extentE7,
    zooms: { min: LEAST_LAST_ZOOM, max: zoom },
  });
  if (!count.ok) return count;
  if (count.value === 0) return invalid('file');
  const pixelMm = Math.max(1, Math.round(pixelM * 1000));
  return ok({ minZoom: LEAST_LAST_ZOOM, maxZoom: zoom, pixelMm, extentE7 });
}
