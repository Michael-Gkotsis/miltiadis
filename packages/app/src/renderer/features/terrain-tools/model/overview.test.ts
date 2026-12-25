import { packFrameOf } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { createStore } from 'zustand/vanilla';
import { placeOf } from '@/shared/lib/index.ts';
import { createOverview, type OverviewDeps } from './overview.ts';

test(
  'what several places see leaves out one that is hidden, and a line without heights says so and shows nothing',
  { tags: ['hot:view'] },
  async () => {
    const frame = packFrameOf({
      frame: {
        utmZone: 35,
        hemisphere: 'N',
        originEastingM: 500_000,
        originNorthingM: 4_200_000,
        widthM: 1000,
        heightM: 1000,
      },
    });
    const at = placeOf(frame, { xMm: 500_000, yMm: 500_000 });
    const view = { kind: 'view', a: at, observerMm: 2000, radiusM: 500, isHidden: false };
    const tools = {
      store: createStore(() => ({
        kept: [
          { ...view, id: 1 },
          { ...view, id: 2 },
        ],
        places: { observer: null, drag: null },
      })),
      settings: { store: createStore(() => ({ targetMm: 1000, observerMm: 2000, radiusM: 500 })) },
      choose: () => undefined,
      clearView: () => undefined,
      moveView: () => undefined,
      setAside: () => undefined,
    };
    const drawn = {
      store: createStore(() => ({
        lines: [{ id: 7, paths: [[]] }],
        answers: new Map([[7, ['outside']]]),
        isHeld: false,
      })),
    };
    const asked: number[] = [];
    const rasters = new Set<string>();
    const terrain = {
      store: createStore(() => ({
        status: 'ready',
        frame,
        engine: { memory: { buffer: new ArrayBuffer(8) } },
      })),
      cancelStream: () => undefined,
      exposure: ({ views }: { readonly views: readonly unknown[] }) => {
        asked.push(views.length);
        const counts = [1, 0, 0, 0, 0];
        const byView = views.map(() => ({ seen: 1, marginal: 0, hidden: 0, unknown: 0 }));
        const box = { originCol: 0, originRow: 0, cols: 1, rows: 1, offset: 0, cellMm: 2000 };
        return Promise.resolve({
          ok: true,
          value: { ...box, counts, byView, release: () => undefined },
        });
      },
    };
    const map = {
      analysis: {
        upsert: ({ id }: { readonly id: string }) => rasters.add(id),
        remove: (id: string) => rasters.delete(id),
      },
    };
    // SAFETY: the overview uses only these parts of the map, the service and the tools.
    const overview = createOverview({ map, terrain, tools, drawn } as unknown as OverviewDeps);
    const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

    overview.openAll();
    await settle();
    tools.store.setState(({ kept }) => ({
      kept: kept.map((each) => ({ ...each, isHidden: each.id === 2 })),
    }));
    await settle();
    expect(asked).toEqual([2, 1]);
    expect(overview.store.getState()).toMatchObject({
      open: { ids: [1] },
      answer: { cellMm: 2000 },
    });
    expect([...rasters]).toEqual(['overview']);

    overview.openAlong({ id: 7, path: 0 });
    overview.setWhole(true);
    await settle();
    expect(overview.store.getState()).toMatchObject({
      answer: null,
      problem: 'outside',
      isWorking: false,
    });
    expect([...rasters, asked.length]).toEqual([2]);
  },
);
