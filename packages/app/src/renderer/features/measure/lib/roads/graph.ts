/**
 * The roads of some tiles as one network (M1 plan 8).
 *
 * @remarks
 * Owns: cutting each line at the edge of its tile, joining what meets, and the nearest place on a road.
 * Does not own: reading tiles (`tile.ts`) or finding a way (`follow.ts`).
 * Runs in: Electron renderer.
 *
 * A tile holds its roads a little beyond its edges, so that they are drawn without a seam; cut at the
 * edge, the two halves of a road end in the same place. A side road may end on the middle of another
 * without a common point: the other is then divided there. Roads that only cross, as at a bridge, stay
 * apart.
 */
import { TILE_UNITS, type Unit } from './tile.ts';

export interface Node {
  readonly at: Unit;
  readonly next: Node[];
}

/** Places nearer than this are one: rounding to whole units parts them, about 0.7 m at zoom 15. */
const SAME = 3;
/** The side of a square of the index of nodes, and of that of the ends of lines. */
const CELL = 8;
const END_CELL = 64;
/** More columns than the world has squares, so that every square has its own number. */
const COLUMNS = 2 ** 25;

/** Things by the square of the ground that they lie in. */
class Squares<T> {
  readonly #side: number;
  readonly #squares = new Map<number, T[]>();

  constructor(side: number) {
    this.#side = side;
  }

  add([x, y]: Unit, thing: T): void {
    const key = Math.floor(x / this.#side) * COLUMNS + Math.floor(y / this.#side);
    const square = this.#squares.get(key);
    if (square === undefined) this.#squares.set(key, [thing]);
    else square.push(thing);
  }

  /** What may lie in the box from `from` to `to`. */
  within([x0, y0]: Unit, [x1, y1]: Unit): readonly T[] {
    const side = this.#side;
    const found: T[] = [];
    for (let x = Math.floor(x0 / side); x <= Math.floor(x1 / side); x += 1) {
      for (let y = Math.floor(y0 / side); y <= Math.floor(y1 / side); y += 1) {
        const square = this.#squares.get(x * COLUMNS + y);
        if (square !== undefined) for (const thing of square) found.push(thing);
      }
    }
    return found;
  }
}

export const apart = ([ax, ay]: Unit, [bx, by]: Unit): number => Math.hypot(bx - ax, by - ay);

/** How far along the line from `a` to `b` the place nearest to `p` lies, 0 to 1. */
function shareOf([x, y]: Unit, [ax, ay]: Unit, [bx, by]: Unit): number {
  const [dx, dy] = [bx - ax, by - ay];
  const square = dx * dx + dy * dy;
  if (square === 0) return 0;
  return Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / square));
}

/** The place on the line from `a` to `b` that is nearest to `p`. */
export function nearestOn(p: Unit, a: Unit, b: Unit): Unit {
  const share = shareOf(p, a, b);
  return [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share];
}

/** The parts of `line` inside the tile that starts at `x0`, `y0` (Liang and Barsky's clipping). */
export function cutToTile(line: readonly Unit[], [x0, y0]: Unit): Unit[][] {
  const parts: Unit[][] = [];
  let part: Unit[] | null = null;
  for (const [i, b] of line.entries()) {
    const a = line[i - 1];
    if (a === undefined) continue;
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    let [enters, leaves] = [0, 1];
    for (const [speed, room] of [
      [-dx, a[0] - x0],
      [dx, x0 + TILE_UNITS - a[0]],
      [-dy, a[1] - y0],
      [dy, y0 + TILE_UNITS - a[1]],
    ] as const) {
      if (speed < 0) enters = Math.max(enters, room / speed);
      else if (speed > 0) leaves = Math.min(leaves, room / speed);
      else if (room < 0) leaves = -1;
    }
    if (enters > leaves) {
      part = null;
      continue;
    }
    const along = (share: number): Unit => [a[0] + dx * share, a[1] + dy * share];
    if (part === null || enters > 0) {
      part = [enters === 0 ? a : along(enters)];
      parts.push(part);
    }
    part.push(leaves === 1 ? b : along(leaves));
    if (leaves < 1) part = null;
  }
  return parts;
}

/** The network of `lines`, as its nodes. */
export function networkOf(lines: readonly (readonly Unit[])[]): readonly Node[] {
  const nodes: Node[] = [];
  const index = new Squares<Node>(CELL);
  const nodeAt = (at: Unit): Node => {
    const [x, y] = at;
    for (const node of index.within([x - SAME, y - SAME], [x + SAME, y + SAME])) {
      if (apart(node.at, at) <= SAME) return node;
    }
    const node: Node = { at, next: [] };
    nodes.push(node);
    index.add(at, node);
    return node;
  };
  const ends = new Squares<Unit>(END_CELL);
  for (const line of lines) {
    const [first, last] = [line[0], line.at(-1)];
    if (first !== undefined) ends.add(first, first);
    if (last !== undefined) ends.add(last, last);
  }
  for (const line of lines) {
    let from: Node | undefined;
    for (const [i, b] of line.entries()) {
      const a = line[i - 1];
      const on: (readonly [number, Unit])[] = [];
      if (a !== undefined) {
        const low: Unit = [Math.min(a[0], b[0]) - SAME, Math.min(a[1], b[1]) - SAME];
        const high: Unit = [Math.max(a[0], b[0]) + SAME, Math.max(a[1], b[1]) + SAME];
        for (const end of ends.within(low, high)) {
          if (end[0] < low[0] || end[0] > high[0] || end[1] < low[1] || end[1] > high[1]) continue;
          const share = shareOf(end, a, b);
          if (share > 0 && share < 1 && apart(nearestOn(end, a, b), end) <= SAME) {
            on.push([share, end]);
          }
        }
        on.sort(([p], [q]) => p - q);
      }
      for (const at of [...on.map(([, end]) => end), b]) {
        const to = nodeAt(at);
        if (from !== undefined && from !== to) {
          from.next.push(to);
          to.next.push(from);
        }
        from = to;
      }
    }
  }
  return nodes;
}
