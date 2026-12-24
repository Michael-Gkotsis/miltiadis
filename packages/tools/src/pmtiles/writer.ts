/**
 * The PMTiles v3 writer: tiles in, in ascending tile id, one archive file out (M1 plan 4.9).
 *
 * @remarks
 * Owns: the order rule, storing equal payloads once, merging runs, the metadata text, the layout of
 * the file and its temporary files. The bytes of the header and the directories come from
 * `@miltiadis/domain/pmtiles`.
 * Does not own: making or compressing tiles; the content hashes of a pack.
 * Runs in: Node 24 and 26 only.
 *
 * UNITS: the archive is the header (127 bytes), the root directory, the metadata, the leaf
 * directories and the tile data, in this order with no gap. A directory offset counts from the start
 * of its section.
 *
 * DETERMINISM: one thread, tiles in tile-id order, metadata keys sorted, no time and no path in the
 * file: the same tiles and options give the same bytes. Test: `writer.contract.test.ts`.
 *
 * Memory holds the directory entries and one hash for each stored payload; payloads go to a temporary
 * file beside the archive as they arrive, because the sections before them are sized only at the end.
 */
import { createHash } from 'node:crypto';
import { closeSync, openSync, readSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { InvariantError, type DeflatePort } from '@miltiadis/domain';
import {
  buildDirectories,
  encodeHeader,
  PM_HEADER_BYTES,
  zoomOfTileId,
  type PmCompression,
  type PmEntry,
  type PmHeader,
  type PmTileType,
} from '@miltiadis/domain/pmtiles';
import { zlibDeflate } from './zlib-deflate.ts';

/** What the header and the metadata of an archive say about its tiles. */
export interface PmtilesOptions {
  readonly tileType: PmTileType;
  /** How the payloads given to `add` are already compressed. */
  readonly tileCompression: PmCompression;
  /** WGS 84 bounds, degrees x 10^7. */
  readonly bounds: Pick<PmHeader, 'minLonE7' | 'minLatE7' | 'maxLonE7' | 'maxLatE7'>;
  readonly center: { readonly lonE7: number; readonly latE7: number; readonly zoom: number };
  /** The JSON metadata; vector tiles need `vector_layers` (specification section 5). */
  readonly metadata: Readonly<Record<string, unknown>>;
}

/** The size of the blocks in which the tile data is copied into the archive. */
const COPY_BYTES = 1 << 20;

/** `value` as JSON with the keys of every object in code-unit order. */
export function sortedJson(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    typeof v === 'object' && v !== null && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
      : v,
  );
}

/**
 * Writes one archive: `add` every tile, then `finish`. The archive appears under its name only when it
 * is whole; `abort` removes what a stopped build left.
 */
export class PmtilesWriter {
  readonly #path: string;
  readonly #options: PmtilesOptions;
  readonly #deflate: DeflatePort;
  /** The temporary file of the tile data, open until the writer is closed. */
  readonly #dataPath: string;
  readonly #data: number;
  readonly #entries: PmEntry[] = [];
  /** Where each stored payload lies, by its SHA-256. */
  readonly #stored = new Map<string, { readonly offset: number; readonly length: number }>();
  #dataLength = 0;
  #tiles = 0;
  #closed = false;

  /**
   * Starts an archive at `path`; a file there is replaced when `finish` succeeds.
   *
   * @throws InvariantError `pmtiles.no-vector-layers` for vector tiles without `vector_layers`.
   */
  constructor(path: string, options: PmtilesOptions, deflate: DeflatePort = zlibDeflate) {
    if (options.tileType === 'mvt' && !Array.isArray(options.metadata['vector_layers'])) {
      throw new InvariantError('pmtiles.no-vector-layers');
    }
    this.#path = path;
    this.#options = options;
    this.#deflate = deflate;
    this.#dataPath = `${path}.data.tmp`;
    this.#data = openSync(this.#dataPath, 'w+');
  }

