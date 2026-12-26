import { err, ok, type ExtentE7, type ItemId, type PackSummary } from '@miltiadis/domain';
import { aPackManifest } from '@miltiadis/domain/testing';
import { expect, test, vi } from 'vitest';
import { createPackStore } from '@/entities/terrain-pack/index.ts';
import type { Api } from '@/shared/api/index.ts';
import { TooManyPacksError, type ViewState } from '@/shared/map-adapter/index.ts';
import { isDrawable, MOST_BESIDE, nearPacks } from './near-packs.ts';
import { regionOf, type Region } from './region.ts';

/** One degree square whose south-west corner is at `lon` and `lat`. */
const square = (lon: number, size = 1, lat = 40): ExtentE7 => ({
  minLonE7: lon * 1e7,
  maxLonE7: (lon + size) * 1e7,
  minLatE7: lat * 1e7,
  maxLatE7: (lat + size) * 1e7,
});

const aRow = (item: ItemId, extent: ExtentE7, change: Partial<PackSummary> = {}): PackSummary => ({
  item,
  uid: `pack-${String(item)}`,
  name: `Pack ${String(item)}`,
  extent,
  contentHash: item.toString(16).padStart(2, '0').repeat(32),
  utmZone: 34,
  finestCellMm: 30_000,
  verticalDatum: 'EGM2008',
  licence: 'CC0-1.0',
  bytes: 5_000_000,
  isOverview: false,
  status: 'ok',
  modifiedAtMs: item,
  ...change,
});

/** The region over `rows`, seen at a longitude; main keeps what is mounted. */
function aRegion(rows: readonly PackSummary[]) {
  const mounted = new Set<string>();
  const refused = new Set<ItemId>();
  const packs = createPackStore();
  let look: Partial<ViewState> = { west: 20.2, east: 20.8, south: 40.2, north: 40.8, zoom: 10 };
  let stored: readonly string[] = [];
  let [moved, changed]: (() => void)[] = [];
  const opened = (item: ItemId) => {
    const row = rows.find((each) => each.item === item);
    const contentHash = row?.contentHash ?? '';
    const manifest = aPackManifest({ contentHash, extentE7: row?.extent ?? square(0) });
    const mountId = contentHash.slice(0, 16);
    mounted.add(mountId);
    return { mountId, manifest, patches: [], sheets: [] };
  };
  const api = {
    packs: {
      intersecting: () => Promise.resolve(ok(rows)),
      openBeside: (item: ItemId) =>
        Promise.resolve(
          refused.has(item) ? err({ code: 'pack.missing', message: 'refused' }) : ok(opened(item)),
        ),
      openOverview: (item: ItemId) => {
        const { mountId, manifest } = opened(item);
        return Promise.resolve(ok({ mountId, manifest }));
      },
      closeBeside: (mountId: string) => {
        // INVARIANT: off the map before its mount goes.
        const { pack, beside, overview } = packs.store.getState();
        expect([pack, ...beside, overview].map((each) => each?.mountId)).not.toContain(mountId);
        mounted.delete(mountId);
        return Promise.resolve(ok({}));
      },
    },
    library: {
      subscribe: (listener: () => void) => {
        changed = listener;
        return () => undefined;
      },
    },
    settings: {
      get: () => Promise.resolve(ok([])),
      set: (_: string, value: readonly string[]) => {
        stored = value;
        return Promise.resolve(ok({}));
      },
    },
  } as unknown as Pick<Api, 'packs' | 'library' | 'settings'>;
  const map = {
    camera: { view: () => look },
    onMoveEnd: (listener: () => void) => {
      moved = listener;
      return () => undefined;
    },
  } as unknown as Parameters<Region['follow']>[0];
  const region = regionOf({ api, packs });
  region.follow(map);
  return {
    region,
    refused,
    mounted,
    packs,
    stored: () => stored,
    /** Opens a pack to work in, as the dialog does. */
    work(item: ItemId) {
      const { patches, sheets, ...pack } = opened(item);
      packs.send({ kind: 'opened', pack: { item, ...pack }, patches, sheets });
    },
    see(change: Partial<ViewState>) {
      look = { ...look, ...change };
      moved?.();
    },
    changeLibrary: () => {
      changed?.();
    },
    /** Resolves once exactly `items` are drawn beside the open pack, in that order. */
    drawn: (...items: ItemId[]) =>
      vi.waitFor(() => {
        expect(packs.store.getState().beside.map(({ item }) => item)).toEqual(items);
      }),
  };
}

