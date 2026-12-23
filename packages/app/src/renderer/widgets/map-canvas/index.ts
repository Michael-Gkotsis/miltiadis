/**
 * The map region of a workspace (M0 plan 8).
 *
 * @remarks
 * Owns: the public API of the `map-canvas` slice.
 * Does not own: the map (`app/map-host` makes it, `shared/map-adapter` wraps it).
 * Runs in: Electron renderer.
 */
export { MapCanvas } from './ui/map-canvas.tsx';
