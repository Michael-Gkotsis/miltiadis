import {
  buildDirectories,
  encodeHeader,
  PM_HEADER_BYTES,
  tileIdFromZxy,
} from '@miltiadis/domain/pmtiles';
import { afterEach, expect, test, vi } from 'vitest';
import { DataError, InvariantError, type PackLayer } from '@miltiadis/domain';
import { boxOf, boxShape } from '@miltiadis/domain/tiles';
import type { TileJoinRequest } from '../../worker-client/index.ts';
import { RangeCounter } from './app-range-source.ts';
import { roofTilesOn, standInsFor } from '../relief/roof-tiles.ts';
import { createPackProtocol, sheetTileUrlOf, tileAt, type TilePack } from './protocol.ts';

/** `bytes` compressed as the format `format`, by the runtime's own stream. */
async function compressed(bytes: Uint8Array, format: CompressionFormat): Promise<Uint8Array> {
  const stream = new Blob([new Uint8Array(bytes)]).stream();
  const packed = new Response(stream.pipeThrough(new CompressionStream(format)));
  return new Uint8Array(await packed.arrayBuffer());
}

/** An archive of one tile, the first of its zoom, whose bytes are `tile`. */
async function archive(tile: Uint8Array, zoom = 1): Promise<Uint8Array> {
  const deflate = {
    gzip: (bytes: Uint8Array) => compressed(bytes, 'gzip'),
    zlib: (bytes: Uint8Array) => compressed(bytes, 'deflate'),
  };
  const entry = { tileId: tileIdFromZxy(zoom, 0, 0), offset: 0, length: tile.length, runLength: 1 };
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
    minZoom: zoom,
    maxZoom: zoom,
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

/** A pack whose archives hold one zoom, over the columns `west` to `east` of the two at zoom 1. */
function pack(
  mountId: string,
  keys: readonly PackLayer['key'][],
  [west, east]: readonly [number, number] = [0, 2],
): TilePack {
  const layers = keys.map((key) => ({ key, path: `${key}.pmtiles`, minZoom: 0, maxZoom: 1 }));
  return {
    mountId,
    opening: {},
    layers: layers as unknown as PackLayer[],
    frame: () => [boxShape({ west: west / 2, east: east / 2, north: 0, south: 1 })],
    hasMixedPhotos: false,
    isOverview: false,
  };
}
const url = (key: string, at = '1/0/0'): string => `pmtiles://map/${key}/${at}`;
const never = () => Promise.reject(new Error('a tile of one pack is not put together'));
const noJoin = { join: never, ground: never, roofs: never };
const bytesOf = (data: unknown): Uint8Array =>
  new Uint8Array(data instanceof ArrayBuffer ? data : new ArrayBuffer(0));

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
    const protocol = createPackProtocol(() => undefined, noJoin);
    const load = (key: string, z: number, type?: string) =>
      protocol.load(
        { url: url(key, `${String(z)}/0/0`), ...(type === undefined ? {} : { type }) },
        new AbortController(),
      );
    protocol.show([pack('0a', ['basemap', 'elevation'])]);

    // Two tiles of one archive wait for one header read, and each then costs one range.
    const [first, again] = await Promise.all([load('basemap', 1), load('basemap', 1)]);
    await load('elevation', 1, 'image');
    expect.soft(bytesOf(first.data)).toEqual(tile);
    expect.soft(bytesOf(again.data)).toEqual(tile);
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
    protocol.ahead([url('basemap')]);
    await vi.waitFor(() => {
      expect(reads).toHaveLength(6);
    });
    const ahead = await load('basemap', 1);
    expect.soft(bytesOf(ahead.data)).toEqual(tile);
    expect.soft(reads).toHaveLength(6);

    // A tile the archive does not hold: an empty vector tile, no picture.
    expect.soft((await load('basemap', 0)).data).toEqual(new ArrayBuffer(0));
    expect.soft((await load('elevation', 0, 'image')).data).toBeNull();

    // Opened again under the same id with other bytes: nothing of the first opening is kept.
    const rebuilt = Uint8Array.of(1, 2, 3, 4);
    files.set('~pack/0a/basemap.pmtiles', await archive(rebuilt));
    protocol.show([pack('0a', ['basemap'])]);
    const next = await load('basemap', 1);
    expect.soft(bytesOf(next.data)).toEqual(rebuilt);
    expect.soft(headers()).toHaveLength(3);

    // Only what was named at the last opening is read.
    await expect.soft(load('elevation', 1)).rejects.toMatchObject({
      code: 'pack.tile-unknown',
    });
    protocol.show([]);
    await expect.soft(load('basemap', 1)).rejects.toMatchObject({
      code: 'pack.tile-unknown',
    });

    // A map sheet is read from the mount of its own pack until it is taken away.
    files.set('~pack/0b/sheets/s0001/sheet.pmtiles', await archive(tile));
    const sheet = { key: 's0001-0b', mountId: '0b', path: 'sheets/s0001/sheet.pmtiles' };
    const loadSheet = () =>
      protocol.load(
        { url: tileAt(sheetTileUrlOf(sheet.key), 1, 0, 0), type: 'image' },
        new AbortController(),
      );
    protocol.showSheets([{ ...sheet, opening: {} }]);
    expect.soft(bytesOf((await loadSheet()).data)).toEqual(tile);
    protocol.showSheets([]);
    await expect.soft(loadSheet()).rejects.toMatchObject({ code: 'pack.tile-unknown' });

    // Anything but a range answer is refused.
    serve(files, 403);
    protocol.show([pack('0a', ['basemap'])]);
    await expect.soft(load('basemap', 1)).rejects.toMatchObject({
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
    const protocol = createPackProtocol((error) => told.push(error), noJoin);
    const open = (status: number) => {
      serve(files, status);
      protocol.show([pack('0a', ['basemap'])]);
    };
    const load = (abort = new AbortController()) =>
      protocol.load({ url: url('basemap') }, abort).catch(() => undefined);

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
    protocol.ahead([url('basemap')]);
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
    files.set('~pack/0b/basemap.pmtiles', await archive(Uint8Array.of(8)));
    const stale = load();
    serve(files);
    protocol.show([pack('0b', ['basemap'])]);
    // The tile that was waited for is that of the new pack.
    expect.soft(bytesOf((await stale)?.data)).toEqual(Uint8Array.of(8));
    open(403);
    const cleared = load();
    protocol.show([]);
    await cleared;
    expect.soft(told).toHaveLength(2);
  },
);

test(
  'on a map of several packs a tile inside one is its bytes, one on an edge is put together, the first pack counts, and an overview gives the rest to the eye alone',
  { tags: ['hot:tiles'] },
  async () => {
    const [west, east] = [Uint8Array.of(1), Uint8Array.of(2)];
    const files = new Map([
      ['~pack/0a/basemap.pmtiles', await archive(west)],
      ['~pack/0b/basemap.pmtiles', await archive(east)],
    ]);
    const reads = serve(files);
    const asked: TileJoinRequest[] = [];
    const told: string[] = [];
    let damaged = 0;
    let fault: Error = new DataError('pack.tile-unknown');
    const joined = new ArrayBuffer(3);
    const protocol = createPackProtocol((_, mountId) => told.push(mountId), {
      ...noJoin,
      join: (request) => {
        asked.push(request);
        const isDamaged = request.parts.some(({ bytes }) => bytes[0] === damaged);
        return isDamaged ? Promise.reject(fault) : Promise.resolve(joined);
      },
    });
    const load = async (at: string) =>
      (await protocol.load({ url: url('basemap', at) }, new AbortController())).data;
    const wide = pack('0a', ['basemap'], [0, 1]);
    protocol.show([wide, pack('0b', ['basemap'], [0, 2])]);
    // Whole in the first, although the second lies there too.
    expect(bytesOf(await load('1/0/0'))).toEqual(west);
    expect(asked).toEqual([]);

    // The first ends in the middle of the tile, and the second gives the rest.
    protocol.show([pack('0a', ['basemap'], [0, 0.5]), pack('0b', ['basemap'], [0, 2])]);
    expect(await load('1/0/0')).toBe(joined);
    expect(asked[0]).toMatchObject({
      kind: 'features',
      parts: [
        { bytes: west, depth: 0 },
        { bytes: east, depth: 0 },
      ],
    });
    const boxes = asked[0]?.parts.map(({ areas }) => areas?.map(boxOf));
    expect(boxes?.[0]).toMatchObject([{ east: 0.5 }]);
    expect(boxes?.[1]).toMatchObject([{ west: 0.5 }]);

    // A tile of the neighbour that cannot be read takes only the neighbour's ground, and it is told of.
    damaged = 2;
    expect(await load('1/0/0')).toBe(joined);
    expect(asked.pop()?.parts).toMatchObject([{ bytes: west }]);
    expect(told).toEqual(['0b']);
    // A worker that ended says nothing about either pack.
    protocol.show([pack('0a', ['basemap'], [0, 0.5]), pack('0b', ['basemap'], [0, 2])]);
    fault = new InvariantError('worker.fault');
    await expect(load('1/0/0')).rejects.toBe(fault);
    expect(told).toEqual(['0b']);
    damaged = 0;
    asked.splice(1);

    // Deeper than the archives go: the part of the tile above it.
    await load('3/3/1');
    expect(asked[1]?.parts).toMatchObject([{ bytes: east, depth: 2, place: [3, 1], areas: null }]);

    // An overview gives the ground beside the packs to the eye; what is read for work comes from the packs alone.
    const overview = { ...pack('0b', ['basemap'], [0, 2]), isOverview: true };
    protocol.show([pack('0a', ['basemap'], [1.5, 2]), overview]);
    expect(bytesOf(await load('1/0/0'))).toEqual(east);
    const forWork = { url: 'pmtiles://packs/basemap/1/0/0' };
    expect(bytesOf((await protocol.load(forWork, new AbortController())).data)).toEqual(west);
    // Further out than the pack has tiles, it shows the ground of the pack too.
    const fine = wide.layers.map((layer) => ({ ...layer, minZoom: 2 }));
    protocol.show([{ ...wide, opening: {}, layers: fine }, overview]);
    expect(bytesOf(await load('1/0/0'))).toEqual(east);
    // Its heights alone, as in a pack joined from older ones, do not hold that ground.
    const relief = { ...fine[0], key: 'elevation', minZoom: 0 } as (typeof fine)[number];
    protocol.show([{ ...wide, opening: {}, layers: [...fine, relief] }, overview]);
    expect(bytesOf(await load('1/0/0'))).toEqual(east);

    // A pack that stays keeps its readers when another is put beside it.
    protocol.show([wide]);
    await load('1/0/0');
    const before = reads.length;
    protocol.show([wide, pack('0c', ['basemap'], [1, 2])]);
    await load('1/0/0');
    expect(reads.slice(before).every((read) => !read.endsWith(' bytes=0-16383'))).toBe(true);
  },
);

test(
  'the ground of the map in 3D is made of the heights and the woods of a tile, also deeper than both go',
  { tags: ['hot:tiles'] },
  async () => {
    const [heights, woods] = [Uint8Array.of(1, 2), Uint8Array.of(3)];
    serve(
      new Map([
        ['~pack/0a/elevation.pmtiles', await archive(heights)],
        ['~pack/0a/objects.pmtiles', await archive(woods)],
      ]),
    );
    const joined: TileJoinRequest[] = [];
    const asked: unknown[] = [];
    const [enlarged, made] = [new ArrayBuffer(5), {} as ImageBitmap];
    const protocol = createPackProtocol(() => undefined, {
      ...noJoin,
      join: (request) => {
        joined.push(request);
        return Promise.resolve(enlarged);
      },
      ground: ({ heights: from, bare, objects, outlines }) => {
        asked.push({ from, bare, objects, outlines });
        return Promise.resolve(made);
      },
    });
    protocol.show([pack('0a', ['elevation', 'objects'])]);
    const load = async (at: string) =>
      (await protocol.load({ url: url('relief', at), type: 'image' }, new AbortController())).data;

    expect.soft(await load('1/0/0')).toBe(made);
    const plain = { bare: null, outlines: [] };
    const own = [{ bytes: woods, times: 1, from: [0, 0] }];
    expect.soft(asked).toEqual([{ ...plain, from: heights.buffer, objects: own }]);
    expect.soft(joined).toEqual([]);

    // The eastern tile of the four in it.
    await load('2/1/0');
    expect
      .soft(joined)
      .toMatchObject([{ kind: 'heights', parts: [{ depth: 1, place: [1, 0], areas: null }] }]);
    const part = [{ bytes: woods, times: 2, from: [1, 0] }];
    expect.soft(asked[1]).toEqual({ ...plain, from: enlarged, objects: part });

    // Where the pack has no heights there is no ground, and without a survey there are no roofs.
    expect.soft(await load('1/1/1')).toBeNull();
    expect.soft(await protocol.roofs([15, 0, 0], new AbortController().signal)).toBeNull();
    expect.soft(asked).toHaveLength(2);
  },
);

test(
  'a measured building is in the ground or a body on it, at every zoom of the heights, and a tile that is damaged keeps its ground',
  { tags: ['hot:tiles'] },
  async () => {
    const told: string[] = [];
    let isDamaged = false;
    const answer = <T>(tile: T) =>
      isDamaged ? Promise.reject(new DataError('pack.tile-unknown')) : Promise.resolve(tile);
    const cleared: number[] = [];
    let zoom = 0;
    const protocol = createPackProtocol((_, mountId) => told.push(mountId), {
      ...noJoin,
      join: () => Promise.resolve(new ArrayBuffer(4)),
      ground: ({ outlines }) => {
        if (outlines.length > 0) cleared.push(zoom);
        return answer({} as ImageBitmap);
      },
      roofs: () => answer(new Float32Array(4)),
    });
    const measured = pack('0a', ['basemap', 'elevation', 'surface']);
    const at = (minZoom: number) => ({
      ...measured,
      opening: {},
      layers: measured.layers.map((layer) => ({ ...layer, minZoom, maxZoom: minZoom })),
    });
    const ground = (z: number) =>
      protocol.load(
        { url: url('relief', `${String(z)}/0/0`), type: 'image' },
        new AbortController(),
      );
    const bodiesOn = (heightsZoom: number, z = heightsZoom + 1) =>
      roofTilesOn([{ at: [z, 0, 0], heightsZoom, low: 0, high: 9 }], () => true);
    const noOther = new AbortController().signal;
    const files = async (z: number, isPacked = false) => {
      const names = ['basemap', 'elevation', 'surface'];
      const all = names.map(async (name, i) => {
        // The outlines of the coarsest ground are those of the four tiles in it.
        const own = name === 'basemap' ? Math.max(z, 14) : z;
        const bytes = await archive(Uint8Array.of(i), own);
        // The byte of the header that says how the tiles are packed: 2 is gzip, which these are not.
        if (name === 'basemap' && isPacked) bytes[98] = 2;
        return [`~pack/0a/${name}.pmtiles`, bytes] as const;
      });
      serve(new Map(await Promise.all(all)));
      const { layers, ...rest } = at(z);
      const deep = layers.map((layer) =>
        layer.key === 'basemap' ? { ...layer, maxZoom: Math.max(z, 14) } : layer,
      );
      protocol.show([{ ...rest, layers: deep }]);
    };
    for (zoom of [12, 13, 14, 15]) {
      await files(zoom);
      await ground(zoom);
    }
    expect.soft(cleared).toEqual([13, 14, 15]);
    expect.soft([12, 13, 14, 15].filter((z) => bodiesOn(z).length > 0)).toEqual(cleared);
    expect.soft(await protocol.roofs([15, 0, 0], noOther)).toHaveLength(4);
    expect.soft(told).toEqual([]);

    isDamaged = true;
    const { data } = await ground(15);
    expect.soft(new Uint8Array(data as ArrayBuffer)).toEqual(Uint8Array.of(2));
    await expect.soft(protocol.roofs([15, 0, 0], noOther)).rejects.toThrow(DataError);
    expect.soft(told).toEqual(['0a']);

    // Outlines whose bytes are damaged take nothing else away.
    isDamaged = false;
    cleared.splice(0);
    await files(15, true);
    const { data: plain } = await ground(15);
    expect.soft(new Uint8Array(plain as ArrayBuffer)).toEqual(Uint8Array.of(2));
    expect.soft([cleared, told]).toEqual([[], ['0a', '0a']]);

    // Until a tile is made, the one that holds it is drawn, or those in it, and of two levels the coarser.
    const there = [
      [18, 18, 18],
      [15, 1, 1],
      [16, 2, 2],
      [17, 9, 9],
      [17, 8, 8],
      [17, 1, 0],
    ] as const;
    const standIns = (z: number, x: number, y: number) =>
      standInsFor(
        [z, x, y],
        there.map((each) => ({ at: each })),
      ).map(([each, part]) => [each.at, part]);
    expect.soft(standIns(17, 5, 5)).toEqual([
      [
        [16, 2, 2],
        [0.5, 0.5, 0.5],
      ],
    ]);
    expect.soft(standIns(16, 4, 4)).toEqual([
      [
        [17, 9, 9],
        [0, 0, 1],
      ],
      [
        [17, 8, 8],
        [0, 0, 1],
      ],
    ]);
    expect.soft(standIns(16, 9, 9)).toEqual([]);

    // On a large screen the far ones are taken coarser, and each tile of the ground still has its buildings.
    const wide = Array.from({ length: 60 }, (_, x) => ({
      at: [16, x, 0] as const,
      heightsZoom: 15,
      low: 0,
      high: 9,
    }));
    const wanted = roofTilesOn(wide, () => true);
    expect.soft(new Set(wanted.map(([z, x]) => (z === 16 ? x : x >> 1))).size).toBe(60);
    const few = roofTilesOn(wide.slice(0, 20), () => true);
    expect
      .soft(few.map(([z]) => z))
      .toEqual([...Array.from({ length: 24 }, () => 17), ...Array.from({ length: 14 }, () => 16)]);
  },
);
