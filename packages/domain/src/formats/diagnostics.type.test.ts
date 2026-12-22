import { expectTypeOf, test } from 'vitest';
import type { DiagnosticData, LogDiagnostic } from '../schemas/diagnostics.ts';

declare const log: LogDiagnostic;

test(
  'the logger takes the data keys an event declares and no others',
  {
    tags: ['security'],
  },
  () => {
    log('info', 'main', 'app.ready', { ms: 1 });
    // @ts-expect-error -- a key that the event does not declare
    log('info', 'main', 'app.ready', { ms: 1, file: 'x' });
    // @ts-expect-error -- the data of another event
    log('info', 'main', 'net.blocked', { ms: 1 });
    // @ts-expect-error -- an event outside the closed set
    log('info', 'main', 'user.said', {});
    expectTypeOf<DiagnosticData<'protocol.rejected'>>().toEqualTypeOf<{
      status: number;
      reason: string;
    }>();
  },
);
