/**
 * One archive of a pack read back with the `pmtiles` reader that the application uses: its header, its
 * layer names, every tile and the content hash over them (M1 plan 3.3, 4.9).
 *
 * @remarks
 * Owns: walking the directories in tile-id order, decoding what the content hash covers and the digest
 * of the file.
 * Does not own: the format (the reader), the hash stream (`content-hash.ts`) or what is right for a
 * pack (`verify.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * SECURITY: an archive may come from another machine. A directory that points back or deeper than the
 * reader goes, and a tile that is not the image its key asks for, are refused.
 */
import { createHash } from 'node:crypto';
import { createReadStream, statSync } from 'node:fs';
import { DataError, type PackLayer } from '@miltiadis/domain';
import { PMTiles, SharedPromiseCache, tileIdToZxy, type Header } from 'pmtiles';
import * as z from 'zod/mini';
import { NodeFileSource } from './pmtiles/node-file-source.ts';
import { LayerHash } from './content-hash.ts';
import { decodePng } from './raster/png.ts';

/** The edge of an elevation tile, in pixels (M1 plan 3.4). */
export const ELEVATION_TILE_PX = 512;

/** How deep the leaf directories of an archive may go, as in the reader. */
const MAX_DEPTH = 3;

/** What an archive holds, read from the archive itself. */
export interface ArchiveFacts {
  readonly header: Header;
  /** The layers in the tiles of a vector archive, sorted; empty for a raster one. */
  readonly vectorLayers: readonly string[];
  /** The tiles the archive addresses, counted one by one. */
  readonly tileCount: number;
  /** The largest tile as it is stored or, for vector tiles, decoded. */
  readonly largestTileBytes: number;
  readonly contentHash: string;
  readonly bytes: number;
  readonly fileSha256: string;
}

const Metadata = z.object({
  vector_layers: z.optional(z.array(z.object({ id: z.string() }))),
});

/** SHA-256 of the bytes of a file, in hexadecimal. */
export async function fileSha256(path: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const block of createReadStream(path)) hash.update(block as Buffer);
  return hash.digest('hex');
}

/** The payload of a tile that the content hash of `key` covers. */
function payloadOf(key: PackLayer['key'], tile: ArrayBuffer): Uint8Array {
  const bytes = new Uint8Array(tile);
  if (key !== 'elevation' && key !== 'surface') return bytes;
  const { width, height, rgb } = decodePng(bytes);
  if (width !== ELEVATION_TILE_PX || height !== ELEVATION_TILE_PX) {
    const message = 'an elevation tile is not 512 by 512 pixels';
    throw new DataError('pack.png-invalid', {}, { message });
  }
  return rgb;
}

/**
 * Reads every tile of the archive at `path`, as the layer `key`.
 *
 * @throws Error from the reader or `DataError` for an archive or a tile that cannot be read.
 */
export async function readArchive(path: string, key: PackLayer['key']): Promise<ArchiveFacts> {
  const source = await NodeFileSource.open(path);
  try {
    const cache = new SharedPromiseCache();
    const archive = new PMTiles(source, cache);
    const header = await archive.getHeader();
    const metadata = Metadata.parse(await archive.getMetadata());
    const hash = new LayerHash(key);
    let tileCount = 0;
    let largestTileBytes = 0;
    let next = 0;

    const walk = async (offset: number, length: number, depth: number): Promise<void> => {
      if (depth > MAX_DEPTH) throw new DataError('pack.archive-invalid', {});
      for (const entry of await cache.getDirectory(source, offset, length, header)) {
        if (entry.runLength === 0) {
          await walk(header.leafDirectoryOffset + entry.offset, entry.length, depth + 1);
          continue;
        }
        // Ids only grow, which also ends a walk of a damaged directory.
        if (entry.tileId < next) throw new DataError('pack.archive-invalid', {});
        next = entry.tileId + entry.runLength;
        for (let id = entry.tileId; id < next; id += 1) {
          const tile = await archive.getZxy(...tileIdToZxy(id));
          if (tile === undefined) throw new DataError('pack.archive-invalid', {});
          const payload = payloadOf(key, tile.data);
          hash.add(id, payload);
          tileCount += 1;
          largestTileBytes = Math.max(largestTileBytes, tile.data.byteLength);
        }
      }
    };
    await walk(header.rootDirectoryOffset, header.rootDirectoryLength, 0);

    return {
      header,
      vectorLayers: (metadata.vector_layers ?? []).map((layer) => layer.id).sort(),
      tileCount,
      largestTileBytes,
      contentHash: hash.digest(),
      bytes: statSync(path).size,
      fileSha256: await fileSha256(path),
    };
  } finally {
    await source.close();
  }
}
