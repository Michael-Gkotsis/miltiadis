/**
 * What heights count from where they are read: sea level, a spot or a height that was typed (M2 plan, T36).
 *
 * @remarks
 * Owns: the public API of the `height-origin` slice: the choice, its fields, its mark on the map and how a
 * height reads by it.
 * Does not own: the heights (`shared/worker-client`), or any calculation: none depends on this choice.
 * Runs in: Electron renderer.
 */
export { heightOriginOf, zeroMmOf } from './model/height-origin.ts';
export { OriginChoice } from './ui/origin-choice.tsx';
export { OriginMark } from './ui/origin-mark.tsx';
export { heightsOf, type Heights } from './lib/heights.ts';
export { useHeights } from './ui/use-heights.ts';
