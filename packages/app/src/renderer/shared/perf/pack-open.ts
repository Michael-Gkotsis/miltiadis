/**
 * The time to open a terrain pack, from the request to the first complete frame, on the User Timing
 * timeline (M1 plan 2.5, 5.1).
 *
 * @remarks
 * Owns: the marks `pack-open-request` and `pack-open-full-frame`, the measure `pack-open` between them,
 * and telling a listener of each opening.
 * Does not own: opening a pack (`features/open-pack`), drawing it (`app/map-host`), showing the time
 * (`widgets/perf-overlay`) or the bench, which reads the measure by its name (`app/perf-scenarios`).
 * Runs in: Electron renderer.
 *
 * Every build records it: an opening leaves three entries, and nothing runs between openings.
 */

const REQUEST = 'pack-open-request';
const FULL_FRAME = 'pack-open-full-frame';
const MEASURE = 'pack-open';

/** A pack was asked for. A request that opens none is replaced by the next one. */
export function markPackRequest(): void {
  performance.mark(REQUEST);
}

/** The pack that was asked for last is drawn whole. */
export function markPackDrawn(): void {
  performance.mark(FULL_FRAME);
  performance.measure(MEASURE, REQUEST, FULL_FRAME);
}

/**
 * Calls `listener` with the milliseconds of the last opening, if there was one, and of each later one,
 * until the returned function is called.
 */
export function onPackOpened(listener: (ms: number) => void): () => void {
  const observer = new PerformanceObserver((list) => {
    const last = list.getEntriesByName(MEASURE).at(-1);
    if (last !== undefined) listener(last.duration);
  });
  observer.observe({ type: 'measure', buffered: true });
  return () => {
    observer.disconnect();
  };
}
