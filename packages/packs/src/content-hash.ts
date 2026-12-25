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
import type { OverviewManifest, PackLayer, PackManifest } from '@miltiadis/domain';
import { sortedJson } from './pmtiles/writer.ts';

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

/** The layers as they are hashed, in the order of their keys. */
const hashedLayers = (layers: readonly HashedLayer[]): HashedLayer[] =>
  [...layers]
    .sort((a, b) => (a.key < b.key ? -1 : 1))
    .map(({ contentHash, key, maxZoom, minZoom }) => ({ contentHash, key, maxZoom, minZoom }));

/** The content hash of an overview pack: its box, and for each layer the content hash and zooms. */
export function overviewContentHash({
  extentE7,
  layers,
}: Pick<OverviewManifest, 'extentE7' | 'layers'>): string {
  const text = sortedJson({ extentE7, kind: 'overview-pack', layers: hashedLayers(layers) });
  return createHash('sha256').update(text).digest('hex');
}

/**
 * The content hash of a pack: its frame, for each layer the content hash and zooms, and for each layer
 * of the analysis grid its content hash and stated error, with the classes of the land cover and what is
 * known of estimated buildings. Name, dates and the magnetic block are outside it. A pack without an
 * analysis grid keeps the hash that it had in version 1 of the manifest, and one without estimates that
 * of version 3.
 */
export function packContentHash(
  frame: PackManifest['frame'],
  layers: readonly HashedLayer[],
  grid: PackManifest['analysisGrid'],
): string {
  const analysis = grid && {
    classes: grid.surfaceClasses.map(({ code, key }) => ({ code, key })),
    frameHash: grid.frame.frameHash,
    layers: grid.layers
      .map(({ contentHash, key, verticalErrorMm }) => ({ contentHash, key, verticalErrorMm }))
      .sort((a, b) => (a.key < b.key ? -1 : 1)),
    // It decides whether an answer is dead ground or probably hidden.
    ...(grid.objects === null ? {} : { objects: grid.objects }),
  };
  const hashed = { frame, layers: hashedLayers(layers), schemaVersion: 1 };
  const text = sortedJson(analysis === null ? hashed : { ...hashed, analysisGrid: analysis });
  return createHash('sha256').update(text).digest('hex');
}
