import {
  buildDirectories,
  encodeHeader,
  PM_HEADER_BYTES,
  tileIdFromZxy,
} from '@miltiadis/domain/pmtiles';
import { afterEach, expect, test, vi } from 'vitest';
import { RangeCounter } from './app-range-source.ts';
import { createPackProtocol } from './protocol.ts';

/** `bytes` compressed as the format `format`, by the runtime's own stream. */
async function compressed(bytes: Uint8Array, format: CompressionFormat): Promise<Uint8Array> {
  const stream = new Blob([new Uint8Array(bytes)]).stream();
  const packed = new Response(stream.pipeThrough(new CompressionStream(format)));
  return new Uint8Array(await packed.arrayBuffer());
}

/** An archive of one tile, 1/0/0, whose bytes are `tile`. */
async function archive(tile: Uint8Array): Promise<Uint8Array> {
  const deflate = {
    gzip: (bytes: Uint8Array) => compressed(bytes, 'gzip'),
    zlib: (bytes: Uint8Array) => compressed(bytes, 'deflate'),
  };
  const entry = { tileId: tileIdFromZxy(1, 0, 0), offset: 0, length: tile.length, runLength: 1 };
  const { root } = await buildDirectories([entry], deflate);
  const dataOffset = PM_HEADER_BYTES + root.length;
  const header = encodeHeader({
    rootOffset: PM_HEADER_BYTES,
    rootLength: root.length,
    metadataOffset: dataOffset,
    metadataLength: 0,
    leavesOffset: dataOffset,
    leavesLength: 0,
    dataOffset,
    dataLength: tile.length,
    addressedTiles: 1,
    tileEntries: 1,
    tileContents: 1,
    clustered: true,
    internalCompression: 'gzip',
    tileCompression: 'none',
    tileType: 'mvt',
    minZoom: 1,
    maxZoom: 1,
    minLonE7: -10_000_000,
    minLatE7: -10_000_000,
    maxLonE7: 10_000_000,
    maxLatE7: 10_000_000,
    centerZoom: 1,
    centerLonE7: 0,
    centerLatE7: 0,
  });
  return Uint8Array.from([...header, ...root, ...tile]);
}

