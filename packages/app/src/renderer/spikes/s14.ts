/**
 * Spike S-14: the WebGPU probe (M0 plan 10.4; R4 GPU-03).
 *
 * @remarks
 * Owns: the criterion: the product's GPU probe worker answers with a valid `GpuProbe`, and a software
 * adapter does not come out as `available`. The plan's fallback is the record the product then keeps,
 * `unavailable`, when the worker gives no answer at all.
 * Does not own: the probe (`../../workers/gpu-probe/`), its run and time limit
 * (`../shared/gpu-probe/`) or which software adapters are refused (the probe's unit test).
 * Runs in: Electron renderer (sandboxed).
 */
// First, as in the application: Zod before any schema.
import '../app/zod-jitless.ts';
import { GpuProbe } from '@miltiadis/domain';
import { askGpuWorker } from '../shared/gpu-probe/ask-gpu.ts';
import { publishError, publishResult } from './spike-result.ts';

try {
  let faults = 0;
  const started = performance.now();
  const { result, isFromWorker } = await askGpuWorker(() => (faults += 1));
  const ms = Math.round(performance.now() - started);
  const isValid = GpuProbe.safeParse(result).success;
  const isSoftwareAccepted = result.status === 'available' && result.isFallbackAdapter;
  const answer =
    result.status === 'available'
      ? {
          vendor: result.vendor,
          architecture: result.architecture,
          description: result.description,
          maxTextureDimension2D: result.maxTextureDimension2D,
          maxStorageBufferBindingSize: result.maxStorageBufferBindingSize,
          features: result.features.length,
        }
      : { reason: result.reason, detail: result.detail };
  const passed = isValid && !isSoftwareAccepted;
  publishResult({
    outcome: !passed ? 'fail' : isFromWorker ? 'pass' : 'fallback-taken',
    measured: { status: result.status, ...answer, answeredByWorker: isFromWorker, faults, ms },
    note: !passed
      ? 'the answer is not a valid GpuProbe, or a fallback adapter came out as available'
      : isFromWorker
        ? "the product's worker answered with a valid GpuProbe; nothing depends on it before M5"
        : 'no answer from the worker: the record is unavailable, the fallback of the plan; nothing depends on it before M5',
  });
} catch (error) {
  publishError(error);
}
