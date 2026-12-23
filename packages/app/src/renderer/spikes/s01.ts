/**
 * Spike S-01: `self.crossOriginIsolated` under the `app://bundle` scheme (M0 plan 10.4, risk R-01).
 *
 * @remarks
 * Owns: the S-01 criterion: `crossOriginIsolated` is true in the window and in a worker, and a
 * `SharedArrayBuffer` constructs in both.
 * Does not own: the headers (`main/protocol/headers.ts`) or the fallbacks (the feature switch, then
 * a loopback server), which the plan applies only if this fails.
 * Runs in: Electron renderer (sandboxed).
 */
import { askProbeWorker, startProbeWorker } from './probe-client.ts';
import { publishError, publishResult } from './spike-result.ts';

function sabConstructs(): boolean {
  try {
    return new SharedArrayBuffer(8).byteLength === 8;
  } catch {
    return false;
  }
}

try {
  const worker = startProbeWorker();
  const inWorker = await askProbeWorker(worker, { kind: 'isolation' });
  worker.close();
  const inWindow = {
    crossOriginIsolated: self.crossOriginIsolated,
    sabConstructs: sabConstructs(),
  };
  const pass =
    inWindow.crossOriginIsolated &&
    inWindow.sabConstructs &&
    inWorker.crossOriginIsolated &&
    inWorker.sharedArrayBuffer;
  publishResult({
    outcome: pass ? 'pass' : 'fail',
    measured: {
      windowCrossOriginIsolated: inWindow.crossOriginIsolated,
      windowSharedArrayBuffer: inWindow.sabConstructs,
      workerCrossOriginIsolated: inWorker.crossOriginIsolated,
      workerSharedArrayBuffer: inWorker.sharedArrayBuffer,
      measureUserAgentSpecificMemory:
        typeof (performance as { measureUserAgentSpecificMemory?: unknown })
          .measureUserAgentSpecificMemory === 'function',
      origin: location.origin,
    },
    note: pass
      ? 'isolated in the window and in a worker with the headers of M0 plan 4.6; no fallback needed'
      : 'not isolated: apply the S-01 fallbacks in order (feature switch, then loopback server)',
  });
} catch (error) {
  publishError(error);
}
