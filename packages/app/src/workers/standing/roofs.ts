/**
 * Buildings with measured heights as bodies: a roof of the measured shape and upright walls along the outline
 * (M17; ADR-0100).
 *
 * @remarks
 * Owns: which outlines stand, the smoothed height of a roof, and the triangles of one tile.
 * Does not own: reading outlines and heights (`../tile-join.worker.ts`) or drawing (`shared/map-adapter/relief`).
 * Runs in: Web Worker. Pure.
 *
 * A survey from the air sees a wall as a slope of a cell or two, and an outline is often a metre beside the
 * house. So the heights near an outline are not used: a roof goes on to its outline as high as it is inside.
 *
 * A building that a tile edge cuts is made in both tiles, each up to the edge. The heights near the edge can differ a
 * little between two tiles, so a roof hangs down there a little way, which closes the gap.
 *
 * For the picture only: no calculation reads these shapes.
 */
import { DataError } from '@miltiadis/domain';
import type { SquarePoint, TileArea } from '@miltiadis/domain/tiles';
import { fillAreas } from './areas.ts';

/** UNITS: m. Lower than this an outline has nothing on it, such as a house that was pulled down. */
const STANDS_FROM_M = 2;
/** UNITS: m. How far inside the outline a roof is sure to be measured. */
const INSIDE_M = 0.8;
/** UNITS: m. The reach of the median that takes chimneys, birds and noise off a roof, and its most cells. */
const MEDIAN_M = 1.7;
const MEDIAN_CELLS = 2;
/** UNITS: m. How far a wall goes below the lowest ground of its building, since the ground is drawn more coarsely. */
const FOOT_M = 5;
/** UNITS: m. How far a roof hangs down at the edge of a tile. */
const HEM_M = 1.5;
/** Cells of a roof along a tile. */
const CELLS = 256;
/** The most corners of the triangles of a tile, 48 MB: seven times those of a dense city. */
const MOST_CORNERS = 3_000_000;
/**
 * The most work for one tile, a few seconds; a dense city takes a tenth of it. Counted in looks at an edge while a roof
 * is cut into rows; to cut out a piece of a roof or a wall takes as long as some fifty of them.
 */
const MOST_WORK = 50_000_000;
const PIECE = 50;
/** The numbers of a corner: place in the square of the tile, height in metres, light. */
export const ROOF_FLOATS = 4;

/** What is known of a tile. The heights may be of a coarser tile that holds it. */
export interface RoofParts {
  /** In the square of the tile that is made. */
  readonly outlines: readonly TileArea[];
  /** Metres, with buildings and without. */
  readonly surface: Float32Array;
  readonly bare: Float32Array;
  readonly sidePx: number;
  /** Where the tile lies in the heights: its place `p` is at `(p + from) / times` of them. */
  readonly times: number;
  readonly from: readonly [x: number, y: number];
  /** UNITS: m of the ground. */
  readonly pixelM: number;
}

/**
 * The corners of triangles, {@link ROOF_FLOATS} numbers each. The light of a wall is 0 to 1; that of a roof is
 * the same below 0, so that a roof can carry the photo.
 */
export type RoofMesh = Float32Array<ArrayBuffer>;

/** The middle one of the first `count` numbers of `of`, which are sorted here. */
function middleOf(of: Float32Array, count: number): number {
  const part = of.subarray(0, count).sort();
  return part[count >> 1] ?? 0;
}

/**
 * Heights of roofs for every pixel in and beside an outline, NaN elsewhere; and for each area the lowest ground under
 * its roof. The ground beside it may be none: at the edge of a pack the heights end.
 */
