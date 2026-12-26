/**
 * The points of a map sheet as a file, out of a finished sheet and into one that is being placed (M15-T08).
 *
 * @remarks
 * Owns: `pointsFile` and `readPointsFile`: the grid by its number in the EPSG register, and points that were
 * put on a drawing of another sharpness.
 * Does not own: the form of the file (`@miltiadis/domain/georef`) or choosing and saving it (`../ui`).
 * Runs in: Electron renderer, without the DOM.
 */
import type { MapSheet } from '@miltiadis/domain';
import { readQgisPoints, writeQgisPoints, type Place } from '@miltiadis/domain/georef';
import type { GridChoice, PointDoubt, SheetPoint } from './sheet-points.ts';

const GREEK_GRID = 2100;
const WGS84_DEGREES = 4326;
/** The numbers of the UTM zones, to which that of the zone is added. */
const UTM = { north: 32_600, south: 32_700, ed50: 23_000 } as const;
const MOST_ZONES = 60;
/** The register has ED50 for the zones of Europe only. */
const isEd50Zone = (zone: number): boolean => zone >= 28 && zone <= 38;

/** The number of that grid; null for one that the register does not have. */
export function epsgOf({ id, utmZone }: GridChoice, isSouth: boolean): number | null {
  const zone = utmZone ?? 0;
  switch (id) {
    case 'ggrs87-tm87':
      return GREEK_GRID;
    case 'wgs84-geo':
      return WGS84_DEGREES;
    case 'ed50-utm':
      return !isSouth && isEd50Zone(zone) ? UTM.ed50 + zone : null;
    case 'wgs84-utm':
    case 'pack-frame':
      return (isSouth ? UTM.south : UTM.north) + zone;
  }
}

/** The grid with that number; null for one that no sheet of a pack on this side of the equator can have. */
export function gridOfEpsg(epsg: number | null, isSouth: boolean): GridChoice | null {
  if (epsg === GREEK_GRID) return { id: 'ggrs87-tm87', utmZone: null };
  if (epsg === WGS84_DEGREES) return { id: 'wgs84-geo', utmZone: null };
  const zoneFrom = (first: number): number | null => {
    const zone = (epsg ?? 0) - first;
    return zone >= 1 && zone <= MOST_ZONES ? zone : null;
  };
  const utmZone = zoneFrom(isSouth ? UTM.south : UTM.north);
  if (utmZone !== null) return { id: 'wgs84-utm', utmZone };
  const ed50Zone = zoneFrom(UTM.ed50);
  return !isSouth && ed50Zone !== null && isEd50Zone(ed50Zone)
    ? { id: 'ed50-utm', utmZone: ed50Zone }
    : null;
}

/**
 * The points of `sheet` as a file that QGIS reads too; null for one that was not placed by points. `isSouth`
 * is the side of the equator of its pack, which counts the northings of the sheet.
 */
export function pointsFile({ placed, file }: MapSheet, isSouth: boolean): Uint8Array | null {
  if (placed.by === 'file') return null;
  const units = placed.grid === 'wgs84-geo' ? 1e8 : 1000;
  const text = writeQgisPoints({
    points: placed.points.map(({ at, east, north, isUsed }) => ({
      sheet: [at.xMilli / 1000, at.yMilli / 1000],
      grid: [east / units, north / units],
      isUsed,
    })),
    epsg: epsgOf({ id: placed.grid, utmZone: placed.utmZone }, isSouth),
    size: [file.widthPx, file.heightPx],
  });
  return new TextEncoder().encode(text);
}

/** The points of a file, as they belong on the sheet of the window. */
export interface TakenPoints {
  readonly points: readonly SheetPoint[];
  /** Null when the file names no grid that a sheet can have: the planner has to say it. */
  readonly grid: GridChoice | null;
  readonly doubts: readonly PointDoubt[];
}

/** Whether a drawing of `to` pixels can be the page of `from` pixels: the sides of both are rounded to whole ones. */
function isSamePage([width, height]: Place, [toWidth, toHeight]: Place): boolean {
  const scale = toWidth / width;
  return Math.abs(toHeight - height * scale) <= (1 + scale) * (1 + height / width);
}

/** Reads `content` for a sheet of `size`; `no-points` for another file, `other-sheet` for one of another shape. */
export function readPointsFile(
  content: string,
  size: Place,
  isSouth: boolean,
): TakenPoints | 'no-points' | 'other-sheet' {
  const found = readQgisPoints(content);
  if (found === null) return 'no-points';
  const from = found.size ?? size;
  if (!isSamePage(from, size)) return 'other-sheet';
  const [across, down] = [size[0] / from[0], size[1] / from[1]];
  const grid = gridOfEpsg(found.epsg, isSouth);
  return {
    points: found.points.map(({ sheet: [x, y], grid: [e, n], isUsed }, i) => {
      const isDegrees = Math.abs(e) <= 180 && Math.abs(n) <= 90;
      const text = isDegrees ? `${String(n)}, ${String(e)}` : `${String(e)} ${String(n)}`;
      const said = { by: 'text', text, isSuggested: false } as const;
      return { id: i + 1, at: [x * across, y * down], said, isUsed };
    }),
    grid,
    doubts: [
      ...(grid === null ? ['grid' as const] : []),
      ...(found.size === null ? ['size' as const] : []),
    ],
  };
}
