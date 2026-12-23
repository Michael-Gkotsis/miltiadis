/**
 * The left panel of the Map workspace (M1 plan 8).
 *
 * @remarks
 * Owns: the public API of the `layers-panel` slice: `LayersPanel`, with the switches of the layer
 * groups and, at its foot, the open terrain pack.
 * Does not own: the switches (`features/toggle-layers`), opening a pack (`features/open-pack`) or
 * where the panel stands (`pages/plan`).
 * Runs in: Electron renderer, in the chunk of the workspace's parts, which `app/` loads after the shell.
 */
export { LayersPanel, type LayersPanelProps } from './ui/layers-panel.tsx';
