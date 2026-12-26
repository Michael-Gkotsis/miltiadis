/**
 * The map region of a workspace and what stands on it (M0 plan 8; M1 plan 8).
 *
 * @remarks
 * Owns: the public API of the `map-canvas` slice: the canvas, what the tool in hand needs, what the terrain tools found,
 * the search box and the line over the map, the map controls and the scale bar, each placed by the page;
 * and the grid for a picture of the map.
 * Does not own: the map (`app/map-host` makes it, `shared/map-adapter` wraps it).
 * Runs in: Electron renderer.
 */
export { MapCanvas } from './ui/map-canvas.tsx';
export { gridForPicture } from './model/picture-grid.ts';
export { MapControls } from './ui/map-controls.tsx';
export { MapOverlays } from './ui/map-overlays.tsx';
export type { MapPartProps } from './ui/part-props.ts';
export { ScaleBar } from './ui/scale-bar.tsx';
export { TerrainResults } from './ui/terrain-results.tsx';
export { MapTools } from './ui/map-tools.tsx';
