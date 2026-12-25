import {
  createSha256,
  floor,
  gridFrameOf,
  GRID_TILE_CELLS,
  ok,
  type GridFrame,
  type Result,
} from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { TILE_FLAG, tileKey } from '../gridstore/format.ts';
import { parseGridHeader, parseGridIndex } from '../gridstore/reader.ts';
import { createGridWriter } from '../gridstore/writer.ts';
import { attachKernels } from '../kernels/fallback.ts';
import type { TileCells } from '../kernels/ts/predictor.ts';
import { createSmallestMemory } from '../memory/create-memory.ts';
import { u16At, u8At } from '../memory/views.ts';
import type { ByteSource, TerrainError } from '../ports/byte-source.ts';
import { builtKernels } from '../testing/index.ts';
import type { OpenGridFile } from './grid-file-source.ts';
import { openTileCache, type TileCache } from './tile-cache.ts';
import { DERIVED_KIND, derivedIndex, payloadOf, type TileAddress } from './page-table.ts';

const COLS = GRID_TILE_CELLS;
const CELLS = COLS * COLS;
/** Levels 0, 1 and 2 of 4, 2 and 1 tiles on a side; the frame ends inside the last tiles of level 0. */
const FRAME: GridFrame = gridFrameOf(
  {
    utmZone: 34,
    hemisphere: 'N',
    originEastingM: 740_000,
    originNorthingM: 4_260_000,
    widthM: 1900,
    heightM: 2048,
  } as Parameters<typeof gridFrameOf>[0],
  1000,
);

interface Tile {
  readonly key: number;
  readonly base: number;
  readonly cells: TileCells;
}
const wide = (value: (x: number, y: number) => number): Uint16Array =>
  Uint16Array.from({ length: CELLS }, (_, i) => value(i % COLS, (i / COLS) | 0));
const narrow = (value: number): Uint8Array => new Uint8Array(CELLS).fill(value);

/** A plane of 3 cm a cell of 2 m to the east and 1 cm to the north: level 1, tile 0 to 3. */
const plane = (tile: number): Uint16Array =>
  wide((x, y) => 3 * (x + COLS * (tile % 2)) + y + COLS * (tile >> 1));

/** A grid file of plain tiles, opened, with its bytes. */
function fileOf(layer: 'elevation' | 'canopy', tiles: readonly Tile[]) {
  const spec = { layer, frame: FRAME, planes: ['value', 'max'], tileCount: tiles.length } as const;
  const writer = createGridWriter(spec, createSha256());
  const payloads = tiles.map(({ key, base, cells }) =>
    writer.add({ key, base, cells, flags: 0, shift: 0, sourceIx: 1 }, null),
  );
  const { head, fileBytes } = writer.finish();
  const bytes = new Uint8Array(fileBytes);
  bytes.set(head);
  let at = head.length;
  for (const payload of payloads) {
    bytes.set(payload, at);
    at += payload.length;
  }
  const must = <T>(result: Result<T, Error>): T => {
    if (!result.ok) throw result.error;
    return result.value;
  };
  const header = must(parseGridHeader(bytes, fileBytes));
  const index = must(parseGridIndex(header, bytes.subarray(160, header.dataOffset)));
  return { header, index, bytes };
}

const PACK = fileOf('elevation', [
  { key: tileKey(0, 1, 0), base: 1000, cells: plane(0) },
  { key: tileKey(0, 1, 1), base: 1000, cells: plane(1) },
  { key: tileKey(0, 1, 2), base: 1000, cells: plane(2) },
  { key: tileKey(0, 1, 3), base: 1000, cells: plane(3) },
  { key: tileKey(0, 2, 0), base: 0, cells: wide(() => 1500) },
  { key: tileKey(1, 2, 0), base: 0, cells: wide((x) => 2000 + x) },
]);
/** One tile finer than the pack has. */
const PATCH = fileOf('elevation', [
  { key: tileKey(0, 0, 5), base: 7000, cells: wide((x, y) => (x * y) % 1000) },
]);
const CANOPY = fileOf('canopy', [
  { key: tileKey(0, 1, 0), base: 0, cells: narrow(12) },
  { key: tileKey(0, 1, 1), base: 0, cells: narrow(12).fill(40, 0, 5000) },
]);

/** Heights of a column span of one tile finer than the pack has, and nothing beside it. */
const strip = (from: number, to: number, base: number) =>
  fileOf('elevation', [
    { key: tileKey(0, 0, 5), base, cells: wide((x, y) => (x >= from && x < to ? y : 0xffff)) },
  ]);
const [WEST, EAST] = [strip(0, 100, 7000), strip(60, 300, 9000)];

