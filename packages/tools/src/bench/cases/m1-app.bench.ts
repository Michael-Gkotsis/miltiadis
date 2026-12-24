/**
 * What M1 measures in the running application (M1 plan 5.1, 5.5): the counters of an opened pack and
 * of the instanced point path, the frame times of the scripted camera path, the time to open a pack
 * and the input latency of a measuring drag. R-1000 is `r1000.bench.ts`. Playwright drives it (`packages/app/e2e/specs/bench/m1.bench.ts`) and hands the raw
 * figures over in a file.
 *
 * The counters need no package: they run the build of `pnpm build` on the fixture pack. The timed
 * cases run the packaged end-to-end application with the pack of `--pack`, else the fixture pack, and
 * on the reference machine only with the sample pack. A timed figure is the median of the launches'
 * figures. The result row of a timed case carries the pack's content hash as its checksum.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { MeasureContext, MeasuredCase, Measurement } from '../registry.ts';
import { median, statOf } from '../stats.ts';
import { applicationFolder } from './application.ts';
import { drive } from './drive.ts';

/** A frame that takes longer is one of the gaps that a result names. */
const GAP_MS = 100;

/** The one pack that the reference machine's figures are of (M1 plan 5.5). */
const SAMPLE_PACK = 'sample-public-01';

const HEADER_READS = 'pack.open.header-reads';
const IDLE_FRAMES = 'map.idle.frames-in-5s';
const DRAWS = 'map.r1000.path-b.draws-per-frame';
const UPLOAD = 'map.r1000.path-b.upload-bytes-per-tick';
const P95 = 'map.pan-zoom.base-layers.p95';
const P99 = 'map.pan-zoom.base-layers.p99';
const PACK_OPEN = 'pack.open.first-full-frame';
const DRAG = 'measure.drag.input-latency';

export const appCounterCase: MeasuredCase = {
  kind: 'measured',
  id: 'map.counters',
  budgetIds: [HEADER_READS, IDLE_FRAMES, DRAWS, UPLOAD],
  runtime: 'electron-renderer',
  kernelSet: 'none',
  processes: 1,
  measure({ root }) {
    // SAFETY: written by the spec of this repository just now, in this shape; the same below.
    const { counters } = drive(root, 'counters', {}) as {
      counters: {
        headerReads: number;
        idleFrames: number;
        pathB: { draws: number; frames: number; uploadBytes: number; ticks: number };
      };
    };
    const row = (
      budgetId: string,
      value: number,
      unit: string,
      found: Record<string, number> = { [unit]: value },
    ): Measurement => ({
      budgetId,
      value,
      unit,
      samples: 1,
      checksum: null,
      counters: found,
    });
    const { draws, frames, uploadBytes, ticks } = counters.pathB;
    return Promise.resolve([
      row(HEADER_READS, counters.headerReads, 'count'),
      row(IDLE_FRAMES, counters.idleFrames, 'frames'),
      // A quotient that is not whole is a missed or doubled draw or upload, and fails the gate.
      row(DRAWS, draws / frames, 'calls', { draws, frames }),
      row(UPLOAD, uploadBytes / ticks, 'bytes', { uploadBytes, ticks }),
    ]);
  },
};

/** The environment of a timed spec, and what the result says of its pack. */
export function timedRun({ root, isReference, pack, note, ...rest }: MeasureContext) {
  if (isReference && pack === null) {
    throw new Error('bench --ref: name the sample pack with --pack <folder>');
  }
  const env: Record<string, string> = {
    MILTIADIS_E2E_APP: applicationFolder({ root, isReference, pack, note, ...rest }),
  };
  if (pack !== null) env['MILTIADIS_BENCH_PACK'] = pack;
  const folder = pack ?? join(root, 'packages/app/e2e/fixtures/packs/fixture-tiny.tpack');
  const { id, contentHash } = JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8')) as {
    id: string;
    contentHash: string;
  };
  if (isReference && id !== SAMPLE_PACK) {
    throw new Error(`bench --ref: the pack is ${id}, not ${SAMPLE_PACK}`);
  }
  return { env, id, checksum: contentHash };
}

export const sum = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0);
/** The frame times over 100 ms, which are frames of a scripted path and are counted beside them. */
export const gapsOf = (intervalsMs: readonly number[]): number =>
  intervalsMs.filter((value) => value > GAP_MS).length;
