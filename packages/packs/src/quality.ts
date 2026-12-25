/**
 * How much of its files a pack keeps: "exact" loses nothing that the grid can hold, "smaller" trades detail
 * for size (M2 plan 1.9; ADR-0088).
 *
 * @remarks
 * Owns: `PackQuality`, the cell that an exact pack gives to heights and the zoom that shows every pixel.
 * Does not own: whether a pack of this size has room for the cell (`steps/grid.ts`); the warps.
 * Runs in: Node 24 and 26, and an Electron utility process.
 */
import { GRID_CELL_LADDER_MM, type GridFrame } from '@miltiadis/domain';
import { pixelMetres } from './raster/mercator.ts';

/** What the planner asked for. */
export type PackQuality = 'exact' | 'smaller';

type Cell = (typeof GRID_CELL_LADDER_MM)[number];

/** The cells of a height file that lie on whole cells of a UTM zone, so that nothing has to be turned. */
export interface Lattice {
  /** The EPSG code of the zone, such as `EPSG:32634`. */
  readonly crs: string;
  readonly cellMm: GridFrame['cellMm'];
}

/** A height file, as far as its cell is concerned. */
export interface HeightCells {
  readonly cellMm: number;
  readonly lattice: Lattice | null;
}

/**
 * Cells of the grid across one cell of a file that has to be turned. Measured against the files: 30 m heights
 * in mountains come within 0.03 m (RMS) on cells of 4 m.
 */
const CELLS_ACROSS = 5;
/**
 * Files with cells of a metre or less keep their own cell: 1 m laser heights in mountains came within
 * 0.026 m (RMS), and cells of half the side would make the grid four times larger.
 */
const FINE_CELL_MM = 1000;

/** The cell in which a pack in the zone `crs` keeps `files` without loss that matters, in millimetres. */
export function exactCellMm(files: readonly HeightCells[], crs: string): Cell {
  const cells = files.map(({ cellMm, lattice }) =>
    lattice?.crs === crs
      ? lattice.cellMm
      : Math.max(cellMm / CELLS_ACROSS, Math.min(cellMm, FINE_CELL_MM)),
  );
  const wanted = Math.min(...cells);
  return GRID_CELL_LADDER_MM.findLast((cell) => cell <= wanted) ?? GRID_CELL_LADDER_MM[0];
}

/**
 * The largest pixel, in pixels of the source, at which the nearest one still takes every pixel of a source
 * that is turned by up to 3 degrees, as a UTM grid is against the map at the edge of its zone.
 */
const EVERY_PIXEL = 0.93;

/** The first zoom that shows every pixel of `cellM` metres in a pack that reaches to `latitudes`. */
export function everyPixelZoom(
  cellM: number,
  latitudes: readonly [number, number],
  tileSizePx: 256 | 512,
  zooms: { readonly min: number; readonly max: number },
): number {
  const [south, north] = latitudes;
  // Pixels are largest on the ground where the pack comes nearest to the equator.
  const nearest = south <= 0 && north >= 0 ? 0 : Math.min(Math.abs(south), Math.abs(north));
  let zoom = zooms.min;
  while (zoom < zooms.max && pixelMetres(zoom, nearest, tileSizePx) > EVERY_PIXEL * cellM) {
    zoom += 1;
  }
  return zoom;
}
