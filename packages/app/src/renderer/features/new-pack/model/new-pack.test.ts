import { err, ok } from '@miltiadis/domain';
import { aPackManifest } from '@miltiadis/domain/testing';
import { expect, test, vi } from 'vitest';
import type { OpenPack } from '@/entities/terrain-pack/index.ts';
import type { AreaCut, IpcError, Library, NewPack, NewPackFile } from '@/shared/api/index.ts';
import { estimatesOf, objectMm } from './building-heights.ts';
import { errorMm, landOf, rolesOf, unstatedOf, usableOf, type SaidRoles } from './files.ts';
import { canBuild, canGoOn, costOf, createNewPack, groundOf, isUnfinished } from './new-pack.ts';

type Heights = Extract<NewPackFile, { kind: 'heights' }>;

const heights = (id: number, change: Partial<Heights> = {}): Heights => ({
  kind: 'heights',
  id,
  name: `kria_north_${String(id)}.zip › dem.tif`,
  box: [26, 41, 26.2, 41.2],
  source: { title: 'dem', licence: 'Not stated', attribution: '' },
  crs: 'GGRS87 / Greek Grid',
  cellMm: 1000,
  isSampled: false,
  minM: 0,
  maxM: 100,
  verticalDatum: null,
  verticalErrorMm: null,
  from: 'cells',
  foundErrorMm: null,
  mayBe: [],
  ...change,
});
const wide = heights(2, {
  box: [26, 41, 27, 42],
  cellMm: 30_000,
  crs: 'WGS 84',
  verticalDatum: 'EPSG:3855',
  verticalErrorMm: 2430,
});
const letter: NewPackFile = {
  kind: 'unusable',
  id: 3,
  name: 'letter.txt',
  reason: 'unreadable',
  mayBe: [],
  others: 0,
};
/** The numbers of the files that show what stands on the ground. */
const surfacesOf = (files: readonly NewPackFile[], said: SaidRoles): number[] =>
  [...rolesOf(files, said)].flatMap(([id, role]) => (role === 'surface' ? [id] : []));
const failure = (code: IpcError['code']) => err<IpcError>({ code, message: 'refused' });
type Built = Awaited<ReturnType<NewPack['build']>>;

type Previewed = Extract<Awaited<ReturnType<NewPack['preview']>>, { ok: true }>['value'];

const { frame } = aPackManifest();
const cutOfSide = (sideM: number, packs: number): AreaCut => ({
  sideM,
  isEveryCell: packs > 2,
  frames: Array.from({ length: packs }, () => frame),
  emptyParts: 0,
  packBytes: packs * 10,
  workBytes: packs * 12,
  seconds: packs * 60,
  originalBytes: 4,
});
const CUTS = [cutOfSide(51_200, 6), cutOfSide(99_840, 2)];
const BEGUN = { id: 'area-1', name: 'Border', built: 2, parts: 2 };
const ANSWERS = {
  name: 'Border',
  area: [26, 41, 28, 42] as [number, number, number, number],
  verticalDatum: 'EPSG:5716',
  verticalErrorMm: 300,
  quality: 'smaller' as const,
  isKeepingFiles: false,
  buildingHeights: { typicalMm: 9000, floorMm: 3500 },
  sideM: 99_840,
};

