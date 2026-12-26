/**
 * Changes of the steps of a video in time, as pure recipes (`docs/design/keys.md`, "In the studio").
 *
 * @remarks
 * Owns: moving, and which steps go along when one is made longer or taken out.
 * Does not own: writing them (`../model/videos.ts`, which also holds them inside the video) or the keys.
 * Runs in: every runtime. No DOM.
 */
import type { SavedStep } from '@miltiadis/domain';

type Steps = readonly SavedStep[];

const endOf = ({ startMs, lengthMs }: SavedStep): number => startMs + lengthMs;

const changed = (steps: Steps, id: number, change: (step: SavedStep) => SavedStep): Steps =>
  steps.map((step) => (step.id === id ? change(step) : step));

/** Lets a step begin at `atMs` and end where it did; nothing where that is before. */
export const beginningAt = (steps: Steps, id: number, atMs: number): Steps =>
  changed(steps, id, (step) =>
    atMs >= endOf(step) ? step : { ...step, startMs: atMs, lengthMs: endOf(step) - atMs },
  );

/** Lets a step end at `atMs`; nothing where that is before it begins. */
export const endingAt = (steps: Steps, id: number, atMs: number): Steps =>
  changed(steps, id, (step) =>
    atMs <= step.startMs ? step : { ...step, lengthMs: atMs - step.startMs },
  );

export const movedBy = (steps: Steps, id: number, ms: number): Steps =>
  changed(steps, id, (step) => ({ ...step, startMs: Math.max(0, step.startMs + ms) }));

/** Moves a step, and all that begin at its end or later. */
export function movedWithRest(steps: Steps, id: number, ms: number): Steps {
  const first = steps.find((step) => step.id === id);
  if (first === undefined) return steps;
  // Together, so that none of them comes nearer to another at the start of the video.
  const by = Math.max(ms, -first.startMs);
  return steps.map((step) =>
    step.id === id || step.startMs >= endOf(first) ? { ...step, startMs: step.startMs + by } : step,
  );
}

/** Takes a step out; with `isClosing` those after it come up by its length. */
export function without(steps: Steps, id: number, isClosing = false): Steps {
  const gone = steps.find((step) => step.id === id);
  if (gone === undefined) return steps;
  return steps.flatMap((step) => {
    if (step.id === id) return [];
    const isAfter = isClosing && step.startMs >= endOf(gone);
    return [isAfter ? { ...step, startMs: step.startMs - gone.lengthMs } : step];
  });
}

/** `step` with the way of `like`: how it comes, how long it takes and at what pace, as far as both have it. */
export function inTheWayOf(step: SavedStep, like: SavedStep): SavedStep {
  const targetMm = step.change?.targetMm;
  const isSameSort = step.thing.of === like.thing.of;
  const isLine = step.way === 'along' && like.way === 'along';
  return {
    ...step,
    lengthMs: like.lengthMs,
    pace: like.pace,
    way: isSameSort && step.kind !== 'changes' ? like.way : step.way,
    ...(isLine ? { hasRest: like.hasRest, hasLength: like.hasLength } : {}),
    change:
      step.change !== null && like.change !== null
        ? {
            ...like.change,
            // What is the thing's own, not its look.
            text: step.change.text,
            place: step.change.place,
            radiusMm: step.change.radiusMm,
            targetMm,
          }
        : step.change,
  };
}

/** The moments at which a step begins or ends, in order, each once, from the start of the video to its end. */
export const edgesOf = (steps: Steps, lengthMs: number): readonly number[] =>
  [...new Set([0, ...steps.flatMap((step) => [step.startMs, endOf(step)]), lengthMs])].sort(
    (a, b) => a - b,
  );
