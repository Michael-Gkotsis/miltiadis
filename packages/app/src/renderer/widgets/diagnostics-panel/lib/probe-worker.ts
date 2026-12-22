/**
 * The probe worker as the dialog uses it (M0 plan 7.6).
 *
 * @remarks
 * Owns: starting a probe worker for one piece of work, ending it afterwards, and asking it for the
 * reply of the request's own kind.
 * Does not own: the client (`shared/worker-client`) or the worker (`../../../../workers/`).
 * Runs in: Electron renderer.
 */
import { InvariantError, type ErrorFacts } from '@miltiadis/domain';
import {
  createWorkerClient,
  type WorkerClient,
  type WorkerRequestOptions,
} from '@/shared/worker-client/index.ts';
import type { ProbeReply, ProbeRequest } from '../../../../workers/probe-messages.ts';
import workerUrl from '../../../../workers/probe.worker.ts?worker&url';

/** A client of one probe worker. */
export type ProbeWorker = WorkerClient<ProbeRequest, ProbeReply>;

/** Told what nothing in a worker caught. */
export type OnFault = (source: string, facts: ErrorFacts) => void;

/** Starts a probe worker. The caller closes it. */
export function startProbeWorker(onFault: OnFault): ProbeWorker {
  return createWorkerClient<ProbeRequest, ProbeReply>(workerUrl, { onFault });
}

/** Does `work` with a worker of its own, which is ended however the work ends. */
export async function withProbeWorker<T>(
  onFault: OnFault,
  work: (worker: ProbeWorker) => Promise<T>,
): Promise<T> {
  const worker = startProbeWorker(onFault);
  try {
    return await work(worker);
  } finally {
    worker.close();
  }
}

/**
 * Sends `request` and returns the reply of its kind.
 *
 * @throws InvariantError with the worker's code when it answers `failed`.
 */
export async function ask<R extends ProbeRequest>(
  worker: ProbeWorker,
  request: R,
  options?: WorkerRequestOptions,
): Promise<Extract<ProbeReply, { readonly kind: R['kind'] }>> {
  const reply = await worker.request(request, options);
  if (reply.kind === 'failed') {
    throw new InvariantError(reply.code, { data: { step: reply.step } });
  }
  // SAFETY: the worker answers a request with the reply of its kind.
  return reply as Extract<ProbeReply, { readonly kind: R['kind'] }>;
}
