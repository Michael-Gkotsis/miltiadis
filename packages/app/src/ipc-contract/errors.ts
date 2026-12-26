/**
 * The plain-data error and reply that cross IPC (M0 plan 7.4; STD-ERR-01).
 *
 * @remarks
 * Owns: `IpcError` and its codes (`PackErrorCode` among them), the reply of a channel as a `Result`,
 * and the schema that parses a reply.
 * Does not own: the error classes of `@miltiadis/domain`, which never cross a process boundary.
 * Runs in: Electron main and renderer. No DOM, no Node imports.
 *
 * SECURITY: `message` is a fixed English text for developers. It never carries an exception's text,
 * a payload or a path (STD-LOG-02).
 */
import type { Result } from '@miltiadis/domain';
import * as z from 'zod/mini';
import type { AnyChannel, ResponseOf } from './define-channel.ts';

/** Why a call failed: the contract's codes. */
const IPC_ERROR_CODES = [
  'ipc.bad-request',
  'ipc.bad-sender',
  'ipc.handler-failed',
  'user.cancelled',
  'pack.missing',
  'pack.invalid',
  'pack.newer-schema',
  'pack.overview',
  'pack.file-missing',
  'pack.size-mismatch',
  'pack.not-pmtiles',
  'pack.not-deleted',
  'zip.damaged',
  'zip.unsafe',
  'zip.no-pack',
  'zip.several-packs',
  'zip.no-space',
  'project.missing',
  'project.invalid',
  'project.newer-schema',
  'project.no-space',
  'project.not-saved',
  'new-pack.tools-missing',
  'new-pack.files-missing',
  'new-pack.failed',
  'print.no-job',
  'print.busy',
  'print.no-printer',
  'print.failed',
] as const;

/** A failed call. */
export interface IpcError {
  readonly code: (typeof IPC_ERROR_CODES)[number];
  readonly message: string;
}

/** Why `packs:open` refused a pack (M1 plan 7.4). */
export type PackErrorCode = Extract<IpcError['code'], `pack.${string}`>;

/** Why a zipped pack was not unpacked (M2 plan 1.6). */
export type ZipErrorCode = Extract<IpcError['code'], `zip.${string}`>;

/** Why pages were not saved or printed (ADR-0083). */
export type PrintErrorCode = Extract<IpcError['code'], `print.${string}` | 'user.cancelled'>;

/** What channel `C` answers. */
export type IpcReply<C extends AnyChannel> = Result<ResponseOf<C>, IpcError>;

const IpcErrorSchema = z.strictObject({
  code: z.enum(IPC_ERROR_CODES),
  message: z.string(),
});

/** The schema of a whole reply whose value is held to `response`. */
export function replySchema<Res extends z.ZodMiniType>(response: Res) {
  return z.discriminatedUnion('ok', [
    z.strictObject({ ok: z.literal(true), value: response }),
    z.strictObject({ ok: z.literal(false), error: IpcErrorSchema }),
  ]);
}
