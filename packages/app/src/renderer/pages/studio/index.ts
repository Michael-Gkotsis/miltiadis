/**
 * The page "Studio": the map as a video shows it, with what makes the video round it.
 *
 * @remarks
 * Owns: the public API of the `studio` page.
 * Does not own: the video and its parts on the screen (`features/studio`) or the map (`widgets/map-canvas`).
 * Runs in: Electron renderer, in the chunk of the workspace's parts.
 */
export { StudioPage, type StudioPageProps } from './ui/studio-page.tsx';
