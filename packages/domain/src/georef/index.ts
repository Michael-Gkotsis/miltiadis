/**
 * Placing a map sheet by control points (M1 plan 4.13, `docs/progress/M15-reconcile.md`).
 *
 * @remarks
 * Owns: the public API of the sub-path `@miltiadis/domain/georef`. It is a sub-path so that only what
 * places a sheet loads it.
 * Does not own: the grids of sheets (`sheetGrid`, in the package's main entry); pictures and files.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * @packageDocumentation
 */
export { checkPoints, suggestCrossing, type PointCheck } from './check-points.ts';
export {
  distanceBetween,
  fitSheet,
  groundPixelM,
  LEAST_POINTS,
  type ControlPoint,
  type FitError,
  type Place,
  type SheetFit,
  type SheetModel,
} from './fit.ts';
export {
  modelOf,
  placeSheet,
  type PlacedByPoints,
  type PlacementError,
  type SheetPlacement,
} from './placed-sheet.ts';
export { readQgisPoints, writeQgisPoints, type QgisPoint } from './qgis-points.ts';
