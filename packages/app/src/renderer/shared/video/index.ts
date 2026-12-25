/**
 * Videos made in the page: pictures in, a WebM or MP4 file out (M2 plan 1.11; ADR-0080).
 *
 * @remarks
 * Owns: the public API of the `video` segment of `shared`: the encoder and the two file formats.
 * Does not own: what a frame shows, the save dialog or the disk (`export:video`).
 * Runs in: Electron renderer.
 */
export { joined } from './container.ts';
export { createVideoWriter, writableFormats } from './encode.ts';
export type { VideoFormat, VideoOutput, VideoSize, VideoWriter } from './encode.ts';
