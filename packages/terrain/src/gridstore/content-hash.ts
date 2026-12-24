/**
 * The content hash of a grid file (M2 plan 3.4; SIM-GEO-06).
 *
 * @remarks
 * Owns: the byte stream that is hashed.
 * Does not own: SHA-256 (`Hasher` of `domain`, which each host brings) or decoding a tile.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * DETERMINISM: the predictor, the compressor and the offsets are left out, so two builds with different
 * zlib versions give the same hash. Test: `grid-file.test.ts`.
 */
import { InvariantError, toHex, type Hasher } from '@miltiadis/domain';
import { HEADER_AT } from './format.ts';

const PREFIX = Uint8Array.from('TGS1-content\n', (letter) => letter.charCodeAt(0));

/** What of a tile the hash holds besides its cells. */
export interface HashedTile {
  readonly key: number;
  readonly flags: number;
  readonly shift: number;
  readonly sourceIx: number;
  readonly base: number;
}

/** The content hash of one file: `add` every tile in ascending order of the key, then `digest`. */
export class GridContentHash {
  readonly #hasher: Hasher;
  #last = -1;

  /** Starts with `header`, the encoded header, of which the hash holds the bytes 8 to 55. */
  constructor(hasher: Hasher, header: Uint8Array) {
    this.#hasher = hasher;
    hasher.update(PREFIX).update(header.subarray(HEADER_AT.layerKind, HEADER_AT.indexOffset));
  }

  /**
   * Adds a tile with its decoded bytes, or with the one value of a constant tile.
   *
   * @throws InvariantError `grid.tile-order` unless the keys ascend.
   */
  add(tile: HashedTile, content: Uint8Array | number): void {
    if (tile.key <= this.#last) throw new InvariantError('grid.tile-order');
    this.#last = tile.key;
    const isConstant = typeof content === 'number';
    const head = new DataView(new ArrayBuffer(isConstant ? 13 : 11));
    head.setUint32(0, tile.key, true);
    head.setUint8(4, tile.flags & 15);
    head.setUint8(5, tile.shift);
    head.setUint8(6, tile.sourceIx);
    head.setInt32(7, tile.base, true);
    if (isConstant) head.setUint16(11, content, true);
    this.#hasher.update(new Uint8Array(head.buffer));
    if (!isConstant) this.#hasher.update(content);
  }

  /** The hash in hexadecimal; the object is used up. */
  digest(): string {
    return toHex(this.#hasher.digest());
  }
}
