import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync, inflateSync } from 'node:zlib';
import { InvariantError, toHex } from '@miltiadis/domain';
import { tileIdFromZxy } from '@miltiadis/domain/pmtiles';
import { seededInts } from '@miltiadis/domain/testing';
import { PMTiles, tileIdToZxy } from 'pmtiles';
import { expect, onTestFinished, test } from 'vitest';
import { NodeFileSource } from './node-file-source.ts';
import { PmtilesWriter, type PmtilesOptions } from './writer.ts';
import { zlibDeflate } from './zlib-deflate.ts';

/** A folder of its own for one test, removed when the test ends. */
function folder(): string {
  const path = mkdtempSync(join(tmpdir(), 'pmtiles-'));
  onTestFinished(() => {
    rmSync(path, { recursive: true, force: true });
  });
  return path;
}

async function open(path: string): Promise<PMTiles> {
  const source = await NodeFileSource.open(path);
  onTestFinished(() => source.close());
  return new PMTiles(source);
}

const text = (value: string): Uint8Array => new TextEncoder().encode(value);

const VECTOR: PmtilesOptions = {
  tileType: 'mvt',
  tileCompression: 'gzip',
  bounds: {
    minLonE7: 236_000_000,
    minLatE7: 378_000_000,
    maxLonE7: 239_000_000,
    maxLatE7: 381_000_000,
  },
  center: { lonE7: 237_500_000, latE7: 379_500_000, zoom: 9 },
  metadata: { name: 'fixture', vector_layers: [{ id: 'water', fields: {} }] },
};

/** Tiles in ascending id: a run of equal ones, one payload again further on, and three levels. */
function fixtureTiles(): { z: number; x: number; y: number; id: number; body: string }[] {
  const tiles: (readonly [number, number, number, string])[] = [
    [8, 144, 98, 'coast'],
    // The four children of one tile are four ids in a row.
    [9, 288, 196, 'sea'],
    [9, 288, 197, 'sea'],
    [9, 289, 197, 'sea'],
    [9, 289, 196, 'sea'],
    [9, 300, 200, 'coast'],
    [10, 600, 400, 'hill'],
  ];
  return tiles
    .map(([z, x, y, body]) => ({ z, x, y, body, id: tileIdFromZxy(z, x, y) }))
    .sort((a, b) => a.id - b.id);
}

async function write(path: string, options: PmtilesOptions): Promise<void> {
  const writer = new PmtilesWriter(path, options);
  for (const { id, body } of fixtureTiles()) writer.add(id, gzipSync(text(body)));
  await writer.finish();
}

test(
  'the pmtiles reader reads back every tile, the metadata and the header of a written archive',
  { tags: ['format'] },
  async () => {
    const dir = folder();
    const path = join(dir, 'a.pmtiles');
    await write(path, VECTOR);
    expect.soft(readdirSync(dir), 'no temporary file stays').toEqual(['a.pmtiles']);

    const archive = await open(path);
    const header = await archive.getHeader();
    for (const { z, x, y, body } of fixtureTiles()) {
      const tile = await archive.getZxy(z, x, y);
      expect
        .soft(tile && new TextDecoder().decode(tile.data), `${String(z)}/${String(x)}/${String(y)}`)
        .toBe(body);
    }
    expect.soft(await archive.getZxy(9, 0, 0), 'a tile never added').toBeUndefined();
    expect.soft(await archive.getMetadata()).toEqual(VECTOR.metadata);
    expect.soft(header).toMatchObject({
      specVersion: 3,
      clustered: true,
      internalCompression: 2,
      tileCompression: 2,
      tileType: 1,
      minZoom: 8,
      maxZoom: 10,
      minLon: 23.6,
      minLat: 37.8,
      maxLon: 23.9,
      maxLat: 38.1,
      centerZoom: 9,
      centerLon: 23.75,
      centerLat: 37.95,
      numAddressedTiles: 7,
      numTileEntries: 4, // the four sea tiles are one run
      numTileContents: 3, // coast, sea, hill: each stored once
      leafDirectoryLength: 0,
      rootDirectoryOffset: 127,
    });
    // The sections lie one after another and fill the file.
    expect.soft(header.jsonMetadataOffset).toBe(127 + header.rootDirectoryLength);
    expect.soft(header.tileDataOffset).toBe(header.jsonMetadataOffset + header.jsonMetadataLength);
    expect
      .soft(readFileSync(path).length)
      .toBe(header.tileDataOffset + (header.tileDataLength ?? 0));
  },
);

