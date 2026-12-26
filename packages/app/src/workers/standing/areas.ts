/**
 * Areas of vector tiles on a grid of pixels: which pixels lie in which area.
 *
 * @remarks
 * Owns: moving areas into the square of another tile, and `fillAreas`.
 * Does not own: reading them (`@miltiadis/domain/tiles`) or what a pixel gets (`ground.ts`, `roofs.ts`).
 * Runs in: Web Worker. Pure.
 *
 * SECURITY: a pack is read as it comes, so a tile whose areas would take minutes or all memory is refused.
 */
import { DataError } from '@miltiadis/domain';
import { readAreas, type TileArea } from '@miltiadis/domain/tiles';

/** A tile of features and where it lies in the tile that is made: a place `p` of it is at `p * times - from`. */
export interface AreaTile {
  readonly bytes: Uint8Array;
  readonly times: number;
  readonly from: readonly [x: number, y: number];
}

/** The most corners of one area and of all, and the most sides of a tile that all lines go from north to south. */
const MOST_CORNERS = 4_000;
const MOST_CORNERS_OF_ALL = 300_000;
const MOST_SIDES = 5_000;

/** Throws when no real tile has such areas. */
function check(areas: readonly TileArea[]): void {
  let sides = 0;
  let all = 0;
  const inReach = (y: number): number => Math.min(1.1, Math.max(-0.1, y));
  for (const { rings } of areas) {
    let corners = 0;
    for (const ring of rings) {
      corners += ring.length;
      for (const [i, [, from]] of ring.entries()) {
        const [, to] = ring[(i + 1) % ring.length] ?? [0, from];
        sides += Math.abs(inReach(to) - inReach(from));
      }
    }
    all += corners;
    if (corners > MOST_CORNERS) throw new DataError('pack.tile-unknown');
  }
  if (sides > MOST_SIDES || all > MOST_CORNERS_OF_ALL) throw new DataError('pack.tile-unknown');
}

/**
 * The areas of the layer `name` of `tiles` in the square of the tile that is made.
 *
 * @throws DataError `pack.tile-unknown` when a tile cannot be read or has more in it than any real one.
 */
export function areasIn(tiles: readonly AreaTile[], name: string, attribute?: string): TileArea[] {
  const areas = tiles.flatMap(({ bytes, times, from: [left, top] }) =>
    readAreas(bytes, name, attribute).map(({ rings, value }) => ({
      value,
      rings: rings.map((ring) =>
        ring.map(([x, y]) => [x * times - left, y * times - top] as const),
      ),
    })),
  );
  check(areas);
  return areas;
}

/** A grid over the square of a tile. */
export interface PixelGrid {
  /** Pixels along the side of the tile. */
  readonly sidePx: number;
  /** Pixels that the grid reaches over each edge. */
  readonly marginPx: number;
}

/** Calls `onRun` with every run of pixels, `first` to before `end`, whose middles lie in an area. */
export function fillAreas(
  { sidePx, marginPx }: PixelGrid,
  areas: readonly TileArea[],
  onRun: (area: number, first: number, end: number) => void,
): void {
  const width = sidePx + 2 * marginPx;
  const at = (part: number): number => part * sidePx + marginPx - 0.5;
  for (const [index, { rings }] of areas.entries()) {
    const crossings = new Map<number, number[]>();
    for (const ring of rings) {
      for (const [i, [ax, ay]] of ring.entries()) {
        const [bx, by] = ring[(i + 1) % ring.length] ?? [ax, ay];
        const [x0, y0, x1, y1] = [at(ax), at(ay), at(bx), at(by)];
        // Half-open, so that a corner counts once.
        const last = Math.min(width, Math.ceil(Math.max(y0, y1)));
        for (let row = Math.max(0, Math.ceil(Math.min(y0, y1))); row < last; row += 1) {
          const own = crossings.get(row);
          const x = x0 + ((row - y0) / (y1 - y0)) * (x1 - x0);
          if (own === undefined) crossings.set(row, [x]);
          else own.push(x);
        }
      }
    }
    for (const [row, own] of crossings) {
      own.sort((a, b) => a - b);
      for (let i = 0; i + 1 < own.length; i += 2) {
        const first = Math.max(0, Math.ceil(own[i] ?? 0));
        const end = Math.min(width, Math.ceil(own[i + 1] ?? 0));
        if (first < end) onRun(index, row * width + first, row * width + end);
      }
    }
  }
}
