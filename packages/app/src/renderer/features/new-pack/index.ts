/**
 * What a planner's own files are turned into: a terrain pack (M2 plan 1.6, T26), or better heights for a
 * part of the open one (4.16, T22); and packs of the library joined into one (M16 plan T11). Each has a dialog, and
 * a line that says how the work stands while the dialog is closed.
 *
 * @remarks
 * Owns: the public API of the `new-pack` slice: `NewPack` with its model `createNewPack`, `SmallerCopyButton`
 * for the open pack, `JoinPacks` with its model `createJoinPacks`, and `AddedHeights`, the list of what was added to the open pack, with `createAddHeights`.
 * Does not own: reading files and building (main), opening the finished pack (`features/open-pack`) or
 * where it is started and what is dropped on the window (`widgets/side-panel`).
 * Runs in: Electron renderer.
 */
export { createNewPack } from './model/new-pack.ts';
export type { NewPackDeps, NewPackModel } from './model/new-pack.ts';
export { createAddHeights } from './model/add-heights.ts';
export type { AddHeightsDeps, AddHeightsModel } from './model/add-heights.ts';
export { AddedHeights, AddHeightsButton } from './ui/added-heights.tsx';
export type { AddedHeightsProps } from './ui/added-heights.tsx';
export { createJoinPacks } from './model/join-packs.ts';
export type { JoinDeps, JoinModel, JoinWish } from './model/join-packs.ts';
export { JoinPacks, type JoinPacksProps } from './ui/join-dialog.tsx';
export { SmallerCopyButton } from './ui/smaller-copy-button.tsx';
export { NewPack } from './ui/new-pack.tsx';
export type { NewPackProps } from './ui/new-pack.tsx';
