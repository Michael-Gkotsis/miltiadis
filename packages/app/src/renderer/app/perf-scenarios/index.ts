/**
 * The performance scenarios (M1 plan 5.5, M2 plan 5.6): a chunk of its own that a bench run loads into the
 * running application, `assets/perf-scenarios.js`, and that nothing of the application imports.
 *
 * @remarks
 * Owns: the table of the scenarios, `window.perfScenarios`, and asking the application for its map.
 * Does not own: driving the input and judging the figures (`packages/app/e2e/specs/bench/`,
 * `@miltiadis/tools`), or anything a planner sees.
 * Runs in: Electron renderer.
 *
 * A new scenario is a file beside this one with a line in the table below and in `api.ts`.
 *
 * INVARIANT: every import of the application here is a type, so the chunk shares no code of the
 * application and adds nothing to what a start loads (PERF-BLD-01). The one code it takes from a
 * package is the seeded generator of `@miltiadis/domain/testing`; since the application uses the
 * error classes that the generator uses, the build puts those in a small chunk of their own that the
 * page preloads beside the entry.
 */
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import type { PerfScenarios } from './api.ts';
import { keepBusy } from './busy-terrain.ts';
import { startChartLatency } from './chart-latency.ts';
import { startDragLatency } from './drag-latency.ts';
import { nextPackOpen } from './pack-open.ts';
import { playPanZoom } from './play-pan-zoom.ts';
import { countPathB, playR1000 } from './r1000.ts';

/** The one terrain service, which `app/open-terrain.ts` answers the event with. */
function theTerrain(): TerrainClient {
  const found: TerrainClient[] = [];
  window.dispatchEvent(
    new CustomEvent('miltiadis:terrain-request', {
      detail: (terrain: TerrainClient) => found.push(terrain),
    }),
  );
  const [terrain] = found;
  if (terrain === undefined) throw new Error('perf: the application has no terrain service');
  return terrain;
}

/** How often `untilQuiet` looks. */
const LOOK_MS = 100;

/** The one map of the application, which `app/map-host` answers the event with. */
function theMap(): MapAdapter {
  const found: MapAdapter[] = [];
  window.dispatchEvent(
    new CustomEvent('miltiadis:map-request', {
      detail: (map: MapAdapter) => found.push(map),
    }),
  );
  const [map] = found;
  if (map === undefined) throw new Error('perf: the application has no map yet');
  return map;
}

function untilQuiet(map: MapAdapter, quietMs: number, limitMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    const startMs = performance.now();
    let changedMs = startMs;
    let count = map.frameCount();
    const timer = setInterval(() => {
      const nowMs = performance.now();
      if (map.frameCount() !== count) {
        count = map.frameCount();
        changedMs = nowMs;
      }
      const isQuiet = nowMs - changedMs >= quietMs;
      if (!isQuiet && nowMs - startMs < limitMs) return;
      clearInterval(timer);
      resolve(isQuiet);
    }, LOOK_MS);
  });
}

function scenarios(map: MapAdapter): PerfScenarios {
  let opening: Promise<number> | null = null;
  let stopLatency: (() => readonly number[]) | null = null;
  let release: (() => void) | null = null;
  let rest: (() => Promise<number>) | null = null;
  let stopChart: (() => readonly number[]) | null = null;
  return {
    frameCount: () => map.frameCount(),
    untilQuiet: (quietMs, limitMs) => untilQuiet(map, quietMs, limitMs),
    playPanZoom: (latDeg, lonDeg) => playPanZoom(map, { latDeg, lonDeg }),
    holdMotion() {
      release?.();
      release = map.holdMotion();
    },
    releaseMotion() {
      release?.();
      release = null;
    },
    playR1000: (run) =>
      playR1000(map, run, (quietMs, limitMs) => untilQuiet(map, quietMs, limitMs)),
    countPathB: (request) => countPathB(map, request),
    watchPackOpen() {
      opening = nextPackOpen();
    },
    packOpenMs: () => opening ?? Promise.reject(new Error('perf: nothing watches for a pack')),
    keepTerrainBusy(frame) {
      rest = keepBusy(theTerrain(), frame);
    },
    restTerrain: () => rest?.() ?? Promise.resolve(0),
    startChartLatency(region) {
      stopChart = startChartLatency(region);
    },
    stopChartLatency: () => stopChart?.() ?? [],
    startDragLatency() {
      stopLatency = startDragLatency();
    },
    stopDragLatency: () => stopLatency?.() ?? [],
  };
}

window.perfScenarios = scenarios(theMap());
