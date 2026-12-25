/**
 * The view that goes with a line: a step of the view that runs as the step of the line does (M2 plan 1.11).
 *
 * @remarks
 * Owns: which step of the view goes with which run of a line, and keeping the two together when the line's
 * step is changed, moved or taken out.
 * Does not own: where the view stands on the way (`entities/moment`) or making such a step
 * (`../model/step-changes.ts`).
 * Runs in: every runtime. No DOM.
 */
import type { SavedStep } from '@miltiadis/domain';

type Run = Pick<
  SavedStep,
  'startMs' | 'lengthMs' | 'pace' | 'fromShare' | 'toShare' | 'isBackwards'
>;

/** When a step runs, and over which part of a line. */
export const runOf = ({
  startMs,
  lengthMs,
  pace,
  fromShare,
  toShare,
  isBackwards,
}: SavedStep): Run => ({ startMs, lengthMs, pace, fromShare, toShare, isBackwards });

/** Whether `step` is the view that goes with the run `line`. */
export const isFollowerOf = (step: SavedStep, line: SavedStep): boolean =>
  line.thing.of === 'drawing' &&
  line.way === 'along' &&
  step.follows === line.thing.id &&
  step.startMs === line.startMs &&
  step.lengthMs === line.lengthMs;

const isSameRun = (a: SavedStep, b: SavedStep): boolean =>
  a.way === b.way &&
  a.startMs === b.startMs &&
  a.lengthMs === b.lengthMs &&
  a.pace === b.pace &&
  a.fromShare === b.fromShare &&
  a.toShare === b.toShare &&
  a.isBackwards === b.isBackwards;

/**
 * `after` with each view that followed a line in `before` still following it. One whose line no longer runs
 * is taken out; one that was changed itself, and its line not, goes its own way. During a drag `before` is
 * what there was at the press: a line that passes over another view on its way does not take it along.
 */
export function withFollowers(
  before: readonly SavedStep[],
  after: readonly SavedStep[],
): readonly SavedStep[] {
  const now = new Map(after.map((step) => [step.id, step]));
  const runs = new Map<number, Run | null>();
  for (const view of before) {
    if (view.follows === null) continue;
    const line = before.find((step) => isFollowerOf(view, step));
    if (line === undefined) continue;
    const next = now.get(line.id);
    if (next !== undefined && isSameRun(next, line)) continue;
    runs.set(view.id, next?.way === 'along' ? runOf(next) : null);
  }
  if (runs.size === 0) return after;
  return after.flatMap((step) => {
    const run = runs.get(step.id);
    if (run === undefined) return [step];
    return run === null ? [] : [{ ...step, ...run }];
  });
}
