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

/** `line` moved by `by` to its right, as MapLibre moves one; a closed line stays closed. */
export function offsetLine(line: readonly Spot[], by: number): readonly Spot[] {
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
  return spots.map(([x, y], i) => {
    const isEnd = i === 0 || i === spots.length - 1;
    const before = normals[isEnd && isClosed ? normals.length - 1 : i - 1];
    const after = normals[isEnd && isClosed ? 0 : i];
    const [ax, ay] = before ?? after ?? [0, 0];
    const [bx, by2] = after ?? before ?? [0, 0];
    // The two normals together point along the corner; `1 + dot` is what brings it to its length.
    const scale = Math.min(1 / (1 + ax * bx + ay * by2), MITER_LIMIT / 2);
    return [x + by * (ax + bx) * scale, y + by * (ay + by2) * scale];
  });
}
