/**
 * The product's probe worker, for the spike pages (M0 plan 7.6, 10.4).
 *
 * @remarks
 * Owns: starting a probe worker and asking it one thing, with a failure as an error.
 * Does not own: the client (`../shared/worker-client/`) or the worker (`../../workers/probe.worker.ts`).
 * Runs in: Electron renderer, in a `--mode spike` build only.
 */
import type { ProbeReply, ProbeRequest } from '../../workers/probe-messages.ts';
import workerUrl from '../../workers/probe.worker.ts?worker&url';
import {
  createWorkerClient,
  type WorkerClient,
  type WorkerRequestOptions,
} from '../shared/worker-client/index.ts';

/** A client of one probe worker. */
export type ProbeWorker = WorkerClient<ProbeRequest, ProbeReply>;

/** Starts a probe worker. */
export function startProbeWorker(): ProbeWorker {
  return createWorkerClient<ProbeRequest, ProbeReply>(workerUrl);
}

/** Sends `request` and returns the reply of its kind; throws the code of a `failed` reply. */
export async function askProbeWorker<R extends ProbeRequest>(
  worker: ProbeWorker,
  request: R,
  options?: WorkerRequestOptions,
): Promise<Extract<ProbeReply, { readonly kind: R['kind'] }>> {
  const reply = await worker.request(request, options);
  if (reply.kind === 'failed') throw new Error(`${reply.step}: ${reply.code}`);
  // SAFETY: the worker answers a request with the reply of its kind.
  return reply as Extract<ProbeReply, { readonly kind: R['kind'] }>;
}
