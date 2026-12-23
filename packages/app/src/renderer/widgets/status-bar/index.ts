/**
 * The status bar of a workspace (M1 plan 8).
 *
 * @remarks
 * Owns: the public API of the `status-bar` slice: `StatusBar`. Its consumer is the Plan page's
 * workspace; the Simulate and Review pages (M6, M9) will be the next.
 * Does not own: where the bar stands (`pages/plan`).
 * Runs in: Electron renderer, in the chunk of the workspace's parts.
 */
export { StatusBar, type StatusBarProps } from './ui/status-bar.tsx';
