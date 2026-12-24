/**
 * What M1 measures in the running application (M1 plan 5.1, 5.5): the counters of an opened pack,
 * the frame times of the scripted camera path, the time to open a pack and the input latency of a
 * measuring drag. Playwright drives it (`packages/app/e2e/specs/bench/m1.bench.ts`) and hands the raw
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

/** The one pack that the reference machine's figures are of (M1 plan 5.5). */
const SAMPLE_PACK = 'sample-public-01';

const HEADER_READS = 'pack.open.header-reads';
const IDLE_FRAMES = 'map.idle.frames-in-5s';
const P95 = 'map.pan-zoom.base-layers.p95';
const P99 = 'map.pan-zoom.base-layers.p99';
const PACK_OPEN = 'pack.open.first-full-frame';
const DRAG = 'measure.drag.input-latency';

export const appCounterCase: MeasuredCase = {
  kind: 'measured',
  id: 'map.counters',
  budgetIds: [HEADER_READS, IDLE_FRAMES],
  runtime: 'electron-renderer',
  kernelSet: 'none',
  processes: 1,
  measure({ root }) {
    // SAFETY: written by the spec of this repository just now, in this shape; the same below.
    const { counters } = drive(root, 'counters', {}) as {
      counters: { headerReads: number; idleFrames: number };
    };
    const row = (budgetId: string, value: number, unit: string): Measurement => ({
      budgetId,
      value,
      unit,
      samples: 1,
      checksum: null,
      counters: { [unit]: value },
    });
    return Promise.resolve([
      row(HEADER_READS, counters.headerReads, 'count'),
      row(IDLE_FRAMES, counters.idleFrames, 'frames'),
    ]);
  },
};

/** The environment of a timed spec, and what the result says of its pack. */
function timedRun({ root, isReference, pack, note, ...rest }: MeasureContext) {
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

const sum = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0);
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
      paths: { intervalsMs: number[]; stallCount: number }[];
      size: { width: number; height: number };
    };
    const frames = sum(paths.map((path) => path.intervalsMs.length));
    const stalls = sum(paths.map((path) => path.stallCount));
    const counts = `${String(frames)} frames and ${String(stalls)} gaps over 100 ms`;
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
      counters: { frames, gapsOver100Ms: stalls, ...size },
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
