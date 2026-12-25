import { packFrameOf, type Geodetic } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { createStore } from 'zustand/vanilla';
import { placeOf } from '@/shared/lib/index.ts';
import type { TerrainClient, TerrainState } from '@/shared/worker-client/index.ts';
import { cellsWithin, MOST_CELLS } from '../lib/area-cells.ts';
import { areaFiguresOf } from './area-figures.ts';
import { TILE_CELLS } from './slope-tiles.ts';

const frame = packFrameOf({
  frame: {
    utmZone: 35,
    hemisphere: 'N',
    originEastingM: 500_000,
    originNorthingM: 4_200_000,
    widthM: 4000,
    heightM: 4000,
  },
});
const at = (eastM: number, northM: number): Geodetic => {
  const place = placeOf(frame, { xMm: eastM * 1000, yMm: northM * 1000 });
  if (place === null) throw new Error('not on the grid');
  return place;
};
const box = (west: number, south: number, east: number, north: number): readonly Geodetic[] => [
  at(west, south),
  at(east, south),
  at(east, north),
  at(west, north),
  at(west, south),
];
const grid = { cellMm: 1000, nativeLevel: 1, levelCount: 6 };

/** A height of 100 mm more with each metre to the north; steep east of 1,100 m; no heights north of 3,000 m. */
function setUp() {
  const ready = {
    status: 'ready',
    frame,
    manifest: {
      analysisGrid: {
        frame: { cellMm: grid.cellMm, levelCount: grid.levelCount },
        layers: [{ key: 'elevation', nativeLevel: grid.nativeLevel }],
      },
    },
  } as unknown as TerrainState;
  const service = {
    store: createStore<TerrainState>()(() => ready),
    heightsAt: (points: readonly { readonly yMm: number }[]) => {
      expect(points.length).toBeLessThanOrEqual(990);
      const groundMm = points.map(({ yMm }) => (yMm > 3_000_000 ? null : yMm / 10));
      return Promise.resolve({ ok: true, value: { groundMm } });
    },
    slopeTiles: (tiles: readonly { readonly level: number; readonly col: number }[]) =>
      Promise.resolve({
        ok: true,
        value: tiles.map(({ level, col }) =>
          Uint8Array.from({ length: TILE_CELLS ** 2 }, (_, i) => {
            const eastM = (col * TILE_CELLS + (i % TILE_CELLS)) * 2 ** level;
            return eastM >= 1100 ? 7 : 1;
          }),
        ),
      }),
  };
  return service as unknown as TerrainClient;
}
const kindsAt = (places: readonly Geodetic[]) =>
  Promise.resolve(places.map(({ latDeg }) => (latDeg < at(0, 575).latDeg ? 'wood' : 'field')));

test(
  'an area is read cell by cell: its heights, and how much of it is steep and of each kind of ground',
  { tags: ['hot:geo'] },
  async () => {
    // Across the seam between two slope tiles, which lies 1,024 m east.
    const found = await areaFiguresOf(setUp(), { kindsAt }, [box(1000, 500, 1200, 800)]);
    if (typeof found === 'string') throw new Error(found);
    // The lowest and the highest cell have their middles 1 m inside the edge.
    expect(found).toMatchObject({ lowestMm: 50_100, highestMm: 79_900, hasGaps: false });
    expect(found.meanMm).toBeCloseTo(65_000, 0);
    expect(found.everyMm).toBe(2000);
    expect(found.slopes.map(({ kind, share }) => [kind, share.toFixed(2)]).sort()).toEqual([
      ['flat', '0.50'],
      ['steep', '0.50'],
    ]);
    const [field, wood] = found.ground;
    expect([field?.kind, wood?.kind]).toEqual(['field', 'wood']);
    expect(wood?.share).toBeCloseTo(0.25, 1);

    // Where heights are missing it says so, and off the pack it says nothing else.
    const cut = await areaFiguresOf(setUp(), { kindsAt }, [box(1000, 2900, 1200, 3100)]);
    expect(cut).toMatchObject({ hasGaps: true });
    const north = box(0, 0, 100, 100).map(({ latDeg, lonDeg }) => ({ latDeg: latDeg + 1, lonDeg }));
    expect(await areaFiguresOf(setUp(), { kindsAt }, [north])).toBe('outside');

    // A larger area is read in coarser cells, never in more; a tiny one in the cell it lies in; and what the
    // edge goes round twice counts once.
    const large = cellsWithin(frame, [box(0, 0, 3999, 3999)], grid);
    expect(large?.cells.length).toBeLessThanOrEqual(MOST_CELLS);
    expect(large?.cellMm).toBe(32_000);
    expect(cellsWithin(frame, [box(10.2, 10.2, 10.8, 10.8)], grid)?.cells).toEqual([[5, 5]]);
    const twice = [...box(100, 100, 200, 200), ...box(150, 100, 250, 200), at(100, 100)];
    expect(cellsWithin(frame, [twice], grid)?.cells.length).toBe(75 * 50);
    const apart = [box(100, 100, 200, 200), box(150, 100, 250, 200).toReversed()];
    expect(cellsWithin(frame, apart, grid)?.cells.length).toBe(75 * 50);
    // The two halves of a figure of eight add up, and do not cancel each other.
    const eight = [at(0, 0), at(3999, 3999), at(3999, 0), at(0, 3999), at(0, 0)];
    const halves = cellsWithin(frame, [eight], grid);
    expect(halves?.cellMm).toBe(32_000);
    // With no coarser level, places further apart are read.
    const whole = cellsWithin(frame, [box(0, 0, 3999, 3999)], { ...grid, levelCount: 3 });
    expect(whole?.everyMm).toBe(32_000);
    expect(whole?.cells.length).toBeLessThanOrEqual(MOST_CELLS);
    expect(halves?.cells.length).toBeGreaterThan(7_000);
    // What is narrower than a cell is read all along, not in one cell.
    expect(cellsWithin(frame, [box(100, 100.1, 700, 100.7)], grid)?.cells.length).toBe(301);
  },
);
