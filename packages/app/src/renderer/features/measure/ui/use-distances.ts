import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import type { Geodetic } from '@miltiadis/domain';
import { courseOf } from '../lib/course.ts';
import { nameOf } from '../lib/readout.ts';
import { shownOf, type MeasureState } from '../model/measure-state.ts';
import { type MeasureSession } from '../model/measure-session.ts';
import { isPath } from '../model/kinds.ts';
import type { Measurement } from '../model/measurement.ts';

/** A distance as other features read it. */
export interface DrawnDistance {
  readonly id: number;
  readonly name: string;
  /** The course of each leg, of its own line first and then of each branch. */
  readonly paths: readonly (readonly (readonly Geodetic[])[])[];
  /** Another object once the distance runs elsewhere. */
  readonly key: object;
}

const runsAlike = (a: Measurement, b: Measurement): boolean =>
  a.points === b.points &&
  a.branches === b.branches &&
  a.shape === b.shape &&
  a.bends === b.bends &&
  a.ways === b.ways;

/**
 * Hands `give` every finished distance, at once and after each change; `isHeld` while a point or a leg
 * of one is being moved, which is then where the pointer has it.
 */
export function useDistances(
  { store }: MeasureSession,
  give: (distances: readonly DrawnDistance[], isHeld: boolean) => void,
): void {
  const { t } = useTranslation('measure');
  useEffect(() => {
    let last: MeasureState | null = null;
    let given: ReadonlyMap<number, Measurement> = new Map();
    const tell = (state: MeasureState): void => {
      const isSame =
        last?.committed === state.committed &&
        last.moving === state.moving &&
        last.bent === state.bent;
      last = state;
      if (isSame) return;
      const isHeld = state.moving !== null || state.bent !== null;
      const shown = isHeld ? shownOf(state) : undefined;
      const now = (each: Measurement): Measurement => (each.id === shown?.id ? shown : each);
      const lines = state.committed.filter(({ kind }) => isPath(kind)).map(now);
      // Another colour or label leaves a line where it was, so nothing is worked out again for that.
      given = new Map(
        lines.map((each) => {
          const before = given.get(each.id);
          return [each.id, before !== undefined && runsAlike(before, each) ? before : each];
        }),
      );
      give(
        lines.map((each) => {
          const key = given.get(each.id) ?? each;
          return { id: each.id, name: nameOf({ t }, each), paths: courseOf(key), key };
        }),
        isHeld,
      );
    };
    tell(store.getState());
    return store.subscribe(tell);
  }, [store, give, t]);
}
