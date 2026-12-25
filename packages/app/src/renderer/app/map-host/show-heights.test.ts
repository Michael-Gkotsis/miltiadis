import { geodeticFromGridMm, packFrameOf, type TerrainPatch } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { createStore } from 'zustand/vanilla';
import type { GroundHeights, MapAdapter } from '@/shared/map-adapter/index.ts';
import type { TerrainClient, TerrainState } from '@/shared/worker-client/index.ts';
import { showHeights } from './show-heights.ts';

const frame = packFrameOf({
  frame: {
    utmZone: 35,
    hemisphere: 'N',
    originEastingM: 500_000,
    originNorthingM: 4_200_000,
    widthM: 5000,
    heightM: 5000,
  },
});

/** Longitude and latitude of a place so many metres from the corner of the grid. */
function at(xM: number, yM: number): [number, number] {
  const out = new Float64Array(2);
  geodeticFromGridMm(frame, xM * 1000, yM * 1000, out);
  return [out[1] ?? 0, out[0] ?? 0];
}

test(
  'the ground of the 3D map gets the heights that were added, only where they lie, and keeps them ' +
    'while the pack is opened once more',
  { tags: ['hot:tiles'] },
  async () => {
    const given: (GroundHeights | null)[] = [];
    // 1 km by 1 km, 1 km from the corner, in cells of 4 m.
    const patch = {
      footprint: { col0: 1000, row0: 1000, cols: 1000, rows: 1000 },
      layers: [{ nativeLevel: 2 }],
    } as unknown as TerrainPatch;
    const ready = (patches: readonly TerrainPatch[]) =>
      ({
        status: 'ready',
        frame,
        patches,
        manifest: { analysisGrid: { frame: { cellMm: 1000 } } },
      }) as unknown as TerrainState;
    const store = createStore<TerrainState>()(() => ready([]));
    const heightsAt = (points: readonly { readonly xMm: number }[]) =>
      Promise.resolve({
        ok: true,
        value: { groundMm: points.map(({ xMm }) => (xMm > 1_900_000 ? null : 250_000)) },
      });
    showHeights(
      {
        relief: { setHeights: (better: GroundHeights | null) => given.push(better) },
      } as unknown as MapAdapter,
      { store, heightsAt } as unknown as TerrainClient,
    );
    expect(given).toEqual([]);

    store.setState(ready([patch]), true);
    const [better] = given;
    expect(better?.cellM).toBe(4);
    const [west = 0, south = 0, east = 0, north = 0] = better?.areas[0] ?? [];
    const [lon, lat] = at(1500, 1500);
    expect(west < lon && lon < east && south < lat && lat < north).toBe(true);
    // Inside, inside without a height, and outside.
    const places = Float64Array.from([...at(1500, 1500), ...at(1950, 1500), ...at(2500, 1500)]);
    expect([...((await better?.heightsAt(places)) ?? [])]).toEqual([250, NaN, NaN]);

    store.setState({ status: 'opening' }, true);
    expect(given).toHaveLength(1);
    store.setState(ready([]), true);
    expect(given).toEqual([better, null]);
  },
);
