/**
 * Opening a terrain pack: the dialog with the library, the section that says which pack is open, and
 * the reopening of the last pack at start (M1 plan 2.3, 2.5, 8).
 *
 * @remarks
 * Owns: the public API of the `open-pack` slice: `OpenPack` and `openPackOf`, its one model.
 * Does not own: which pack is open or the card of a pack (`entities/terrain-pack`), the channels
 * (`shared/api`) or where the section stands (`widgets/layers-panel`).
 * Runs in: Electron renderer, in the chunk of the workspace's parts, which `app/` loads after the
 * shell, so the dialog is not in what the page loads first.
 */
export { openPackOf, type OpenPackModel } from './model/open-pack.ts';
export { OpenPack } from './ui/open-pack.tsx';
export type { OpenPackProps } from './ui/open-pack.tsx';
