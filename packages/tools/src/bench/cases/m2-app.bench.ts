/**
 * What M2 measures in the running application (M2 plan 5.1): the time from the pointer to the drawn height
 * profile, and the frame times of the scripted camera path while every terrain worker works. Playwright drives
 * it (`packages/app/e2e/specs/bench/m2.bench.ts`).
 *
 * Both run the packaged end-to-end application with the pack of `--pack`, else the fixture pack, as the
 * timed cases of M1 do (`m1-app.bench.ts`).
 */
import type { MeasuredCase, Measurement } from '../registry.ts';
import { median, statOf } from '../stats.ts';
import { drive } from './drive.ts';
import { gapsOf, sum, timedRun } from './m1-app.bench.ts';

const DRAG = 'terrain.profile.drag';
const RUNNING = 'app.frame.viewshed-running';

const each = (values: readonly number[]): string => values.map((v) => v.toFixed(1)).join(', ');

export const profileDragCase: MeasuredCase = {
  kind: 'measured',
  id: DRAG,
  budgetIds: [DRAG],
  runtime: 'electron-renderer',
  kernelSet: 'wasm',
  processes: 1,
  measure(context) {
    const { env, id, checksum } = timedRun(context);
    // SAFETY: written by the spec of this repository just now, in this shape; the same below.
    const { drags, moves } = drive(context.root, 'profile-drag', env) as {
      drags: number[][];
      moves: number;
    };
    const p95 = drags.map((times) => statOf(times, 'p95'));
    const p50 = drags.map((times) => statOf(times, 'p50'));
    context.note(
      `profile-drag on ${id}: p95 by launch ${each(p95)} ms, p50 ${each(p50)} ms; ${drags.map((times) => times.length).join(', ')} of ${String(moves)} movements each`,
    );
    const row: Measurement = {
      budgetId: DRAG,
      value: median(p95),
      unit: 'ms',
      samples: sum(drags.map((times) => times.length)),
      processRuns: drags.length,
      checksum,
      counters: { p50Us: Math.round(1000 * median(p50)) },
    };
    return Promise.resolve([row]);
  },
};

export const viewshedRunningCase: MeasuredCase = {
  kind: 'measured',
  id: RUNNING,
  budgetIds: [RUNNING],
  runtime: 'electron-renderer',
  kernelSet: 'wasm',
  processes: 1,
  measure(context) {
    const { env, id, checksum } = timedRun(context);
    const { paths, size } = drive(context.root, 'viewshed-running', env) as {
      paths: { intervalsMs: number[]; viewsheds: number }[];
      size: { width: number; height: number };
    };
    const p95 = paths.map((path) => statOf(path.intervalsMs, 'p95'));
    const frames = sum(paths.map((path) => path.intervalsMs.length));
    const gaps = sum(paths.map((path) => gapsOf(path.intervalsMs)));
    const viewsheds = paths.map((path) => path.viewsheds);
    context.note(
      `viewshed-running on ${id}: p95 by launch ${each(p95)} ms; ${String(frames)} frames, ${String(gaps)} of them over 100 ms; viewsheds finished meanwhile ${viewsheds.join(', ')}`,
    );
    const row: Measurement = {
      budgetId: RUNNING,
      value: median(p95),
      unit: 'ms',
      samples: frames,
      processRuns: paths.length,
      checksum,
      counters: { frames, gapsOver100Ms: gaps, viewsheds: sum(viewsheds), ...size },
    };
    return Promise.resolve([row]);
  },
};
