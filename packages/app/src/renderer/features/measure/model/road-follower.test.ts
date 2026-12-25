import type { Geodetic } from '@miltiadis/domain';
import type { TFunction } from 'i18next';
import { expect, test, vi } from 'vitest';
import { createStore } from 'zustand/vanilla';
import type { BasemapTiles, MapAdapter } from '@/shared/map-adapter/index.ts';
import { summaryOf } from '../lib/readout.ts';
import { MEASURE_LOOK } from './look.ts';
import { FIGURE_STYLE, type Measurement } from './measurement.ts';
import type { MeasureState } from './measure-state.ts';
import { createRoadFollower } from './road-follower.ts';
import { INITIAL_STATE } from './tool-machine.ts';

const at = (lonDeg: number): Geodetic => ({ latDeg: 38, lonDeg });
const LINE: Measurement = {
  id: 1,
  kind: 'distance',
  label: '',
  labelStyle: FIGURE_STYLE,
  paint: null,
  look: MEASURE_LOOK,
  hasFigures: true,
  extent: null,
  marker: null,
  points: [at(24), at(24.01)],
  branches: [],
  shape: 'roads',
  bends: [],
  ways: [],
  rings: [],
  groupId: null,
  typeId: null,
  isLocked: false,
};

test(
  'a leg is said to follow a road only once one is found, and never by an answer to an older question',
  { tags: ['hot:view'] },
  async () => {
    let onPack = (): void => undefined;
    let tiles: BasemapTiles | null = null;
    const map = {
      camera: {
        project: (lonDeg: number, latDeg: number, out: Float64Array) => {
          out.set([lonDeg * 10_000, -latDeg * 10_000]);
        },
      },
      basemapTiles: () => tiles,
      onBasePack: (listener: () => void) => {
        onPack = listener;
        return () => undefined;
      },
    };
    // SAFETY: the follower uses only these parts of the state and of the map.
    const store = createStore<MeasureState>()(
      () =>
        ({
          committed: [],
          draft: INITIAL_STATE,
          nextShape: 'straight',
          draftWays: [],
        }) as unknown as MeasureState,
    );
    createRoadFollower(map as unknown as MapAdapter, store, (recipe) => {
      store.setState(({ committed }) => ({ committed: recipe(committed) }));
    });
    const words = {
      t: ((key: string) => key) as unknown as TFunction<'measure'>,
      locale: 'en',
      reference: 'grid',
      system: 'wgs84-mgrs',
      decimalYear: 2026.9,
    } as const;
    const line = () => store.getState().committed[0];
    const detail = () => {
      const shown = line();
      return shown === undefined ? undefined : summaryOf(words, shown)?.detail;
    };

    // A pack without roads: straight, and said to be so.
    store.setState({ committed: [LINE] });
    expect.soft(detail()).toContain('findingRoads');
    await vi.waitFor(() => {
      expect(detail()).toContain('roadless');
    });
    expect.soft(detail()).not.toContain('alongRoads');

    // Another pack: what was found on the one before is dropped, and its own tiles are read. The point
    // moves while they are, so the answer that comes in is that for the new place.
    const waiting: (() => void)[] = [];
    tiles = {
      zoom: 15,
      hasRoads: true,
      read: () =>
        new Promise((resolve) => {
          waiting.push(() => {
            resolve(new ArrayBuffer(0));
          });
        }),
    };
    onPack();
    expect.soft(line()?.ways).toEqual([]);
    await vi.waitFor(() => {
      expect(waiting.length).toBeGreaterThan(0);
    });
    const moved = [at(24), at(24.02)];
    store.setState({ committed: [{ ...LINE, points: moved }] });
    await vi.waitFor(() => {
      for (const answer of waiting.splice(0)) answer();
      expect(line()?.ways).toHaveLength(1);
    });
    expect.soft(line()?.ways[0]).toMatchObject({ b: moved[1], isRoad: false });
  },
);
