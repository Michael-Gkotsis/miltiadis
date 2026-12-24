/**
 * The performance overlay, a developer display over the workspace (M0 plan 5.7, 8).
 *
 * @remarks
 * Owns: the public API of the `perf-overlay` slice: the panel of frame times, what the computer can
 * draw, what WebGPU answered, the kernel self-test, the counters and the time of the last pack opening,
 * while the setting shows it.
 * Does not own: the setting and its shortcut (`shared/config`, `app/`), the numbers
 * (`shared/perf`, fed by `app/map-host`), the self-test (`shared/kernels`) or the WebGPU probe
 * (`shared/gpu-probe`).
 * Runs in: Electron renderer. The panel is a chunk of its own, loaded when first shown; while it is
 * hidden it has no timer and no listener.
 */
export { PerfOverlay } from './ui/perf-overlay.tsx';
export type { PerfOverlayProps } from './ui/perf-overlay.tsx';
