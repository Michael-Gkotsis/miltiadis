import { packFrameOf } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { placeOf } from '@/shared/lib/index.ts';
import { sightAngleOf } from '../lib/section.ts';
import { answerLine, type Service } from './answers.ts';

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

/** The mark of the terrain service for a height that is not known. */
const NO_HEIGHT = -2_147_483_648;

test(
  'a sight line from a place without a height has the ground that is known and no line',
  { tags: ['hot:view'] },
  async () => {
    const [a, b] = [placeOf(frame, { xMm: 0, yMm: 0 }), placeOf(frame, { xMm: 4000, yMm: 0 })];
    if (a === null || b === null) throw new Error('not on the grid');
    const [from, to] = [
      { xMm: 0, yMm: 0 },
      { xMm: 4000, yMm: 0 },
    ];
    const answerWith = (blockMm: number[], lineMm: number[]) => {
      const profile = {
        groundMm: null,
        blockMm: Int32Array.from(blockMm),
        lineMm: Int32Array.from(lineMm),
      };
      const fromA = { firstBlockDistMm: null, overGround: null };
      const value = { from, to, lengthMm: 4000, cellMm: 2000, dropMm: 0, fromA, profile };
      // SAFETY: the question for a sight line uses only this part of the service.
      const terrain = {
        store: { getState: () => ({ status: 'opening' }) },
        lineOfSight: () => Promise.resolve({ ok: true, value }),
      } as unknown as Service;
      const heights = { observerMm: 2000, targetMm: 1000 };
      const how = { blockMode: 'surface', isCurved: true } as const;
      return answerLine(terrain, frame, { kind: 'sight', a, b, ...heights, ...how });
    };
    const missing = await answerWith([NO_HEIGHT, 5000, 6000], [NO_HEIGHT, NO_HEIGHT, NO_HEIGHT]);
    if (typeof missing === 'string') throw new Error(missing);
    expect.soft(missing.section.groundMm).toEqual([null, 5000, 6000]);
    expect.soft(missing.section.lineMm).toBeNull();
    expect.soft(sightAngleOf(missing.section)).toBeNull();

    // A gap between two known ends leaves the line.
    const gap = await answerWith([1000, NO_HEIGHT, 6000], [3000, 5000, 7000]);
    expect(gap).toMatchObject({
      section: { groundMm: [1000, null, 6000], lineMm: [3000, 5000, 7000] },
    });

    // A line that the service does not take is called too long or too short, not a fault.
    const wide = { ...frame, widthM: 40_000 };
    const refused = (eastM: number) => {
      const far = placeOf(wide, { xMm: eastM * 1000, yMm: 0 });
      if (far === null) throw new Error('not on the grid');
      const error = { code: 'terrain.request' };
      // SAFETY: as above.
      const terrain = {
        store: { getState: () => ({ status: 'opening' }) },
        lineOfSight: () => Promise.resolve({ ok: false, error }),
      } as unknown as Service;
      const how = { observerMm: 2000, targetMm: 1000, blockMode: 'surface', isCurved: true };
      return answerLine(terrain, wide, { kind: 'sight', a, b: far, ...how } as never);
    };
    expect(await Promise.all([refused(31_000), refused(3)])).toEqual(['far', 'near']);
  },
);

test(
  'what an estimate hides is named: a building or trees, how high, and what the bare ground lets be seen',
  { tags: ['hot:los'] },
  async () => {
    const [from, to] = [
      { xMm: 0, yMm: 0 },
      { xMm: 40_000, yMm: 0 },
    ];
    const [a, b] = [placeOf(frame, from), placeOf(frame, to)];
    if (a === null || b === null) throw new Error('not on the grid');
    // A house of 8 m on the third station and trees of 11 m on the seventh and eighth.
    const [house, trees] = [[2], [6, 7]];
    const objectMm = (hasWoods: boolean) =>
      Array.from({ length: 11 }, (_, i) =>
        house.includes(i) ? 8000 : hasWoods && trees.includes(i) ? 11_000 : 0,
      );
    const groundMm = new Int32Array(11).fill(100_000);
    const profile = {
      groundMm,
      blockMm: groundMm.map((mm, i) => mm + (objectMm(true)[i] ?? 0)),
      lineMm: new Int32Array(11).fill(102_000),
    };
    const sight = { minClearMm: -6000, critDistMm: 8000, requiredMm: 9000, marginMm: 0 };
    const overGround = { ...sight, class: 'visible', firstBlockDistMm: null, minClearMm: 2000 };
    const answerWith = (firstBlockDistMm: number, cellMm = 4000) => {
      const fromA = { ...sight, class: 'probably-hidden', firstBlockDistMm, overGround };
      const value = { from, to, lengthMm: 40_000, cellMm, dropMm: 0, fromA, profile };
      const layers = ['elevation', 'surface'].map((key) => ({ key, nativeLevel: 0 }));
      const manifest = { analysisGrid: { frame: { cellMm: 4000 }, layers, objects: {} } };
      const heights = { lengthMm: 40_000, cellMm, groundMm: [...groundMm] };
      // SAFETY: the question for a sight line uses only this part of the service.
      const terrain = {
        store: { getState: () => ({ status: 'ready', manifest }) },
        lineOfSight: () => Promise.resolve({ ok: true, value }),
        profile: (_: unknown, options?: { readonly hasWoods: boolean }) => {
          const objects = objectMm(options?.hasWoods === true);
          return Promise.resolve({ ok: true, value: { ...heights, objectMm: objects } });
        },
        heightsAt: () => Promise.resolve({ ok: true, value: { objectMm: [0, 11_000] } }),
      } as unknown as Service;
      const how = { observerMm: 2000, targetMm: 2000, blockMode: 'surface', isCurved: true };
      return answerLine(terrain, frame, { kind: 'sight', a, b, ...how } as never);
    };
    const byHouse = await answerWith(8000);
    if (typeof byHouse === 'string') throw new Error(byHouse);
    expect(byHouse.blockedBy).toEqual({ kind: 'building', heightMm: 8000 });
    expect(byHouse.isInside).toEqual({ a: false, b: true });
    expect(byHouse.sight?.overGround?.minClearMm).toBe(2000);
    // The ground is the ground, and the tops are drawn over it.
    expect(new Set(byHouse.section.groundMm)).toEqual(new Set([100_000]));
    expect(byHouse.section.objects?.map((each) => each?.kind)).toEqual(
      Array.from({ length: 11 }, (_, i) =>
        house.includes(i) ? 'building' : trees.includes(i) ? 'trees' : undefined,
      ),
    );
    expect(await answerWith(24_000)).toMatchObject({ blockedBy: { kind: 'trees' } });
    // In coarser cells than those of the pack a house and a wood are one block.
    expect(await answerWith(8000, 8000)).toMatchObject({ blockedBy: { kind: 'either' } });
  },
);