/** A worker on a memory of 8 blocks with the three files open; `damaged` spoils a byte of the pack. */
async function opened(damaged?: number, isLayered = false) {
  const attached = attachKernels(createSmallestMemory(), { module: await builtKernels() });
  if (!attached.ok) throw new Error(attached.error.code);
  const files: Record<string, Uint8Array> = {
    pack: PACK.bytes,
    patch: PATCH.bytes,
    canopy: CANOPY.bytes,
    west: WEST.bytes,
    east: EAST.bytes,
  };
  if (damaged !== undefined) {
    files['pack'] = PACK.bytes.slice();
    files['pack'][damaged] = (files['pack'][damaged] ?? 0) ^ 1;
  }
  let reads = 0;
  const bytes: ByteSource = {
    async read(file, offset, dst): Promise<Result<void, TerrainError>> {
      reads += 1;
      await Promise.resolve();
      dst.set(files[file]?.subarray(offset, offset + dst.length) ?? []);
      return ok(undefined);
    },
  };
  const open = (
    file: string,
    { header, index }: ReturnType<typeof fileOf>,
    rank = 2,
  ): OpenGridFile => ({
    file,
    header,
    index,
    sourceRanks: [3, rank],
  });
  const cache = openTileCache(
    attached.value,
    {
      files: [
        ...(isLayered ? [open('west', WEST, 1), open('east', EAST, 0)] : [open('patch', PATCH)]),
        ...[open('pack', PACK), open('canopy', CANOPY)],
      ],
      patches: isLayered ? [{ col0: 512, row0: 512, cols: 300, rows: 512, level: 0 }] : [],
      nativeLevels: [1, 1, 1, 1],
    },
    bytes,
  );
  return { cache, reads: () => reads };
}

/** Pins a tile and gives its cells as values: centimetres, or codes; null without data. */
async function valuesOf(cache: TileCache, tile: TileAddress) {
  const pinned = await cache.pin(tile);
  if (!pinned.ok) throw new Error(pinned.error.code);
  const { memory, base, minQ } = cache.tables;
  const slot = cache.slotOf(pinned.value);
  const isWide = tile.kind === 0;
  const cells = isWide ? u16At(memory, slot, CELLS) : u8At(memory, slot, CELLS);
  const noData = isWide ? 0xffff : 0xff;
  const at = (x: number, y: number): number | null => {
    const q = slot === 0 ? (minQ[tile.page] ?? 0) : (cells[y * COLS + x] ?? 0);
    return q === noData ? null : (base[tile.page] ?? 0) + q;
  };
  return {
    at,
    isConstant: slot === 0,
    end: () => {
      cache.unpin(pinned.value);
    },
  };
}

test(
  'a tile comes from the patch, else from the pack, else from the coarser tiles under it',
  { tags: ['format', 'slow'] },
  async () => {
    const { cache, reads } = await opened();
    const { map, tables } = cache;

    const patched = await valuesOf(cache, map.tile(0, 0, 0, 1, 1));
    expect(patched.at(37, 91)).toBe(7000 + ((37 * 91) % 1000));
    patched.end();

    const stored = map.tile(0, 0, 1, 1, 1);
    const own = await valuesOf(cache, stored);
    expect(own.at(5, 9)).toBe(1000 + 3 * (5 + COLS) + 9 + COLS);
    expect(tables.sourceRank[stored.page]).toBe(2);
    own.end();
    // The highest of one cell is that cell; above the data the plane is another one.
    expect(map.tile(0, 1, 1, 1, 1)).toEqual(stored);
    const highest = await valuesOf(cache, map.tile(0, 1, 2, 0, 0));
    expect(highest.at(100, 0)).toBe(2100);
    highest.end();

    // Level 0, across the seam of two tiles of level 1: a cell centre lies a quarter of a coarse cell
    // from the nearest coarse centre. On a plane the height is that of the plane, rounded half up.
    const made = await valuesOf(cache, map.tile(0, 0, 0, 2, 0));
    const onPlane = (x: number, y: number): number =>
      floor(1000 + 3 * ((x + 0.5) / 2 - 0.5) + ((y + 0.5) / 2 - 0.5) + 0.5);
    for (const [x, y] of [
      [0, 1],
      [1, 1],
      [2, 510],
      [511, 300],
    ] as const) {
      expect(made.at(x, y), `${String(x)}, ${String(y)}`).toBe(onPlane(1024 + x, y));
    }
    made.end();
    // The frame is 1,900 cells wide: column 364 of the fourth tile is outside.
    const edge = map.tile(0, 0, 0, 3, 0);
    const cut = await valuesOf(cache, edge);
    expect(cut.at(363, 7)).not.toBeNull();
    expect(cut.at(364, 7)).toBeNull();
    expect((tables.flags[edge.page] ?? 0) & TILE_FLAG.hasNoData).not.toBe(0);
    cut.end();

    // One value for all cells takes no slot, read or made.
    const woods = await valuesOf(cache, map.tile(2, 0, 1, 0, 0));
    expect([woods.isConstant, woods.at(3, 3)]).toEqual([true, 12]);
    const finer = await valuesOf(cache, map.tile(2, 0, 0, 1, 1));
    expect([finer.isConstant, finer.at(3, 3)]).toEqual([true, 12]);
    const mixed = await valuesOf(cache, map.tile(2, 0, 0, 2, 0));
    expect([mixed.isConstant, mixed.at(1, 19), mixed.at(1, 20)]).toEqual([false, 52 - 12, 12]);
    mixed.end();

    // Slopes of the plane, 3 cm and 1 cm on 2 m, over the seam of two tiles; made once from four tiles.
    const steep = map.derivedTile(DERIVED_KIND.slope, 1, 0, 0);
    const pins = await Promise.all([cache.pin(steep), cache.pin(steep)]);
    const [one, two] = pins.map((pin) => (pin.ok ? payloadOf(pin.value) : -1));
    expect([one, two, cache.slotOf(pins[0].ok ? pins[0].value : 0)]).toEqual([0, 0, 0]);
    expect(tables.derivedStamp[derivedIndex(steep.page)]).not.toBe(0);
    // Its corner lies against the patch, 60 m higher, and beyond the frame nothing is known.
    const rough = await valuesOf(cache, map.derivedTile(DERIVED_KIND.slope, 0, 0, 0));
    expect([rough.isConstant, rough.at(400, 400), rough.at(511, 511)]).toEqual([false, 0, 15]);
    rough.end();
    const last = await valuesOf(cache, map.derivedTile(DERIVED_KIND.slope, 1, 1, 0));
    expect([last.at(437, 3), last.at(438, 3)]).toEqual([0, null]);
    last.end();

    const before = reads();
    (await valuesOf(cache, stored)).end();
    expect(reads()).toBe(before);
  },
);

