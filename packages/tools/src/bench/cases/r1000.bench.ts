/**
 * R-1000 (M1 plan 4.12, 5.1, 10.6): the frame times of 1,000 moving points on each point path at 1,
 * 10 and 60 ticks a second, with the view still and on the scripted camera path, and the turnaround
 * of the GeoJSON path's diffs. All are recorded, none is judged: the choice of path is M3's (PA-7).
 *
 * @remarks
 * Owns: the budget ids of those rows and their statistics. Playwright drives the runs
 * (`packages/app/e2e/specs/bench/m1.bench.ts`); a row's value is the median of the launches'.
 * Does not own: the scenario (`packages/app/src/renderer/app/perf-scenarios/r1000.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * Every interval between two frames of a run is a frame time, however long: each run asks for a
 * frame at every animation frame, so a gap is a slow frame and no pause.
 */
import type { MeasuredCase, Measurement } from '../registry.ts';
import { median, statOf } from '../stats.ts';
import { drive } from './drive.ts';
import { gapsOf, sum, timedRun } from './m1-app.bench.ts';

const PATHS = { geojson: 'path-a', instanced: 'path-b' } as const;
const CAMERAS = ['static', 'scripted'] as const;
const RATES = [1, 10, 60] as const;

interface Run {
  readonly path: keyof typeof PATHS;
  readonly camera: (typeof CAMERAS)[number];
  readonly ticksPerSecond: (typeof RATES)[number];
  readonly intervalsMs: readonly number[];
  readonly turnaroundMs: readonly number[];
  readonly publishes: number;
  readonly droppedTicks: number;
}

/** One case of the matrix and where its figures are kept. */
const variants = Object.entries(PATHS).flatMap(([path, name]) =>
  CAMERAS.flatMap((camera) =>
    RATES.map((rate) => ({
      path,
      camera,
      rate,
      name,
      suffix: `${camera}-${String(rate)}hz`,
    })),
  ),
);

const frameId = (name: string, suffix: string, stat: 'p95' | 'p99'): string =>
  `map.r1000.${name}.frame.${suffix}.${stat}`;
const turnaroundId = (suffix: string): string => `map.r1000.path-a.update-turnaround.${suffix}.p95`;

export const r1000Case: MeasuredCase = {
  kind: 'measured',
  id: 'map.r1000',
  budgetIds: variants.flatMap(({ name, suffix }) => [
    frameId(name, suffix, 'p95'),
    frameId(name, suffix, 'p99'),
    ...(name === 'path-a' ? [turnaroundId(suffix)] : []),
  ]),
  runtime: 'electron-renderer',
  kernelSet: 'none',
  processes: 1,
  measure(context) {
    const { env, id, checksum } = timedRun(context);
    // SAFETY: written by the spec of this repository just now, in this shape.
    const { launches, size } = drive(context.root, 'r1000', env) as {
      launches: Run[][];
      size: { width: number; height: number };
    };
    const rows = variants.flatMap((variant): Measurement[] => {
      const runs = launches.map((launch) => {
        const run = launch.find(
          (each) =>
            each.path === variant.path &&
            each.camera === variant.camera &&
            each.ticksPerSecond === variant.rate,
        );
        if (run === undefined || run.intervalsMs.length === 0) {
          throw new Error(`bench: no frame time of ${variant.name} ${variant.suffix}`);
        }
        return run;
      });
      const frames = sum(runs.map((run) => run.intervalsMs.length));
      const counters = {
        frames,
        gapsOver100Ms: sum(runs.map((run) => gapsOf(run.intervalsMs))),
        publishes: sum(runs.map((run) => run.publishes)),
        droppedTicks: sum(runs.map((run) => run.droppedTicks)),
        ...size,
      };
      const row = (budgetId: string, values: readonly number[], samples: number): Measurement => ({
        budgetId,
        value: median(values),
        unit: 'ms',
        samples,
        processRuns: runs.length,
        checksum,
        counters,
      });
      const of = (stat: 'p95' | 'p99') =>
        row(
          frameId(variant.name, variant.suffix, stat),
          runs.map((run) => statOf(run.intervalsMs, stat)),
          frames,
        );
      const found = [of('p95'), of('p99')];
      if (variant.name === 'path-a') {
        if (runs.some((run) => run.turnaroundMs.length === 0)) {
          throw new Error(`bench: no diff was taken at ${variant.suffix}`);
        }
        found.push(
          row(
            turnaroundId(variant.suffix),
            runs.map((run) => statOf(run.turnaroundMs, 'p95')),
            sum(runs.map((run) => run.turnaroundMs.length)),
          ),
        );
      }
      return found;
    });
    context.note(
      `R-1000 on ${id} at ${String(size.width)} x ${String(size.height)}, ${String(launches.length)} launches; frames over 100 ms are among the frames`,
    );
    return Promise.resolve(rows);
  },
};
