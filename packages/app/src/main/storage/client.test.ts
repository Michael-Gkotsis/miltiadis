import { expect, test } from 'vitest';
import { createStorageClient, type DbRequest, type ThreadPort } from './client.ts';

/** A thread that answers each request with `answer`, and can be made to die. */
function fakeThread(answer: (request: DbRequest) => object) {
  const listeners = new Map<string, (value: unknown) => void>();
  const thread: ThreadPort = {
    postMessage: (request) => {
      queueMicrotask(() => listeners.get('message')?.({ id: request.id, ...answer(request) }));
    },
    on: (event, listener) => listeners.set(event, listener),
    terminate: () => Promise.resolve(0),
  };
  return {
    thread,
    die: () => listeners.get('exit')?.(1),
    fail: (error: Error) => listeners.get('error')?.(error),
  };
}

test(
  'settings still work, in memory only, when the database cannot open or its thread dies',
  { tags: ['format'] },
  async () => {
    const reports: unknown[] = [];
    const report = (entry: unknown) => reports.push(entry);

    const newer = fakeThread(() => ({ ok: false, code: 'storage.newer' }));
    const refused = createStorageClient(newer.thread, { report });
    expect(await refused.rows.read('ui.locale')).toBeUndefined();
    await refused.rows.write('ui.locale', '"el"', 1);
    expect(await refused.rows.read('ui.locale')).toBe('"el"');
    expect(reports).toEqual([{ event: 'storage.opened', ok: false, code: 'storage.newer' }]);

    reports.length = 0;
    const info = { state: 'existing', version: 1, openMs: 3, sqliteVersion: '3', events: [] };
    const healthy = fakeThread((request) =>
      request.op === 'meta.info'
        ? { ok: true, value: info }
        : request.op === 'settings.get'
          ? { ok: true, value: '"el"' }
          : { ok: false, code: 'storage.failed' },
    );
    const client = createStorageClient(healthy.thread, { report });
    expect(await client.rows.read('ui.locale')).toBe('"el"');
    // A write the database refuses is a failure, not a silent change in memory.
    await expect(client.rows.write('ui.locale', '"en"', 1)).rejects.toThrow('storage.failed');
    healthy.die();
    expect(await client.rows.read('ui.locale')).toBeUndefined();
    await client.rows.write('ui.locale', '"en"', 2);
    expect(await client.rows.read('ui.locale')).toBe('"en"');
    expect(reports.at(-1)).toEqual({
      event: 'storage.opened',
      ok: false,
      code: 'storage.thread-lost',
    });

    // What nothing in the thread caught is recorded by its class, never its message.
    reports.length = 0;
    const faulty = fakeThread(() => ({ ok: false, code: 'storage.newer' }));
    createStorageClient(faulty.thread, { report });
    faulty.fail(new RangeError('/home/pat/catalogue.db'));
    expect(reports[0]).toMatchObject({
      event: 'error.uncaught',
      source: 'storage-thread',
      name: 'RangeError',
    });
    expect(JSON.stringify(reports)).not.toContain('pat');
  },
);
