import { expectTypeOf, test } from 'vitest';
import type { IpcError, IpcReply } from './errors.ts';
import type { perfMark } from './perf.ts';

test('IpcReply takes its value type from the channel', { tags: ['format'] }, () => {
  type Reply = IpcReply<typeof perfMark>;
  expectTypeOf<Extract<Reply, { ok: true }>['value']>().toEqualTypeOf<{
    sinceProcessStartMs: number;
  }>();
  expectTypeOf<Extract<Reply, { ok: false }>['error']>().toEqualTypeOf<IpcError>();
});
