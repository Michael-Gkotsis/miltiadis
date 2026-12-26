/**
 * The lists at the left of the Map workspace, in one panel with tabs (`docs/plans/top-bar.md`).
 *
 * @remarks
 * Owns: the public API of the `side-panel` slice: `SidePanel`, with the panels Drawings, Layers, Pack and
 * Views,
 * which of them is open, its width and the folded groups.
 * Does not own: the switches (`features/toggle-layers`), the drawings (`features/measure`), what was
 * kept (`features/terrain-tools`), opening a pack (`features/open-pack`) or where it stands
 * (`pages/plan`).
 * Runs in: Electron renderer, in the chunk of the workspace's parts, which `app/` loads after the shell.
 */
export { SidePanel, type SidePanelProps } from './ui/side-panel.tsx';
