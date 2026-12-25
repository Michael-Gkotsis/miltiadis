/**
 * What the longest frame of late was spent on, for the performance overlay (M2 plan T41).
 *
 * @remarks
 * Owns: reading Chromium's long animation frames, those over 50 ms, and choosing one of them.
 * Does not own: the frame times of the map (`frame-ring.ts`) or showing the answer
 * (`widgets/perf-overlay`).
 * Runs in: Electron renderer.
 *
 * Only this thread is seen. A frame of the map that is late while no long one is told of here waited for the
 * graphics card.
 */

/** A frame of this thread that took over 50 ms. */
export interface LongFrame {
  readonly atMs: number;
  /** All of it. */
  readonly ms: number;
  /** From the first animation-frame callback to its end: the map draws there. The rest is work before it. */
  readonly drawingMs: number;
}

/** The part of Chromium's entry that is read; TypeScript's library does not have it yet. */
interface LongAnimationFrame extends PerformanceEntry {
  readonly renderStart: number;
}

/** How far back a long frame still counts: as long as it takes to move the map and look at the panel. */
export const LATE_FOR_MS = 30_000;

/** Reads one entry; one without a rendering has no start of it. */
export function longFrameOf({
  startTime,
  duration,
  renderStart,
}: Pick<LongAnimationFrame, 'startTime' | 'duration' | 'renderStart'>): LongFrame {
  const drawingMs = renderStart === 0 ? 0 : startTime + duration - renderStart;
  return { atMs: startTime, ms: duration, drawingMs };
}

/** The longest of `frames` that is not older than {@link LATE_FOR_MS}. */
export function longestOf(frames: readonly LongFrame[], nowMs: number): LongFrame | null {
  let longest: LongFrame | null = null;
  for (const frame of frames) {
    if (nowMs - frame.atMs > LATE_FOR_MS) continue;
    if (frame.ms > (longest?.ms ?? 0)) longest = frame;
  }
  return longest;
}

/** Watches from now on; `longest` answers for the last while, and `stop` ends it. */
export function watchLongFrames(): { longest(): LongFrame | null; stop(): void } {
  let frames: LongFrame[] = [];
  const observer = new PerformanceObserver((list) => {
    // SAFETY: the observer is asked for this one kind of entry.
    const entries = list.getEntries() as LongAnimationFrame[];
    const nowMs = performance.now();
    frames = [...frames, ...entries.map(longFrameOf)].filter(
      ({ atMs }) => nowMs - atMs <= LATE_FOR_MS,
    );
  });
  observer.observe({ type: 'long-animation-frame' });
  return {
    longest: () => longestOf(frames, performance.now()),
    stop: () => {
      observer.disconnect();
    },
  };
}
