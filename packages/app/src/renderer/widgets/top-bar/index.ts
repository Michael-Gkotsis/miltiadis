/**
 * The bar across the top of the window (`docs/plans/map-projects.md` section 1).
 *
 * @remarks
 * Owns: the public API of the `top-bar` slice: `TopBar`, and the keys of the whole project (undo, redo,
 * saving to a file, the list of projects).
 * Does not own: what a project holds (`entities/map-project`) or the windows (`features/manage-projects`).
 * Runs in: Electron renderer, in the chunk of the workspace's parts.
 */
export { TopBar, type TopBarProps } from './ui/top-bar.tsx';
