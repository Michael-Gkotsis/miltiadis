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

/** More than any real tile has: bytes, corners of one building or wood, and corners of all. */
const MOST_BYTES = 4 * 1024 * 1024;
const MOST_CORNERS_OF_ONE = 2_000;
const MOST_CORNERS = 300_000;
/** The same for how many sides of a tile all lines go from north to south, which is the work of `fillAreas`. */
const MOST_SIDES = 5_000;

/** The areas of one tile; one with more corners than any building stays in the ground as it was measured. */
function read({ bytes }: AreaTile, name: string, attribute?: string): TileArea[] {
  if (bytes.length > MOST_BYTES) throw new DataError('pack.tile-unknown');
  const areas = readAreas(bytes, name, attribute).filter(
    ({ rings }) => rings.reduce((sum, { length }) => sum + length, 0) <= MOST_CORNERS_OF_ONE,
  );
  let corners = 0;
  for (const { rings } of areas) for (const { length } of rings) corners += length;
  if (corners > MOST_CORNERS) throw new DataError('pack.tile-unknown');
  return areas;
}

function sidesOf(areas: readonly TileArea[]): number {
  const inReach = (y: number): number => Math.min(1.1, Math.max(-0.1, y));
  let sides = 0;
  for (const { rings } of areas) {
    for (const ring of rings) {
      for (const [i, [, from]] of ring.entries()) {
        const [, to] = ring[(i + 1) % ring.length] ?? [0, from];
        sides += Math.abs(inReach(to) - inReach(from));
      }
    }
  }
  return sides;
}

/**
 * The areas of the layer `name` of `tiles` in the square of the tile that is made.
 *
 * @throws DataError `pack.tile-unknown` when a tile cannot be read or has more in it than any real one.
 */
export function areasIn(tiles: readonly AreaTile[], name: string, attribute?: string): TileArea[] {
  const areas = tiles.flatMap((tile) => {
    const {
      times,
      from: [left, top],
    } = tile;
    return read(tile, name, attribute).map(({ rings, value }) => ({
      value,
      rings: rings.map((ring) =>
        ring.map(([x, y]) => [x * times - left, y * times - top] as const),
      ),
    }));
  });
  if (sidesOf(areas) > MOST_SIDES) throw new DataError('pack.tile-unknown');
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
