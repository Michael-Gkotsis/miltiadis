import { err, ok } from '@miltiadis/domain';
import { aPackManifest } from '@miltiadis/domain/testing';
import { expect, test, vi } from 'vitest';
import { createPackStore } from '@/entities/terrain-pack/index.ts';
import type { IpcError, NewPack, NewPackFile, Packs } from '@/shared/api/index.ts';
import { canAdd, createAddHeights, dayOf } from './add-heights.ts';

const manifest = aPackManifest();
const { minLonE7, minLatE7 } = manifest.extentE7;
const [lon, lat] = [minLonE7 / 1e7, minLatE7 / 1e7];
const survey = (id: number, west: number): NewPackFile => ({
  kind: 'heights',
  id,
  name: 'mound_survey.tif',
  crs: 'GGRS87 / Greek Grid',
  box: [west, lat, west + 0.01, lat + 0.01],
  source: { title: 'survey', licence: 'Not stated', attribution: '' },
  cellMm: 1000,
  isSampled: false,
  minM: 0,
  maxM: 100,
  verticalDatum: null,
  verticalErrorMm: null,
  from: 'cells',
  foundErrorMm: null,
  mayBe: [],
});

type Reply = Awaited<ReturnType<Packs['addHeights']>>;

/** The model over one open pack; `end` answers the heights that are being added. */
function aWorld(files: NewPackFile[]) {
  let end: (reply: Reply) => void = () => undefined;
  const stopped = err<IpcError>({ code: 'user.cancelled', message: 'stopped' });
  const newPack: NewPack = {
    chooseFiles: () => Promise.resolve(ok({ files, isCut: false })),
    addDropped: () => Promise.resolve(ok({ files, isCut: false })),
    addKept: () => Promise.reject(new Error('not asked')),
    answer: () => Promise.reject(new Error('not asked')),
    preview: () => Promise.resolve(ok({ size: null, cuts: null, freeBytes: 9, picture: null })),
    build: () => Promise.reject(new Error('not asked')),
    unfinished: () => Promise.reject(new Error('not asked')),
    resume: () => Promise.reject(new Error('not asked')),
    forgetArea: () => Promise.reject(new Error('not asked')),
    cancel: () => {
      end(stopped);
      return Promise.resolve(ok({}));
    },
    onProgress: () => () => undefined,
  };
  const addHeights = vi.fn<Packs['addHeights']>(() => new Promise((resolve) => (end = resolve)));
  const removeHeights = vi.fn<Packs['removeHeights']>(() => Promise.resolve(ok({ patches: [] })));
  const packs = createPackStore();
  // SAFETY: the store and the model pass the number on and never read it.
  const item = 1 as never;
  packs.send({
    kind: 'opened',
    pack: { item, mountId: 'mounted', manifest },
    patches: [],
    sheets: [],
  });
  const model = createAddHeights({ api: { newPack, packs: { addHeights, removeHeights } }, packs });
  const isReady = (): boolean => canAdd(model.store.getState(), packs.store.getState().pack);
  return {
    model,
    packs,
    addHeights,
    get: model.store.getState,
    isReady,
    end: (reply: Reply) => {
      end(reply);
    },
  };
}

test(
  'answers go with the files to the open pack, a stop keeps them, and what was added lies over the pack',
  { tags: ['exit:M02-X11'] },
  async () => {
    const { model, packs, addHeights, get, isReady, end } = aWorld([survey(4, lon)]);
    model.show();
    await model.chooseFiles();
    model.toDetails();
    expect(get()).toMatchObject({ name: 'mound survey', datum: 'EPSG:5716', verticalError: '0.5' });
    model.change({ acquiredOn: '2024-2-30' });
    expect(isReady()).toBe(false);
    model.change({ acquiredOn: '2024-2-29', verticalError: '0,1' });
    expect(isReady()).toBe(true);

    void model.add();
    expect(addHeights).toHaveBeenCalledWith(
      expect.objectContaining({
        mountId: 'mounted',
        files: [4],
        name: 'mound survey',
        verticalDatum: 'EPSG:5716',
        acquiredOn: '2024-02-29',
        verticalErrorMm: 100,
        isPublishedError: false,
      }),
    );
    await model.stop();
    await vi.waitFor(() => {
      expect(get()).toMatchObject({ step: 'details', adding: null, name: 'mound survey' });
    });

    void model.add();
    // SAFETY: the model reads only the number and the level of a patch.
    const patch = { patchId: 'p0001', layers: [] } as never;
    end(ok({ outcome: 'added', patchId: 'p0001', patches: [patch] }));
    await vi.waitFor(() => {
      expect(get().adding).toMatchObject({ kind: 'added', patch: { patchId: 'p0001' } });
    });
    expect(packs.store.getState().patches).toHaveLength(1);
    await model.takeAway('p0001');
    expect(packs.store.getState().patches).toEqual([]);
  },
);

test(
  'heights beside the pack cannot be added, and a day is taken only when it exists',
  { tags: ['format'] },
  async () => {
    const { model, isReady } = aWorld([survey(1, lon - 5)]);
    await model.chooseFiles();
    model.toDetails();
    expect(isReady()).toBe(false);
    expect(['', ' 2024-5-1 ', '2023-02-29', '1/5/2024'].map(dayOf)).toEqual([
      null,
      '2024-05-01',
      undefined,
      undefined,
    ]);
  },
);
