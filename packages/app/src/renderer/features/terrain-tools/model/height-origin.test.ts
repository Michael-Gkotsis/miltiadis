import { packFrameOf } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { createStore } from 'zustand/vanilla';
import type { TerrainClient, TerrainState } from '@/shared/worker-client/index.ts';
import { placeOf } from '../lib/places.ts';
import { relativeMetres } from '../lib/relative-height.ts';
import { createFolds } from './folds.ts';
import { createHeightOrigin, zeroMmOf } from './height-origin.ts';

const frame = packFrameOf({
  frame: {
    ...{ utmZone: 35, hemisphere: 'N', originEastingM: 500_000, originNorthingM: 4_200_000 },
    ...{ widthM: 4000, heightM: 4000 },
  },
});

test(
  'heights count from a picked spot, whose elevation follows better heights, and from nothing the pack does not know',
  { tags: ['hot:view'] },
  async () => {
    let elevationMm: number | null = 25_000;
    const terrain = {
      store: createStore<TerrainState>()(() => ({ status: 'ready', frame }) as TerrainState),
      heightsAt: () => Promise.resolve({ ok: true, value: { groundMm: [elevationMm] } }),
    } as unknown as TerrainClient;
    const origin = createHeightOrigin();
    const zero = (): number | null => zeroMmOf(origin.store.getState());
    const at = placeOf(frame, { xMm: 1_000_000, yMm: 1_000_000 });
    if (at === null) throw new Error('not on the grid');

    origin.choose('spot');
    expect(origin.store.getState().choice).toBe('sea');
    expect(await origin.pick(at, terrain)).toBe(25_000);
    origin.name('Ford');
    expect(zero()).toBe(25_000);
    expect(
      [110_000, 25_200, 13_000].map((mm) => relativeMetres('en', mm - (zero() ?? 0))),
    ).toStrictEqual(['+85', '0', '−12']);

    elevationMm = 27_000;
    await origin.refresh(terrain);
    expect(origin.store.getState().spot).toMatchObject({ elevationMm: 27_000, name: 'Ford' });
    elevationMm = null;
    expect(await origin.pick(at, terrain)).toBeNull();
    expect(zero()).toBe(27_000);
    // A pack of another area: sea level again, and the spot can be chosen anew.
    await origin.refresh(terrain);
    expect(zero()).toBeNull();
    origin.choose('spot');
    expect(zero()).toBe(27_000);

    origin.type(120_000);
    expect(zero()).toBe(120_000);
    origin.choose('sea');
    expect(zero()).toBeNull();
  },
);

test(
  'on a small screen the card that opens folds the others; on a large one each folds by itself',
  { tags: ['hot:view'] },
  () => {
    let isSmall = true;
    const folds = createFolds(() => isSmall);
    const folded = (): string[] => [...folds.store.getState().folded].sort();
    folds.open('section');
    folds.open('view');
    expect(folded()).toStrictEqual(['overview', 'path', 'section', 'seenFrom']);
    folds.fold('view');
    folds.open('section');
    expect(folded()).toStrictEqual(['overview', 'path', 'seenFrom', 'view']);
    isSmall = false;
    folds.open('view');
    expect(folded()).toStrictEqual(['overview', 'path', 'seenFrom']);
  },
);
