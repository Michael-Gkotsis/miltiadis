import { afterEach, expect, test, vi } from 'vitest';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { createTileMemory, keepCoarse } from './tile-memory.ts';
import { tilesAhead, type AheadRequest } from './pmtiles/read-ahead.ts';
import { createTileShelf } from './pmtiles/tile-shelf.ts';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** A view of 2 by 1 tiles at zoom 5 in ground of 8 by 8, whose north-west tile is 8/8. */
const request: AheadRequest = {
  view: { west: 11.1 / 32, east: 12.9 / 32, north: 10.2 / 32, south: 10.8 / 32 },
  ground: { west: 8 / 32, east: 15.9 / 32, north: 8 / 32, south: 15.9 / 32 },
  perSecond: { x: 0, y: 0 },
  zoom: 5,
  isWithView: false,
};
const namesOf = (change: Partial<AheadRequest>): string[] =>
  tilesAhead({ ...request, ...change }).map(({ x, y }) => `${String(x)}/${String(y)}`);

test(
  'the margin lies all round a view at rest, on the side of a movement, and never off the pack',
  { tags: ['hot:tiles'] },
  () => {
    const ring = [
      '10/9',
      '11/9',
      '12/9',
      '13/9',
      '10/10',
      '13/10',
      '10/11',
      '11/11',
      '12/11',
      '13/11',
    ];
    expect(namesOf({}).sort()).toEqual(ring.sort());
    // Eastward, a tile and a half in a second: the two next columns, the nearer first.
    expect(namesOf({ perSecond: { x: 1.5 / 32, y: 0 } })).toEqual(['13/10', '14/10']);
    // So fast that the nearest would be passed before they are read: the farthest first, three at most.
    expect(namesOf({ perSecond: { x: 90 / 32, y: 0 } })).toEqual(['15/10', '14/10', '13/10']);
    expect(namesOf({ zoom: 6, isWithView: true })).toHaveLength(8);
    const corner = { west: 8.1 / 32, east: 8.2 / 32, north: 8.1 / 32, south: 8.2 / 32 };
    expect(namesOf({ view: corner }).sort()).toEqual(['8/9', '9/8', '9/9']);
  },
);

test(
  'coarse tiles are given up last, and those that a hidden window kept are given back',
  { tags: ['hot:tiles'] },
  () => {
    const levels = [9, 14, 13, 10, 14, 12];
    const kept = {
      order: levels.map((_, i) => String(i)),
      getByKey: (key: string) => ({ tileID: { overscaledZ: levels[Number(key)] ?? 0 } }),
    };
    keepCoarse(kept, 14);
    expect(kept.order.map((key) => levels[Number(key)])).toEqual([14, 13, 14, 9, 10, 12]);

    vi.useFakeTimers();
    const page = Object.assign(new EventTarget(), { visibilityState: 'visible' });
    vi.stubGlobal('document', page);
    const setMaxSize = vi.fn();
    const forget = vi.fn();
    const map = {
      style: { tileManagers: { basemap: { _outOfViewCache: { setMaxSize } } } },
      on: () => undefined,
      off: () => undefined,
    } as unknown as MapLibreMap;
    const memory = createTileMemory({ map, ahead: () => undefined, forget });
    const turn = (state: string): void => {
      page.visibilityState = state;
      page.dispatchEvent(new Event('visibilitychange'));
    };
    // Another window in front for a moment costs nothing.
    turn('hidden');
    vi.advanceTimersByTime(5000);
    turn('visible');
    vi.advanceTimersByTime(60_000);
    expect(forget).not.toHaveBeenCalled();
    turn('hidden');
    vi.advanceTimersByTime(60_000);
    expect(forget).toHaveBeenCalledOnce();
    expect(setMaxSize).toHaveBeenCalledWith(0);
    memory.destroy();
  },
);

test(
  'the shelf stays under its limit, gives a tile once, and forgets one that could not be read',
  { tags: ['hot:tiles'] },
  async () => {
    const shelf = createTileShelf(25);
    const put = (url: string) => shelf.put(url, () => Promise.resolve(new ArrayBuffer(10)));
    await put('a');
    await put('b');
    await put('c');
    expect(shelf.bytes()).toBe(20);
    expect(await shelf.take('a')).toBeUndefined();
    expect(await shelf.take('b')).toHaveProperty('byteLength', 10);
    expect(await shelf.take('b')).toBeUndefined();
    await shelf.put('d', () => Promise.reject(new Error('gone')));
    expect(await shelf.take('d')).toBeUndefined();
    expect(shelf.bytes()).toBe(10);
  },
);
