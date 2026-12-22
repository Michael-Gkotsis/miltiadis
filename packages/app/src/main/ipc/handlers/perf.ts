/**
 * The handler of `perf:mark` (M0 plan 2.7, 7.4).
 *
 * @remarks
 * Owns: the time since the process was created, and the `READY <milliseconds>` line on standard
 * output at the first map frame, which the smoke start of a release waits for (M00-T17).
 * Does not own: writing the mark to the diagnostics log (M00-T20).
 * Runs in: Electron main.
 */
import { ok } from '@miltiadis/domain';
import { perfMark } from '../../../ipc-contract/perf.ts';
import type { RegisterChannel } from '../register.ts';

/** What the handler needs. */
export interface PerfDeps {
  /** When the process was created, in milliseconds since the Unix epoch. */
  readonly processStartMs: number;
  /** The wall clock, in milliseconds since the Unix epoch. */
  readonly now: () => number;
  /** Writes one line to standard output. */
  readonly print: (line: string) => void;
}

/** Registers `perf:mark`. */
export function registerPerfHandlers(register: RegisterChannel, deps: PerfDeps): void {
  register(perfMark, ({ name }) => {
    const sinceProcessStartMs = Math.max(0, deps.now() - deps.processStartMs);
    if (name === 'first-map-frame') deps.print(`READY ${String(Math.round(sinceProcessStartMs))}`);
    return ok({ sinceProcessStartMs });
  });
}
