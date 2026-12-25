/**
 * The diagnostics record, version 1: one line of `<userData>/diagnostics/app-<n>.jsonl` (M0 plan 3.5;
 * `docs/formats/diagnostics-record.md`).
 *
 * @remarks
 * Owns: `DiagnosticEvent`, the closed set of event names; `DiagnosticRecord`; `DiagnosticData`, the
 * `data` keys each event allows; and `LogDiagnostic`, the logger's signature.
 * Does not own: the writer, the rotation or the export bundle (`app`, `src/main/diagnostics/`).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * A new event or key is a code change here, which a reviewer sees. Each event takes its declared keys
 * and no others, by type and at run time. A string value is a code or a name of a fixed shape, so
 * scenario content, messages and paths cannot be logged by habit (STD-LOG-02).
 *
 * A record has no `kind` or `schemaVersion`, as the plan's sketch has it: the file is a stream of lines,
 * not a document. STD-SCHEMA-01 asks for both on every persisted file, so this stays an open point for
 * the owner.
 *
 * @see docs/plans/M00-foundations.md section 3.5
 * @see docs/plans/M01-offline-map.md section 3.8
 */
import * as z from 'zod/mini';
import { EpochMs } from './primitives.ts';

/** Every event the application may log. */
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
    'library.scanned',
    'pack.indexed',
    'pack.hash-mismatch',
    'pack.opened',
    'pack.open-failed',
    'pack.closed',
    'pack.deleted',
    'pack.delete-failed',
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

/** A code or a fixed name: no space and no path separator. */
const token = z.string().check(z.regex(/^[A-Za-z0-9._:+-]*$/), z.maxLength(120));
/** A hardware name as a driver gives it, with no path separator. */
const hardwareName = z.string().check(z.regex(/^[^\\/]*$/), z.maxLength(120));
const count = z.number().check(z.int());
const none = z.optional(token);

/** The `data` of each event: these keys and no others. */
export const DiagnosticData = {
  'app.start': z.strictObject({ appVersion: token, electron: token, platform: token }),
  'app.ready': z.strictObject({ ms: count }),
  'app.exit': z.strictObject({ code: count }),
  'window.created': z.strictObject({}),
  'protocol.rejected': z.strictObject({ status: count, reason: token }),
  'ipc.rejected': z.strictObject({ channel: token, code: token }),
  'csp.violation': z.strictObject({ directive: token, scheme: none }),
  'net.blocked': z.strictObject({ scheme: token }),
  'storage.opened': z.strictObject({
    ok: z.boolean(),
    version: z.optional(count),
    ms: z.optional(count),
    code: none,
  }),
  'storage.migrated': z.strictObject({ from: count, to: count }),
  'storage.rebuilt': z.strictObject({ reason: none, key: none }),
  'kernel.selftest': z.strictObject({ ok: z.boolean(), code: none }),
  'graphics.checked': z.strictObject({
    graphicsClass: z.enum(['hardware', 'software', 'none']),
    renderer: hardwareName,
  }),
  'gpu.probed': z.strictObject({ status: token, reason: none }),
  'probe.completed': z.strictObject({ ms: count }),
  'library.scanned': z.strictObject({
    roots: count,
    scanned: count,
    indexed: count,
    problems: count,
    ms: count,
  }),
  'pack.indexed': z.strictObject({ status: token, layers: count, bytes: count }),
  'pack.hash-mismatch': z.strictObject({ code: token }),
  'pack.opened': z.strictObject({ layers: count, ms: count }),
  'pack.open-failed': z.strictObject({ code: token }),
  'pack.closed': z.strictObject({}),
  'pack.deleted': z.strictObject({}),
  'pack.delete-failed': z.strictObject({}),
  'error.uncaught': z.strictObject({
    source: token,
    name: none,
    code: none,
    place: none,
    exitCode: z.optional(count),
  }),
} satisfies Readonly<Record<z.infer<typeof DiagnosticEvent>, z.ZodMiniType>>;

/** The names of the events. */
export type DiagnosticEvent = z.infer<typeof DiagnosticEvent>;
/** A parsed diagnostics record. */
export type DiagnosticRecord = z.infer<typeof DiagnosticRecord>;
/** The `data` that the event `E` takes. */
export type DiagnosticData<E extends DiagnosticEvent = DiagnosticEvent> = z.infer<
  (typeof DiagnosticData)[E]
>;
/**
 * Writes one record. The event alone decides the type of `data`, so an object literal with a key of
 * another event does not compile.
 */
export type LogDiagnostic = <E extends DiagnosticEvent>(
  level: DiagnosticRecord['level'],
  pkg: DiagnosticRecord['pkg'],
  event: E,
  data: DiagnosticData<NoInfer<E>>,
) => void;
