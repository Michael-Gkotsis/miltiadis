/**
 * Whether the edge drawn for a strip is the edge of the ground that the strip covers (ADR-0074).
 *
 * @remarks
 * Owns: the pieces that the ground of a strip is made of, and holding a drawn edge against them.
 * Does not own: drawing the edge (`strip.ts`) or saying what is wrong with it (`readout.ts`).
 * Runs in: Electron renderer, without the DOM.
 *
 * `strip.ts` lays the two sides off one by one. Where a strip is hardly longer than wide and bends sharply, a side
 * can run through ground that the other side, or an end, covers. The area inside such an edge is wrong, so the
 * readout must not show it. An edge is right where all of it lies on the rim of the pieces, in none and beside one,
 * and where it is as long as that rim: ground that a strip goes round without covering has a rim of its own.
 */
import type { Geodetic } from '@miltiadis/domain';
import type { Strip } from '../model/measurement.ts';
import {
  CORNER_EVERY,
  laidOut,
  lengthOf,
  thoseNear,
  way,
  type Bounds,
  type Flat,
} from './strip.ts';

/** How far off the rim an edge may lie: two parts of a side join as near as a centimetre. */
const NEAR_M = 0.02;
/** How much of an edge may be off the rim, in widths of the strip: what is lost there is too little to show. */
const MOST_OFF = 0.02;

/** As far outside a side of a piece it is seen whether another piece goes on there; the fan of a slight turn is thin. */
const BEYOND_M = 1e-7;
/** As far two boxes run on into each other where they meet: a slight turn leaves no gap between them. */
const INTO_M = 10 * BEYOND_M;
/** How much rim may be missing from an edge, in widths of the strip: what so little goes round is not seen. */
const MOST_MISSED = 0.1;

/** A piece without inward corners, its corners counter-clockwise. */
type Piece = readonly Flat[];

/** The ground of a strip: a box along each leg, a fan round the outside of each turn, and the head of an arrow. */
function piecesOf(body: readonly Flat[], head: readonly Flat[], half: number): readonly Piece[] {
  const pieces: Piece[] = [];
  const beside = ([x, y]: Flat, angle: number): Flat => [
    x + half * Math.cos(angle),
    y + half * Math.sin(angle),
  ];
  let before: number | null = null;
  for (const [i, a] of body.entries()) {
    const b = body[i + 1];
    if (b === undefined) break;
    const [dx, dy] = way(a, b);
    const angle = Math.atan2(dy, dx);
    const [right, left] = [angle - Math.PI / 2, angle + Math.PI / 2];
    const [back, on] = [i === 0 ? 0 : INTO_M, i === body.length - 2 ? 0 : INTO_M];
    const start: Flat = [a[0] - dx * back, a[1] - dy * back];
    const end: Flat = [b[0] + dx * on, b[1] + dy * on];
    pieces.push([beside(start, right), beside(end, right), beside(end, left), beside(start, left)]);
    const turn =
      before === null ? 0 : Math.atan2(Math.sin(angle - before), Math.cos(angle - before));
    if (before !== null && turn !== 0) {
      const steps = Math.floor(Math.abs(turn) / CORNER_EVERY) + 1;
      // The outside of a turn to the left is on the right.
      const from = before - (Math.sign(turn) * Math.PI) / 2;
      const rim = Array.from({ length: steps + 1 }, (_, k) => beside(a, from + (turn * k) / steps));
      pieces.push([a, ...(turn < 0 ? rim.toReversed() : rim)]);
    }
    before = angle;
  }
  const [right, tip, left] = head;
  const neck = body.at(-1);
  if (right && tip && left && neck && before !== null) {
    pieces.push([right, tip, left]);
    // Where the head starts in a bend it stands askew. On one side there is a gap between it and the body, which is
    // drawn as covered; on the other they overlap.
    const [dx, dy] = way(neck, tip);
    for (const [wing, side] of [
      [right, -1],
      [left, 1],
    ] as const) {
      const corner = beside(neck, before + (side * Math.PI) / 2);
      const behindM = (neck[0] - corner[0]) * dx + (neck[1] - corner[1]) * dy;
      if (behindM > BEYOND_M) pieces.push(side < 0 ? [neck, corner, wing] : [neck, wing, corner]);
    }
  }
  return pieces;
}

