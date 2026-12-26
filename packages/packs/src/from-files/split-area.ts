/**
 * An area that is larger than one pack, cut into the frames of several (M16 plan T13).
 *
 * @remarks
 * Owns: `splitArea` and `largestSideM`: which packs cover an area, in which zone, and where the cuts lie.
 * Does not own: the frame of one pack (`../steps/frame.ts`), what the packs cost (`estimate.ts`) or their
 * build.
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * An area that fits into one pack stays one. A larger one is cut along the borders of the UTM zones and at
 * the equator, then each piece along lines of the grid of its zone into columns and rows of nearly equal size.
 *
 * INVARIANT: the packs cover the whole area. Those of one piece lie side by side without a gap or an overlap, and every cut is a
 * whole multiple of 512 m, so their cells lie on the same lines. Along a border of zones the packs of both
 * sides reach over it, because the grids are turned against each other.
 *
 * DETERMINISM: the same area and side give the same packs in the same order: pieces from the west and the south,
 * in each piece the columns from the west, in each column from the north.
 */
import {
  DataError,
  err,
  frameExtentE7,
  ok,
  packFrameOf,
  utmZoneOf,
  type GridFrame,
  type Result,
} from '@miltiadis/domain';
import { boundsIn, extentOf, frame, LATTICE_M, MAX_SIDE_M, type Frame } from '../steps/frame.ts';
import { leastGridCellMm } from '../steps/grid.ts';
import type { MetreBox } from '../join/pack-heights.ts';
import type { Box } from './inspect.ts';

/** One pack of an area. */
export interface AreaPart {
  readonly frame: Frame;
  /** A box in degrees whose frame in the zone of `frame` is `frame` again. */
  readonly box: Box;
}

/** The longest side of a pack that is cut out of an area. */
const LONGEST_M = Math.floor(MAX_SIDE_M / LATTICE_M) * LATTICE_M;

/** The most packs of one area, as its manifests can number them. */
export const MOST_PARTS = 1024;

/** Where the zone at a longitude can change with the latitude (Norway and Svalbard), and the hemisphere. */
const ZONE_LATITUDES = [0, 56, 64, 72] as const;

/** Every border of a zone, those of the exceptions too, is a multiple of this. */
const ZONE_STEP_DEG = 3;

/** The longest side of a square pack whose grid has room for cells of `cellMm`, in metres. */
export function largestSideM(cellMm: GridFrame['cellMm']): number {
  let [fits, over] = [1, LONGEST_M / LATTICE_M + 1];
  while (over - fits > 1) {
    const middle = Math.floor((fits + over) / 2);
    const side = middle * LATTICE_M;
    const square: Frame = {
      utmZone: 31,
      hemisphere: 'N',
      originEastingM: 400 * LATTICE_M,
      originNorthingM: 0,
      widthM: side,
      heightM: side,
    };
    if (leastGridCellMm(square) <= cellMm) fits = middle;
    else over = middle;
  }
  return fits * LATTICE_M;
}

/** A part of the area in one zone and one hemisphere. */
interface Piece {
  readonly zone: number;
  readonly box: Box;
}

/** The pieces of the latitudes `south` to `north`, between which no zone changes with the latitude. */
function piecesAcross([west, , east]: Box, south: number, north: number): Piece[] | null {
  const pieces: Piece[] = [];
  let from = west;
  while (from < east) {
    const border = (Math.floor(from / ZONE_STEP_DEG) + 1) * ZONE_STEP_DEG;
    const to = Math.min(border, east);
    const zone = utmZoneOf({ latDeg: (south + north) / 2, lonDeg: (from + to) / 2 });
    if (!zone.ok) return null;
    const last = pieces.at(-1);
    if (last?.zone === zone.value) {
      pieces[pieces.length - 1] = { zone: last.zone, box: [last.box[0], south, to, north] };
    } else {
      pieces.push({ zone: zone.value, box: [from, south, to, north] });
    }
    from = to;
  }
  return pieces;
}

/** The area cut along the borders of the zones and the equator; null where there is no zone. */
function piecesOf(area: Box): Piece[] | null {
  const [, south, , north] = area;
  const between = ZONE_LATITUDES.filter((latitude) => latitude > south && latitude < north);
  const latitudes = [south, ...between, north];
  let pieces: Piece[] = [];
  let row: Piece[] = [];
  for (const [i, to] of latitudes.slice(1).entries()) {
    const from = latitudes[i] ?? south;
    const next = piecesAcross(area, from, to);
    if (next === null) return null;
    // A latitude at which nothing changes for this area is no cut.
    const isSame =
      from !== 0 &&
      row.length === next.length &&
      row.every(({ zone, box }, at) => zone === next[at]?.zone && box[0] === next[at].box[0]);
    if (isSame) {
      row = row.map(({ zone, box }) => ({ zone, box: [box[0], box[1], box[2], to] }));
    } else {
      pieces = [...pieces, ...row];
      row = next;
    }
  }
  return [...pieces, ...row];
}

const down = (metres: number): number => Math.floor(metres / LATTICE_M) * LATTICE_M;
const up = (metres: number): number => Math.ceil(metres / LATTICE_M) * LATTICE_M;

/** The lines that cut `low` to `high` into steps of nearly equal length, none longer than `most`. */
function cutsOf(low: number, high: number, most: number): number[] {
  const [from, to] = [Math.floor(low / LATTICE_M), Math.ceil(high / LATTICE_M)];
  const steps = Math.ceil((to - from) / (most / LATTICE_M));
  return Array.from(
    { length: steps + 1 },
    (_, i) => (from + Math.floor(((to - from) * i) / steps)) * LATTICE_M,
  );
}

