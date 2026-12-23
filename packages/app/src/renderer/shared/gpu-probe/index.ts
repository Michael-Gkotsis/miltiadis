/**
 * The WebGPU probe as the window reaches it (M0 plan 2.5, 4.10, 7.6).
 *
 * @remarks
 * Owns: the public API of the `gpu-probe` segment of `shared`: the one check of a start and its store.
 * Does not own: the worker (`../../../workers/`), its client (`shared/worker-client`) or showing the
 * result (`widgets/perf-overlay`, `widgets/diagnostics-panel`).
 * Runs in: Electron renderer.
 */
export { createGpuCheck } from './gpu-check.ts';
export type { GpuCheck, GpuCheckDeps } from './gpu-check.ts';
