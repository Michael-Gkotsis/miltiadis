/**
 * The handlers of `diagnostics:log` and `diagnostics:export` (M0 plan 7.4).
 *
 * @remarks
 * Owns: passing a renderer's record to the log and answering an export request.
 * Does not own: the log or the bundle (`../../diagnostics/`), the schemas (`../../../ipc-contract/`)
 * or the sender check (`../register.ts`).
 * Runs in: Electron main.
 */
import { ok, type LogDiagnostic } from '@miltiadis/domain';
import { diagnosticsExport, diagnosticsLog } from '../../../ipc-contract/diagnostics.ts';
import type { ExportResult } from '../../diagnostics/export.ts';
import type { RegisterChannel } from '../register.ts';

/** What the handlers need. */
export interface DiagnosticsHandlerDeps {
  readonly log: LogDiagnostic;
  /** Asks the person where to save and writes the bundle. */
  readonly exportBundle: () => Promise<ExportResult>;
}

/** Registers the diagnostics channels. */
export function registerDiagnosticsHandlers(
  register: RegisterChannel,
  { log, exportBundle }: DiagnosticsHandlerDeps,
): void {
  register(diagnosticsLog, ({ level, event, data }) => {
    log(level, 'renderer', event, data);
    return ok({});
  });
  register(diagnosticsExport, async () => ok(await exportBundle()));
}
