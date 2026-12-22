/**
 * The diagnostics channels (M0 plan 7.4; STD-LOG-02).
 *
 * @remarks
 * Owns: `diagnostics:log`, with the events a renderer may report, and `diagnostics:export`.
 * Does not own: the log, the export bundle or answering the channels (M00-T20).
 * Runs in: Electron main and renderer. No DOM, no Node imports.
 *
 * SECURITY: the renderer names an event from a closed subset and short scalar facts; it cannot send
 * free text, a path or a file name to choose.
 */
import { DiagnosticRecord, type DiagnosticEvent } from '@miltiadis/domain';
import * as z from 'zod/mini';
import { defineChannel } from './define-channel.ts';
import { CHANNEL_NAMES } from './names.ts';

/** The events a renderer may report; each is one of `DiagnosticEvent`'s. */
const RendererEvent = z.enum([
  'csp.violation',
  'graphics.checked',
  'gpu.probed',
  'kernel.selftest',
  'error.uncaught',
] satisfies DiagnosticEvent[]);

/** `diagnostics:log`: one record from a renderer for the local log. */
export const diagnosticsLog = defineChannel({
  name: CHANNEL_NAMES.diagnosticsLog,
  request: z.strictObject({
    level: DiagnosticRecord.shape.level,
    event: RendererEvent,
    data: DiagnosticRecord.shape.data,
  }),
  response: z.strictObject({}),
});

/** `diagnostics:export`. Main chooses the file with its own save dialog; no path crosses IPC. */
export const diagnosticsExport = defineChannel({
  name: CHANNEL_NAMES.diagnosticsExport,
  request: z.strictObject({}),
  response: z.strictObject({ saved: z.boolean(), bytes: z.number().check(z.int(), z.gte(0)) }),
});
