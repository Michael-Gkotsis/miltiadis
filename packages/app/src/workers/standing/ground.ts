/**
 * The ground of the map in 3D with what stands on it: woods of estimated height as one smooth surface, and none
 * of the buildings that are drawn as bodies of their own (M17; ADR-0100).
 *
 * @remarks
 * Owns: how the pieces of a wood become one surface, and taking the measured buildings with an outline out of a
 * tile of heights.
 * Does not own: the bodies (`roofs.ts`, and MapLibre for estimated ones), pictures and tiles
 * (`../tile-join.worker.ts`).
 * Runs in: Web Worker. Pure.
 *
 * For the picture only: no calculation reads these heights.
 */
import type { TileArea } from '@miltiadis/domain/tiles';
import { fillAreas, type PixelGrid } from './areas.ts';

/** UNITS: m. How far the height of one piece of wood runs into the next (the spread of a Gaussian). */
const WOOD_SPREAD_M = 8;
/**
 * UNITS: m. This near an outline, what is narrower than twice the second number is no tree: it is the eaves, an awning
 * or a wall that the survey saw beside an outline that is a little off, and would stand as a row of teeth.
 */
const BESIDE_M = 6;
const NARROW_M = 1.8;
/** UNITS: m. Lower than this nothing is a tree. */
const TREE_M = 2;
/** Three running means are as good as a Gaussian here. */
const PASSES = 3;

/** One running mean of `2 * reach + 1` places along lines of `step` through `from`, written to `to`. */
function smooth(from: Float32Array, to: Float32Array, side: number, reach: number, along: 1 | 0) {
  const [step, line] = along === 1 ? [1, side] : [side, 1];
  const count = 2 * reach + 1;
  // Hot: 283,024 places in every pass.
  for (let i = 0; i < side; i += 1) {
    const start = i * line;
    const end = start + (side - 1) * step;
    let sum = (from[start] ?? 0) * (reach + 1);
    for (let j = 1; j <= reach; j += 1) sum += from[start + j * step] ?? 0;
    for (let j = 0; j < side; j += 1) {
      const at = start + j * step;
      to[at] = sum / count;
      const next = j + reach + 1 < side ? at + (reach + 1) * step : end;
      const old = j >= reach ? at - reach * step : start;
      sum += (from[next] ?? 0) - (from[old] ?? 0);
    }
  }
}

/** What is known of a tile of the ground. */
export interface GroundParts {
  /** Metres, row by row from the north-western corner. It is changed. */
  readonly heights: Float32Array;
  readonly sidePx: number;
  /** UNITS: m of the ground. */
  readonly pixelM: number;
  /** Pixels that `woods` go on beyond the edges, so that a tile can meet its neighbours. */
  readonly marginPx: number;
  /** Pieces of woods with their heights in metres. */
  readonly woods: readonly TileArea[];
  /** Buildings of estimated height, which stand on the ground under their middle. */
  readonly blocks: readonly TileArea[];
  /** Outlines of buildings that `heights` has and that are drawn as bodies, with the ground without them. */
  readonly measured: { readonly outlines: readonly TileArea[]; readonly bare: Float32Array } | null;
}

/** Marks the pixels of `areas` and those beside them. */
function around(grid: PixelGrid, areas: readonly TileArea[], reach: number): Uint8Array {
  const width = grid.sidePx + 2 * grid.marginPx;
  const marks = new Uint8Array(width * width);
  fillAreas(grid, areas, (_, first, end) => {
    const row = Math.floor(first / width);
    const [left, right] = [first - row * width, end - row * width];
    const last = Math.min(width - 1, row + reach);
    for (let y = Math.max(0, row - reach); y <= last; y += 1) {
      marks.fill(
        1,
        y * width + Math.max(0, left - reach),
        y * width + Math.min(width, right + reach),
      );
    }
  });
  return marks;
}

/** `marks` with every place marked that has one of `value` within `reach` along the lines and the rows. */
function grown(marks: Uint8Array, side: number, reach: number, value: 0 | 1): Uint8Array {
  let from = marks;
  for (const step of [1, side]) {
    const to = from.slice();
    for (let i = 0; i < from.length; i += 1) {
      if (from[i] !== value) continue;
      const at = step === 1 ? i % side : Math.floor(i / side);
      const last = Math.min(side - 1 - at, reach);
      for (let far = -Math.min(at, reach); far <= last; far += 1) to[i + far * step] = value;
    }
    from = to;
  }
  return from;
}

/** Takes the buildings of `outlines` off a tile, with what the survey saw of them beside their outlines. */
function clearBuildings(
  { heights, sidePx, pixelM }: GroundParts,
  { outlines, bare }: NonNullable<GroundParts['measured']>,
): void {
  const grid: PixelGrid = { sidePx, marginPx: 0 };
  const built = around(grid, outlines, 1);
  const beside = around(grid, outlines, Math.ceil(BESIDE_M / pixelM));
  const tall = new Uint8Array(heights.length);
  for (let i = 0; i < tall.length; i += 1) {
    tall[i] = built[i] === 0 && (heights[i] ?? 0) - (bare[i] ?? 0) >= TREE_M ? 1 : 0;
  }
  const reach = Math.max(1, Math.round(NARROW_M / pixelM));
  const trees = grown(grown(tall, sidePx, reach, 0), sidePx, reach, 1);
  for (let i = 0; i < tall.length; i += 1) {
    if (built[i] === 0 && (beside[i] === 0 || trees[i] === 1)) continue;
    heights[i] = Math.min(heights[i] ?? 0, bare[i] ?? 0);
  }
}

/** Puts woods on the ground of a tile and takes the measured buildings off it. */
export function dressGround(parts: GroundParts): void {
  const { heights, sidePx, pixelM, woods, blocks, measured } = parts;
  if (measured !== null) clearBuildings(parts, measured);
  if (woods.length === 0) return;
  const spread = WOOD_SPREAD_M / pixelM;
  // No further than the margin: what a tile does not see, its neighbour does, and there would be a step between them.
  const reach = Math.min(
    Math.floor(parts.marginPx / PASSES),
    Math.max(1, Math.round((Math.sqrt((12 * spread * spread) / PASSES + 1) - 1) / 2)),
  );
  const marginPx = PASSES * reach;
  const grid: PixelGrid = { sidePx, marginPx };
  const width = sidePx + 2 * marginPx;
  const wood = new Float32Array(width * width);
  const spare = new Float32Array(width * width);
  fillAreas(grid, woods, (area, first, end) => {
    wood.fill(woods[area]?.value ?? 0, first, end);
  });
  for (let pass = 0; pass < PASSES; pass += 1) {
    smooth(wood, spare, width, reach, 1);
    smooth(spare, wood, width, reach, 0);
  }
  // MapLibre puts a block on the ground under its middle: that must not be the top of the trees beside it.
  const built = around(grid, blocks, 1);
  for (let row = 0; row < sidePx; row += 1) {
    const from = (row + marginPx) * width + marginPx;
    for (let column = 0; column < sidePx; column += 1) {
      if (built[from + column] === 1) continue;
      const at = row * sidePx + column;
      heights[at] = (heights[at] ?? 0) + (wood[from + column] ?? 0);
    }
  }
}
