/**
 * Slope bands of a tile: the TypeScript twin of `crates/tk-core/src/slope.rs`, which explains the rules
 * (M2 plan 4.11).
 *
 * @remarks
 * Owns: `bandTileTs`, `NO_BAND`.
 * Does not own: where tiles lie (`surface-calls.ts`); the edges of the bands (`@miltiadis/domain`).
 * Runs in: every runtime that runs kernels, when the module is not used. No DOM, no Node imports.
 *
 * ASSUMPTION(TER-SLOPE-V1): slope by Horn's method, from the eight cells around each one, on bare ground.
 * At the edge of the frame the last row or column stands for the one beyond it.
 *
 * UNITS: centimetres; the edges are thousandths of height over length.
 * DETERMINISM: integers only, every product below 2^53. Test: `surface.parity.test.ts`.
 */
import { abs, floor, GRID_TILE_CELLS, max, min, SLOPE_BAND_EDGES_V1 } from '@miltiadis/domain';
import { divFloor } from '@miltiadis/domain/det-math';
import { MAX_BASE, MAX_SHIFT, MIN_BASE, valueAt, type Tiles } from './tile-cursor.ts';

const COLS = GRID_TILE_CELLS;
const WIDTH = COLS + 2;
/** The band of a cell whose slope is not known. */
export const NO_BAND = 0xff;
const MAX_RISE = 0x7fff;
/** Stands for no height. */
const NO_CM = -(1 << 27);

/** Where the tile lies, on a frame of `cols` by `rows` cells. */
export interface SlopePlace {
  readonly cols: number;
  readonly rows: number;
  readonly tileCol: number;
  readonly tileRow: number;
  readonly cellMm: number;
}

/** What the tile holds: smallest and largest band, `NO_BAND` without any, and the cells that have one. */
export interface SlopeBands {
  readonly least: number;
  readonly most: number;
  readonly valid: number;
}

/** What the rises are divided by, and the least square of the divided rise of each band from 1 on. */
function thresholds(cellMm: number): { readonly by: number; readonly edges: readonly number[] } {
  const riseOf = (edge: number): number => 8 * cellMm * edge;
  let by = 1;
  while (floor(floor(riseOf(max(...SLOPE_BAND_EDGES_V1)) / 10_000) / by) > MAX_RISE) by *= 2;
  const edges = SLOPE_BAND_EDGES_V1.map((edge) => {
    const whole = divFloor(riseOf(edge), 10_000);
    const rest = riseOf(edge) - 10_000 * whole;
    const square = whole * whole + divFloor(20_000 * whole * rest + rest * rest, 100_000_000);
    return divFloor(square, by * by);
  });
  return { by, edges };
}

/**
 * Classes every cell of the tile at `place`, which lies on the frame, into `out`; null when it or a tile
 * beside it is not pinned.
 */
export function bandTileTs(tiles: Tiles, place: SlopePlace, out: Uint8Array): SlopeBands | null {
  const { cols, rows, tileCol, tileRow, cellMm } = place;
  const { by, edges } = thresholds(cellMm);
  const tileCols = floor((cols - 1) / COLS) + 1;
  const width = min(COLS, cols - tileCol * COLS);
  const height = min(COLS, rows - tileRow * COLS);
  let isMissing = false;
  // The tile with a cell more on each side; `heights` starts one row and one column before it.
  const heights = new Int32Array(WIDTH * WIDTH).fill(NO_CM);
  for (let row = -1; row <= height; row += 1) {
    const from = max(0, min(rows - 1, tileRow * COLS + row));
    let index = -1;
    let ground: ReturnType<Tiles['ground']> = null;
    for (let col = -1; col <= width; col += 1) {
      const at = max(0, min(cols - 1, tileCol * COLS + col));
      const tile = floor(from / COLS) * tileCols + floor(at / COLS);
      if (tile !== index) {
        index = tile;
        ground = tiles.ground(tile);
      }
      if (
        ground === null ||
        ground.base < MIN_BASE ||
        ground.base > MAX_BASE ||
        ground.shift > MAX_SHIFT
      ) {
        isMissing = true;
        continue;
      }
      const q = valueAt(ground, (from % COLS) * COLS + (at % COLS));
      heights[(row + 1) * WIDTH + col + 1] =
        q === 0xffff ? NO_CM : ground.base + (q << ground.shift);
    }
  }
  if (isMissing) return null;
  out.fill(NO_BAND);
  let [least, most, valid] = [NO_BAND, 0, 0];
  for (let row = 0; row < height; row += 1) {
    for (let col = 0; col < width; col += 1) {
      const s = row * WIDTH + col;
      const m = s + WIDTH;
      const n = m + WIDTH;
      const [sw = 0, so = 0, se = 0] = [heights[s], heights[s + 1], heights[s + 2]];
      const [we = 0, own = 0, ea = 0] = [heights[m], heights[m + 1], heights[m + 2]];
      const [nw = 0, no = 0, ne = 0] = [heights[n], heights[n + 1], heights[n + 2]];
      if (min(sw, so, se, we, own, ea, nw, no, ne) === NO_CM) continue;
      const x = min(MAX_RISE, floor(abs(se + 2 * ea + ne - sw - 2 * we - nw) / by));
      const y = min(MAX_RISE, floor(abs(nw + 2 * no + ne - sw - 2 * so - se) / by));
      const square = x * x + y * y;
      let band = 0;
      for (const edge of edges) if (square >= edge) band += 1;
      out[row * COLS + col] = band;
      if (band < least) least = band;
      if (band > most) most = band;
      valid += 1;
    }
  }
  return { least, most: valid === 0 ? NO_BAND : most, valid };
}
