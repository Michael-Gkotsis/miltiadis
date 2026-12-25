/**
 * The fit of a map sheet as its record holds it (M15-T02).
 *
 * @remarks
 * Owns: `modelOf`, the kind of fit that a paper and its number of points take; `placeSheet`, from the saved
 * points to the fit and what the points say of it.
 * Does not own: the fit itself (`fit.ts`), the record (`../schemas/map-sheet.ts`) or the grids.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * DETERMINISM: whole numbers in, `fitSheet` behind it, so a record gives the same place on every machine.
 */
import { err, ok, type Result } from '../core/result.ts';
import { gridFromGeodetic, sheetGrid, type SheetGrid } from '../geo/crs.ts';
import { GeoStatus, SOUTH_FALSE_NORTHING_M } from '../geo/transverse-mercator.ts';
import { utmZone, utmZoneOf } from '../geo/utm.ts';
import type { PlacedSheet, SavedSheetPoint } from '../schemas/map-sheet.ts';
import { checkPoints, type PointCheck } from './check-points.ts';
import {
  fitSheet,
  type ControlPoint,
  type FitError,
  type SheetFit,
  type SheetModel,
} from './fit.ts';

/** The part of a record that says where a sheet lies by points. */
export type PlacedByPoints = Extract<PlacedSheet, { by: 'points' }>;

/** A sheet with its place. */
export interface SheetPlacement {
  /** Without the point that does not fit the others, if there is one: what is shown and what is built. */
  readonly fit: SheetFit;
  /** The grid of the fit, in metres: that of the sheet, or for printed degrees the UTM zone they lie in. */
  readonly grid: SheetGrid;
  /** The side of the equator from which printed degrees count north; null for a grid, which has that of the pack. */
  readonly isSouth: boolean | null;
  /** The points that were used, in the grid of the fit. */
  readonly points: readonly ControlPoint[];
  readonly check: PointCheck;
}

/** Why a sheet has no place: that of the fit, or a point outside the area of the grid. */
export type PlacementError = FitError | 'outside-grid';

/** The fit that a paper takes with `count` points: two points settle no more than turn and size. */
export function modelOf(paper: PlacedByPoints['paper'], count: number): SheetModel {
  if (paper === 'angled') return 'projective';
  if (paper === 'bent') return 'poly2';
  return count < 3 ? 'similarity' : 'affine';
}

/** `placed` as a grid in metres and its used points in that grid. */
function metric(
  { grid, utmZone: zoneNumber }: Pick<PlacedByPoints, 'grid' | 'utmZone'>,
  points: readonly SavedSheetPoint[],
): Pick<SheetPlacement, 'grid' | 'isSouth' | 'points'> | null {
  const sheetOf = ({ at }: SavedSheetPoint) => [at.xMilli / 1000, at.yMilli / 1000] as const;
  if (grid !== 'wgs84-geo') {
    return {
      grid: sheetGrid(grid, zoneNumber === null ? null : utmZone(zoneNumber)),
      isSouth: null,
      points: points.map((point) => ({
        id: point.id,
        sheet: sheetOf(point),
        grid: [point.east / 1000, point.north / 1000],
      })),
    };
  }
  const [first] = points;
  if (first === undefined) return null;
  const zone = utmZoneOf({ latDeg: first.north / 1e8, lonDeg: first.east / 1e8 });
  if (!zone.ok) return null;
  const utm = sheetGrid('wgs84-utm', zone.value);
  const isSouth = first.north < 0;
  const out = new Float64Array(2);
  const projected: ControlPoint[] = [];
  for (const point of points) {
    const status = gridFromGeodetic(utm, point.north / 1e8, point.east / 1e8, out);
    if (status !== GeoStatus.Ok) return null;
    const [east = 0, own = 0] = out;
    // A point across the equator counts from the other side; one sheet has one count.
    const across =
      point.north < 0 === isSouth ? 0 : isSouth ? SOUTH_FALSE_NORTHING_M : -SOUTH_FALSE_NORTHING_M;
    projected.push({ id: point.id, sheet: sheetOf(point), grid: [east, own + across] });
  }
  return { grid: utm, isSouth, points: projected };
}

/** Places a sheet by the points of its record that are used. */
export function placeSheet(
  placed: Pick<PlacedByPoints, 'grid' | 'utmZone' | 'paper' | 'points'>,
): Result<SheetPlacement, PlacementError> {
  const used = placed.points.filter(({ isUsed }) => isUsed);
  if (used.length < 2) return err('too-few-points');
  const found = metric(placed, used);
  if (found === null) return err('outside-grid');
  const fit = fitSheet(modelOf(placed.paper, used.length), found.points);
  if (!fit.ok) return fit;
  const check = checkPoints(fit.value, found.points);
  return ok({ ...found, fit: check.fit, check });
}
