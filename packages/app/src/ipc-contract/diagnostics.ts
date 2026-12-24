/**
 * The diagnostics channels and the event of a serious fault (M0 plan 7.4; STD-LOG-02).
 *
 * @remarks
 * Owns: `diagnostics:log`, with the events a renderer may report, `diagnostics:export` and the event
 * `diagnostics:fault`.
 * Does not own: the log, the export bundle or answering the channels (`../main/diagnostics/`,
 * `../main/ipc/handlers/diagnostics.ts`).
 * Runs in: Electron main and renderer. No DOM, no Node imports.
 *
 * SECURITY: the renderer names an event from a closed subset and gives only the data keys that event
 * declares; it cannot send free text, a path or a file name to choose. A fault is told by a source
 * from a closed set and nothing of the fault itself.
 */
import { DiagnosticData, DiagnosticRecord, type DiagnosticEvent } from '@miltiadis/domain';
import * as z from 'zod/mini';
import { defineChannel } from './define-channel.ts';
import { CHANNEL_NAMES, EVENT_NAMES } from './names.ts';

/** A renderer's report of `event`: its level, and the data that event takes. */
const report = <E extends DiagnosticEvent>(event: E) =>
  z.strictObject({
    level: DiagnosticRecord.shape.level,
    event: z.literal(event),
    data: DiagnosticData[event],
  });

/** `diagnostics:log`: one record from a renderer for the local log. */
export const diagnosticsLog = defineChannel({
  name: CHANNEL_NAMES.diagnosticsLog,
  request: z.discriminatedUnion('event', [
    report('csp.violation'),
    report('graphics.checked'),
    report('gpu.probed'),
    report('kernel.selftest'),
    report('error.uncaught'),
  ]),
  response: z.strictObject({}),
});

/** `diagnostics:export`. Main chooses the file with its own save dialog; no path crosses IPC. */
export const diagnosticsExport = defineChannel({
  name: CHANNEL_NAMES.diagnosticsExport,
  request: z.strictObject({}),
  response: z.strictObject({ saved: z.boolean(), bytes: z.number().check(z.int(), z.gte(0)) }),
});

/**
 * The event main sends to the window, once, after it recorded a serious fault of the background:
 * which kind, as in the `source` of the record, and nothing more.
 */
export const diagnosticsFault = Object.freeze({
  name: EVENT_NAMES.diagnosticsFault,
  payload: z.strictObject({
    source: z.enum([
      'uncaught-exception',
      'unhandled-rejection',
      'child-process-gone',
      'storage-thread',
    ]),
  }),
});

/** Where a serious fault was caught. */
export type FaultSource = z.infer<typeof diagnosticsFault.payload>['source'];