function roofHeights(
  parts: RoofParts,
  areas: readonly TileArea[],
): { readonly roofs: Float32Array; readonly feet: readonly number[] } {
  const { surface, bare, sidePx, pixelM } = parts;
  const owners = new Int32Array(sidePx * sidePx);
  fillAreas({ sidePx, marginPx: 0 }, areas, (area, first, end) => {
    owners.fill(area + 1, first, end);
  });
  const pixels = areas.map((): number[] => []);
  for (let i = 0; i < owners.length; i += 1) {
    const owner = owners[i] ?? 0;
    if (owner > 0) pixels[owner - 1]?.push(i);
  }
  const above = (i: number): number => (surface[i] ?? 0) - (bare[i] ?? 0);
  const reach = Math.round(INSIDE_M / pixelM);
  const isInside = (i: number, owner: number): boolean => {
    for (const step of [1, -1, sidePx, -sidePx]) {
      for (let far = 1; far <= reach; far += 1) {
        const beside = i + step * far;
        // At the edge of the tile the outline goes on.
        const isOver =
          Math.abs(step) === 1 && Math.floor(beside / sidePx) !== Math.floor(i / sidePx);
        if (isOver || beside < 0 || beside >= owners.length) break;
        if (owners[beside] !== owner) return false;
      }
    }
    return true;
  };
  const roofs = new Float32Array(sidePx * sidePx).fill(NaN);
  const spread = (
    from: readonly number[],
    isOwn: (to: number, by: number) => boolean,
  ): number[] => {
    const next: number[] = [];
    for (const i of from) {
      const column = i % sidePx;
      const beside = [
        ...(column > 0 ? [i - 1] : []),
        ...(column < sidePx - 1 ? [i + 1] : []),
        i - sidePx,
        i + sidePx,
      ];
      for (const to of beside) {
        if (to < 0 || to >= roofs.length || !Number.isNaN(roofs[to]) || !isOwn(to, i)) continue;
        roofs[to] = roofs[i] ?? 0;
        next.push(to);
      }
    }
    return next;
  };
  let sure: number[] = [];
  const feet = areas.map(() => NaN);
  const list = new Float32Array(pixels.reduce((most, { length }) => Math.max(most, length), 1));
  for (const [area, own] of pixels.entries()) {
    own.forEach((i, at) => (list[at] = above(i)));
    if (own.length === 0 || middleOf(list, own.length) < STANDS_FROM_M) continue;
    const high = own.filter((i) => above(i) >= STANDS_FROM_M);
    feet[area] = high.reduce((lowest, i) => Math.min(lowest, bare[i] ?? 0), Infinity);
    const inside = high.filter((i) => isInside(i, area + 1));
    const kept = inside.length * 5 >= own.length ? inside : high;
    for (const i of kept) roofs[i] = surface[i] ?? 0;
    // One by one: a hall has more pixels than a call may have arguments.
    for (const i of kept) sure.push(i);
  }
  while (sure.length > 0) sure = spread(sure, (to, by) => owners[to] === owners[by]);
  // Smoothed only with heights of the same building.
  const wide = Math.min(MEDIAN_CELLS, Math.round(MEDIAN_M / pixelM));
  const near = new Float32Array((2 * wide + 1) ** 2);
  const smoothed = roofs.slice();
  // Hot: a town has some 100,000 of these pixels in a tile.
  for (const [area, own] of pixels.entries()) {
    for (const i of own) {
      if (Number.isNaN(roofs[i])) continue;
      const [row, column] = [Math.floor(i / sidePx), i % sidePx];
      let count = 0;
      for (let y = Math.max(0, row - wide); y <= Math.min(sidePx - 1, row + wide); y += 1) {
        for (let x = Math.max(0, column - wide); x <= Math.min(sidePx - 1, column + wide); x += 1) {
          if (owners[y * sidePx + x] !== area + 1) continue;
          near[count] = roofs[y * sidePx + x] ?? 0;
          count += 1;
        }
      }
      smoothed[i] = middleOf(near, count);
    }
  }
  roofs.set(smoothed);
  // Two pixels further, for the heights between the middles of pixels.
  let edge = pixels.flat().filter((i) => !Number.isNaN(roofs[i]));
  for (let ring = 0; ring < 2; ring += 1) edge = spread(edge, () => true);
  return { roofs, feet };
}

/** The height at a place of the tile, between the middles of pixels. */
function heightAt({ sidePx, times, from }: RoofParts, heights: Float32Array, x: number, y: number) {
  const atX = Math.min(sidePx - 1, Math.max(0, ((x + from[0]) / times) * sidePx - 0.5));
  const atY = Math.min(sidePx - 1, Math.max(0, ((y + from[1]) / times) * sidePx - 0.5));
  const [left, top] = [
    Math.min(sidePx - 2, Math.floor(atX)),
    Math.min(sidePx - 2, Math.floor(atY)),
  ];
  const [u, v] = [atX - left, atY - top];
  let sum = 0;
  let weight = 0;
  // Hot: every corner of every triangle asks here.
  for (let i = 0; i < 4; i += 1) {
    const [right, down] = [i & 1, i >> 1];
    const height = heights[(top + down) * sidePx + left + right] ?? NaN;
    if (Number.isNaN(height)) continue;
    const share = (right === 1 ? u : 1 - u) * (down === 1 ? v : 1 - v);
    sum += height * share;
    weight += share;
  }
  return weight > 0 ? sum / weight : NaN;
}

/** Counts work, and ends it when it is more than any real tile takes. */
class Work {
  #left = MOST_WORK;

  spend(looks: number): void {
    this.#left -= looks;
    if (this.#left < 0) throw new DataError('pack.tile-unknown');
  }
}

/** A list of numbers that grows. */
class Corners {
  #data = new Float32Array(1 << 14);
  #length = 0;

