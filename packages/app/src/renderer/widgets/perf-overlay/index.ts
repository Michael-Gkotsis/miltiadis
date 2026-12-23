/**
 * The performance overlay, a developer display over the workspace (M0 plan 5.7, 8).
 *
 * @remarks
 * Owns: the public API of the `perf-overlay` slice: the panel of frame times, what the computer can
 * draw, the kernel self-test and the counters, while the setting shows it.
 * Does not own: the setting and its shortcut (`shared/config`, `app/`), the numbers
 * (`shared/perf`, fed by `app/map-host`) or the self-test (`shared/kernels`).
 * Runs in: Electron renderer. The panel is a chunk of its own, loaded when first shown; while it is
 * hidden it has no timer and no listener.
 */
export { PerfOverlay } from './ui/perf-overlay.tsx';
export type { PerfOverlayProps } from './ui/perf-overlay.tsx';
