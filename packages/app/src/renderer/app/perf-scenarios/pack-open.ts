/**
 * The time to open a terrain pack: from the press that opens it to the first complete frame, the mark
 * `pack-open-full-frame` (M1 plan 2.5, 5.5).
 *
 * @remarks
 * Owns: taking the time of the press and of the first `idle` of the next pack that the map is given.
 * Does not own: opening a pack (`features/open-pack`) or drawing it (`shared/map-adapter`).
 * Runs in: Electron renderer.
 *
 * The map is watched through its own `setBasePack`, which resolves at that first `idle`, so the
 * application holds nothing for this measurement.
 */
import type { MapAdapter } from '@/shared/map-adapter/index.ts';

export function watchPackOpen(map: MapAdapter): Promise<number> {
  return new Promise((resolve, reject) => {
    let pressedMs: number | null = null;
    const listening = new AbortController();
    window.addEventListener(
      'pointerup',
      (event) => {
        pressedMs = event.timeStamp;
      },
      { capture: true, signal: listening.signal },
    );
    const original = map.setBasePack.bind(map);
    map.setBasePack = (pack) => {
      const drawn = original(pack);
      if (pack === null) return drawn;
      map.setBasePack = original;
      listening.abort();
      void drawn.then(() => {
        performance.mark('pack-open-full-frame');
        if (pressedMs === null) reject(new Error('perf: a pack was opened without a press'));
        else resolve(performance.now() - pressedMs);
      });
      return drawn;
    };
  });
}
