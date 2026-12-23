/**
 * The kernels as the window reaches them: a probe worker and the self-test of the shipped module
 * (M0 plan 4.4, 7.6).
 *
 * @remarks
 * Owns: the public API of the `kernels` segment of `shared`.
 * Does not own: the worker (`../../../workers/`), its client (`shared/worker-client`) or the hardware
 * probe (`widgets/diagnostics-panel`).
 * Runs in: Electron renderer.
 */
export { createKernelCheck } from './kernel-check.ts';
export type { KernelCheck, KernelCheckDeps, KernelStatus } from './kernel-check.ts';
export { ask, startProbeWorker, withProbeWorker } from './probe-worker.ts';
export type { OnFault, ProbeWorker } from './probe-worker.ts';
