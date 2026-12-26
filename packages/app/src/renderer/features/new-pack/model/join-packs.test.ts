import { ok, type ItemId } from '@miltiadis/domain';
import { expect, test, vi } from 'vitest';
import type { JoinPacks } from '@/shared/api/index.ts';
import type { Box } from './area.ts';
import { blankShare, canJoin, createJoinPacks, type JoinWish } from './join-packs.ts';

// SAFETY: the model passes the numbers of rows on and never reads them.
const [west, east, far] = [1, 2, 3] as unknown as [ItemId, ItemId, ItemId];
const packs = [
  { item: west, name: 'West', box: [24, 41, 24.2, 41.2] },
  { item: east, name: 'East', box: [24.2, 41, 24.4, 41.2] },
  { item: far, name: 'Far', box: [27, 41, 27.2, 41.2] },
] as const satisfies JoinWish['packs'];

/** The model with a main process whose packs have heights where `box` says. */
function aWorld() {
  const lookAtJoin = vi.fn<JoinPacks['lookAtJoin']>(({ items, area, picture }) => {
    const reaches = ([, , right]: Box): boolean => right > area[0];
    const used = packs.filter(({ item, box }) => items.includes(item) && reaches(box));
    const size = {
      ...{ utmZone: 35, widthM: 34_000, heightM: 22_000, packBytes: 9, workBytes: 90, seconds: 5 },
      ...({ heights: 'copied', verticalErrorMm: 2000 } as const),
      used: used.map(({ item }) => item),
    };
    // Four columns of ground: the two in the west have heights, those in the east have none.
    const rgba = new Uint8Array([0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 0, 0, 0, 0, 0]);
    const drawn = picture === null ? null : { width: 4, height: 1, rgba };
    return Promise.resolve(ok({ size, freeBytes: 1000, picture: drawn }));
  });
  const join = vi.fn<JoinPacks['join']>(() =>
    Promise.resolve(ok({ outcome: 'failed', code: 'busy', details: '' })),
  );
  const model = createJoinPacks({
    api: {
      lookAtJoin,
      join,
      cancel: () => Promise.resolve(ok({})),
      onProgress: () => () => undefined,
    },
    now: () => 0,
    nameFor: (names) => names.join(' + '),
  });
  return { model, get: model.store.getState, lookAtJoin, join };
}

test(
  'joining starts with the packs beside the open one, asks for what the frame touches and sends only that',
  { tags: ['format'] },
  async () => {
    const { model, get, lookAtJoin, join } = aWorld();
    model.show({ packs, open: west, beside: null, round: null });
    expect(get().area).toEqual([24, 41, 24.4, 41.2]);
    await vi.waitFor(() => {
      expect(canJoin(get())).toBe(true);
    });
    expect(get().name).toBe('West + East');
    expect(blankShare(get())).toBeCloseTo(0.5, 1);

    // A frame over one pack leaves nothing to join, and a name of the planner stays.
    model.setName('Ridge');
    model.setArea([24.25, 41, 24.4, 41.2], true);
    await vi.waitFor(() => {
      expect(canJoin(get())).toBe(false);
    });
    model.setArea([24.1, 41, 24.4, 41.2], true);
    await vi.waitFor(() => {
      expect(canJoin(get())).toBe(true);
    });
    expect(lookAtJoin.mock.lastCall?.[0].picture).toBeNull();
    await model.join();
    expect(join).toHaveBeenCalledWith({
      name: 'Ridge',
      area: [24.1, 41, 24.4, 41.2],
      items: [west, east],
    });
    expect(get().build).toMatchObject({ kind: 'failed', code: 'busy' });

    // From a view that the edge cuts off: the named pack, and no more ground than a pack can have.
    model.show({ packs, open: west, beside: far, round: [24.15, 41.1] });
    const [left = 0, , right = 0] = get().area ?? [];
    expect(left).toBe(24);
    expect(right).toBeLessThan(25.2);
  },
);
