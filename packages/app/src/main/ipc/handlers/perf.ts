/**
 * The handler of `perf:mark` (M0 plan 2.7, 7.4).
 *
 * @remarks
 * Owns: the time since the process was created and, at the first map frame, the `app.ready` record,
 * the line `READY <milliseconds>` on standard output, which `pnpm tools release:smoke` waits for, and
 * the time that the hardware probe reports.
 * Does not own: the log (`../../diagnostics/log.ts`).
 * Runs in: Electron main.
 */
import { ok, type LogDiagnostic } from '@miltiadis/domain';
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
  readonly log: LogDiagnostic;
  /** Told the time of every first map frame; a page that is loaded again marks one again. */
  readonly onMapFrame: (sinceProcessStartMs: number) => void;
}

/** Registers `perf:mark`. */
export function registerPerfHandlers(register: RegisterChannel, deps: PerfDeps): void {
  register(perfMark, ({ name }) => {
    const sinceProcessStartMs = Math.max(0, deps.now() - deps.processStartMs);
    if (name === 'first-map-frame') {
      const ms = Math.round(sinceProcessStartMs);
      deps.print(`READY ${String(ms)}`);
      deps.log('info', 'main', 'app.ready', { ms });
      deps.onMapFrame(sinceProcessStartMs);
    }
    return ok({ sinceProcessStartMs });
  });
}