/** Main as the model sees it: it gives `files`, and its builds end when `end` says so. */
function aWorld(files: NewPackFile[]) {
  let tell: Parameters<NewPack['onProgress']>[1] = () => undefined;
  let end: (reply: Built) => void = () => undefined;
  const size = {
    utmZone: 35,
    widthM: 1,
    heightM: 1,
    exact: { packBytes: 9, workBytes: 12, seconds: 60 },
    smaller: { packBytes: 1, workBytes: 2, seconds: 30 },
    originalBytes: 4,
  };
  let found: Pick<Previewed, 'size' | 'cuts'> = { size, cuts: null };
  const newPack = {
    chooseFiles: vi.fn(() => Promise.resolve(ok({ files, isCut: true }))),
    addDropped: vi.fn(() => Promise.resolve(ok({ files, isCut: false }))),
    addKept: vi.fn<NewPack['addKept']>(() => {
      const kept = { crs: null, shapes: null, layers: [] };
      const usable = files.filter(({ kind }) => kind !== 'unusable');
      return Promise.resolve(
        ok({
          files: usable.map((file) => ({
            file,
            ...kept,
            role: file.name.includes('dsm') ? 'surface' : 'ground',
          })),
          answers: {
            area: [26, 41, 26.1, 41.1],
            verticalDatum: 'EPSG:5716',
            verticalErrorMm: 300,
            buildingHeights: null,
          },
        }),
      );
    }),
    answer: vi.fn<NewPack['answer']>(({ id }) => Promise.resolve(ok({ file: heights(id) }))),
    preview: vi.fn<NewPack['preview']>(() =>
      Promise.resolve(ok({ ...found, freeBytes: 9, picture: null })),
    ),
    build: vi.fn<NewPack['build']>(
      () =>
        new Promise((resolve) => {
          end = resolve;
        }),
    ),
    unfinished: vi.fn<NewPack['unfinished']>(() => Promise.resolve(ok({ areas: [BEGUN] }))),
    resume: vi.fn<NewPack['resume']>(() => {
      const kept = files.flatMap((file) =>
        file.kind === 'unusable'
          ? []
          : [{ file, role: 'ground' as const, crs: null, shapes: null, layers: [] }],
      );
      return Promise.resolve(ok({ files: kept, answers: ANSWERS }));
    }),
    forgetArea: vi.fn<NewPack['forgetArea']>(() => Promise.resolve(ok({}))),
    cancel: vi.fn(() => {
      end(failure('user.cancelled'));
      return Promise.resolve(ok({}));
    }),
    onProgress: (_purpose, listener) => {
      tell = listener;
      return () => undefined;
    },
  } satisfies NewPack;
  const root = { id: 7, kind: 'library', label: 'usb/terrain', status: 'ok' } as const;
  const library: Pick<Library, 'addRoot'> = { addRoot: () => Promise.resolve(ok({ root })) };
  let time = 0;
  // SAFETY: the model asks the library only for `addRoot`.
  const api = { newPack, library: library as Library };
  const model = createNewPack({ api, now: () => (time += 1000) });
  model.connect();
  return {
    model,
    newPack,
    get: model.store.getState,
    /** From now on the area is larger than one pack. */
    split() {
      found = { size: null, cuts: { exact: CUTS, smaller: CUTS } };
    },
    tell: (step: 'files' | 'heights', pack: { at: number; of: number } | null = null) => {
      tell({ kind: 'building', step, pack });
    },
    end: (reply: Built) => {
      end(reply);
    },
  };
}

test(
  'the finest heights fill in the area, name and error, and the build gets the answers',
  { tags: ['exit:M02-X11'] },
  async () => {
    const { model, newPack, get } = aWorld([wide, letter, heights(1)]);
    await model.chooseFiles();
    expect(unstatedOf(get().files).map(({ id }) => id)).toEqual([2, 1]);
    // Files that were left out stay so when more are added.
    model.takeDropped([]);
    await vi.waitFor(() => {
      expect(get().reading).toBeNull();
    });
    expect(get().isCut).toBe(true);
    model.toArea();
    expect(get()).toMatchObject({
      step: 'area',
      name: 'kria north 1',
      area: [26, 41, 26.2, 41.2],
      datum: 'EPSG:5716',
      verticalError: '0.5',
    });
    expect(canBuild(get())).toBe(false);
    await vi.waitFor(() => {
      expect(canBuild(get())).toBe(true);
    });

    // An exact pack that keeps its files is the first choice; what it costs follows the choice.
    expect(costOf(get())).toEqual({ packBytes: 13, workBytes: 16, seconds: 60 });
    model.setQuality('smaller');
    expect(costOf(get())?.packBytes).toBe(5);
    model.setQuality('exact');

    // Going back and on again keeps what was answered; another set of files fills in anew.
    model.setName('Kria');
    model.back();
    model.toArea();
    expect(get().name).toBe('Kria');
    model.setVerticalError('1,25');
    await model.chooseFolder();
    void model.build();
    expect(newPack.build).toHaveBeenLastCalledWith(
      expect.objectContaining({
        name: 'Kria',
        files: [wide, heights(1)].map(({ id, source }) => ({ id, source, role: 'ground' })),
        quality: 'exact',
        isKeepingFiles: true,
        verticalDatum: 'EPSG:5716',
        verticalErrorMm: 1250,
        isPublishedError: false,
        rootId: 7,
      }),
    );
    expect(['', '0', 'x', '1.2.3', '101', '.5'].map(errorMm)).toEqual([
      ...[null, null, null, null, null],
      500,
    ]);
  },
);

