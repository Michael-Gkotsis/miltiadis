/**
 * Keeping the terrain workers at work while something else is measured (M2 plan 5.1; PERF-MEM-08).
 *
 * @remarks
 * Owns: asking for one viewshed after the other, each from a new place so that none is kept from before.
 * Does not own: working them out (`shared/worker-client`) or the frame times (`play-pan-zoom.ts`).
 * Runs in: Electron renderer.
 */
import type { PackManifest } from '@miltiadis/domain';
import type { TerrainClient } from '@/shared/worker-client/index.ts';

const RADIUS_MM = 2_000_000;
/** From one place to the next, and how many there are before the first comes again. */
const STEP_MM = 7000;
const PLACES = 97;

/** Starts; the returned function ends it and answers how many viewsheds were finished. */
export function keepBusy(
  terrain: TerrainClient,
  { widthM, heightM }: PackManifest['frame'],
): () => Promise<number> {
  let isEnding = false;
  let finished = 0;
  const work = async (): Promise<number> => {
    while (!isEnding) {
      const step = (finished % PLACES) * STEP_MM;
      const run = terrain.viewshed(
        {
          observer: { xMm: widthM * 500 + step, yMm: heightM * 500 + step },
          observerHeightMm: 2000,
          targetHeightMm: 1500,
          radiusMm: RADIUS_MM,
          blockMode: 'surface',
          isCurved: true,
        },
        (layer) => {
          layer.release();
        },
      );
      const done = await run.done;
      if (!done.ok) throw new Error(`perf: ${done.error.code}`);
      finished += 1;
    }
    return finished;
  };
  const working = work();
  // It is waited for only at the end, which is when a failure is told.
  working.catch(() => undefined);
  return () => {
    isEnding = true;
    return working;
  };
}