test(
  'packs near the view are drawn beside the open one in the order in which they count, distant ones are closed, and a switch keeps the map',
  { tags: ['hot:tiles'] },
  async () => {
    const rows = [
      ...[aRow(1, square(20)), aRow(2, square(21)), aRow(3, square(20.9))],
      // Finer than its neighbours, so it counts before them; then one under it, and one far away.
      aRow(4, square(19), { finestCellMm: 5000 }),
      ...[aRow(5, square(19.2, 0.5, 40.2)), aRow(6, square(40))],
      ...[aRow(7, square(20), { modifiedAtMs: 0 }), aRow(8, square(20.5), { status: 'missing' })],
      // Two overviews; the later one is drawn.
      ...[
        aRow(9, square(10, 20), { isOverview: true }),
        aRow(10, square(10, 20), { isOverview: true }),
      ],
    ];
    const { region, refused, mounted, ...at } = aRegion(rows);
    await vi.waitFor(() => {
      expect(region.store.getState().rows).toHaveLength(7);
    });
    // Without an open pack nothing is drawn.
    expect(mounted.size).toBe(0);

    // 7 lies under the open pack; 3 is later than 2.
    at.work(1);
    await at.drawn(4, 3, 2);
    // The overview comes after the packs, under them.
    const isUnder = (item: ItemId | undefined) =>
      vi.waitFor(() => {
        expect(at.packs.store.getState().overview?.item).toBe(item);
      });
    await isUnder(10);
    const [, later] = region.store.getState().overviews;
    if (later === undefined) throw new Error('the region has two overviews');
    region.setHidden(later, true);
    await isUnder(9);
    region.setHidden(later, false);
    await isUnder(10);
    // To work in a neighbour: the earlier pack stays on the map in its place at once.
    at.work(2);
    expect(at.packs.store.getState().beside.map(({ item }) => item)).toEqual([4, 3, 1]);
    await at.drawn(4, 3, 1);

    // Far away, only what is there; the open pack stays mounted.
    at.see({ west: 40.2, east: 40.8 });
    await at.drawn(6);
    await isUnder(undefined);
    await vi.waitFor(() => {
      expect(mounted.size).toBe(2);
    });
    // A picture of other ground has its packs before it is drawn, and they go with it.
    const letGo = await region.cover([
      { west: 19.2, east: 19.8, south: 40.2, north: 40.8, zoom: 9 },
    ]);
    expect(at.packs.store.getState().beside.map(({ item }) => item)).toEqual([4, 6, 1]);
    letGo();
    await at.drawn(6);
    // So far out that no archive has a tile.
    at.see({ zoom: 4 });
    await at.drawn();

    // One that does not open is asked for once, and again after the library changed.
    refused.add(6);
    at.see({ zoom: 10 });
    await at.drawn();
    refused.clear();
    at.changeLibrary();
    await at.drawn(6);
    // Hidden by a person: taken off, and kept so until it is shown again.
    const [, , , , , sixth] = region.store.getState().rows;
    if (sixth === undefined) throw new Error('the region has six packs');
    region.setHidden(sixth, true);
    await at.drawn();
    expect(at.stored()).toEqual(['pack-6']);
    region.setHidden(sixth, false);
    await at.drawn(6);
    region.failed(rows[5]?.contentHash?.slice(0, 16) ?? '');
    await at.drawn();

    // The open pack goes, and with it the mounts of all that lay beside and under it.
    at.see({ west: 20.2, east: 20.8 });
    await at.drawn(4, 3, 1);
    await isUnder(10);
    at.packs.send({ kind: 'closed' });
    await vi.waitFor(() => {
      expect([...mounted]).toEqual(['02'.repeat(8)]);
    });
  },
);

