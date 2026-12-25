/**
 * Pictures and videos of the map (M2 plan 1.11; ADR-0080).
 *
 * @remarks
 * Owns: the public API of the `studio` slice: pictures, the studio, and the parts of its page.
 * Does not own: drawing the map at a size of its own (`shared/map-adapter`), writing videos
 * (`shared/video`), or where its entries stand (`widgets/top-bar`).
 * Runs in: Electron renderer, in the chunk of the workspace's parts.
 */
export { createPictures, type Pictures } from './model/pictures.ts';
export { marksOfVideos } from './model/marks.ts';
export { createSaving, type Saving } from './model/saving.ts';
export { createStudio, type Studio, type StudioThing } from './model/studio.ts';
export { STUDIO_PART } from './model/studio-part.ts';
export { KeysHelp } from './ui/keys-help.tsx';
export { PlayBar } from './ui/play-bar.tsx';
export { SaveWindow } from './ui/save-window.tsx';
export { Stage } from './ui/stage.tsx';
export { StartVideo } from './ui/start-video.tsx';
export { StepCard } from './ui/step-card.tsx';
export { StudioBar } from './ui/studio-bar.tsx';
export { ThingsList } from './ui/things-list.tsx';
export { TimeLine } from './ui/time-line.tsx';
export { useStudioKeys } from './ui/use-studio-keys.ts';
export { useVideo } from './ui/use-studio.ts';
export { SavePicture } from './ui/save-picture.tsx';
export { usePictureItem } from './ui/use-picture-item.ts';
