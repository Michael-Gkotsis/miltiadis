/**
 * The GPU probe worker: asks the system once for a WebGPU adapter (M0 plan 2.4, 4.10, 7.6).
 *
 * @remarks
 * Owns: parsing the request and handing `navigator.gpu` to the probe.
 * Does not own: which answer the adapter gets (`gpu-probe/`), or when the worker runs and how long it
 * may take (`../renderer/shared/gpu-probe/`).
 * Runs in: Web Worker, started from `app://bundle` after the first map frame and ended at once
 * (IMP-22).
 */
import './zod-jitless.ts';
import { GpuProbeRequest } from './gpu-probe-messages.ts';
import { answerFor } from './gpu-probe/answer.ts';
import { serve } from './serve.ts';

serve(self, (request) => {
  GpuProbeRequest.parse(request);
  // The library types `gpu` as always there; a runtime without WebGPU leaves it out.
  return answerFor(navigator.gpu);
});
