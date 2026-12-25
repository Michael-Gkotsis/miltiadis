import { packFrameOf, type Geodetic } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { createStore } from 'zustand/vanilla';
import type { TerrainClient, TerrainState } from '@/shared/worker-client/index.ts';
import { placeOf } from '@/shared/lib/index.ts';
import { drawnLinesOf, risesOf, type DrawnLine } from './drawn-lines.ts';

const frame = packFrameOf({
  frame: {
    ...{ utmZone: 35, hemisphere: 'N', originEastingM: 500_000, originNorthingM: 4_200_000 },
    ...{ widthM: 4000, heightM: 4000 },
  },
});
const at = (eastM: number, northM: number): Geodetic => {
  const place = placeOf(frame, { xMm: eastM * 1000, yMm: northM * 1000 });
  if (place === null) throw new Error('not on the grid');
  return place;
};
const settle = () => new Promise((done) => setTimeout(done, 0));

/** Flat at 50 m, then from 1,000 m east on 40 m up over 200 m of way, then flat again. */
const groundMm = (xMm: number): number =>
  50_000 + Math.min(Math.max(xMm - 1_000_000, 0), 200_000) * 0.2;

/** Drawn lines over a service that answers from `groundMm`, in questions that it would take. */
function setUp() {
  const asked: number[] = [];
  const ready = {
    ...{ status: 'ready', frame },
    manifest: {
      analysisGrid: { frame: { cellMm: 1000 }, layers: [{ key: 'elevation', nativeLevel: 1 }] },
    },
  } as unknown as TerrainState;
  const service = {
    store: createStore<TerrainState>()(() => ready),
    heightsAt: (points: readonly { readonly xMm: number }[]) => {
      asked.push(points.length);
      const heights = points.map(({ xMm }) => groundMm(xMm));
      return Promise.resolve({ ok: true, value: { level: 1, cellMm: 2000, groundMm: heights } });
    },
  };
  // SAFETY: only the store and the heights of the service are used.
  return { drawn: drawnLinesOf(service as unknown as TerrainClient), asked };
}
const line = (id: number, ...paths: DrawnLine['paths']): DrawnLine => ({
  ...{ id, name: `Distance ${String(id)}`, paths, key: paths },
});

test(
  'a drawn line knows its climb, its steepest part and its points over all its legs',
  { tags: ['hot:view'] },
  async () => {
    const { drawn, asked } = setUp();
    // Over the slope, back to the middle of it by another leg, and a branch along the flat.
    const own = [
      [at(0, 500), at(1500, 500)],
      [at(1500, 500), at(1500, 900)],
      [at(1500, 900), at(1100, 900)],
    ];
    const both = line(1, own, [[at(1500, 500), at(1900, 500)]]);
    drawn.set([both], false);
    drawn.open({ id: 1, path: 0 });
    await settle();

    const [way] = drawn.store.getState().answers.get(1) ?? [];
    if (typeof way !== 'object') throw new Error('no answer');
    const { section, stops, steepest, places, hasGaps } = way;
    expect(section.lengthMm / 1000).toBeCloseTo(2301, 0);
    expect(section.cellMm).toBe(2000);
    expect(stops.map((part) => Math.round(part * 2300))).toEqual([0, 1500, 1900, 2300]);
    expect(places).toHaveLength(section.groundMm.length);
    expect(hasGaps).toBe(false);
    expect(Math.max(...asked)).toBeLessThanOrEqual(990);
    // 100 m of the slope, up or down.
    expect(steepest?.percent).toBeCloseTo(20, 0);
    const steepM = ((steepest?.from ?? 0) * section.lengthMm) / 1000 / (places.length - 1);
    expect(steepM).toBeGreaterThan(995);
    // 40 m up over the slope and 20 m down again; the branch adds nothing.
    const rise = risesOf(drawn.store.getState()).get(1);
    expect([rise?.upM, rise?.downM].map((m) => Math.round(m ?? -1))).toEqual([40, 20]);

    // The same line again is not asked about again; one that leaves the pack has no climb to say.
    const questions = asked.length;
    const off = { latDeg: at(0, 500).latDeg, lonDeg: at(0, 500).lonDeg - 0.01 };
    drawn.set([both, line(2, [[off, at(1500, 500)]])], false);
    await settle();
    const { answers } = drawn.store.getState();
    expect(asked.length - questions).toBe(1);
    expect(answers.get(2)).toMatchObject([{ hasGaps: true }]);
    expect([...risesOf(drawn.store.getState()).keys()]).toEqual([1]);

    // Moved: until the heights of the new way are there, the climb is that of the old one and says so.
    const moved = line(1, own.slice(1));
    drawn.set([moved], false);
    expect(risesOf(drawn.store.getState()).get(1)?.of).toBe(both.key);
    await settle();
    expect(risesOf(drawn.store.getState()).get(1)?.of).toBe(moved.key);

    // Without its line the card is gone.
    drawn.set([], false);
    expect(drawn.store.getState()).toMatchObject({ open: null, answers: new Map() });
  },
);
