/**
 * How long a video still takes to save (M2 plan 1.11, T107).
 *
 * @remarks
 * Owns: which frames have to be drawn, which of them are tried before the first one, and what is left by the
 * time that each took. A frame that shows the same as the one before costs next to nothing.
 * Does not own: drawing them (`../model/frames.ts`) or measuring the time (`../model/film.ts`).
 * Runs in: every runtime. No DOM.
 */

/** With fewer frames than this, trying three would take a good part of the time that is asked for. */
const FEW = 60;
/** The parts of the frames to be drawn at which one is tried: a view can be slow in 3D and fast before it. */
const TRIED_AT = [1 / 6, 1 / 2, 5 / 6];

export interface TimeLeft {
  /** Frames to draw and time before the first one, by their numbers; none for a short video. */
  readonly tries: readonly number[];
  /** One frame that was tried, or drawn for good, took `ms`. */
  readonly took: (frame: number, ms: number, isTry?: boolean) => void;
  /** UNITS: ms. Null until a frame that has to be drawn was timed. */
  readonly leftMs: () => number | null;
}

/** For `count` frames, of which `isNew` says whether one shows something else than the frame before. */
export function createTimeLeft(count: number, isNew: (frame: number) => boolean): TimeLeft {
  const fresh = Array.from({ length: count }, (_, frame) => frame).filter(isNew);
  const isFresh = new Set(fresh);
  const left = { fresh: fresh.length, same: count - fresh.length };
  const spent = { fresh: { ms: 0, frames: 0 }, same: { ms: 0, frames: 0 } };
  const each = ({ ms, frames }: { ms: number; frames: number }): number =>
    frames === 0 ? 0 : ms / frames;
  return {
    tries:
      fresh.length < FEW
        ? []
        : TRIED_AT.flatMap((part) => fresh[Math.floor(part * fresh.length)] ?? []),
    took(frame, ms, isTry = false) {
      const kind = isFresh.has(frame) ? 'fresh' : 'same';
      spent[kind].ms += ms;
      spent[kind].frames += 1;
      if (!isTry) left[kind] -= 1;
    },
    leftMs: () =>
      spent.fresh.frames === 0
        ? null
        : each(spent.fresh) * left.fresh + each(spent.same) * left.same,
  };
}
