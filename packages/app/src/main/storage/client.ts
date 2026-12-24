/**
 * Main's side of the database thread: its messages, and the settings rows and catalogue operations
 * through them (M0 plan 2.7, 7.7; M1 plan 7.4; DB-14).
 *
 * @remarks
 * Owns: the message shapes, matching each reply to its request, and the fallback: when the thread
 * cannot open the database, or dies, settings are kept in memory for the rest of the session, so the
 * application still starts and works on the defaults. The thread's `error` event is its top-level
 * handler (STD-ERR-02): what nothing in the thread caught is reported from here. A catalogue
 * operation has no fallback in memory: without the database it rejects.
 * Does not own: what the thread does (`worker.ts`) or starting it (the composition root).
 * Runs in: Electron main.
 *
 * SECURITY: operations are named; no SQL text crosses the thread (DB-16).
 */
import { errorFacts, type ErrorFacts, type SettingKey } from '@miltiadis/domain';
import type { LibraryReport } from './indexers/library-scan.ts';
import type { StorageEvent } from './open.ts';
import type { CatalogueCall, CatalogueOp, CatalogueOps } from './operations.ts';
import type { SettingsRows } from './repos/settings-repo.ts';

/** A request to the thread. */
export type DbRequest =
  | { readonly id: number; readonly op: 'settings.get'; readonly key: SettingKey }
  | {
      readonly id: number;
      readonly op: 'settings.set';
      readonly key: SettingKey;
      readonly json: string;
      readonly nowMs: number;
    }
  | { readonly id: number; readonly op: 'meta.info' }
  | { readonly id: number; readonly op: 'close' }
  | CatalogueRequest;

/** A request for one catalogue operation, with its arguments beside its name. */
export type CatalogueRequest = {
  [K in CatalogueOp]: {
    readonly id: number;
    readonly op: K;
    readonly args: CatalogueOps[K]['args'];
  };
}[CatalogueOp];

/** The thread's answer to the request with the same `id`. */
export type DbReply =
  | { readonly id: number; readonly ok: true; readonly value: unknown }
  | { readonly id: number; readonly ok: false; readonly code: string };

/** What the thread says without being asked. */
export type DbNotice =
  { readonly notice: 'report'; readonly entry: LibraryReport } | { readonly notice: 'changed' };

/** The value of `meta.info`: how the database opened. */
export interface MetaInfo {
  readonly state: 'created' | 'migrated' | 'existing';
  readonly version: number;
  /** The time the opening sequence took, in milliseconds. */
  readonly openMs: number;
  readonly events: readonly StorageEvent[];
}

/** What the client tells the composition root to record. */
export type StorageReport =
  | StorageEvent
  | LibraryReport
  | {
      readonly event: 'storage.opened';
      readonly ok: true;
      readonly version: number;
      readonly ms: number;
    }
  | { readonly event: 'storage.opened'; readonly ok: false; readonly code: string }
  | ({ readonly event: 'error.uncaught'; readonly source: 'storage-thread' } & ErrorFacts);

/** The part of a `worker_threads` `Worker` that the client uses. */
export interface ThreadPort {
  postMessage(message: DbRequest): void;
  on(event: 'message' | 'error' | 'exit', listener: (value: unknown) => void): unknown;
  terminate(): Promise<unknown>;
}

/** Main's handle on the thread: the stored settings, the catalogue and the clean close. */
export interface StorageClient {
  readonly rows: SettingsRows;
  /** The migration the database is at; `null` when it did not open. */
  readonly version: Promise<number | null>;
  /** Asks the thread for one catalogue operation. */
  readonly call: CatalogueCall;
  /** Closes the database cleanly and ends the thread; gives up on the close after `timeoutMs`. */
  close(timeoutMs: number): Promise<void>;
}

/** A request without its `id`. */
type Operation = DbRequest extends infer R ? (R extends DbRequest ? Omit<R, 'id'> : never) : never;

/** Talks to `thread`, which opens the database as it starts. */
export function createStorageClient(
  thread: ThreadPort,
  options: {
    readonly report: (entry: StorageReport) => void;
    /** The catalogue's rows changed. */
    readonly changed?: () => void;
    /** The thread died while the application was running. */
    readonly lost?: () => void;
  },
): StorageClient {
  const pending = new Map<number, (reply: DbReply) => void>();
  const memory = new Map<SettingKey, string>();
  let lastId = 0;
  let lost = false;
  let closing = false;

  const lose = (): void => {
    if (lost || closing) return;
    lost = true;
    options.report({ event: 'storage.opened', ok: false, code: 'storage.thread-lost' });
    for (const [id, settle] of pending) settle({ id, ok: false, code: 'storage.thread-lost' });
    pending.clear();
    options.lost?.();
  };
  thread.on('message', (value) => {
    // SAFETY: only our thread posts here, and it posts replies and notices only.
    const reply = value as DbReply | DbNotice;
    if ('notice' in reply) {
      if (reply.notice === 'report') options.report(reply.entry);
      else options.changed?.();
      return;
    }
    pending.get(reply.id)?.(reply);
    pending.delete(reply.id);
  });
  thread.on('error', (error) => {
    options.report({ event: 'error.uncaught', source: 'storage-thread', ...errorFacts(error) });
    lose();
  });
  thread.on('exit', lose);

  const request = (operation: Operation): Promise<DbReply> =>
    new Promise((resolve) => {
      lastId += 1;
      const id = lastId;
      if (lost) {
        resolve({ id, ok: false, code: 'storage.thread-lost' });
        return;
      }
      pending.set(id, resolve);
      thread.postMessage({ ...operation, id });
    });

  const opened = request({ op: 'meta.info' }).then((reply) => {
    if (!reply.ok) {
      if (!lost) options.report({ event: 'storage.opened', ok: false, code: reply.code });
      return null;
    }
    // SAFETY: the reply to `meta.info` is a `MetaInfo`.
    const info = reply.value as MetaInfo;
    for (const event of info.events) options.report(event);
    options.report({ event: 'storage.opened', ok: true, version: info.version, ms: info.openMs });
    return info.version;
  });

  /** The thread's reply, or `undefined` when settings live in memory. */
  const stored = async (operation: Operation): Promise<DbReply | undefined> => {
    if ((await opened) === null || lost) return undefined;
    const reply = await request(operation);
    if (!reply.ok) throw new Error(reply.code);
    return reply;
  };

  const call: CatalogueCall = async <K extends CatalogueOp>(
    op: K,
    args: CatalogueOps[K]['args'],
  ) => {
    // SAFETY: `op` and `args` are of one operation, which the type of `call` holds them to.
    const reply = await stored({ op, args } as unknown as Operation);
    if (reply?.ok !== true) throw new Error('storage.unavailable');
    // SAFETY: the reply to `op` carries its result.
    return reply.value as CatalogueOps[K]['result'];
  };

  return {
    version: opened,
    call,
    rows: {
      async read(key) {
        const reply = await stored({ op: 'settings.get', key });
        if (reply === undefined) return memory.get(key);
        return reply.ok && typeof reply.value === 'string' ? reply.value : undefined;
      },
      async write(key, json, nowMs) {
        if ((await stored({ op: 'settings.set', key, json, nowMs })) === undefined) {
          memory.set(key, json);
        }
      },
    },
    async close(timeoutMs) {
      closing = true;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<void>((resolve) => {
        timer = setTimeout(resolve, timeoutMs);
      });
      await Promise.race([request({ op: 'close' }), timeout]);
      clearTimeout(timer);
      await thread.terminate();
    },
  };
}
