/**
 * The time to open a terrain pack: the application's own measure `pack-open`, from the request to the
 * first complete frame (M1 plan 2.5, 5.5).
 *
 * @remarks
 * Owns: waiting for the next one.
 * Does not own: the measure (`shared/perf/pack-open.ts`), opening a pack (`features/open-pack`) or
 * drawing it (`shared/map-adapter`).
 * Runs in: Electron renderer.
 *
 * The chunk shares no code with the application, so it knows the measure by its name.
 */

export function nextPackOpen(): Promise<number> {
  return new Promise((resolve) => {
    const observer = new PerformanceObserver((list) => {
      const [opening] = list.getEntriesByName('pack-open');
      if (opening === undefined) return;
      observer.disconnect();
      resolve(opening.duration);
    });
    observer.observe({ type: 'measure' });
  });
}
