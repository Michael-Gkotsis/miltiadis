/**
 * The `DeflatePort`: compression for the files the project writes, given by the host (M1 plan 2.6, 4.9).
 *
 * @remarks
 * Owns: the `DeflatePort` interface.
 * Does not own: an implementation. `tools` adapts Node's `zlib` (`packages/tools/src/pmtiles/zlib-deflate.ts`);
 * the import window of map sheets adapts `CompressionStream` (M15), which is why both calls are
 * asynchronous.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * Pattern: Ports and adapters (STD-PAT-06).
 *
 * DETERMINISM: one adapter gives the same bytes for the same input on one build of its library.
 * Another library may compress differently, so no hash that identifies content is taken over
 * compressed bytes (M1 plan 3.3).
 */

/** Lossless DEFLATE compression in its two wrappers. */
export interface DeflatePort {
  /**
   * `bytes` as one gzip member (RFC 1952) whose header carries nothing that varies with time or
   * system: MTIME 0, no name, OS 255 (unknown).
   */
  gzip(bytes: Uint8Array): Promise<Uint8Array>;
  /** `bytes` as a zlib stream (RFC 1950), the form of the image data of a PNG. */
  zlib(bytes: Uint8Array): Promise<Uint8Array>;
}
