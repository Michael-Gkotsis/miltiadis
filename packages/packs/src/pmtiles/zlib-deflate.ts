/**
 * The `DeflatePort` adapter of the tools, over Node's `zlib` at level 9 (M1 plan 4.9).
 *
 * @remarks
 * Owns: `zlibDeflate`.
 * Does not own: the port (`@miltiadis/domain`).
 * Runs in: Node 24 and 26 only.
 *
 * DETERMINISM: the gzip header's OS byte depends on how zlib was built (3 on Linux, 10 on Windows),
 * so it is set to 255, "unknown"; Node writes no time and no name. The compressed stream is the same
 * for the same input on one Node build. Test: `writer.contract.test.ts`.
 */
import { promisify } from 'node:util';
import { deflate, gzipSync, type InputType, type ZlibOptions } from 'node:zlib';
import type { DeflatePort } from '@miltiadis/domain';

/** Byte 9 of a gzip member (RFC 1952): the system it was made on. */
const GZIP_OS_AT = 9;
const GZIP_OS_UNKNOWN = 255;

const deflateAside = promisify<InputType, ZlibOptions, Uint8Array>(deflate);

/** gzip and zlib streams from Node's `zlib`, at the highest level. */
export const zlibDeflate: DeflatePort = {
  gzip: (bytes) => {
    const out = gzipSync(bytes, { level: 9 });
    out[GZIP_OS_AT] = GZIP_OS_UNKNOWN;
    return Promise.resolve(out);
  },
  // Off the main thread: the tiles of a large pack are compressed several at a time.
  zlib: (bytes) => deflateAside(bytes, { level: 9 }),
};
