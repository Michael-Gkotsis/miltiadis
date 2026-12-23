/**
 * One run of the GPU probe worker, with its time limit (M0 plan 2.7, 4.10, 7.6).
 *
 * @remarks
 * Owns: starting the worker, asking it once, ending it however that ends, and the answer in its place
 * when none comes.
 * Does not own: the probe (`../../../workers/gpu-probe/`) or when it runs (`gpu-check.ts`).
 * Runs in: Electron renderer. Loaded on first use, so it is not in the entry chunk.
 */
import type { HardwareProfile } from '@miltiadis/domain';
import workerUrl from '../../../workers/gpu-probe.worker.ts?worker&url';
import type { GpuProbeRequest } from '../../../workers/gpu-probe-messages.ts';
import { createWorkerClient, type WorkerClientOptions } from '../worker-client/index.ts';

/** An adapter request can hang on a broken driver; the worker is ended after this long. */
export const GPU_PROBE_LIMIT_MS = 10_000;

/** What one run came to. */
export interface GpuAnswer {
  readonly result: HardwareProfile['webgpu'];
  /** False when the worker gave no answer and `result` stands in for it. */
  readonly isFromWorker: boolean;
}

/** Runs the worker once. It never rejects for a worker that fails or hangs. */
export async function askGpuWorker(
  onFault: NonNullable<WorkerClientOptions['onFault']>,
  start?: WorkerClientOptions['start'],
): Promise<GpuAnswer> {
  const worker = createWorkerClient<GpuProbeRequest, HardwareProfile['webgpu']>(
    workerUrl,
    start === undefined ? { onFault } : { onFault, start },
  );
  const limit = new AbortController();
  const timer = setTimeout(() => {
    limit.abort();
  }, GPU_PROBE_LIMIT_MS);
  try {
    const result = await worker.request({ kind: 'probe' }, { signal: limit.signal });
    return { result, isFromWorker: true };
  } catch {
    // A fault has been reported through `onFault` by now; a time-out is no fault of the code.
    const detail = limit.signal.aborted
      ? 'no answer within the time limit'
      : 'the probe worker failed';
    return {
      result: { status: 'unavailable', reason: 'device-failed', detail },
      isFromWorker: false,
    };
  } finally {
    clearTimeout(timer);
    worker.close();
  }
}
