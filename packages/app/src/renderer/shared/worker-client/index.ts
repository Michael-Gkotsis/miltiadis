/**
 * The one door through which the renderer starts a Web Worker (STD-FSD-07; M0 plan 2.5).
 *
 * @remarks
 * Owns: `startWorker`, the only `new Worker` of the renderer; the lint rule `local/single-door` keeps it so.
 * Does not own: the worker messages and the probe and GPU workers (M00-T21, T24), which grow this slice.
 * Runs in: Electron renderer.
 *
 * SECURITY: a worker started here runs from the same origin, so the policy's `worker-src 'self'`
 * applies and the worker is cross-origin isolated like its page.
 */

/**
 * Starts a module worker from `url`, a bundled worker URL (`import url from './x.worker.ts?worker&url'`).
 */
export function startWorker(url: string): Worker {
  return new Worker(url, { type: 'module' });
}
