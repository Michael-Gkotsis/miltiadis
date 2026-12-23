/**
 * Sub-path `@miltiadis/domain/pmtiles`: the bytes of a PMTiles v3 archive (M1 plan 2.6, 4.9).
 *
 * @remarks
 * Owns: the public surface of the sub-path: tile ids, directory encoding with the split into leaf
 * directories, and the header. A writer on top of it decides where the bytes go.
 * Does not own: files (the writer in `tools`, and main's sheet store from M15); reading an archive
 * (the `pmtiles` reader).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * @see https://github.com/protomaps/PMTiles/blob/main/spec/v3/spec.md
 *
 * @packageDocumentation
 */

export { PM_MAX_ZOOM, tileIdFromZxy, zoomOfTileId } from './hilbert.ts';
export type { PmCompression, PmHeader, PmTileType } from './header.ts';
export { encodeHeader, PM_HEADER_BYTES } from './header.ts';
export type { PmDirectories, PmEntry } from './directory.ts';
export { buildDirectories, encodeDirectory } from './directory.ts';