/** Answers ranges as main does, and records each one as `<path> <range>`. */
function serve(files: ReadonlyMap<string, Uint8Array>, status = 206): string[] {
  const reads: string[] = [];
  vi.stubGlobal('fetch', (url: string, init: { headers: { Range: string } }) => {
    const range = init.headers.Range;
    reads.push(`${url} ${range}`);
    const [, first, last] = /^bytes=(\d+)-(\d+)$/.exec(range) ?? [];
    const file = files.get(url) ?? new Uint8Array(0);
    return Promise.resolve(new Response(file.slice(Number(first), Number(last) + 1), { status }));
  });
  return reads;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

test(
  'a mounted pack is read by ranges: one header read of each archive at each opening, then tiles',
  { tags: ['hot:tiles'] },
  async () => {
    const tile = Uint8Array.of(7, 8, 9);
    const files = new Map([
      ['~pack/0a/basemap.pmtiles', await archive(tile)],
      ['~pack/0a/elevation.pmtiles', await archive(tile)],
    ]);
    const reads = serve(files);
    const protocol = createPackProtocol(() => undefined);
    const load = (file: string, z: number, type?: string) =>
      protocol.load(
        { url: `pmtiles://0a/${file}/${String(z)}/0/0`, ...(type === undefined ? {} : { type }) },
        new AbortController(),
      );
    expect(protocol.tileUrl('0a', 'basemap.pmtiles')).toBe(
      'pmtiles://0a/basemap.pmtiles/{z}/{x}/{y}',
    );
    protocol.show('0a', ['basemap.pmtiles', 'elevation.pmtiles']);

    // Two tiles of one archive wait for one header read, and each then costs one range.
    const [first, again] = await Promise.all([
      load('basemap.pmtiles', 1),
      load('basemap.pmtiles', 1),
    ]);
    await load('elevation.pmtiles', 1, 'image');
    expect.soft(new Uint8Array(first.data ?? new ArrayBuffer(0))).toEqual(tile);
    expect.soft(new Uint8Array(again.data ?? new ArrayBuffer(0))).toEqual(tile);
    const headers = () => reads.filter((read) => read.endsWith(' bytes=0-16383'));
    // The frozen constant: one read of 16,384 bytes of each archive before its first tile.
    expect
      .soft(headers())
      .toEqual([
        '~pack/0a/basemap.pmtiles bytes=0-16383',
        '~pack/0a/elevation.pmtiles bytes=0-16383',
      ]);
    expect.soft(reads).toHaveLength(5);
    expect.soft(protocol.counters[RangeCounter.Requests]).toBe(5);

    // Read ahead, a tile costs its range before the map asks for it and none after, once.
    protocol.ahead(['pmtiles://0a/basemap.pmtiles/1/0/0']);
    await vi.waitFor(() => {
      expect(reads).toHaveLength(6);
    });
    const ahead = await load('basemap.pmtiles', 1);
    expect.soft(new Uint8Array(ahead.data ?? new ArrayBuffer(0))).toEqual(tile);
    expect.soft(reads).toHaveLength(6);

    // A tile the archive does not hold: an empty vector tile, no picture.
    expect.soft((await load('basemap.pmtiles', 2)).data?.byteLength).toBe(0);
    expect.soft((await load('elevation.pmtiles', 2, 'image')).data).toBeNull();

    // Opened again under the same id with other bytes: nothing of the first opening is kept.
    const rebuilt = Uint8Array.of(1, 2, 3, 4);
    files.set('~pack/0a/basemap.pmtiles', await archive(rebuilt));
    protocol.show('0a', ['basemap.pmtiles']);
    const next = await load('basemap.pmtiles', 1);
    expect.soft(new Uint8Array(next.data ?? new ArrayBuffer(0))).toEqual(rebuilt);
    expect.soft(headers()).toHaveLength(3);

    // Only what was named at the last opening is read.
    await expect.soft(load('elevation.pmtiles', 1)).rejects.toMatchObject({
      code: 'pack.tile-unknown',
    });
    protocol.clear();
    await expect.soft(load('basemap.pmtiles', 1)).rejects.toMatchObject({
      code: 'pack.tile-unknown',
    });

    // Anything but a range answer is refused.
    serve(files, 403);
    protocol.show('0a', ['basemap.pmtiles']);
    await expect.soft(load('basemap.pmtiles', 1)).rejects.toMatchObject({
      code: 'pack.range-refused',
    });
  },
);

test(
  'a read of the shown pack that fails is told once for each opening, never an aborted read or one of a replaced pack',
  { tags: ['hot:tiles'] },
  async () => {
    const files = new Map([['~pack/0a/basemap.pmtiles', await archive(Uint8Array.of(7))]]);
    const told: unknown[] = [];
    const protocol = createPackProtocol((error) => told.push(error));
    const open = (status: number) => {
      serve(files, status);
      protocol.show('0a', ['basemap.pmtiles']);
    };
    const load = (abort = new AbortController()) =>
      protocol.load({ url: 'pmtiles://0a/basemap.pmtiles/1/0/0' }, abort).catch(() => undefined);

    // The mount is gone, the archive is cut short: main answers with no range.
    open(403);
    await Promise.all([load(), load()]);
    await load();
    expect.soft(told).toMatchObject([{ code: 'pack.range-refused' }]);

    // A new opening tells again.
    open(403);
    await load();
    expect.soft(told).toHaveLength(2);

    // A tile that failed when it was read ahead is told of when the map asks for it.
    open(403);
    protocol.ahead(['pmtiles://0a/basemap.pmtiles/1/0/0']);
    await new Promise((resolve) => setTimeout(resolve));
    expect.soft(told).toHaveLength(2);
    await load();
    expect.soft(told.splice(2)).toHaveLength(1);

    // A tile that a zoom left behind.
    open(403);
    const left = new AbortController();
    const pending = load(left);
    left.abort();
    await pending;
    expect.soft(told).toHaveLength(2);

    // The pack that was replaced, whose mount closes while a read of it is under way.
    open(403);
    const stale = load();
    protocol.show('0b', ['basemap.pmtiles']);
    await stale;
    open(403);
    const cleared = load();
    protocol.clear();
    await cleared;
    expect.soft(told).toHaveLength(2);
  },
);
