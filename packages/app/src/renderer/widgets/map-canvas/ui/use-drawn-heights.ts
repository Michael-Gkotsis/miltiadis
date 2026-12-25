/**
 * Joins the lines that measuring draws with the heights of the terrain tools (M2 plan, T32).
 *
 * @remarks
 * Owns: handing each drawn distance to the terrain tools, and their climb and descent back; and that of the
 * card of a drawn line and that of a sight line or profile one is open.
 * Does not own: the lines (`features/measure`) or the heights along them (`features/terrain-tools`).
 * Runs in: Electron renderer.
 */
import { useCallback, useEffect } from 'react';
import {
  useDistances,
  type DrawnDistance,
  type MeasureSession,
  type Rise,
} from '@/features/measure/index.ts';
import { drawnLinesOf, risesOf, type TerrainTools } from '@/features/terrain-tools/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';

/** How long the map is left alone before climbs are written on it: longer than from one drag to the next. */
const REST_MS = 1000;

/**
 * Runs `write` once no pointer has been down for {@link REST_MS} after `ask`. A label that changes is
 * drawn over several frames of the map; begun under a finger, they hold up its first move until the
 * press counts as a long one, and the menu opens instead of the drag.
 */
function whenAtRest(write: () => void): { ask: () => void; stop: () => void } {
  const down = new Set<number>();
  const listening = new AbortController();
  let isAsked = false;
  let timer: number | undefined;
  const wait = (): void => {
    window.clearTimeout(timer);
    if (!isAsked || down.size > 0) return;
    timer = window.setTimeout(() => {
      isAsked = false;
      write();
    }, REST_MS);
  };
  const everywhere = { capture: true, signal: listening.signal };
  const lift = ({ pointerId }: PointerEvent): void => {
    down.delete(pointerId);
    wait();
  };
  window.addEventListener(
    'pointerdown',
    ({ pointerId }) => {
      down.add(pointerId);
      wait();
    },
    everywhere,
  );
  window.addEventListener('pointerup', lift, everywhere);
  window.addEventListener('pointercancel', lift, everywhere);
  return {
    ask: () => {
      isAsked = true;
      wait();
    },
    stop: () => {
      window.clearTimeout(timer);
      listening.abort();
    },
  };
}

export function useDrawnHeights(
  measure: MeasureSession,
  tools: TerrainTools,
  terrain: TerrainClient,
): void {
  const drawn = drawnLinesOf(terrain);
  useDistances(
    measure,
    useCallback(
      (distances: readonly DrawnDistance[], isHeld: boolean) => {
        drawn.set(distances, isHeld);
      },
      [drawn],
    ),
  );
  useEffect(() => {
    const climbs = whenAtRest(() => {
      const rises: ReadonlyMap<number, Rise> = risesOf(drawn.store.getState().answers);
      measure.setRises(rises);
    });
    const stops = [
      drawn.store.subscribe((state, before) => {
        if (state.answers !== before.answers && !state.isHeld) climbs.ask();
        if (state.open !== null && before.open === null) {
          const { tool } = tools.store.getState();
          if (tool !== null && tool !== 'view') tools.choose(null);
          tools.clearLine();
        }
      }),
      tools.store.subscribe(({ tool, places }, before) => {
        const isTaken = tool !== before.tool && (tool === 'sight' || tool === 'profile');
        if (isTaken || (places.line !== null && before.places.line === null)) drawn.close();
      }),
    ];
    return () => {
      climbs.stop();
      for (const stop of stops) stop();
    };
  }, [measure, tools, drawn]);
}
