/**
 * Pictures and videos of the map (M2 plan 1.11; ADR-0080).
 *
 * @remarks
 * Owns: the public API of the `studio` slice.
 * Does not own: drawing the map at a size of its own (`shared/map-adapter`), writing videos
 * (`shared/video`), or where its entries stand (`widgets/top-bar`).
 * Runs in: Electron renderer, in the chunk of the workspace's parts.
 */
export { createPictures, type Pictures } from './model/pictures.ts';
export { STUDIO_PART } from './model/studio-part.ts';
export { SavePicture } from './ui/save-picture.tsx';
export { usePictureItem } from './ui/use-picture-item.ts';
