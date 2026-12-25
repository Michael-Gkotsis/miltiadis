/**
 * The coordinate systems a planner can read, type and draw: the closed list of map sheet grids, and the
 * three systems of the coordinate reference setting (M1 plan 4.13, 7.6; tasks M01-T28 and M01-T39).
 *
 * @remarks
 * Owns: `SheetGrid` with its conversions from and to WGS 84, `REFERENCE_SYSTEMS` with their names, and the
 * text of a position in one of them.
 * Does not own: reading a text (`coordinate-text.ts`); the lines of a grid on the map (`mgrs-grid.ts`); the
 * datums and the accuracy of their transformations (`datum.ts`); wording for people beyond the short name.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * INVARIANT: every position that enters or leaves this module is on WGS 84, and coordinates are in the
 * system that the caller names. The map, the packs and the measuring tools hold nothing else.
 *
 * DETERMINISM: `det-math` in one fixed order. Test: `geo.golden.test.ts`.
 */
import { err, ok, type Result } from '../core/result.ts';
import { round } from '../det-math/exact.ts';
import { DATUMS, datumFromWgs84, wgs84FromDatum, type DatumId } from './datum.ts';
import { isPosition, normalizeLongitude, type Geodetic, type GeoError } from './geodetic.ts';
import { CELL_M, mgrsOnGrid, mgrsToText, type MgrsRef } from './mgrs.ts';
import {
  GeoStatus,
  GREEK_GRID,
  tmForward,
  tmInverse,
  UTM_ED50,
  UTM_WGS84,
  type TmGrid,
} from './transverse-mercator.ts';
import { centralMeridianOf, utmZoneOf, type UtmZone } from './utm.ts';

/**
 * The grids that a map sheet can bear: degrees on WGS 84, UTM on WGS 84, UTM on ED50 (EPSG:23034 and
 * 23035), the Greek Grid TM87 (EPSG:2100), and the forced zone of the terrain pack, for a sheet whose grid
 * is unknown.
 */
export type SheetGridId = 'wgs84-geo' | 'wgs84-utm' | 'ed50-utm' | 'ggrs87-tm87' | 'pack-frame';

/** One grid of a map sheet. Make it with `sheetGrid`. */
export interface SheetGrid {
  readonly id: SheetGridId;
  /** The zone that the sheet is drawn in; null for each point's true zone, and for a grid without zones. */
  readonly utmZone: UtmZone | null;
  /** The accuracy that EPSG states for the transformation of the datum to WGS 84; 0 on WGS 84. */
  readonly accuracyMm: number;
}

/** What a grid is made of. */
export interface GridDefinition {
  readonly datum: DatumId;
  /** The projection; null for a grid of degrees. */
  readonly tm: TmGrid | null;
  /** The only central meridian; null for a grid with the zones of UTM, or without a projection. */
  readonly lon0Deg: number | null;
}

/** The definition of each grid. */
export const GRID_DEFINITIONS: Readonly<Record<SheetGridId, GridDefinition>> = {
  'wgs84-geo': { datum: 'wgs84', tm: null, lon0Deg: null },
  'wgs84-utm': { datum: 'wgs84', tm: UTM_WGS84, lon0Deg: null },
  'ed50-utm': { datum: 'ed50', tm: UTM_ED50, lon0Deg: null },
  'ggrs87-tm87': { datum: 'ggrs87', tm: GREEK_GRID, lon0Deg: 24 },
  'pack-frame': { datum: 'wgs84', tm: UTM_WGS84, lon0Deg: null },
};

/** UNITS: [0] latitude and [1] longitude on the datum of a grid, degrees. */
const degrees = new Float64Array(2);

/** UNITS: the layouts of `tmForward` and `tmInverse`. */
const scratch = new Float64Array(4);

/** The grid with this name; a zone given to a grid without zones is dropped. */
export function sheetGrid(id: SheetGridId, utmZone: UtmZone | null = null): SheetGrid {
  const { datum, tm, lon0Deg } = GRID_DEFINITIONS[id];
  const hasZones = tm !== null && lon0Deg === null;
  return {
    id,
    utmZone: hasZones ? utmZone : null,
    accuracyMm: DATUMS[datum].accuracyM * 1000,
  };
}

