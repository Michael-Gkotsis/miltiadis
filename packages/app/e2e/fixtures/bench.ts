/**
 * How a bench spec hands its raw figures to `pnpm bench`: the JSON file that `MILTIADIS_BENCH_OUT`
 * names.
 *
 * @remarks
 * Owns: writing that file.
 * Does not own: the figures (the specs) or what is made of them (`@miltiadis/tools`, `src/bench/`).
 * Runs in: Node 24 (Playwright's runner).
 */
import { writeFileSync } from 'node:fs';

export function handOver(result: object): void {
  const file = process.env['MILTIADIS_BENCH_OUT'];
  if (file === undefined) throw new Error('bench: run it with `pnpm bench`');
  writeFileSync(file, JSON.stringify(result));
}