test(
  'a file that does not say where it lies is asked for, and a surface is known by its name and its ground',
  { tags: ['exit:M02-X11'] },
  async () => {
    const placeless: NewPackFile = { ...letter, id: 1, reason: 'no-system' };
    const [dtm, dsm] = [heights(4, { name: 'dtm.tif' }), heights(5, { name: 'site_dsm.tif' })];
    const { model, newPack, get } = aWorld([placeless, dtm, dsm]);
    await model.chooseFiles();
    expect(canGoOn(get())).toBe(false);
    await model.answer(1, { crs: 'EPSG:2100' });
    expect(newPack.answer).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 1, crs: 'EPSG:2100', shapes: null }),
    );
    expect(canGoOn(get())).toBe(true);

    expect(surfacesOf(get().files, {})).toEqual([5]);
    expect(surfacesOf([dsm], {})).toEqual([]);
    // Finer than its ground by far, a surface is still no ground.
    expect(surfacesOf([heights(12, { cellMm: 300 }), { ...dsm, cellMm: 50 }], {})).toEqual([5]);
    const world = { ...dsm, verticalErrorMm: 2430 };
    expect(surfacesOf([dtm, world], {})).toEqual([]);
    // Points whose ground is a guess say what stands on a finished ground, as far as that reaches.
    const cloud = heights(8, { name: 'model.laz', from: 'laser-unmarked' });
    const beyond = heights(9, { name: 'wide.laz', from: 'laser-unmarked', box: [25, 40, 27, 42] });
    expect(surfacesOf([dtm, cloud, beyond], {})).toEqual([8]);
    expect(surfacesOf([dsm, cloud], {})).toEqual([5]);
    // Two sheets lie under them together, one alone does not.
    const [left, right] = [heights(10, { name: 'dtm_1.tif' }), heights(11, { name: 'dtm_2.tif' })];
    left.box = [26, 41, 26.1, 41.2];
    right.box = [26.1, 41, 26.2, 41.2];
    expect(surfacesOf([left, right, cloud], {})).toEqual([8]);
    expect(surfacesOf([left, cloud], {})).toEqual([]);
    // Marked ground gives way only to a finished one that is as fine.
    const marked = heights(8, { name: 'model.laz', from: 'laser' });
    expect(surfacesOf([dtm, marked], {})).toEqual([8]);
    expect(surfacesOf([{ ...dtm, cellMm: marked.cellMm * 2 }, marked], {})).toEqual([]);
    // Heights that are not called bare ground may have the trees on them.
    expect(surfacesOf([heights(4, { name: 'site_DEM.tif' }), cloud], {})).toEqual([]);
    expect(surfacesOf([dtm, cloud], { 8: 'ground' })).toEqual([]);
    model.setRole(5, 'ground');
    expect(groundOf(get())).toHaveLength(3);
    // The files that a pack kept make a smaller one on the same ground, without asking anything again.
    const open: OpenPack = { item: 1, mountId: 'mounted', manifest: aPackManifest() };
    await model.showSmaller(open, 'Site (smaller)');
    // The new pack that is not finished stays until the planner gives it up.
    expect(get()).toMatchObject({ step: 'files', wantedCopy: { name: 'Site (smaller)' } });
    expect(newPack.addKept).not.toHaveBeenCalled();
    await model.decideCopy(true);
    expect(get()).toMatchObject({
      step: 'area',
      name: 'Site (smaller)',
      quality: 'smaller',
      isKeepingFiles: false,
      roles: { 4: 'ground', 5: 'surface' },
    });
    const answers = { area: [26, 41, 26.1, 41.1], datum: 'EPSG:5716', verticalError: '0.3' };
    expect(get()).toMatchObject(answers);
    // Another file answered for does not fill the area step in anew.
    model.back();
    model.setRole(4, 'surface');
    model.toArea();
    expect(get()).toMatchObject({ step: 'area', wantedCopy: null });
    // Heights of trees are no ground: the area does not reach over them, and they are estimates with the outlines.
    const trees = heights(6, { name: 'site_chm.tif', cellMm: 500 });
    const houses: NewPackFile = {
      ...{ kind: 'features', id: 7, name: 'houses.gpkg', box: dtm.box, source: dtm.source },
      ...{ isOpenStreetMap: false, holds: ['building'], mayBe: [], leftOut: [] },
      buildings: { withHeight: 1, withFloors: 2, withNeither: 3 },
    };
    const files = [dtm, trees, houses];
    expect(landOf(files, {})).toEqual([dtm, houses]);
    expect(landOf([trees], {})).toEqual([trees]);
    const inside = [26.05, 41.05, 26.1, 41.1] as const;
    expect(estimatesOf(files, {}, inside)).toEqual({
      ...{ hasBuildings: true, counts: houses.buildings, trees: ['site_chm.tif'] },
    });
    // Nothing is estimated where all of the area was surveyed with its buildings.
    expect(estimatesOf([...files, dsm], {}, inside)).toBeNull();
    expect(['8', '2,5', '64', 'x'].map(objectMm)).toEqual([8000, 2500, null, null]);
    // When everything is called a surface there is nothing below it: it stands for the ground.
    expect(surfacesOf([dsm], { 5: 'surface' })).toEqual([]);
  },
);

