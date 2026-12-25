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

/** A picture of the ground, as far as its pixels are concerned. */
export interface PicturePixels {
  readonly cellMm: number;
  /** How far its rows are turned against those of the map, from 0 to 45 degrees. */
  readonly turnDeg: number;
}

/** What the places of pixels may be off, as a part of a source pixel. */
const MARGIN = 0.02;

/**
 * The largest pixel at which the nearest one still takes every pixel of `picture`, in millimetres. The square
 * that fits into a pixel turned by t, with its sides along the map, has 1 / (cos t + sin t) of its side.
 */
function everyPixelMm({ cellMm, turnDeg }: PicturePixels): number {
  const turn = (turnDeg * Math.PI) / 180;
  return cellMm * (1 / (Math.cos(turn) + Math.sin(turn)) - MARGIN);
}

/** The first zoom that shows every pixel of all `pictures` in a pack that reaches to `latitudes`. */
export function everyPixelZoom(
  pictures: readonly PicturePixels[],
  latitudes: readonly [number, number],
  tileSizePx: 256 | 512,
  zooms: { readonly min: number; readonly max: number },
): number {
  const [south, north] = latitudes;
  // Pixels are largest on the ground where the pack comes nearest to the equator.
  const nearest = south <= 0 && north >= 0 ? 0 : Math.min(Math.abs(south), Math.abs(north));
  const wantedM = Math.min(...pictures.map(everyPixelMm)) / 1000;
  let zoom = zooms.min;
  while (zoom < zooms.max && pixelMetres(zoom, nearest, tileSizePx) > wantedM) zoom += 1;
  return zoom;
}
