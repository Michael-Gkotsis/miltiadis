/**
 * The rows of the time line: one for each thing, with its steps side by side.
 *
 * @remarks
 * Owns: `rowsOf`, which row and which lane of it a step is in; `stayOf`, how long a thing is there; and
 * `snapped`, the moments that a step is drawn to.
 * Does not own: how they look (`../ui/time-line.tsx`) or changing them (`step-edits.ts`).
 * Runs in: every runtime. No DOM.
 */
import type { SavedStep } from '@miltiadis/domain';
import { keyOf } from '@/entities/moment/index.ts';

export interface Row {
  readonly key: string;
  readonly thing: SavedStep['thing'];
  /** Steps of the same lane do not cover one another, and each lane is in the order of time. */
  readonly lanes: readonly (readonly SavedStep[])[];
}

/** A drawing is one thing, whichever of its parts a step is of. */
export function rowKeyOf(thing: SavedStep['thing']): string {
  switch (thing.of) {
    case 'drawing':
    case 'kept':
    case 'words':
      return `${thing.of}/${String(thing.id)}`;
    case 'layer':
      return `layer/${thing.layer}`;
    case 'view':
      return 'view';
  }
}

const ORDER = { view: 0, words: 1, layer: 2, drawing: 3, kept: 3 } as const;

function lanesOf(steps: readonly SavedStep[]): Row['lanes'] {
  const lanes: SavedStep[][] = [];
  for (const step of [...steps].sort((a, b) => a.startMs - b.startMs)) {
    const free = lanes.find((lane) => {
      const last = lane.at(-1);
      return last === undefined || last.startMs + Math.max(1, last.lengthMs) <= step.startMs;
    });
    if (free === undefined) lanes.push([step]);
    else free.push(step);
  }
  return lanes;
}

/** The view first, then words, then the rest in the order of the steps. */
export function rowsOf(steps: readonly SavedStep[]): readonly Row[] {
  const byKey = new Map<string, SavedStep[]>();
  for (const step of steps) {
    const key = rowKeyOf(step.thing);
    const same = byKey.get(key);
    if (same === undefined) byKey.set(key, [step]);
    else same.push(step);
  }
  return [...byKey]
    .flatMap(([key, [first, ...rest]]) =>
      first === undefined ? [] : [{ key, thing: first.thing, lanes: lanesOf([first, ...rest]) }],
    )
    .sort((a, b) => ORDER[a.thing.of] - ORDER[b.thing.of]);
}

/** From when to when the thing of `step`, which appears, is there after it: until it leaves or the video ends. */
export function stayOf(
  step: SavedStep,
  steps: readonly SavedStep[],
  lengthMs: number,
): { readonly fromMs: number; readonly toMs: number } {
  const fromMs = step.startMs + step.lengthMs;
  const key = keyOf(step.thing);
  const next = steps
    .filter(
      ({ thing, kind, startMs }) => kind !== 'changes' && startMs >= fromMs && keyOf(thing) === key,
    )
    .map(({ startMs }) => startMs);
  return { fromMs, toMs: Math.min(lengthMs, ...next) };
}

/** `ms`, or the nearest of `edges` that is less than `nearMs` away from it. */
export function snapped(ms: number, edges: readonly number[], nearMs: number): number {
  const nearest = edges.reduce(
    (best, edge) => (Math.abs(edge - ms) < Math.abs(best - ms) ? edge : best),
    Number.POSITIVE_INFINITY,
  );
  return Math.abs(nearest - ms) < nearMs ? nearest : ms;
}