/** The part of the leg from `a` to `b` in `piece`, made larger by `more` metres on every side; null for none. */
function partIn(piece: Piece, a: Flat, b: Flat, more: number): readonly [number, number] | null {
  let [from, to] = [0, 1];
  for (const [i, c] of piece.entries()) {
    const d = piece[(i + 1) % piece.length] ?? c;
    const [dx, dy] = way(c, d);
    if (c[0] === d[0] && c[1] === d[1]) continue;
    // Metres on the inner side of this side of the piece, at both ends of the leg.
    const atA = dx * (a[1] - c[1]) - dy * (a[0] - c[0]) + more;
    const atB = dx * (b[1] - c[1]) - dy * (b[0] - c[0]) + more;
    if (atA < 0 && atB < 0) return null;
    if (atA < 0) from = Math.max(from, atA / (atA - atB));
    else if (atB < 0) to = Math.min(to, atA / (atA - atB));
    if (from >= to) return null;
  }
  return [from, to];
}

/** How much of 0 to 1 `spans` cover together. */
function shareOf(spans: readonly (readonly [number, number])[]): number {
  let [share, end] = [0, 0];
  for (const [from, to] of [...spans].sort(([a], [b]) => a - b)) {
    share += Math.max(0, to - Math.max(from, end));
    end = Math.max(end, to);
  }
  return share;
}

const boundsOf = (places: readonly Flat[], more: number): Bounds => {
  const [xs, ys] = [places.map(([x]) => x), places.map(([, y]) => y)];
  return [
    Math.min(...xs) - more,
    Math.min(...ys) - more,
    Math.max(...xs) + more,
    Math.max(...ys) + more,
  ];
};

/** Whether `edge`, drawn for the strip along `course`, goes round the ground of that strip and nothing else. */
export function isEdgeOfStrip(
  edge: readonly Geodetic[],
  course: readonly Geodetic[],
  strip: Strip,
): boolean {
  const laid = laidOut(course, strip);
  if (laid === null) return false;
  const pieces = piecesOf(laid.body, laid.head, strip.widthM / 2);
  const somePiece = thoseNear(pieces.map((piece) => boundsOf(piece, 0)));
  /** The share of the leg from `a` to `b` that lies in some piece, each made larger by `more` metres. */
  const covered = (a: Flat, b: Flat, more: number): number => {
    const spans: (readonly [number, number])[] = [];
    somePiece(boundsOf([a, b], NEAR_M), (k) => {
      const part = partIn(pieces[k] ?? [], a, b, more);
      if (part !== null) spans.push(part);
      return false;
    });
    return shareOf(spans);
  };

  const path = edge.map(laid.flat.to);
  let [edgeM, offM] = [0, 0];
  for (const [i, b] of path.entries()) {
    const a = path[i - 1];
    if (a === undefined) continue;
    const length = lengthOf(a, b);
    edgeM += length;
    offM += length * (covered(a, b, -NEAR_M) + 1 - covered(a, b, NEAR_M));
    if (offM > MOST_OFF * strip.widthM) return false;
  }
  let rimM = 0;
  for (const piece of pieces) {
    for (const [i, a] of piece.entries()) {
      const b = piece[(i + 1) % piece.length] ?? a;
      const [dx, dy] = way(a, b);
      const beyond = ([x, y]: Flat): Flat => [x + dy * BEYOND_M, y - dx * BEYOND_M];
      rimM += lengthOf(a, b) * (1 - covered(beyond(a), beyond(b), 0));
    }
    if (rimM - edgeM > MOST_MISSED * strip.widthM) return false;
  }
  return true;
}