test(
  'layers of a drawing that are said one after another all count, and its heights make a pack',
  { tags: ['exit:M02-X11'] },
  async () => {
    const { source, box, id, name } = heights(6);
    const { crs, cellMm, isSampled, verticalDatum, verticalErrorMm, foundErrorMm } = heights(6);
    const range = { minM: 0, maxM: 700, isSampled };
    const facts = { crs, cellMm, ...range, verticalDatum, verticalErrorMm, foundErrorMm };
    const layer = { points: 0, lines: 9, areas: 0, hasHeights: false, shapes: null } as const;
    const drawing: NewPackFile = {
      ...{ kind: 'drawing', id, name, source, box, crs: 'WGS 84', buildings: null, heights: null },
      layers: ['A', 'B'].map((own) => ({ ...layer, name: own, mayBe: ['road'] })),
    };
    const { model, newPack, get } = aWorld([drawing]);
    await model.chooseFiles();
    // Nothing of it is used, and it does not hold up anything.
    expect(usableOf(get().files)).toEqual([]);
    const [first, second] = ['A', 'B'].map((own) => ({ name: own, shapes: 'height' as const }));
    if (first === undefined || second === undefined) throw new Error('no layers');
    const layers = drawing.layers.map((one) => ({ ...one, shapes: 'height' as const }));
    newPack.answer.mockResolvedValue(
      ok({ file: { ...drawing, layers, heights: { ...facts, box, from: 'lines' } } }),
    );
    // The second answer comes while the drawing is still read with the first.
    const done = model.answer(6, { layers: [first] });
    await model.answer(6, { layers: [first, second] });
    await done;
    expect(newPack.answer).toHaveBeenCalledTimes(2);
    expect(newPack.answer).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 6, layers: [first, second] }),
    );
    expect(canGoOn(get())).toBe(true);
    expect(groundOf(get())).toHaveLength(1);
  },
);