  /** One corner. */
  add(x: number, y: number, z: number, light: number): void {
    if (this.#length + ROOF_FLOATS > this.#data.length) {
      const most = MOST_CORNERS * ROOF_FLOATS;
      if (this.#length >= most) throw new DataError('pack.tile-unknown');
      const larger = new Float32Array(Math.min(most, this.#data.length * 2));
      larger.set(this.#data);
      this.#data = larger;
    }
    this.#data[this.#length] = x;
    this.#data[this.#length + 1] = y;
    this.#data[this.#length + 2] = z;
    this.#data[this.#length + 3] = light;
    this.#length += ROOF_FLOATS;
  }

  /** What was added, in memory of its own. */
  take(): RoofMesh {
    return this.#data.slice(0, this.#length);
  }
}

/** The places where a line from `a` to `b` crosses the cells and the edges of the tile, both ends included. */
function cutByCells(a: SquarePoint, b: SquarePoint): SquarePoint[] {
  const shares = new Set([0, 1]);
  for (const axis of [0, 1] as const) {
    const [from, to] = [a[axis] * CELLS, b[axis] * CELLS];
    // Beside the tile it is not cut, however far it goes.
    const last = Math.min(CELLS, Math.max(from, to));
    for (let line = Math.max(0, Math.ceil(Math.min(from, to))); line <= last; line += 1) {
      const share = (line - from) / (to - from);
      if (share > 0 && share < 1) shares.add(share);
    }
  }
  return [...shares]
    .sort((p, q) => p - q)
    .map((share) => [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share]);
}

/** The light on a surface that looks to `x`, `y`, `z` (east, south, up; of length 1), from the north-west. */
const lightOn = (x: number, y: number, z: number): number =>
  Math.min(1, Math.max(0.3, 0.62 - 0.14 * x - 0.14 * y + 0.24 * z));

/**
 * The bodies of the buildings of one tile; null when none stands there.
 *
 * @throws DataError `pack.tile-unknown` when there are more than any real tile has.
 */
export function roofMesh(parts: RoofParts): RoofMesh | null {
  const { times, from, sidePx, pixelM } = parts;
  // The heights are read as they were written, so a tile finds the same roof as its neighbours.
  const inHeights = parts.outlines.map(({ rings, value }) => ({
    value,
    rings: rings.map((ring) =>
      ring.map(([x, y]) => [(x + from[0]) / times, (y + from[1]) / times] as const),
    ),
  }));
  const { roofs, feet } = roofHeights(parts, inHeights);
  const corners = new Corners();
  const roofAt = (x: number, y: number): number => heightAt(parts, roofs, x, y);
  const sideM = (sidePx * pixelM) / times;

  const roof = (a: SquarePoint, b: SquarePoint, c: SquarePoint): void => {
    const [za, zb, zc] = [a, b, c].map(([x, y]) => roofAt(x, y)) as [number, number, number];
    if (Number.isNaN(za + zb + zc)) return;
    const [ux, uy, uz] = [(b[0] - a[0]) * sideM, (b[1] - a[1]) * sideM, zb - za];
    const [vx, vy, vz] = [(c[0] - a[0]) * sideM, (c[1] - a[1]) * sideM, zc - za];
    const across = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx] as const;
    const length = Math.hypot(...across) * (across[2] < 0 ? -1 : 1);
    if (length === 0) return;
    const light = -lightOn(across[0] / length, across[1] / length, across[2] / length);
    corners.add(...a, za, light);
    corners.add(...b, zb, light);
    corners.add(...c, zc, light);
  };
  /** An upright piece under the line from `a` to `b`; `drop` gives its lower edge. */
  const curtain = (
    a: SquarePoint,
    b: SquarePoint,
    drop: (height: number) => number,
    light: number,
  ): void => {
    const [za, zb] = [roofAt(...a), roofAt(...b)];
    if (Number.isNaN(za + zb)) return;
    const [fa, fb] = [drop(za), drop(zb)];
    for (const [at, z] of [
      [a, fa],
      [b, fb],
      [a, za],
      [b, fb],
      [b, zb],
      [a, za],
    ] as const)
      corners.add(...at, z, light);
  };
  const hem = (a: SquarePoint, b: SquarePoint): void => {
    curtain(a, b, (height) => height - HEM_M, -lightOn(0, 0, 1));
  };

  const work = new Work();
  for (const [area, { rings }] of parts.outlines.entries()) {
    const foot = (feet[area] ?? NaN) - FOOT_M;
    // Nothing stands on it, though a neighbour's roof reaches a little over its edge.
    if (Number.isNaN(foot)) continue;
    addRoof(rings, work, roof, hem);
    // The rings of a tile keep the building on their right, those of its courtyards too.
    for (const ring of rings) {
      for (const [i, a] of ring.entries()) {
        const b = ring[(i + 1) % ring.length] ?? a;
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (length === 0) continue;
        // What lies in the margin of the tile belongs to its neighbour.
        const isBeside = [0, 1].some((axis) => {
          const [from = 0, to = 0] = [a[axis], b[axis]];
          return Math.max(from, to) < 0 || Math.min(from, to) >= 1;
        });
        if (isBeside) continue;
        const light = lightOn((b[1] - a[1]) / length, (a[0] - b[0]) / length, 0);
        const line = cutByCells(a, b);
        work.spend(line.length * PIECE);
        for (const [j, p] of line.entries()) {
          const q = line[j + 1];
          if (q === undefined) break;
          const [x, y] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
          // Also the line that cut it there.
          if (x < 0 || y < 0 || x >= 1 || y >= 1) continue;
          curtain(p, q, () => foot, light);
        }
      }
    }
  }
  const mesh = corners.take();
  return mesh.length === 0 ? null : mesh;
}

/**
 * Cuts the area inside `rings` and inside the tile into triangles no larger than a cell. Between two heights at
 * which nothing begins or ends, an area is a row of pieces with straight sides, whatever its shape.
 */
function addRoof(
  rings: TileArea['rings'],
  work: Work,
  roof: (a: SquarePoint, b: SquarePoint, c: SquarePoint) => void,
  hem: (a: SquarePoint, b: SquarePoint) => void,
): void {
  const edges = rings.flatMap((ring) =>
    ring.flatMap((a, i) => {
      const b = ring[(i + 1) % ring.length] ?? a;
      if (a[1] === b[1]) return [];
      return [a[1] < b[1] ? ([a, b] as const) : ([b, a] as const)];
    }),
  );
  const ys = edges.flatMap(([a, b]) => [a[1], b[1]]);
  const north = Math.max(
    0,
    ys.reduce((least, y) => Math.min(least, y), 1),
  );
  const south = Math.min(
    1,
    ys.reduce((most, y) => Math.max(most, y), 0),
  );
  const cuts = new Set([north, south, ...ys.filter((y) => y > north && y < south)]);
  for (let line = Math.ceil(north * CELLS); line < south * CELLS; line += 1) cuts.add(line / CELLS);
  const rows = [...cuts].filter((y) => y >= north).sort((a, b) => a - b);
  work.spend(rows.length * edges.length);
  for (const [i, top] of rows.entries()) {
    const bottom = rows[i + 1];
    if (bottom === undefined) break;
    const middle = (top + bottom) / 2;
    const sides = edges
      .filter(([a, b]) => a[1] <= middle && b[1] > middle)
      .map(([a, b]) => {
        const at = (y: number): number => a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]);
        return { top: at(top), bottom: at(bottom), middle: at(middle) };
      })
      .sort((a, b) => a.middle - b.middle);
    for (let s = 0; s + 1 < sides.length; s += 2) {
      const [left, right] = [sides[s], sides[s + 1]];
      if (left === undefined || right === undefined) break;
      const shape: SquarePoint[] = [
        [left.top, top],
        [right.top, top],
        [right.bottom, bottom],
        [left.bottom, bottom],
      ];
      const first = Math.max(0, Math.floor(Math.min(left.top, left.bottom) * CELLS));
      const last = Math.min(CELLS, Math.ceil(Math.max(right.top, right.bottom) * CELLS));
      work.spend(Math.max(0, last - first) * PIECE);
      for (let column = first; column < last; column += 1) {
        const piece = between(between(shape, column / CELLS, 1), (column + 1) / CELLS, -1);
        const [a] = piece;
        if (a === undefined) continue;
        for (let c = 1; c + 1 < piece.length; c += 1) roof(a, piece[c] ?? a, piece[c + 1] ?? a);
        for (const [c, p] of piece.entries()) {
          const q = piece[(c + 1) % piece.length] ?? p;
          const isAtEdge = [0, 1].some(
            (edge) => (p[0] === edge && q[0] === edge) || (p[1] === edge && q[1] === edge),
          );
          if (isAtEdge) hem(p, q);
        }
      }
    }
  }
}

/** What of a convex shape lies east (`side` 1) or west (-1) of `x`. */
function between(shape: readonly SquarePoint[], x: number, side: 1 | -1): SquarePoint[] {
  const out: SquarePoint[] = [];
  for (const [i, a] of shape.entries()) {
    const b = shape[(i + 1) % shape.length] ?? a;
    const [here, there] = [(a[0] - x) * side, (b[0] - x) * side];
    if (here >= 0) out.push(a);
    if (here > 0 !== there > 0 && here !== 0 && there !== 0) {
      out.push([x, a[1] + ((x - a[0]) / (b[0] - a[0])) * (b[1] - a[1])]);
    }
  }
  return out;
}