/**
 * Projects degrees on the grid's own datum into the grid. The layout, the answers and the zones are those
 * of `gridFromGeodetic`.
 */
export function gridFromDegrees(
  grid: SheetGrid,
  latDeg: number,
  lonDeg: number,
  out: Float64Array,
): GeoStatus {
  if (!isPosition(latDeg, lonDeg)) return GeoStatus.Range;
  const { tm, lon0Deg } = GRID_DEFINITIONS[grid.id];
  if (tm === null) {
    out[0] = normalizeLongitude(lonDeg);
    out[1] = latDeg;
    return GeoStatus.Ok;
  }
  let meridian = lon0Deg;
  if (meridian === null) {
    const zone = grid.utmZone === null ? utmZoneOf({ latDeg, lonDeg }) : ok(grid.utmZone);
    if (!zone.ok) return GeoStatus.Range;
    meridian = centralMeridianOf(zone.value);
  }
  const status = tmForward(meridian, latDeg < 0, latDeg, lonDeg, scratch, tm);
  if (status !== GeoStatus.Ok) return status;
  out[0] = scratch[0] ?? 0; // SAFETY: `scratch` has four elements
  out[1] = scratch[1] ?? 0;
  return GeoStatus.Ok;
}

/**
 * Finds the coordinates of a WGS 84 position in the grid of a sheet.
 *
 * @remarks
 * A grid whose `utmZone` is null takes the true zone of the position on its own datum. A northing south of
 * the equator holds the false northing, 10,000,000 m. The caller owns `out`, which has at least two
 * elements and is unchanged unless the answer is `Ok`.
 *
 * UNITS: `out` is [0] easting and [1] northing in metres; for `wgs84-geo` [0] longitude and [1] latitude
 * in degrees.
 *
 * DETERMINISM: see the module header.
 *
 * @returns `Range` for numbers that are no position of the grid; `OutOfArea` where the datum is not used;
 *   `OutOfZone` more than 6 degrees from the central meridian.
 */
export function gridFromGeodetic(
  grid: SheetGrid,
  latDeg: number,
  lonDeg: number,
  out: Float64Array,
): GeoStatus {
  const status = datumFromWgs84(GRID_DEFINITIONS[grid.id].datum, latDeg, lonDeg, degrees);
  if (status !== GeoStatus.Ok) return status;
  // SAFETY: `degrees` has two elements, so `?? 0` never applies.
  return gridFromDegrees(grid, degrees[0] ?? 0, degrees[1] ?? 0, out);
}

/**
 * Finds the WGS 84 position of coordinates in the grid of a sheet.
 *
 * @remarks
 * The caller owns `out`, which has at least two elements and holds a result only when the answer is `Ok`.
 * `isSouth` says that a zone of UTM is meant south of the equator, where northings have a false northing.
 *
 * UNITS: `x` and `y` are laid out as `gridFromGeodetic` writes them; `out` is [0] latitude and [1]
 * longitude in degrees.
 *
 * DETERMINISM: see the module header.
 *
 * @returns `Range` for coordinates that no position near the grid has; `OutOfZone` as `gridFromGeodetic`,
 *   and for a grid with zones whose `utmZone` is null; `OutOfArea` where the datum is not used.
 */
export function geodeticFromGrid(
  grid: SheetGrid,
  x: number,
  y: number,
  out: Float64Array,
  isSouth = false,
): GeoStatus {
  const { datum, tm, lon0Deg } = GRID_DEFINITIONS[grid.id];
  if (tm === null) return wgs84FromDatum(datum, y, x, out);
  if (lon0Deg !== null) return geodeticFromTm(datum, tm, lon0Deg, false, x, y, out);
  if (grid.utmZone === null) return GeoStatus.OutOfZone;
  return geodeticFromTm(datum, tm, centralMeridianOf(grid.utmZone), isSouth, x, y, out);
}

/**
 * Finds the WGS 84 position of coordinates in a transverse Mercator grid on a datum; `south` and the
 * answers are those of `tmInverse` and `wgs84FromDatum`.
 */
export function geodeticFromTm(
  datum: DatumId,
  tm: TmGrid,
  lon0Deg: number,
  south: boolean,
  eastingM: number,
  northingM: number,
  out: Float64Array,
): GeoStatus {
  const status = tmInverse(lon0Deg, south, eastingM, northingM, scratch, tm);
  if (status !== GeoStatus.Ok) return status;
  // SAFETY: `scratch` has four elements, so `?? 0` never applies.
  return wgs84FromDatum(datum, scratch[0] ?? 0, scratch[1] ?? 0, out);
}

