/** The slopes that a video or a picture holds on the map (M02-T105). */
import { packFrameOf } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { createStore } from 'zustand/vanilla';
import type { ViewState } from '@/shared/map-adapter/index.ts';
import { slopeLayerOf } from './slope-layer.ts';

const frame = packFrameOf({
  frame: {
    utmZone: 35,
    hemisphere: 'N',
    originEastingM: 500_000,
    originNorthingM: 4_200_000,
    widthM: 40_000,
    heightM: 40_000,
  },
});

/** A view of about 1 km, `eastDeg` from the west edge of the pack. */
const viewAt = (eastDeg: number, pitchDeg = 0): ViewState => ({
  west: 27 + eastDeg,
  east: 27.01 + eastDeg,
  south: 38,
  north: 38.01,
  zoom: 14,
  bearingDeg: 0,
  pitchDeg,
  metresPerPixel: 10,
});

test(
  'a video holds the slopes of all its views, the last one that holds counts, and none is saved without them',
  { tags: ['hot:view'] },
  async () => {
    const onMap = new Set<string>();
    let isBroken = false;
    const map = {
      analysis: {
        setStyle: () => undefined,
        upsert: ({ id }: { readonly id: string }) => onMap.add(id),
        remove: (id: string) => onMap.delete(id),
      },
      camera: { view: () => viewAt(0) },
      onMoveEnd: () => () => undefined,
    };
    const manifest = {
      contentHash: 'pack',
      analysisGrid: {
        frame: { cellMm: 10_000, levelCount: 3 },
        layers: [{ key: 'elevation', nativeLevel: 0 }],
      },
    };
    const terrain = {
      store: createStore(() => ({ status: 'ready', frame, manifest, patches: [] })),
      // As the service does, it refuses all when one lies off the grid.
      slopeTiles: (tiles: readonly { readonly col: number; readonly row: number }[]) =>
        Promise.resolve(
          isBroken || tiles.some(({ col, row }) => col < 0 || row < 0)
            ? { ok: false, error: { code: 'terrain.pool-full' } }
            : { ok: true, value: tiles.map(() => new Uint8Array(256 * 256)) },
        ),
    };
    // SAFETY: the layer uses only these parts of the map and of the service.
    const slopes = slopeLayerOf(...([map, terrain] as unknown as Parameters<typeof slopeLayerOf>));
    let asked = 0;
    const far = () => {
      asked += 1;
      return [viewAt(0), viewAt(0.2)];
    };

    // Without slopes in the video nothing is worked out.
    const idle = slopes.hold(far);
    await idle.ready();
    expect([asked, onMap.size]).toEqual([0, 0]);

    slopes.setInVideo(true);
    await idle.ready();
    const both = new Set(onMap);
    const second = slopes.hold(() => [viewAt(0.2)]);
    await second.ready();
    const there = new Set(onMap);
    // Of the first one, which is no longer the one that holds.
    idle.release();
    await slopes.settled();
    expect(onMap).toEqual(there);
    second.release();
    await slopes.settled();
    const here = new Set(onMap);
    expect(asked).toBe(1);
    expect([...here].filter((id) => there.has(id))).toEqual([]);
    expect([...here, ...there].filter((id) => !both.has(id))).toEqual([]);

    // The margin of a tilted view ends at the edge of the pack.
    const tilted = slopes.hold(() => [viewAt(0, 45)]);
    await tilted.ready();
    expect(onMap.size).toBeGreaterThanOrEqual(here.size);
    tilted.release();
    await slopes.settled();

    terrain.store.setState({ status: 'opening' });
    await expect(slopes.hold(() => [viewAt(0)]).ready()).rejects.toThrow('slopes');
    terrain.store.setState({ status: 'ready' });
    await slopes.settled();
    isBroken = true;
    await expect(slopes.hold(() => [viewAt(0.3)]).ready()).rejects.toThrow('slopes');
    slopes.setInVideo(false);
    await slopes.settled();
    expect(onMap.size).toBe(0);
  },
);
