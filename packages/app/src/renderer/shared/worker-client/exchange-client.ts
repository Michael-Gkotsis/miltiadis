/**
 * Reading and writing files of other map programs in a worker of their own.
 *
 * @remarks
 * Owns: `readInWorker` and `writeInWorker`: one worker for one file, ended after it or when it takes too long.
 * Does not own: the worker (`../../../workers/exchange.worker.ts`) or what a feature becomes.
 * Runs in: Electron renderer.
 */
import { err, InvariantError, type Result } from '@miltiadis/domain';
import type { ExchangeFault, MapFeatures, MapFeaturesToWrite } from '@miltiadis/domain/exchange';
import type {
  ExchangeFormat,
  ExchangeReply,
  ExchangeRequest,
} from '../../../workers/exchange-messages.ts';
import workerUrl from '../../../workers/exchange.worker.ts?worker&url';
import { createWorkerClient } from './client.ts';

/** UNITS: milliseconds. The largest file takes a few seconds on the slowest machine. */
const MOST_MS = 60_000;

async function ask(body: ExchangeRequest): Promise<ExchangeReply> {
  const client = createWorkerClient<ExchangeRequest, ExchangeReply>(workerUrl);
  try {
    return await client.request(body, { signal: AbortSignal.timeout(MOST_MS) });
  } finally {
    client.close();
  }
}

/** Reads a file; one on which the reader fails or takes too long is damaged. */
export async function readInWorker(bytes: Uint8Array): Promise<Result<MapFeatures, ExchangeFault>> {
  try {
    const reply = await ask({ kind: 'read', bytes });
    return reply.kind === 'read' ? reply.result : err('damaged');
  } catch {
    return err('damaged');
  }
}

/**
 * The bytes of a file of `format`.
 *
 * @throws InvariantError when the worker failed.
 */
export async function writeInWorker(
  format: ExchangeFormat,
  content: MapFeaturesToWrite,
): Promise<Uint8Array> {
  const reply = await ask({ kind: 'write', format, content });
  if (reply.kind !== 'written') throw new InvariantError('worker.fault');
  return reply.bytes;
}