/** The systems of the coordinate reference setting. */
export type ReferenceSystemId = 'wgs84-mgrs' | 'ed50-mgrs' | 'ggrs87-tm87';

/** A system in which the application shows, reads and draws positions. */
export interface ReferenceSystem {
  /**
   * The short name that stands beside every reference, the same in every language. `parseCoordinateText`
   * accepts it before a text, and in brackets after it.
   */
  readonly name: string;
  readonly datum: DatumId;
  /** The EPSG code of the transformation to WGS 84; null for WGS 84. */
  readonly transformationEpsg: number | null;
  /** The accuracy that EPSG states for it, in metres; 0 for WGS 84. */
  readonly accuracyM: number;
  /** What `parseCoordinateText` needs to read a text in this system. */
  readonly grid: SheetGrid;
}

/** The record of a system. */
function systemOf(name: string, gridId: SheetGridId): ReferenceSystem {
  const { datum } = GRID_DEFINITIONS[gridId];
  const { transformationEpsg, accuracyM } = DATUMS[datum];
  return { name, datum, transformationEpsg, accuracyM, grid: sheetGrid(gridId) };
}

/** The systems by name; WGS 84 is the default of the setting. */
export const REFERENCE_SYSTEMS: Readonly<Record<ReferenceSystemId, ReferenceSystem>> = {
  'wgs84-mgrs': systemOf('WGS 84', 'wgs84-utm'),
  'ed50-mgrs': systemOf('ED50', 'ed50-utm'),
  'ggrs87-tm87': systemOf('TM87', 'ggrs87-tm87'),
};

/**
 * Writes a WGS 84 position in a reference system: `34S GH 39573 06343`, or `E 475846 N 4202400` in TM87.
 * The name of the system is not part of the text; the caller sets it beside.
 *
 * @remarks
 * An MGRS reference names the cell that holds the point, so its digits are truncated (`mgrs.ts`), and its
 * zone and band are those of the point on the datum of the system. Coordinates of TM87 are a point, so they
 * are rounded to the nearest whole cell; the text is then the same after it was read back. They are always
 * written in metres, so a text of TM87 does not tell how coarse it is.
 *
 * DETERMINISM: see the module header.
 *
 * @param id - The system.
 * @param p - The position, on WGS 84.
 * @param digits - 5 for 1 m, 4 for 10 m, and so on.
 * @param spaced - Whether the parts of an MGRS reference stand apart; TM87 is always spaced.
 * @returns `geo.out-of-area` where the datum is not used; the others as `mgrsFromGeodetic`.
 */
export function referenceText(
  id: ReferenceSystemId,
  p: Geodetic,
  digits: MgrsRef['digits'],
  spaced = true,
): Result<string, GeoError> {
  const { datum } = REFERENCE_SYSTEMS[id];
  const status = datumFromWgs84(datum, p.latDeg, p.lonDeg, degrees);
  if (status === GeoStatus.OutOfArea) return err({ code: 'geo.out-of-area' });
  if (status !== GeoStatus.Ok) return err({ code: 'geo.range' });
  // SAFETY: `degrees` has two elements and `scratch` four, so `?? 0` never applies.
  const own: Geodetic = { latDeg: degrees[0] ?? 0, lonDeg: degrees[1] ?? 0 };
  if (id !== 'ggrs87-tm87') {
    const ref = mgrsOnGrid(id === 'ed50-mgrs' ? UTM_ED50 : UTM_WGS84, own, digits);
    return ref.ok ? ok(mgrsToText(ref.value, spaced)) : ref;
  }
  if (
    gridFromDegrees(REFERENCE_SYSTEMS[id].grid, own.latDeg, own.lonDeg, scratch) !== GeoStatus.Ok
  ) {
    return err({ code: 'geo.out-of-zone' });
  }
  const cell = CELL_M[digits];
  const whole = (value: number): string => String(round(value / cell) * cell);
  return ok(`E ${whole(scratch[0] ?? 0)} N ${whole(scratch[1] ?? 0)}`);
}
