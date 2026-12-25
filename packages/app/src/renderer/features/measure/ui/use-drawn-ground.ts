import type { Geodetic } from '@miltiadis/domain';
import { useMemo } from 'react';
import { middleOf } from '../lib/changes.ts';
import { edgesOf } from '../lib/figures.ts';
import { isPath } from '../model/kinds.ts';
import type { Measurement } from '../model/measurement.ts';

/** Where a drawing lies on the ground, for what other features say of that ground. */
export interface DrawnGround {
  readonly id: number;
  /** It runs from place to place: `useDistances` hands it out too. */
  readonly isLine: boolean;
  /** The closed line round what it covers, or null; the same object while it covers the same. */
  readonly edge: readonly Geodetic[] | null;
  /** The place that stands for it: where it is, where it starts, or its middle. */
  readonly from: { readonly at: Geodetic; readonly is: 'place' | 'start' | 'middle' };
}

export function useDrawnGround(drawing: Measurement): DrawnGround | null {
  const { id, kind, points, branches, extent, shape, bends, ways } = drawing;
  // Another label or colour leaves it where it was, so nothing is worked out again for that.
  const edge = useMemo(
    () => edgesOf({ kind, points, branches, extent, shape, bends, ways })[0] ?? null,
    [kind, points, branches, extent, shape, bends, ways],
  );
  const [first] = points;
  if (first === undefined) return null;
  const isLine = isPath(kind);
  const isRound = extent !== null && !isLine;
  if (isLine || kind === 'bearing') return { id, isLine, edge, from: { at: first, is: 'start' } };
  if (edge === null || isRound) {
    const is = edge === null || extent?.kind === 'sector' ? 'place' : 'middle';
    return { id, isLine, edge, from: { at: first, is } };
  }
  return { id, isLine, edge, from: { at: middleOf([drawing]) ?? first, is: 'middle' } };
}