test(
  'patches that share a tile keep their own cells, the upper one first, and the pack fills the rest',
  { tags: ['format', 'slow'] },
  async () => {
    const { cache } = await opened(undefined, true);
    const { map, tables } = cache;
    const tile = map.tile(0, 0, 0, 1, 1);
    const plain = await opened();
    const under = await valuesOf(plain.cache, plain.cache.map.tile(0, 0, 0, 2, 1));
    const beside = await valuesOf(cache, map.tile(0, 0, 0, 2, 1));
    expect(beside.at(7, 11)).toBe(under.at(7, 11));

    const made = await valuesOf(cache, tile);
    expect([made.at(0, 5), made.at(99, 6)]).toEqual([7005, 7006]);
    expect([made.at(100, 5), made.at(299, 6)]).toEqual([9005, 9006]);
    // Column 300 of the tile is column 812 of the pack's plane of 3 cm a cell of 2 m, 1 cm to the north.
    expect(made.at(300, 5)).toBe(
      floor(1000 + 3 * ((812 + 0.5) / 2 - 0.5) + ((517 + 0.5) / 2 - 0.5) + 0.5),
    );
    // The worst of its three sources speaks for the tile.
    expect(tables.sourceRank[tile.page]).toBe(2);
    expect((tables.flags[tile.page] ?? 0) & TILE_FLAG.hasNoData).toBe(0);
    made.end();
  },
);

test(
  'tiles that are wanted together are read once, and what cannot be loaded says why',
  { tags: ['format', 'slow'] },
  async () => {
    // The first byte of the second tile of the pack is spoiled.
    const { cache, reads } = await opened(PACK.header.dataOffset + 2 * CELLS);
    const { map } = cache;
    const first = map.tile(0, 0, 1, 0, 0);
    const words = await Promise.all([cache.pin(first), cache.pin(first), cache.pin(first)]);
    expect(new Set(words.map((word) => (word.ok ? word.value : 0))).size).toBe(1);
    expect(reads()).toBe(1);

    const code = async (tile: TileAddress): Promise<string> => {
      const pinned = await cache.pin(tile);
      return pinned.ok ? 'loaded' : pinned.error.code;
    };
    expect(await code(map.tile(0, 0, 1, 1, 0))).toBe('terrain.corrupt');
    // Not read again, and a finer tile over it cannot be made.
    expect(await code(map.tile(0, 0, 1, 1, 0))).toBe('terrain.corrupt');
    expect(await code(map.tile(0, 0, 0, 3, 0))).toBe('terrain.corrupt');
    expect(reads()).toBe(2);
    expect(await code(map.tile(1, 0, 2, 0, 0))).toBe('terrain.tile-missing');

    // Eight blocks: one is pinned already, and seven more fit.
    const others = [
      [1, 0, 1],
      [1, 1, 1],
      [2, 0, 0],
      [0, 0, 0],
      [0, 0, 2],
      [0, 0, 1],
      [0, 1, 1],
    ] as const;
    for (const [level, col, row] of others) {
      expect(await code(map.tile(0, level === 2 ? 1 : 0, level, col, row))).toBe('loaded');
    }
    const late = map.tile(0, 0, 0, 0, 3);
    expect(await code(late)).toBe('terrain.pool-full');
    const [pinned] = words;
    if (pinned.ok) for (let i = 0; i < 3; i += 1) cache.unpin(pinned.value);
    expect(await code(late)).toBe('loaded');
  },
);
