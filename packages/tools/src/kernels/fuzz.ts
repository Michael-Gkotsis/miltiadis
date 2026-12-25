/**
 * `kernel:fuzz`: random calls on random terrain with the kernels and their TypeScript twins (M2 plan 10.3;
 * IMP-02).
 *
 * @remarks
 * Owns: the options, the threads and the report; keeping a call that differs as a capture.
 * Does not own: the terrain and the calls (`fuzz-thread.ts`); making one again (`kernel:replay`).
 * Runs in: Node 24 and 26 only.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import type { FuzzJob, FuzzResult } from './fuzz-thread.ts';
import { runThreads } from './kernel-threads.ts';

/** Runs for the minutes that are asked for; 1 when a call differed. */
export async function runKernelFuzz(args: readonly string[]): Promise<number> {
  const { values } = parseArgs({
    args: [...args],
    options: {
      minutes: { type: 'string', default: '1' },
      seed: { type: 'string', default: String(Date.now() % 2 ** 32) },
      threads: { type: 'string', default: '3' },
    },
  });
  const minutes = Number(values.minutes);
  const seed = Number(values.seed);
  const threads = Number(values.threads);
  if (!(minutes > 0) || !Number.isInteger(seed) || !(threads >= 1 && threads <= 16)) {
    throw new Error('kernel:fuzz [--minutes <number>] [--seed <integer>] [--threads <1 to 16>]');
  }
  const job: FuzzJob = { seed, milliseconds: minutes * 60_000, next: new SharedArrayBuffer(4) };
  const parts = await runThreads<FuzzResult>(
    new URL('./fuzz-thread.ts', import.meta.url),
    threads,
    { ...job },
  );
  const calls = new Map<string, number>();
  for (const part of parts) {
    for (const [name, count] of part.calls) calls.set(name, (calls.get(name) ?? 0) + count);
  }
  const worlds = parts.reduce((sum, part) => sum + part.worlds, 0);
  console.log(`kernel:fuzz: seed ${String(seed)}, ${String(worlds)} terrains`);
  for (const [name, count] of [...calls].sort()) console.log(`  ${name}: ${String(count)}`);
  const found = parts.flatMap(({ difference }) => (difference === null ? [] : [difference]));
  for (const { terrain, what, capture } of found) {
    const folder = join(tmpdir(), 'miltiadis-fuzz');
    mkdirSync(folder, { recursive: true });
    const file = join(folder, `${String(seed)}-${String(terrain)}.kcap`);
    writeFileSync(file, capture);
    console.error(
      `kernel:fuzz: DIFFERENCE in terrain ${String(terrain)}: ${what}; kept in ${file}`,
    );
  }
  if (found.length === 0) console.log('kernel:fuzz: ok, both kernel sets gave the same bytes');
  return found.length === 0 ? 0 : 1;
}
