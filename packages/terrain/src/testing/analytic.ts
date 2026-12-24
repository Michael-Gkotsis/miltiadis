/**
 * Grounds whose heights are known by formula (`T-analytic`, M2 plan 10.1): what every kernel test and
 * the pack `fixture-analytic` are made of.
 *
 * @remarks
 * Owns: the shapes, and the map of four of them that the pack holds.
 * Does not own: writing them as a raster or a grid file (`tools`), or the tile pool of a test.
 * Runs in: tests, and the generator of `fixture-analytic` in Node. No DOM, no Node imports, and no
 * Vitest: it is a sub-path of its own.
 *
 * UNITS: cells of 1 m, column 0 west and row 0 south; heights in whole centimetres.
 */
import { abs, max } from '@miltiadis/domain';
import { isqrt53 } from '@miltiadis/domain/det-math';

/** The height of a cell in centimetres, or null where there is no data. */
export type GroundCm = (col: number, row: number) => number | null;

/** The ground under every shape: 100.00 m. */
export const GROUND_CM = 10_000;

/** The shapes of one kilometre or more. */
export const analyticGround: Readonly<
  Record<'plane' | 'tilted' | 'steep' | 'cone' | 'ridge' | 'wall' | 'hole' | 'sea', GroundCm>
> = {
  /** Flat at 100 m. */
  plane: () => GROUND_CM,
  /** Rises 1 in 10 to the east, from 100 m at column 0. */
  tilted: (col) => GROUND_CM + 10 * col,
  /** Rises 1 in 1 to the east. */
  steep: (col) => GROUND_CM + 100 * col,
  /** The apex, 300 m, at cell (512, 512); flanks of 1 in 10. */
  cone: (col, row) =>
    30_000 - isqrt53(100 * ((col - 512) * (col - 512) + (row - 512) * (row - 512))),
  /** A crest 20 m high along column 500, with feet at columns 450 and 550. */
  ridge: (col) => GROUND_CM + max(0, 2000 - 40 * abs(col - 500)),
  /** 10 m high and one cell thick, along column 500. */
  wall: (col) => (col === 500 ? GROUND_CM + 1000 : GROUND_CM),
  /** The tilted plane with no data in columns and rows 200 to 209. */
  hole: (col, row) =>
    col >= 200 && col < 210 && row >= 200 && row < 210 ? null : GROUND_CM + 10 * col,
  /** Water at 0 m. */
  sea: () => 0,
};

/** Cells on a side of `fixture-analytic`: 4 by 4 tiles. */
export const ANALYTIC_PACK_CELLS = 2048;

/** What stands on a cell of `fixture-analytic`. */
export interface AnalyticCell {
  readonly groundCm: number | null;
  /** Height of what stands on the ground, in centimetres. */
  readonly objectCm: number;
  readonly canopyCm: number;
  /** 1 open, 2 wood, 3 built, 4 water. */
  readonly landcover: number;
}

const isIn = (value: number, from: number, to: number): boolean => value >= from && value < to;

/**
 * The cell of `fixture-analytic`: the ridge in the south-west, the wall in the south-east, the cone in
 * the north-west; in the north-east the tilted plane with its hole, a wood, a house and a mast, and
 * north of them the sea.
 */
export function analyticPackCell(col: number, row: number): AnalyticCell {
  const [x, y] = [col % 1024, row % 1024];
  const bare = { objectCm: 0, canopyCm: 0, landcover: 1 };
  if (row < 1024) {
    return {
      ...bare,
      groundCm: col < 1024 ? analyticGround.ridge(x, y) : analyticGround.wall(x, y),
    };
  }
  if (col < 1024) return { ...bare, groundCm: analyticGround.cone(x, y) };
  if (y >= 512) return { ...bare, groundCm: analyticGround.sea(x, y), landcover: 4 };
  const groundCm = analyticGround.hole(x, y);
  if (isIn(x, 400, 500) && isIn(y, 100, 200)) {
    return { groundCm, objectCm: 1200, canopyCm: 1200, landcover: 2 };
  }
  if (isIn(x, 600, 620) && isIn(y, 100, 112)) {
    return { groundCm, objectCm: 800, canopyCm: 0, landcover: 3 };
  }
  if (isIn(x, 700, 702) && isIn(y, 100, 102)) {
    return { groundCm, objectCm: 8000, canopyCm: 0, landcover: 3 };
  }
  return { ...bare, groundCm };
}
