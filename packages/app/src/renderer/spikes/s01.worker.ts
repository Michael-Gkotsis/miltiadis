/**
 * Spike S-01, worker side: reports whether this worker is cross-origin isolated and can build a
 * `SharedArrayBuffer` (M0 plan 10.4).
 *
 * @remarks
 * Owns: the worker's half of the S-01 criterion.
 * Does not own: the page half (`s01.ts`) or the verdict.
 * Runs in: a dedicated Web Worker started from `app://bundle`.
 */
let sabConstructs = false;
try {
  sabConstructs = new SharedArrayBuffer(8).byteLength === 8;
} catch {
  sabConstructs = false;
}
postMessage({ crossOriginIsolated: self.crossOriginIsolated, sabConstructs });
