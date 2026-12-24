/**
 * The terrain worker: the service, or one worker of its pool (M2 plan 2.3, 7.6).
 *
 * @remarks
 * Owns: which of the two this worker is; its first message says so.
 * Does not own: the messages (`terrain-messages.ts`) or the two ends (`terrain/`).
 * Runs in: Web Worker, started from `app://bundle` when the first pack with heights is opened (IMP-22).
 */
import './zod-jitless.ts';
import { InvariantError, type ErrorFacts } from '@miltiadis/domain';
import type { FromWorker } from './protocol.ts';
import { serve } from './serve.ts';
import { runPoolWorker } from './terrain/pool-end.ts';
import { startService, type ServiceEnd } from './terrain/service-end.ts';
import { TerrainStart, type TerrainMessage, type TerrainReply } from './terrain-messages.ts';

let service: ServiceEnd | undefined;

/** Tells the window of an error that ended a job and not the worker. */
function onNote(source: string, facts: ErrorFacts): void {
  const message: FromWorker<TerrainReply> = { type: 'note', source, facts };
  self.postMessage(message);
}

async function answer(message: TerrainMessage): Promise<TerrainReply> {
  // The questions come from the window's own client, whose types they carry; the start is parsed.
  if (message.kind !== 'start-pool' && message.kind !== 'start-service') {
    if (service === undefined) throw new InvariantError('terrain.not-started');
    return { kind: 'answer', value: await service.answer(message) };
  }
  const start = TerrainStart.parse(message);
  if (start.kind === 'start-pool') {
    runPoolWorker(start.port, { onNote });
    return { kind: 'pool-started' };
  }
  const started = await startService(start);
  if (!started.ok) return { kind: 'failed', code: started.error };
  service = started.value;
  return { kind: 'service-started', engine: service.engine };
}

// SAFETY: only the terrain host posts here.
serve(self, (request) => answer(request as TerrainMessage));
