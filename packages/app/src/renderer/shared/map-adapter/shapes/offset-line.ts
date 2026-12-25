/**
 * A line that runs beside another, for shapes in a vector picture.
 *
 * @remarks
 * Owns: `offsetLine`.
 * Does not own: what is drawn along it (`shape-nodes.ts`).
 * Runs in: every runtime. No DOM.
 */

/** UNITS: CSS pixels, `y` downwards. */
export type Spot = readonly [number, number];

/** The longest corner, as a multiple of the distance: the limit of MapLibre. */
const MITER_LIMIT = 2;

/** UNITS: radians. The most that one piece of a round corner turns. */
const ROUND_STEP = Math.PI / 12;

/**
 * `line` moved by `by` to its right, as MapLibre moves one; a closed line stays closed. With `isRound` the
 * outer side of a corner is an arc round it.
 */
export function offsetLine(line: readonly Spot[], by: number, isRound = false): readonly Spot[] {
  if (by === 0) return line;
  const spots = line.filter(([x, y], i) => {
    const before = line[i - 1];
    return before?.[0] !== x || before[1] !== y;
  });
  const [first, last] = [spots[0], spots.at(-1)];
  if (first === undefined || last === undefined || spots.length < 2) return line;
  const isClosed = spots.length > 2 && first[0] === last[0] && first[1] === last[1];
  /** To the right of the piece that begins at `i`. */
  const normals = spots.slice(1).map(([x, y], i): Spot => {
    const [fromX, fromY] = spots[i] ?? [x, y];
    const length = Math.hypot(x - fromX, y - fromY);
    return [-(y - fromY) / length, (x - fromX) / length];
  });
  const moved = spots.flatMap(([x, y], i): readonly Spot[] => {
    const isEnd = i === 0 || i === spots.length - 1;
    const before = normals[isEnd && isClosed ? normals.length - 1 : i - 1];
    const after = normals[isEnd && isClosed ? 0 : i];
    const [ax, ay] = before ?? after ?? [0, 0];
    const [bx, by2] = after ?? before ?? [0, 0];
    const turn = Math.atan2(ax * by2 - ay * bx, ax * bx + ay * by2);
    // A turn to the right has its outer side on the left.
    if (isRound && turn * by < 0) {
      const count = Math.ceil(Math.abs(turn) / ROUND_STEP);
      return Array.from({ length: count + 1 }, (_, n): Spot => {
        const [cos, sin] = [Math.cos((turn * n) / count), Math.sin((turn * n) / count)];
        return [x + by * (ax * cos - ay * sin), y + by * (ax * sin + ay * cos)];
      });
    }
    // The two normals together point along the corner; `1 + dot` is what brings it to its length.
    const scale = Math.min(1 / (1 + ax * bx + ay * by2), MITER_LIMIT / 2);
    return [[x + by * (ax + bx) * scale, y + by * (ay + by2) * scale]];
  });
  // An arc at the seam is there from both ends: the ring closes where the first one begins.
  const start = moved[0];
  return isClosed && start !== undefined ? [...moved.slice(0, -1), start] : moved;
}
