/**
 * The diagnostics record, version 1: one line of `<userData>/diagnostics/app-<n>.jsonl` (M0 plan 3.5;
 * `docs/formats/diagnostics-record.md`).
 *
 * @remarks
 * Owns: `DiagnosticEvent`, the closed set of event names, and `DiagnosticRecord`.
 * Does not own: the writer, the rotation or the export bundle (M00-T20), and the map from each event
 * to the `data` keys it allows, which the logger's signature holds (M00-T20).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * A new event is a code change here, which a reviewer sees. `data` holds only short scalars under
 * camelCase keys, so scenario content, paths and host names cannot be logged by habit (STD-LOG-02).
 *
 * A record has no `kind` or `schemaVersion`, as the plan's sketch has it: the file is a stream of lines,
 * not a document. STD-SCHEMA-01 asks for both on every persisted file, so this stays an open point for
 * the owner.
 *
 * @see docs/plans/M00-foundations.md section 3.5
 */
import * as z from 'zod/mini';
import { EpochMs } from './primitives.ts';

/** Every event the application may log at M0. */
export const DiagnosticEvent = z
  .enum([
    'app.start',
    'app.ready',
    'app.exit',
    'window.created',
    'protocol.rejected',
    'ipc.rejected',
    'csp.violation',
    'net.blocked',
    'storage.opened',
    'storage.migrated',
    'storage.rebuilt',
    'kernel.selftest',
    'graphics.checked',
    'gpu.probed',
    'probe.completed',
    'error.uncaught',
  ])
  .check(z.describe('The event name; a closed set.'));

/** One diagnostics record: one line of a log file. */
export const DiagnosticRecord = z.strictObject({
  ts: EpochMs.check(z.describe('When the event happened, wall clock.')),
  level: z.enum(['error', 'warn', 'info', 'debug']).check(z.describe('Severity.')),
  pkg: z
    .enum(['main', 'renderer', 'worker', 'utility', 'storage'])
    .check(z.describe('The part of the application that wrote the record.')),
  event: DiagnosticEvent,
  data: z
    .record(
      z.string().check(z.regex(/^[a-z][a-zA-Z0-9]*$/)),
      z.union([z.number(), z.boolean(), z.string().check(z.maxLength(120))]),
    )
    .check(
      z.describe(
        'Small facts about the event under camelCase keys; strings are at most 120 characters.',
      ),
    ),
});

/** The names of the events. */
export type DiagnosticEvent = z.infer<typeof DiagnosticEvent>;
/** A parsed diagnostics record. */
export type DiagnosticRecord = z.infer<typeof DiagnosticRecord>;
