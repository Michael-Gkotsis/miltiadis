/**
 * The "About and diagnostics" dialog with the hardware probe (M0 plan 2.7, 8).
 *
 * @remarks
 * Owns: the public API of the `diagnostics-panel` slice: the dialog and the store that opens it and
 * keeps a probe while it is closed.
 * Does not own: the profile, the marker of a probe attempt or the export file (main), or the keys and
 * the button that open the dialog (`app/`).
 * Runs in: Electron renderer. The dialog and the probe are a chunk of their own, loaded when the
 * dialog first opens (M0 plan 5.1).
 */
export { createDiagnostics } from './model/diagnostics-store.ts';
export type { Diagnostics } from './model/diagnostics-store.ts';
export { DiagnosticsPanel } from './ui/diagnostics-panel.tsx';
export type { DiagnosticsPanelProps } from './ui/diagnostics-panel.tsx';
