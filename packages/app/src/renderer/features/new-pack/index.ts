/**
 * Making a terrain pack from a planner's own files: the dialog with its three steps, and the line that
 * says how a build stands while the dialog is closed (M2 plan 1.6, T26).
 *
 * @remarks
 * Owns: the public API of the `new-pack` slice: `NewPack` and `createNewPack`, its model.
 * Does not own: reading files and building (main), opening the finished pack (`features/open-pack`) or
 * where it is started and what is dropped on the window (`widgets/layers-panel`).
 * Runs in: Electron renderer.
 */
export { createNewPack } from './model/new-pack.ts';
export type { NewPackDeps, NewPackModel } from './model/new-pack.ts';
export { NewPack } from './ui/new-pack.tsx';
export type { NewPackProps } from './ui/new-pack.tsx';