test(
  'a build goes on behind the closed dialog; a stop and a failure keep the answers',
  { tags: ['exit:M02-X11'] },
  async () => {
    const { model, newPack, get, tell, end } = aWorld([wide]);
    model.takeDropped([]);
    await vi.waitFor(() => {
      expect(get().files).toHaveLength(1);
    });
    model.toArea();
    await vi.waitFor(() => {
      expect(canBuild(get())).toBe(true);
    });

    const stopped = model.build();
    await model.stop();
    await stopped;
    expect(get()).toMatchObject({ step: 'area', build: null, name: 'kria north 2' });

    const failed = model.build();
    end(ok({ outcome: 'failed', code: 'no-space', details: 'x' }));
    await failed;
    expect(get().build).toEqual({ kind: 'failed', code: 'no-space', details: 'x' });

    const compared = {
      bytes: 9,
      hasEveryPixel: null,
      heights: null,
      surface: null,
      originals: 1,
      leftOut: [],
    };
    const built = model.build();
    model.hide();
    tell('files');
    tell('heights');
    const { build, isOpen } = get();
    expect(isOpen).toBe(false);
    expect(build?.kind === 'running' && build.steps.map(({ step }) => step)).toEqual([
      'files',
      'heights',
    ]);
    end(ok({ outcome: 'built', item: 5, compared }));
    await built;
    expect(get().build).toEqual({ kind: 'built', item: 5, compared });
    model.show();
    // Closing over a finished pack ends the matter: main forgets the files.
    model.hide();
    expect(get()).toMatchObject({ isOpen: false, step: 'files', files: [], build: null });
    expect(newPack.cancel).toHaveBeenLastCalledWith('pack', true);
  },
);

test(
  'a large area is cut as the planner chose, goes on where it stopped, and says which packs are missing',
  { tags: ['format'] },
  async () => {
    const world = aWorld([wide]);
    const { model, newPack, get, tell, end } = world;
    world.split();
    await model.chooseFiles();
    model.toArea();
    await vi.waitFor(() => {
      expect(canBuild(get())).toBe(true);
    });
    // The finest cells come first; the kept files count once.
    expect(costOf(get())).toEqual({ packBytes: 64, workBytes: 76, seconds: 360 });
    model.setSide(99_840);
    expect(costOf(get())?.packBytes).toBe(24);

    await model.forgetArea('area-0');
    const [begun] = get().begun;
    if (begun === undefined) throw new Error('an area was begun');
    await model.resume(begun);
    expect(get()).toMatchObject({
      step: 'area',
      name: 'Border',
      area: ANSWERS.area,
      quality: 'smaller',
      verticalError: '0.3',
      resumed: { built: 2 },
    });
    await vi.waitFor(() => {
      expect(canBuild(get())).toBe(true);
    });
    const built = model.build();
    expect(newPack.build).toHaveBeenLastCalledWith(expect.objectContaining({ sideM: 99_840 }));
    tell('files', { at: 1, of: 2 });
    tell('heights', { at: 1, of: 2 });
    tell('files', { at: 2, of: 2 });
    expect(get().build).toMatchObject({ steps: [{ step: 'files' }], pack: { at: 2, first: 1 } });
    const failed = [{ part: 2, code: 'failed' as const, details: '' }];
    const area = { parts: 2, items: [5], bytes: 9, hasOverview: false, failed };
    end(ok({ outcome: 'area', ...area }));
    await built;
    const { build } = get();
    expect(build?.kind === 'area' && isUnfinished(build.area)).toBe(true);
    expect(isUnfinished({ outcome: 'area', ...area, failed: [] })).toBe(false);
  },
);
