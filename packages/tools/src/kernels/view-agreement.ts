/**
 * `kernel:agreement`: how far the fast viewshed agrees with a sight line to every cell (M2 plan 10.2).
 *
 * @remarks
 * Owns: how many observers and cells are looked at, and the printed report.
 * Does not own: the comparison (`view-agreement-thread.ts`); the grids (`pack synth-grid`).
 * Runs in: Node 24 and 26 only.
 *
 * It reports and does not judge: the numbers go into `docs/performance/terrain-M2.md`.
 */
import { runThreads } from './kernel-threads.ts';
import {
  MODES,
  TARGETS_MM,
  type AgreementJob,
  type AgreementResult,
} from './view-agreement-job.ts';

const THREADS = 4;
const JOB = {
  ...{ observers: 200, radius: 800, everyRow: 32 },
  ...{ bandRadius: 5000, bandObservers: 20, bandCells: 2000 },
};
/** Classes that say "seen": for certain and within the margin. */
const isSeen = (c: number): boolean => c === 1 || c === 2;
const isKnown = (c: number): boolean => c >= 1 && c <= 4;
const percent = (part: number, whole: number): string =>
  whole === 0 ? 'none' : `${((100 * part) / whole).toFixed(3)} %`;

/** Runs the comparison on the grids in the folder `args[0]` and prints it. */
export async function runViewAgreement(args: readonly string[]): Promise<number> {
  const [folder] = args;
  if (folder === undefined) throw new Error('kernel:agreement needs the folder of the grids');
  const job: AgreementJob = { folder, ...JOB, next: new SharedArrayBuffer(8) };
  const started = performance.now();
  const parts = await runThreads<AgreementResult>(
    new URL('./view-agreement-thread.ts', import.meta.url),
    THREADS,
    { ...job },
  );
  const sum = (pick: (part: AgreementResult) => number | undefined): number =>
    parts.reduce((total, part) => total + (pick(part) ?? 0), 0);
  console.log(
    '| Blocks | Target | Cells | Same class | Same answer | Rays alone see | Sight lines alone see |',
  );
  console.log('| --- | --- | --- | --- | --- | --- | --- |');
  for (const [m, mode] of MODES.entries()) {
    for (const [t, mm] of TARGETS_MM.entries()) {
      let [cells, same, onlyRays, onlySights] = [0, 0, 0, 0];
      for (let ray = 1; ray <= 4; ray += 1) {
        for (let sight = 0; sight < 16; sight += 1) {
          if (!isKnown(sight)) continue;
          const count = sum((part) => part.classes[m]?.[t]?.[ray]?.[sight]);
          cells += count;
          if (ray === sight) same += count;
          if (isSeen(ray) && !isSeen(sight)) onlyRays += count;
          if (!isSeen(ray) && isSeen(sight)) onlySights += count;
        }
      }
      console.log(
        `| ${mode} | ${String(mm / 1000)} m | ${String(cells)} | ${percent(same, cells)} | ${percent(cells - onlyRays - onlySights, cells)} | ${percent(onlyRays, cells)} | ${percent(onlySights, cells)} |`,
      );
    }
  }
  console.log('\nHow far the required heights differ, in cm (cells that both answer):');
  for (const [m, mode] of MODES.entries()) {
    const counts = Array.from({ length: 102 }, (_, cm) => sum((part) => part.differences[m]?.[cm]));
    const all = counts.reduce((a, b) => a + b, 0);
    const within = (share: number): string => {
      let left = share * all;
      const at = counts.findIndex((count) => (left -= count) <= 0);
      return at > 100 ? 'more than 100' : String(at);
    };
    console.log(`${mode}: p50 ${within(0.5)}, p95 ${within(0.95)}, p99 ${within(0.99)}`);
  }
  console.log('\n| Band | Target | Cells | Shown but hidden | Hidden but seen |');
  console.log('| --- | --- | --- | --- | --- |');
  for (let band = 0; band < 4; band += 1) {
    for (const [t, mm] of TARGETS_MM.entries()) {
      const [cells, shown, hidden] = [0, 1, 2].map((i) =>
        sum((part) => part.bands[band]?.[t]?.[i]),
      ) as [number, number, number];
      if (cells === 0) continue;
      console.log(
        `| ${String(band)} | ${String(mm / 1000)} m | ${String(cells)} | ${percent(shown, cells)} | ${percent(hidden, cells)} |`,
      );
    }
  }
  console.log(
    `\n${((performance.now() - started) / 1000).toFixed(0)} s on ${String(THREADS)} threads`,
  );
  return 0;
}
