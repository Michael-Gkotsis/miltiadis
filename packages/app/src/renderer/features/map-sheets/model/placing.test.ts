import type { PackManifest } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { createPackStore } from '@/entities/terrain-pack/index.ts';
import type { Sheets } from '@/shared/api/index.ts';
import { createPlacing } from './placing.ts';

/** The window with a sheet of 4000 by 4000 pixels in it, on which a pixel is 1 m of ground. */
async function placingOne() {
  const packs = createPackStore();
  const manifest = { frame: { hemisphere: 'N', utmZone: 34 } } as PackManifest;
  packs.send({
    kind: 'opened',
    pack: { item: 0, mountId: '0a', manifest },
    patches: [],
    sheets: [],
  });
  const built: Parameters<Sheets['build']>[0][] = [];
  const answer = (value: object) => Promise.resolve({ ok: true, value });
  const file = { name: 'Crossing.png', bytes: 1 };
  const placing = createPlacing({
    // SAFETY: the window asks for no more of an answer than stands here.
    api: {
      choose: () => answer({ outcome: 'picture', file }),
      prepare: () => answer({ outcome: 'ready', widthPx: 4000, heightPx: 4000, own: null }),
      build(ask: Parameters<Sheets['build']>[0]) {
        built.push(ask);
        return answer({ outcome: 'refused', reason: 'no-space', details: null });
      },
      cancel: () => answer({}),
    } as unknown as Sheets,
    packs,
    sheets: { take: () => undefined, holdBack: () => undefined },
  });
  placing.open();
  await placing.choose({ by: 'dialog' });
  await placing.prepare();
  return { placing, built };
}

test(
  'points are suggested, one that does not fit is named with what was meant, and undo takes back each step',
  { tags: ['hot:geo'] },
  async () => {
    const { placing, built } = await placingOne();
    const now = placing.store.getState;
    const said = () =>
      now().points.map((point) => (point.said.by === 'text' ? point.said.text : ''));
    expect.soft(now()).toMatchObject({ step: 'place', words: { name: 'Crossing' } });

    placing.pressSheet([500, 500]);
    // Typed letter by letter, it is one step.
    placing.say(1, '76200');
    placing.say(1, '762000 4212000');
    placing.pressSheet([3500, 500]);
    placing.say(2, '765000 4212000');
    // Two points place it, but nothing speaks against them.
    expect.soft(now().judged).toMatchObject({ isTested: false, odd: null });

    // From then on the crossing is known; a press beside it still means it.
    placing.pressSheet([501, 3499]);
    placing.pressSheet([3500, 3500]);
    placing.pressSheet([2500, 1500]);
    expect.soft(said().slice(2)).toEqual(['762000 4209000', '765000 4209000', '764000 4211000']);
    expect.soft(now().judged.fitsM).toBeLessThan(2);

    placing.say(4, '765000 4209100');
    expect.soft(now().judged.odd).toMatchObject({ id: 4, others: 4, text: '765000 4209000' });
    // The sheet lies by the four that agree, not by a compromise with the wrong one.
    expect.soft(now().judged.fitsM).toBeLessThan(2);
    placing.undo();
    expect.soft(said()[3]).toBe('765000 4209000');
    expect.soft(now().judged.odd).toBeNull();

    // A press outside the paper is no point.
    placing.pressSheet([4001, 20]);
    expect.soft(now().points).toHaveLength(5);

    // What did not work is said, and everything stays as it was.
    await placing.build();
    expect.soft(built[0]).toMatchObject({
      mountId: '0a',
      name: 'Crossing',
      margin: null,
      placed: { by: 'points', grid: 'wgs84-utm', utmZone: 34, points: { length: 5 } },
    });
    expect.soft(now()).toMatchObject({ isOpen: true, work: null, fault: { reason: 'no-space' } });

    for (let i = 0; i < 5; i += 1) placing.undo();
    expect.soft(said()).toEqual(['762000 4212000']);
    placing.undo();
    placing.undo();
    expect.soft(now()).toMatchObject({ points: [], canUndo: false });
  },
);
