/**
 * A straight line on the map in pieces, where only a part of it is there.
 *
 * @remarks
 * Owns: `piecesOf`: the pieces of a part of a line, parted where the first thing in the way stands.
 * Does not own: how they look (`overlay.ts`) or the answer (`../model/answers.ts`).
 * Runs in: every runtime. No DOM.
 */
import type { Geodetic } from '@miltiadis/domain';

/** `open`: seen from A up to here; `blocked`: what lies behind the first thing in the way. */
export type Part = 'open' | 'blocked' | 'plain';

export interface Piece {
  readonly from: Geodetic;
  readonly to: Geodetic;
  readonly part: Part;
}

export interface WholeLine {
  readonly a: Geodetic;
  readonly b: Geodetic;
  /** The first thing in the way, and how far along the line it stands, 0 to 1. */
  readonly block: { readonly at: Geodetic; readonly blockShare: number } | null;
  /** The part that a line without anything in the way is. */
  readonly usual: Part;
}

/** The map draws straight in its projection; on a line of 30 km this is off by less than one of its pixels. */
const between = (a: Geodetic, b: Geodetic, share: number): Geodetic => {
  if (share <= 0) return a;
  if (share >= 1) return b;
  return {
    latDeg: a.latDeg + (b.latDeg - a.latDeg) * share,
    lonDeg: a.lonDeg + (b.lonDeg - a.lonDeg) * share,
  };
};

/** What is there of the line from the part `from` of its length to `to`, 0 to 1. */
export function piecesOf(
  { a, b, block, usual }: WholeLine,
  from: number,
  to: number,
): readonly Piece[] {
  const stretch = (p: Geodetic, q: Geodetic, start: number, end: number, part: Part): Piece[] => {
    const [first, last] = [Math.max(from, start), Math.min(to, end)];
    if (last <= first) return [];
    const at = (share: number): Geodetic => between(p, q, (share - start) / (end - start));
    return [{ from: at(first), to: at(last), part }];
  };
  if (block === null) return stretch(a, b, 0, 1, usual);
  return [
    ...stretch(a, block.at, 0, block.blockShare, 'open'),
    ...stretch(block.at, b, block.blockShare, 1, 'blocked'),
  ];
}