test(
  'a crowded view opens no more packs than the core holds',
  { tags: ['hot:tiles'] },
  async () => {
    const rows = Array.from({ length: 30 }, (_, i) => aRow(i + 1, square(20 + i / 100, 0.005)));
    // In the box round the open pack, but beside its leaning side: it is drawn.
    const beside = nearPacks({
      rows: [aRow(41, square(23.002, 0.005, 40.99)), aRow(42, square(23.5, 0.005, 40.5))].flatMap(
        (row) => (isDrawable(row) ? [row] : []),
      ),
      views: [{ west: 23, east: 24, south: 40, north: 41, zoom: 10 }],
      working: aPackManifest({ extentE7: square(23) }),
      drawn: new Set(),
      without: new Set(),
    });
    expect(beside.map(({ item }) => item)).toEqual([41]);

    const at = aRegion(rows);
    at.work(1);
    await vi.waitFor(() => {
      expect(at.packs.store.getState().beside).toHaveLength(MOST_BESIDE);
    });

    // A video over a row of packs, each of them seen alone: as many as can be drawn are there, one more is said.
    const row = aRegion(Array.from({ length: 20 }, (_, i) => aRow(i + 1, square(20 + i))));
    row.see({ west: 20.45, east: 20.55, south: 40.45, north: 40.55 });
    row.work(1);
    await row.drawn();
    const flight = (count: number) =>
      Array.from({ length: count * 100 }, (_, i) => {
        const west = 20.45 + i / 100;
        return { west, east: west + 0.1, south: 40.45, north: 40.55, zoom: 11 };
      });
    const letGo = await row.region.cover(flight(MOST_BESIDE));
    expect(row.packs.store.getState().beside).toHaveLength(MOST_BESIDE);
    letGo();
    await row.drawn();
    // What the window shows elsewhere takes no place from it, and a zoom in opens what it comes to.
    row.see({ west: 32.45, east: 39.55 });
    const letGoAgain = await row.region.cover(flight(MOST_BESIDE));
    letGoAgain();
    row.see({ west: 20.45, east: 20.55 });
    await row.drawn();
    const near = { west: 25.3, east: 25.7, south: 40.3, north: 40.7 };
    const letGoOfOne = await row.region.cover([
      { ...near, zoom: 4.9 },
      { ...near, zoom: 5.1 },
    ]);
    expect(row.packs.store.getState().beside.map(({ item }) => item)).toContain(6);
    letGoOfOne();
    // Nor do packs that are drawn already count for more, at a zoom where they would only be kept.
    const far = { west: 20, east: 32, south: 34, north: 46 };
    row.see({ ...far, zoom: 9 });
    await vi.waitFor(() => {
      expect(row.packs.store.getState().beside).toHaveLength(MOST_BESIDE);
    });
    const letGoOfFew = await row.region.cover([
      { ...far, zoom: 4.6 },
      { west: 32.9, east: 34.1, south: 40.3, north: 40.7, zoom: 9 },
    ]);
    const few = row.packs.store.getState().beside.map(({ item }) => item);
    expect(few).toEqual(expect.arrayContaining([13, 14, 15]));
    letGoOfFew();
    row.see({ west: 20.45, east: 20.55, south: 40.45, north: 40.55, zoom: 11 });
    await row.drawn();
    // One that passes over the whole region is taken, and what it comes close to goes before the middle of the rest.
    const wide = Array.from({ length: 16 }, (_, i) => ({
      ...far,
      west: 17 + i,
      east: 29 + i,
      zoom: 6,
    }));
    const letGoOfWide = await row.region.cover([
      ...wide,
      { ...near, west: 21.3, east: 21.7, zoom: 7.9 },
      { ...near, west: 21.3, east: 21.7, zoom: 8.05 },
      { ...near, west: 39.3, east: 39.7, zoom: 9 },
    ]);
    const passed = row.packs.store.getState().beside.map(({ item }) => item);
    expect(passed).toEqual(expect.arrayContaining([2, 20]));
    expect(passed).toHaveLength(MOST_BESIDE);
    letGoOfWide();
    await row.drawn();
    await expect(row.region.cover(flight(MOST_BESIDE + 2))).rejects.toThrow(TooManyPacksError);
    // A crowded view goes without its farthest pack; the view beside it shows that one, and has room for it.
    const high = { south: 34, north: 46, zoom: 9 };
    const crowded = [
      { ...high, west: 20.1, east: 33.9 },
      { ...high, west: 22.05, east: 33.9 },
    ];
    await expect(row.region.cover(crowded)).rejects.toThrow(TooManyPacksError);
    (await row.region.cover(crowded.slice(0, 1)))();
    // Which one it goes without can be said beforehand.
    const leftOut = crowded.map((view) => row.region.leftOut(view).map(({ item }) => item));
    expect(leftOut).toEqual([[14], []]);
    await row.drawn();
  },
);
