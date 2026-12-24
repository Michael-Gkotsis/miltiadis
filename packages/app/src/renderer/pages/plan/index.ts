/**
 * The Plan page (M0 plan 8).
 *
 * @remarks
 * Owns: the public API of the `plan` slice: the page and the places of its workspace.
 * Does not own: the graphics messages it is given (`app/map-host`).
 * Runs in: Electron renderer.
 */
export { PlanPage, type PlanSlots } from './ui/plan-page.tsx';
