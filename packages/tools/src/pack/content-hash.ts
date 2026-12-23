/**
 * The two content hashes of a pack: of a layer over its decoded tiles, and of the pack over its layers
 * (M1 plan 3.3; SIM-GEO-06).
 *
 * @remarks
 * Owns: the byte streams that are hashed.
 * Does not own: decoding a tile (`read-archive.ts`) or the inputs hash (`steps/validate.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * UNITS: a layer's stream is `TPL1`, one byte with the length of the key, the key in ASCII, then for
 * each tile the tile id (`u64`, little-endian), the length of the payload (`u32`, little-endian) and
 * the payload. The payload is the tile after gunzip for vector tiles, the decoded pixels (3 bytes each,
 * row after row) for elevation and the stored bytes for imagery.
 *
 * DETERMINISM: tiles in ascending tile id and decoded payloads, so neither the deflate of a system nor
 * the layout of the directories changes a hash. Test: `raster.test.ts`.
 */
import { createHash } from 'node:crypto';
import type { PackLayer, PackManifest } from '@miltiadis/domain';
import { sortedJson } from '../pmtiles/writer.ts';

/** The content hash of one layer: `add` every tile in ascending tile id, then `digest`. */
export class LayerHash {
  readonly #hash = createHash('sha256');

  constructor(key: PackLayer['key']) {
    this.#hash.update('TPL1').update(Uint8Array.of(key.length)).update(key, 'ascii');
  }

  add(tileId: number, payload: Uint8Array): void {
    const head = new DataView(new ArrayBuffer(12));
    head.setBigUint64(0, BigInt(tileId), true);
    head.setUint32(8, payload.length, true);
    this.#hash.update(new Uint8Array(head.buffer)).update(payload);
  }

  /** The hash in hexadecimal; the object is used up. */
  digest(): string {
    return this.#hash.digest('hex');
  }
}

/** What of a layer the hash of the pack holds. */
type HashedLayer = Pick<PackLayer, 'key' | 'contentHash' | 'minZoom' | 'maxZoom'>;

/**
 * The content hash of a pack: its frame, and for each layer the content hash and zooms. Name, dates and
 * the magnetic block are outside it.
 */
export function packContentHash(
  frame: PackManifest['frame'],
  layers: readonly HashedLayer[],
): string {
  const sorted = [...layers]
    .sort((a, b) => (a.key < b.key ? -1 : 1))
    .map(({ contentHash, key, maxZoom, minZoom }) => ({ contentHash, key, maxZoom, minZoom }));
  const text = sortedJson({ frame, layers: sorted, schemaVersion: 1 });
  return createHash('sha256').update(text).digest('hex');
}