const ms = (value: number): string => `${value.toFixed(1)} ms`;
const each = (values: readonly number[]): string => values.map((v) => v.toFixed(1)).join(', ');

export const panZoomCase: MeasuredCase = {
  kind: 'measured',
  id: 'map.pan-zoom.base-layers',
  budgetIds: [P95, P99],
  runtime: 'electron-renderer',
  kernelSet: 'none',
  processes: 1,
  measure(context) {
    const { env, id, checksum } = timedRun(context);
    const { paths, size } = drive(context.root, 'pan-zoom', env) as {
      paths: { intervalsMs: number[] }[];
      size: { width: number; height: number };
    };
    const frames = sum(paths.map((path) => path.intervalsMs.length));
    // They are among the frames: the camera of the path never pauses (M1 plan 5.5).
    const gaps = sum(paths.map((path) => gapsOf(path.intervalsMs)));
    const counts = `${String(frames)} frames, ${String(gaps)} of them over 100 ms,`;
    if (paths.some((path) => path.intervalsMs.length === 0)) {
      throw new Error(
        `bench: a path gave no frame time: ${counts} over ${String(paths.length)} paths`,
      );
    }
    const p95 = paths.map((path) => statOf(path.intervalsMs, 'p95'));
    const p99 = paths.map((path) => statOf(path.intervalsMs, 'p99'));
    context.note(
      `pan-zoom on ${id} at ${String(size.width)} x ${String(size.height)}: ${counts} in ${String(paths.length)} paths; p95 by launch ${each(p95)} ms, p99 ${each(p99)} ms`,
    );
    const row = (budgetId: string, values: readonly number[]): Measurement => ({
      budgetId,
      value: median(values),
      unit: 'ms',
      samples: frames,
      processRuns: values.length,
      checksum,
      counters: { frames, gapsOver100Ms: gaps, ...size },
    });
    return Promise.resolve([row(P95, p95), row(P99, p99)]);
  },
};

export const packOpenCase: MeasuredCase = {
  kind: 'measured',
  id: PACK_OPEN,
  budgetIds: [PACK_OPEN],
  runtime: 'electron-renderer',
  kernelSet: 'none',
  processes: 1,
  measure(context) {
    const { env, id, checksum } = timedRun(context);
    const { opens } = drive(context.root, 'pack-open', env) as {
      opens: { coldMs: number; warmMs: number }[];
    };
    const cold = opens.map((open) => open.coldMs);
    const warm = opens.map((open) => open.warmMs);
    context.note(
      `pack-open on ${id}: cold (first of its process) p50 ${ms(statOf(cold, 'p50'))} of ${each(cold)}; warm (the same pack again) p50 ${ms(statOf(warm, 'p50'))} of ${each(warm)}; the system's file cache is not emptied`,
    );
    const row: Measurement = {
      budgetId: PACK_OPEN,
      value: statOf(cold, 'p50'),
      unit: 'ms',
      samples: cold.length,
      processRuns: cold.length,
      checksum,
      counters: { warmP50Ms: Math.round(statOf(warm, 'p50')) },
    };
    return Promise.resolve([row]);
  },
};

export const dragCase: MeasuredCase = {
  kind: 'measured',
  id: DRAG,
  budgetIds: [DRAG],
  runtime: 'electron-renderer',
  kernelSet: 'none',
  processes: 1,
  measure(context) {
    const { env, id, checksum } = timedRun(context);
    const { drags } = drive(context.root, 'measure-drag', env) as {
      drags: { mouseMs: number[]; touchMs: number[] }[];
    };
    const mouse = drags.map((drag) => statOf(drag.mouseMs, 'p95'));
    const touch = drags.map((drag) => statOf(drag.touchMs, 'p95'));
    const samples = sum(drags.map((drag) => drag.mouseMs.length + drag.touchMs.length));
    context.note(
      `measure-drag on ${id}: p95 by launch, mouse ${each(mouse)} ms, touch ${each(touch)} ms; a launch's figure is the slower of the two`,
    );
    const row: Measurement = {
      budgetId: DRAG,
      value: median(mouse.map((value, i) => Math.max(value, touch[i] ?? value))),
      unit: 'ms',
      samples,
      processRuns: drags.length,
      checksum,
      counters: {
        mouseP95Ms: Math.round(median(mouse)),
        touchP95Ms: Math.round(median(touch)),
      },
    };
    return Promise.resolve([row]);
  },
};