test(
  'the writer refuses what would make a broken archive and leaves no file behind',
  { tags: ['format'] },
  async () => {
    const dir = folder();
    const writer = new PmtilesWriter(join(dir, 'a.pmtiles'), VECTOR);
    writer.add(10, text('a'));
    writer.add(11, text('a')); // ids 10 and 11 are now one run
    const refused: readonly (readonly [string, number, string])[] = [
      ['an id below the last', 9, 'b'],
      ['an id inside the last run', 11, 'b'],
      ['an empty tile', 12, ''],
      ['an id beyond zoom 26', 2 ** 53, 'b'],
    ];
    for (const [row, id, body] of refused) {
      const add = (): void => {
        writer.add(id, text(body));
      };
      expect.soft(add, row).toThrow(InvariantError);
    }
    writer.abort();
    const late = (): void => {
      writer.add(12, text('b'));
    };
    expect.soft(late, 'after the end').toThrow(InvariantError);

    const empty = new PmtilesWriter(join(dir, 'b.pmtiles'), VECTOR);
    await expect.soft(empty.finish(), 'no tiles').rejects.toThrow(InvariantError);
    expect
      .soft(
        () => new PmtilesWriter(join(dir, 'c.pmtiles'), { ...VECTOR, metadata: {} }),
        'vector tiles without vector_layers',
      )
      .toThrow(InvariantError);
    expect.soft(readdirSync(dir)).toEqual([]);
  },
);

test(
  'a large archive keeps its root in the first 16,384 bytes and reads back through leaf directories',
  { tags: ['format'] },
  async () => {
    const path = join(folder(), 'big.pmtiles');
    const random = seededInts(9);
    // Gaps and lengths that do not compress away, on zoom 17, where ids are past 2^32.
    let id = tileIdFromZxy(17, 0, 0);
    const tiles = Array.from({ length: 20_000 }, () => {
      id += 1 + random.below(1000);
      const body = new Uint8Array(1 + random.below(200)).fill(random.below(256));
      return { id, body };
    });
    const writer = new PmtilesWriter(path, {
      ...VECTOR,
      tileType: 'png',
      tileCompression: 'none',
      metadata: {},
    });
    for (const tile of tiles) writer.add(tile.id, tile.body);
    await writer.finish();

    const archive = await open(path);
    const header = await archive.getHeader();
    expect(header.leafDirectoryLength).toBeGreaterThan(0);
    expect.soft(127 + header.rootDirectoryLength).toBeLessThanOrEqual(16_384);
    expect.soft(header.numTileEntries).toBe(20_000);
    const sample = tiles.filter((_, i) => i % 199 === 0 || i === tiles.length - 1);
    for (const tile of sample) {
      const [z, x, y] = tileIdToZxy(tile.id);
      const read = await archive.getZxy(z, x, y);
      expect.soft(read && toHex(new Uint8Array(read.data)), String(tile.id)).toBe(toHex(tile.body));
    }
  },
);

test(
  'the same tiles give the same bytes, with no time or system byte in a gzip header',
  { tags: ['determinism'] },
  async () => {
    const dir = folder();
    await write(join(dir, 'a.pmtiles'), VECTOR);
    const { vector_layers, name } = VECTOR.metadata;
    await write(join(dir, 'b.pmtiles'), { ...VECTOR, metadata: { vector_layers, name } });
    const bytes = readFileSync(join(dir, 'a.pmtiles'));
    expect.soft(bytes.equals(readFileSync(join(dir, 'b.pmtiles')))).toBe(true);

    // RFC 1952: deflate, no flags, MTIME 0, best compression, OS unknown.
    const gzipHeader = '1f8b08000000000002ff';
    const at = (offset: number): string => toHex(bytes.subarray(offset, offset + 10));
    const metadataOffset = Number(bytes.readBigUInt64LE(24));
    expect.soft(at(127), 'root directory').toBe(gzipHeader);
    expect.soft(at(metadataOffset), 'metadata').toBe(gzipHeader);
    const image = text('row '.repeat(100));
    expect.soft(inflateSync(await zlibDeflate.zlib(image)).equals(Buffer.from(image))).toBe(true);
  },
);
