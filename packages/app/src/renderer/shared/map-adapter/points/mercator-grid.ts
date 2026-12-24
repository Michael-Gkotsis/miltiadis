/**
 * Grid millimetres of a terrain pack's frame to Web Mercator, through a lattice that is built once
 * (M1 plan 4.12), so that no tick of the point layer runs a projection.
 *
 * @remarks
 * Owns: the Web Mercator world square (0 to 1 from its north-western corner), the lattice over one
 * rectangle of a frame and the bilinear reading of it.
 * Does not own: the projection (`@miltiadis/domain`) or the buffer that takes the places
 * (`instance-buffer.ts`).
 * Runs in: Electron renderer. No DOM.
 *
 * Display code: the numbers are floating point and nothing returns to an engine.
 *
 * PERF: a place is 4 nodes and 6 multiplications, with no allocation.
 * Bench: map.r1000.path-b.frame.scripted-60hz.p95
 */
import { geodeticFromGridMm, GeoStatus, InvariantError, type PackFrame } from '@miltiadis/domain';

/** Cells of the lattice on each axis: 65 by 65 nodes. */
const CELLS = 64;
const NODES = CELLS + 1;

/** UNITS: a place of the Web Mercator world square, x east and y south, each 0 to 1. */
export interface WorldPoint {
  readonly x: number;
  readonly y: number;
}

/** UNITS: a rectangle of a frame, in grid millimetres from the frame's south-western corner. */
export interface GridRect {
  readonly eastMm: number;
  readonly northMm: number;
  readonly widthMm: number;
  readonly heightMm: number;
}

export function worldFromGeodetic(latDeg: number, lonDeg: number): WorldPoint {
  const lat = (latDeg * Math.PI) / 180;
  return {
    x: (lonDeg + 180) / 360,
    y: 0.5 - Math.log(Math.tan(Math.PI / 4 + lat / 2)) / (2 * Math.PI),
  };
}

/** UNITS: `out` is [longitude, latitude] in degrees. */
export function geodeticFromWorld(x: number, y: number, out: Float64Array): void {
  out[0] = x * 360 - 180;
  out[1] = (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;
}

export interface MercatorGrid {
  /** The middle of the rectangle, which every offset is from. */
  readonly origin: WorldPoint;
  readonly rect: GridRect;
  /**
   * Writes the Web Mercator place of grid millimetres, less `origin`, into `out` at 0 and 1. A place
   * outside the rectangle is extrapolated from the cell at its edge.
   */
  offset(eastMm: number, northMm: number, out: Float64Array): void;
}

/**
 * Builds the lattice over `rect` of `frame`.
 *
 * @throws InvariantError `point-grid.outside-frame` when a node has no position.
 */
export function createMercatorGrid(frame: PackFrame, rect: GridRect): MercatorGrid {
  const at = new Float64Array(2);
  const worldAt = (eastMm: number, northMm: number): WorldPoint => {
    if (geodeticFromGridMm(frame, eastMm, northMm, at) !== GeoStatus.Ok) {
      throw new InvariantError('point-grid.outside-frame', { data: { eastMm, northMm } });
    }
    return worldFromGeodetic(at[0] ?? 0, at[1] ?? 0);
  };
  const origin = worldAt(rect.eastMm + rect.widthMm / 2, rect.northMm + rect.heightMm / 2);
  const cellX = rect.widthMm / CELLS;
  const cellY = rect.heightMm / CELLS;
  // UNITS: x and y of node (column, row) less the origin, at 2 * (row * NODES + column).
  const nodes = new Float64Array(NODES * NODES * 2);
  for (let row = 0; row < NODES; row += 1) {
    for (let column = 0; column < NODES; column += 1) {
      const world = worldAt(rect.eastMm + column * cellX, rect.northMm + row * cellY);
      const slot = 2 * (row * NODES + column);
      nodes[slot] = world.x - origin.x;
      nodes[slot + 1] = world.y - origin.y;
    }
  }
  const node = (column: number, row: number, axis: number): number =>
    nodes[2 * (row * NODES + column) + axis] ?? 0;
  return {
    origin,
    rect,
    offset(eastMm, northMm, out) {
      const u = (eastMm - rect.eastMm) / cellX;
      const v = (northMm - rect.northMm) / cellY;
      const column = Math.min(Math.max(Math.floor(u), 0), CELLS - 1);
      const row = Math.min(Math.max(Math.floor(v), 0), CELLS - 1);
      const s = u - column;
      const t = v - row;
      for (let axis = 0; axis < 2; axis += 1) {
        const south = node(column, row, axis) * (1 - s) + node(column + 1, row, axis) * s;
        const north = node(column, row + 1, axis) * (1 - s) + node(column + 1, row + 1, axis) * s;
        out[axis] = south * (1 - t) + north * t;
      }
    },
  };
}
