import type { MapSheet, PackManifest } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { createPackStore } from '@/entities/terrain-pack/index.ts';
import type { SheetOrigin, Sheets } from '@/shared/api/index.ts';
import { epsgOf, gridOfEpsg, pointsFile, readPointsFile } from '../lib/points-file.ts';
import { untilTested } from '../lib/sheet-points.ts';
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
        answer(by === 'sheet' ? { outcome: 'pdf', pages: 2, file } : { outcome: 'picture', file }),
      look: () => answer({ outcome: 'page', ...page }),
      prepare(_mountId: string, page: { readonly dpi: number } | null) {
        const side = ((page?.dpi ?? 300) / 300) * 4000;
        return answer({ outcome: 'ready', widthPx: side, heightPx: side, own: null });
      },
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
    // The third changes the model, so that only a fourth can.
    expect.soft(untilTested(now().points, now().grid, 'flat')).toBe(2);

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
    } as unknown as MapSheet;
    const text = new TextDecoder().decode(pointsFile(record, false) ?? undefined);
    expect.soft(readPointsFile(text, [8000, 8000], false)).toMatchObject({
      points: [{ at: [1000, 1000], said: { text: '762000 4212000' } }, {}, {}, {}, {}],
      grid: { id: 'ed50-utm', utmZone: 34 },
      doubts: [],
    });
    expect.soft(readPointsFile(text, [8000, 8002], false)).toMatchObject({ doubts: [] });
    expect.soft(readPointsFile(text, [8000, 8060], false)).toBe('other-sheet');
    // The numbers of the register, by hand: a wrong one would come back as it went.
    for (const [id, utmZone, isSouth, epsg] of [
      ['wgs84-utm', 34, false, 32_634],
      ['wgs84-utm', 34, true, 32_734],
      ['ed50-utm', 35, false, 23_035],
      ['ggrs87-tm87', null, false, 2100],
      ['wgs84-geo', null, true, 4326],
    ] as const) {
      expect.soft(epsgOf({ id, utmZone }, isSouth)).toBe(epsg);
      expect.soft(gridOfEpsg(epsg, isSouth)).toEqual({ id, utmZone });
    }
    // The other side of the equator is no grid of this pack, and ED50 has numbers for Europe only.
    expect.soft([gridOfEpsg(32_734, false), gridOfEpsg(32_634, true)]).toEqual([null, null]);
    expect.soft(epsgOf({ id: 'ed50-utm', utmZone: 40 }, false)).toBeNull();

    // QGIS says nothing of the size, and here nothing of the grid: the window says so while they are there.
    const bare = readPointsFile('mapX,mapY,sourceX,sourceY\n762000,4212000,1,-2', [8, 6], false);
    if (typeof bare === 'string') throw new Error(bare);
    expect.soft(bare).toMatchObject({ points: [{ at: [1, 2] }], grid: null });
    placing.takePoints(bare.points, bare.grid, bare.doubts);
    expect.soft(now()).toMatchObject({ doubts: ['grid', 'size'], points: { length: 1 } });
    placing.setGrid({ id: 'ed50-utm', utmZone: 34 });
    expect.soft(now().doubts).toEqual(['size']);
    // Taken back, the points before are in their own grid again.
    placing.undo();
    expect
      .soft(now())
      .toMatchObject({ grid: { id: 'wgs84-utm' }, doubts: [], points: { length: 5 } });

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
    // A sharper drawing of the page takes them along; on another page of the same size they mean nothing.
    placing.back();
    placing.set({ dpi: 600 });
    await placing.prepare();
    expect.soft(now().points[0]).toMatchObject({ at: [1000, 1000] });
    expect.soft(now().judged.fitsM).toBeLessThan(2);
    // Of points in unknown pixels nobody can say how far to move them.
    placing.takePoints(bare.points, null, ['size']);
    placing.back();
    placing.set({ dpi: 300 });
    await placing.prepare();
    expect.soft(now()).toMatchObject({ points: [], doubts: [] });
    placing.pressSheet([1, 1]);
    placing.back();
    placing.showPage(2);
    await expect.poll(() => now().work, { interval: 1 }).toBeNull();
    await placing.prepare();
    expect.soft(now()).toMatchObject({ step: 'place', placedPage: 2, points: [] });
  },
);
