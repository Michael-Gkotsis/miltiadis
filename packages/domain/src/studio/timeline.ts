/**
 * The time line of a video: which frames it has, and how far each step is at any moment (M2 plan 1.11).
 *
 * @remarks
 * Owns: the times of the frames, the share of a step that is done, and what the steps of one thing say
 * of it at a moment: how much of it is there, and which changes have begun.
 * Does not own: what a share looks like (a line that is drawn up to it, a ring that grows: the thing
 * itself), the blending of two looks or views, or the file of the studio.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * DETERMINISM: integers only, so that a moment always gives the same frame. Test: `timeline.test.ts`.
 */
import { divFloor, mulDivFloor } from '../det-math/int.ts';

/** All of a thing or of a step: shares are counted in 65,536ths. */
export const WHOLE_SHARE = 65_536;

/** How a step runs: at one speed, or with a soft start and end. */
export type StepPace = 'even' | 'eased';

/** When a step runs. UNITS: milliseconds from the start of the video, whole and not negative. */
export interface StepTime {
  readonly startMs: number;
  /** 0 for a step that is done at once. */
  readonly lengthMs: number;
  readonly pace: StepPace;
}

/** One step of one thing. `appears` and `leaves` say whether it is there, `changes` how it looks. */
export interface TimelineStep extends StepTime {
  readonly kind: 'appears' | 'changes' | 'leaves';
}

/** A step that has begun, and how much of it is done, from 0 to `WHOLE_SHARE`. */
export interface BegunStep<S extends TimelineStep> {
  readonly step: S;
  readonly share: number;
}

/** What the steps of one thing say of it at one moment. */
export interface TimelineState<S extends TimelineStep> {
  /** How much of the thing is there, from 0 for nothing to `WHOLE_SHARE` for all of it. */
  readonly presence: number;
  /** The step that `presence` comes from; `null` before the first such step has begun. */
  readonly by: S | null;
  /** The changes that have begun, in the order in which they lie over one another. */
  readonly changes: readonly BegunStep<S>[];
}

/**
 * The number of frames of a video: one at its start and one for each full interval after it, so that a
 * step that ends with the video is seen done. `lengthMs` is up to one day, `fps` from 1 to 240.
 */
export const frameCountOf = (lengthMs: number, fps: number): number =>
  mulDivFloor(lengthMs, fps, 1000) + 1;

/** The moment that frame `index` shows. UNITS: milliseconds from the start of the video. */
export const frameTimeMs = (index: number, fps: number): number => mulDivFloor(index, 1000, fps);

/** How much of a step is done at `atMs`: 0 before its start, `WHOLE_SHARE` from its end on. */
export function stepShareAt({ startMs, lengthMs, pace }: StepTime, atMs: number): number {
  if (atMs < startMs) return 0;
  if (atMs >= startMs + lengthMs) return WHOLE_SHARE;
  const x = mulDivFloor(atMs - startMs, WHOLE_SHARE, lengthMs);
  // 3x^2 - 2x^3 in 65,536ths: both products stay below 2^51.
  return pace === 'even'
    ? x
    : divFloor(x * x * (3 * WHOLE_SHARE - 2 * x), WHOLE_SHARE * WHOLE_SHARE);
}

/**
 * What `steps`, all of one thing and in any order, say of it at `atMs`.
 *
 * @remarks
 * Of the steps that make it appear or leave, the one that began last decides; of two that begin
 * together, the later in the list. Before the first of them has begun, a thing is there unless that
 * first step makes it appear, so a thing without such steps is there all the time.
 */
export function timelineStateAt<S extends TimelineStep>(
  steps: readonly S[],
  atMs: number,
): TimelineState<S> {
  // A stable sort: steps that begin together keep the order of the list.
  const inOrder = [...steps].sort((a, b) => a.startMs - b.startMs);
  const begun = inOrder.filter(({ startMs }) => startMs <= atMs);
  const by = begun.findLast(({ kind }) => kind !== 'changes') ?? null;
  const first = inOrder.find(({ kind }) => kind !== 'changes');
  const share = by === null ? 0 : stepShareAt(by, atMs);
  const presence =
    by === null
      ? first?.kind === 'appears'
        ? 0
        : WHOLE_SHARE
      : by.kind === 'appears'
        ? share
        : WHOLE_SHARE - share;
  return {
    presence,
    by,
    changes: begun
      .filter(({ kind }) => kind === 'changes')
      .map((step) => ({ step, share: stepShareAt(step, atMs) })),
  };
}