/** The side of the boxes in degrees by which a piece is laid over its grid. */
const PATCH_DEG = 0.5;

/**
 * The ground of a piece as rectangles of its grid, each a little larger than its own part. A piece leans in its
 * grid, so the one rectangle round all of it has corners without ground. Null where it lies too far from its zone.
 */
function groundOf({ zone, box }: Piece): MetreBox[] | null {
  const [west, south, east, north] = box;
  const [across, along] = [
    Math.ceil((east - west) / PATCH_DEG),
    Math.ceil((north - south) / PATCH_DEG),
  ];
  const ground: MetreBox[] = [];
  for (let i = 0; i < across; i += 1) {
    for (let j = 0; j < along; j += 1) {
      const patch = {
        minLon: west + ((east - west) * i) / across,
        minLat: south + ((north - south) * j) / along,
        maxLon: west + ((east - west) * (i + 1)) / across,
        maxLat: south + ((north - south) * (j + 1)) / along,
      };
      const bounds = boundsIn(patch, zone, south < 0);
      if (bounds === null) return null;
      ground.push([bounds.minX, bounds.minY, bounds.maxX, bounds.maxY]);
    }
  }
  return ground;
}

/** The frames of one piece, with sides of up to `mostM`; null where the piece lies too far from its zone. */
function partsOf(piece: Piece, mostM: number): Frame[] | null {
  const isSouth = piece.box[1] < 0;
  const ground = groundOf(piece);
  if (ground === null) return null;
  const lowest = (at: 0 | 1): number => Math.min(...ground.map((patch) => patch[at]));
  const highest = (at: 2 | 3): number => Math.max(...ground.map((patch) => patch[at]));
  const columns = cutsOf(lowest(0), highest(2), mostM);
  const rows = cutsOf(lowest(1), highest(3), mostM);
  const parts: Frame[] = [];
  for (const [i, east] of columns.slice(1).entries()) {
    const west = columns[i] ?? east;
    for (let j = rows.length - 1; j > 0; j -= 1) {
      const [south, north] = [rows[j - 1] ?? 0, rows[j] ?? 0];
      const inside = ground.filter(
        ([minX, minY, maxX, maxY]) => minX < east && maxX > west && minY < north && maxY > south,
      );
      if (inside.length === 0) continue;
      // Drawn in to the ground, which an outer pack may hold a corner of only.
      const least = (at: 0 | 1, edge: number): number =>
        Math.max(edge, down(Math.min(...inside.map((patch) => patch[at]))));
      const most = (at: 2 | 3, edge: number): number =>
        Math.min(edge, up(Math.max(...inside.map((patch) => patch[at]))));
      const [originEastingM, originNorthingM] = [least(0, west), least(1, south)];
      const own: Frame = {
        utmZone: piece.zone,
        hemisphere: isSouth ? 'S' : 'N',
        originEastingM,
        originNorthingM,
        widthM: most(2, east) - originEastingM,
        heightM: most(3, north) - originNorthingM,
      };
      parts.push(own);
    }
  }
  return parts;
}

/**
 * A box in degrees whose frame is `wanted`. Null for one that reaches over 6 degrees from the middle of its zone,
 * where no pack can be; only the wider zones of Norway and Svalbard come that near.
 */
function boxOf(wanted: Frame): Box | null {
  const extent = frameExtentE7(packFrameOf({ frame: wanted }));
  if (!extent.ok) return null;
  const { minLonE7, minLatE7, maxLonE7, maxLatE7 } = extent.value;
  const start = {
    minLon: minLonE7 / 1e7,
    minLat: minLatE7 / 1e7,
    maxLon: maxLonE7 / 1e7,
    maxLat: maxLatE7 / 1e7,
  };
  const { minLon, minLat, maxLon, maxLat } = extentOf(wanted, start);
  return [minLon, minLat, maxLon, maxLat];
}

/**
 * The packs that cover `area`: one when it fits, else several with sides of up to `mostM`.
 *
 * @param area - West, south, east and north in degrees, west of east.
 * @param mostM - The longest side of a pack in metres, at least 512 (`largestSideM`).
 * @returns `pack.extent-out-of-zone` for an area that reaches beyond 80° south or 84° north, or to the
 *   outer edge of the wider zones of Norway and Svalbard, and
 *   `pack.extent-too-large` for one of more than `MOST_PARTS` packs.
 */
export function splitArea(area: Box, mostM: number): Result<AreaPart[], DataError> {
  const [minLon, minLat, maxLon, maxLat] = area;
  const whole = frame({ extent: { minLon, minLat, maxLon, maxLat }, utmZone: 'auto' });
  if (whole.ok) return ok([{ frame: whole.value.frame, box: area }]);

  const refused = (code: string, message: string): Result<never, DataError> =>
    err(new DataError(code, { field: 'extent' }, { message: `extent: ${message}` }));
  const tooFar = () =>
    refused('pack.extent-out-of-zone', 'a part of it lies too far from any UTM zone');
  const frames: Frame[] = [];
  for (const piece of piecesOf(area) ?? [null]) {
    const own = piece && partsOf(piece, Math.min(mostM, LONGEST_M));
    if (own === null) return tooFar();
    frames.push(...own);
    if (frames.length > MOST_PARTS) {
      return refused('pack.extent-too-large', `it needs more than ${String(MOST_PARTS)} packs`);
    }
  }
  const parts: AreaPart[] = [];
  for (const own of frames) {
    const box = boxOf(own);
    if (box === null) return tooFar();
    parts.push({ frame: own, box });
  }
  return ok(parts);
}