  /**
   * Appends the tile with the id `tileId`, which must be above every id added before.
   *
   * @throws InvariantError `pmtiles.tile-order` for an id that is not, `pmtiles.empty-tile` for no
   *   bytes, `pmtiles.bad-tile-id` for a number that is no tile id, `pmtiles.writer-closed` after
   *   `finish` or `abort`.
   */
  add(tileId: number, payload: Uint8Array): void {
    this.#checkOpen();
    zoomOfTileId(tileId); // refuses a number that is no tile id
    const last = this.#entries.at(-1);
    const next = last === undefined ? 0 : last.tileId + last.runLength;
    if (tileId < next) throw new InvariantError('pmtiles.tile-order', { data: { tileId, next } });
    if (payload.length === 0) throw new InvariantError('pmtiles.empty-tile', { data: { tileId } });

    const hash = createHash('sha256').update(payload).digest('base64');
    let at = this.#stored.get(hash);
    if (at === undefined) {
      at = { offset: this.#dataLength, length: payload.length };
      writeFileSync(this.#data, payload);
      this.#stored.set(hash, at);
      this.#dataLength += payload.length;
    }
    this.#tiles += 1;
    // Equal payloads have one offset, so the offset says whether the run goes on.
    if (last !== undefined && tileId === next && last.offset === at.offset) {
      this.#entries[this.#entries.length - 1] = { ...last, runLength: last.runLength + 1 };
    } else {
      this.#entries.push({ tileId, ...at, runLength: 1 });
    }
  }

  /**
   * Writes the archive and closes the writer.
   *
   * @returns The header as written.
   * @throws InvariantError `pmtiles.no-tiles` when nothing was added, `pmtiles.writer-closed` after
   *   `finish` or `abort`; and Node's error when a file cannot be written. No file is left behind.
   */
  async finish(): Promise<PmHeader> {
    this.#checkOpen();
    const part = `${this.#path}.tmp`;
    try {
      const first = this.#entries[0];
      const last = this.#entries.at(-1);
      if (first === undefined || last === undefined) {
        throw new InvariantError('pmtiles.no-tiles');
      }
      const { root, leaves } = await buildDirectories(this.#entries, this.#deflate);
      const json = new TextEncoder().encode(sortedJson(this.#options.metadata));
      const metadata = await this.#deflate.gzip(json);
      const { bounds, center, tileType, tileCompression } = this.#options;
      const metadataOffset = PM_HEADER_BYTES + root.length;
      const leavesOffset = metadataOffset + metadata.length;
      const header: PmHeader = {
        rootOffset: PM_HEADER_BYTES,
        rootLength: root.length,
        metadataOffset,
        metadataLength: metadata.length,
        leavesOffset,
        leavesLength: leaves.length,
        dataOffset: leavesOffset + leaves.length,
        dataLength: this.#dataLength,
        addressedTiles: this.#tiles,
        tileEntries: this.#entries.length,
        tileContents: this.#stored.size,
        clustered: true,
        internalCompression: 'gzip',
        tileCompression,
        tileType,
        minZoom: zoomOfTileId(first.tileId),
        maxZoom: zoomOfTileId(last.tileId + last.runLength - 1),
        ...bounds,
        centerZoom: center.zoom,
        centerLonE7: center.lonE7,
        centerLatE7: center.latE7,
      };
      this.#assemble(part, [encodeHeader(header), root, metadata, leaves]);
      renameSync(part, this.#path);
      return header;
    } finally {
      rmSync(part, { force: true });
      this.abort();
    }
  }

  /** Closes the writer and removes its temporary file. After `finish` it does nothing. */
  abort(): void {
    if (this.#closed) return;
    this.#closed = true;
    closeSync(this.#data);
    rmSync(this.#dataPath, { force: true });
  }

  /**
   * Refuses work on a closed writer.
   *
   * @throws InvariantError `pmtiles.writer-closed`.
   */
  #checkOpen(): void {
    if (this.#closed) throw new InvariantError('pmtiles.writer-closed');
  }

  /** Writes `sections` and then the tile data into the file `path`. */
  #assemble(path: string, sections: readonly Uint8Array[]): void {
    const out = openSync(path, 'w');
    try {
      for (const section of sections) writeFileSync(out, section);
      const block = new Uint8Array(COPY_BYTES);
      for (let at = 0; at < this.#dataLength;) {
        const read = readSync(this.#data, block, 0, block.length, at);
        if (read === 0) throw new InvariantError('pmtiles.data-lost', { data: { at } });
        writeFileSync(out, block.subarray(0, read));
        at += read;
      }
    } finally {
      closeSync(out);
    }
  }
}
