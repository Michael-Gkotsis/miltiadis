import type { MapSheet, PackManifest } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { createPackStore } from '@/entities/terrain-pack/index.ts';
import type { SheetOrigin, Sheets } from '@/shared/api/index.ts';
import { pointsFile, readPointsFile } from '../lib/points-file.ts';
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
  const page = { widthPt: 960, heightPt: 960, layers: [] };
  const placing = createPlacing({
    // SAFETY: the window asks for no more of an answer than stands here.
    api: {
      // The kept file of a sheet that is there is a page.
      choose: ({ by }: SheetOrigin) =>
        answer(by === 'sheet' ? { outcome: 'pdf', pages: 1, file } : { outcome: 'picture', file }),
      look: () => answer({ outcome: 'page', ...page }),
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

    // As the record of a sheet that was built, its points go to a file and come back on a drawing of the
    // page that is twice as sharp; one of another shape takes none.
    const placed = built[0]?.placed;
    if (placed?.by !== 'points') throw new Error('not placed by points');
    // SAFETY: only these parts of the record are read.
    const record = {
      sheetId: 's0001',
      placed: { ...placed, grid: 'ed50-utm' },
      margin: null,
      file: { widthPx: 4000, heightPx: 4000, page: 1, dpi: 300, layersOff: [] },
      picture: { extentE7: { maxLatE7: 1 } },
    } as unknown as MapSheet;
    const text = new TextDecoder().decode(pointsFile(record) ?? undefined);
    expect.soft(readPointsFile(text, { widthPx: 8000, heightPx: 8000 })).toMatchObject({
      points: [{ at: [1000, 1000], said: { text: '762000 4212000' } }, {}, {}, {}, {}],
      grid: { id: 'ed50-utm', utmZone: 34 },
      isSizeKnown: true,
    });
    expect.soft(readPointsFile(text, { widthPx: 8000, heightPx: 6000 })).toBe('other-sheet');
    // QGIS says nothing of the size, and here nothing of the grid: the window asks for both.
    const bare = readPointsFile('mapX,mapY,sourceX,sourceY\n762000,4212000,1,-2', {
      widthPx: 8000,
      heightPx: 6000,
    });
    if (typeof bare === 'string') throw new Error(bare);
    expect.soft(bare).toMatchObject({ points: [{ at: [1, 2] }], grid: null, isSizeKnown: false });
    // Taken back, the points before are in their own grid again.
    placing.takePoints(bare.points, { id: 'ed50-utm', utmZone: 34 });
    expect.soft(now()).toMatchObject({ grid: { id: 'ed50-utm' }, points: { length: 1 } });
    placing.undo();
    expect.soft(now()).toMatchObject({ grid: { id: 'wgs84-utm' }, points: { length: 5 } });

    for (let i = 0; i < 5; i += 1) placing.undo();
    expect.soft(said()).toEqual(['762000 4212000']);
    placing.undo();
    placing.undo();
    expect.soft(now()).toMatchObject({ points: [], canUndo: false });

    // One that is placed anew: a look back at its file shows the page and keeps the points.
    placing.openAnew(record, false);
    await expect.poll(() => now().points.length, { interval: 1 }).toBe(5);
    placing.back();
    await expect.poll(() => now().look, { interval: 1 }).toMatchObject({ widthPt: 960 });
    await placing.prepare();
    expect.soft(now()).toMatchObject({ step: 'place', points: { length: 5 } });
  },
);
