/**
 * The three norths at the middle of a printed map (`docs/plans/map-print.md` section 2).
 *
 * @remarks
 * Owns: the angles from grid north to true and to magnetic north.
 * Does not own: the model of the magnetic field and the grids (domain) or how the angles are drawn
 * (`sheet-foot.ts`).
 * Runs in: every runtime. No DOM.
 */
import {
  geodeticFromGrid,
  GeoStatus,
  gridFromGeodetic,
  wmmDeclination,
  type Geodetic,
  type SheetGrid,
} from '@miltiadis/domain';

/** UNITS: degrees, east positive. */
export interface Norths {
  readonly gridToTrueDeg: number;
  readonly gridToMagneticDeg: number;
  /** How the angle to magnetic north changes in one year. */
  readonly yearlyDeg: number;
  /** Whether the date lies outside the years of the model. */
  readonly isOutOfDate: boolean;
}

/** A binary angle has 2^32 units to a turn. */
const DEG_PER_UNIT = 360 / 2 ** 32;
/** UNITS: m. Half of the way along which grid north is taken. */
const REACH_M = 500;

/** @throws When `at` lies outside the grid. */
export function northsAt(grid: SheetGrid, at: Geodetic, decimalYear: number): Norths {
  const place = new Float64Array(2);
  const isIn = gridFromGeodetic(grid, at.latDeg, at.lonDeg, place) === GeoStatus.Ok;
  const [east = 0, north = 0] = place;
  const south = new Float64Array(2);
  const isSouthIn = geodeticFromGrid(grid, east, north - REACH_M, south) === GeoStatus.Ok;
  const isNorthIn = geodeticFromGrid(grid, east, north + REACH_M, place) === GeoStatus.Ok;
  if (!isIn || !isSouthIn || !isNorthIn) throw new Error('print: a sheet leaves its grid');
  const eastward = ((place[1] ?? 0) - (south[1] ?? 0)) * Math.cos((at.latDeg * Math.PI) / 180);
  const northward = (place[0] ?? 0) - (south[0] ?? 0);
  // Grid north lies this far east of true north, so true north lies as far west of it.
  const convergenceDeg = (Math.atan2(eastward, northward) * 180) / Math.PI;
  const { declination, annualChange, outsideValidity } = wmmDeclination(at, 0, decimalYear);
  return {
    gridToTrueDeg: -convergenceDeg,
    gridToMagneticDeg: declination * DEG_PER_UNIT - convergenceDeg,
    yearlyDeg: annualChange * DEG_PER_UNIT,
    isOutOfDate: outsideValidity,
  };
}
