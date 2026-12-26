import { packFrameOf, type Geodetic } from '@miltiadis/domain';
import { createMemorySettings } from '@miltiadis/domain/testing';
import { expect, test } from 'vitest';
import { createStore } from 'zustand/vanilla';
import { createProjectDocument } from '@/entities/map-project/index.ts';
import type { AnalysisRaster } from '@/shared/map-adapter/index.ts';
import type { TerrainClient, TerrainLayer, TerrainState } from '@/shared/worker-client/index.ts';
import { gridPointOf, placeOf } from '@/shared/lib/index.ts';
import { figuresOf, stationsOf } from '../lib/section.ts';
import { createAnswerChanges } from './changed-answers.ts';
import { keepInProject } from './keep-in-project.ts';
import { KEPT_PART } from './kept-part.ts';
import { terrainToolsOf } from './terrain-tools.ts';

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
const at = (eastM: number, northM: number): Geodetic => {
  const place = placeOf(frame, { xMm: eastM * 1000, yMm: northM * 1000 });
  if (place === null) throw new Error('not on the grid');
  return place;
};
const NONE = { seen: 0, marginal: 0, probablyHidden: 0, hidden: 0, unknown: 0 };
const PACK = 'a'.repeat(64);
const settle = () => new Promise((done) => setTimeout(done, 0));

/** The tools with a service that the test answers for. */
function setUp() {
  const ready = {
    status: 'ready',
    frame,
    kernels: 'ts',
    marginsMm: [500],
    // Heights of 2 m on cells of half a metre.
    manifest: {
      contentHash: PACK,
      analysisGrid: { frame: { cellMm: 500 }, layers: [{ key: 'elevation', nativeLevel: 2 }] },
    },
    engine: { memory: { buffer: new ArrayBuffer(33_554_432) }, memoryClass: 'small', workers: 1 },
  } as unknown as TerrainState;
  const held = new Set<string>();
  const runs: {
    readonly isPreviewOnly: boolean;
    layer: (name: string, of?: Partial<TerrainLayer>) => void;
    end: (code?: string) => void;
  }[] = [];
  const profiles: number[] = [];
  let cancels = 0;
  const service = {
    store: createStore<TerrainState>()(() => ready),
    lineOfSight: () => Promise.resolve({ ok: false, error: { code: 'terrain.failed' } }),
    profile: ({ b }: { b: { xMm: number } }) => {
      profiles.push(Math.round(b.xMm / 1000));
      const groundMm = [1000, 5000, null, 2000, 4000];
      return Promise.resolve({ ok: true, value: { lengthMm: b.xMm, cellMm: 2000, groundMm } });
    },
    cancelStream: () => {
      cancels += 1;
      runs.at(-1)?.end('terrain.cancelled');
    },
    viewshed: (
      { isPreviewOnly }: { isPreviewOnly: boolean },
      onLayer: (layer: TerrainLayer) => void,
    ) => {
      let end: (code?: string) => void = () => undefined;
      const done = new Promise((resolve) => {
        end = (code) => {
          resolve(code === undefined ? { ok: true } : { ok: false, error: { code } });
        };
      });
      runs.push({
        isPreviewOnly,
        end,
        layer: (key, of) => {
          held.add(key);
          onLayer({
            key,
            isPreview: false,
            band: 0,
            level: 0,
            cellMm: 2000,
            isCached: false,
            originCol: 0,
            originRow: 0,
            cols: 64,
            rows: 64,
            offset: 0,
            overGroundOffset: null,
            counts: { ...NONE, seen: 3, hidden: 1 },
            release: () => held.delete(key),
            ...of,
          });
        },
      });
      return { done, progress: () => Promise.resolve(null) };
    },
  };
  const rasters = new Map<string, AnalysisRaster>();
  const drop = (id: string): void => {
    rasters.get(id)?.release?.();
    rasters.delete(id);
  };
  const map = {
    analysis: {
      upsert: (raster: AnalysisRaster) => {
        drop(raster.id);
        rasters.set(raster.id, raster);
      },
      remove: drop,
      setStyle: () => undefined,
      setSmooth: () => undefined,
      setStrength: () => undefined,
    },
    pointer: { setMode: () => undefined },
  };
  const tools = terrainToolsOf(
    // SAFETY: the tools use only these parts of the map and of the service.
    map as unknown as Parameters<typeof terrainToolsOf>[0],
    service as unknown as TerrainClient,
    createMemorySettings(),
  );
  return { tools, service, runs, held, rasters, profiles, cancels: () => cancels };
}

test(
  'what can be seen gives every part back: a finer one, a newer place, a cleared view, another pack',
  { tags: ['hot:view'] },
  async () => {
    const { tools, service, runs, held, rasters, cancels } = setUp();
    const view = () => tools.store.getState().view;
    tools.choose('view');
    tools.send({ type: 'tap', at: at(60, 60) });
    runs[0]?.layer('quick', { isPreview: true });
    expect.soft([[...rasters.keys()], view()?.isPreview]).toEqual([['view'], true]);

    // Two bands: the coarser one leaves out what the finer one draws, and the quick one goes last.
    runs[0]?.layer('near');
    runs[0]?.layer('far', { band: 1, cellMm: 4000, cols: 512, rows: 512 });
    expect.soft([...held]).toEqual(['quick', 'near', 'far']);
    expect.soft(rasters.get('view-1')?.hole?.radiusMm).toBeGreaterThan(60_000);
    runs[0]?.end();
    await settle();
    expect.soft([...held]).toEqual(['near', 'far']);
    // A cell of the outer band counts for four of the inner one.
    expect.soft(view()?.counts).toEqual({ ...NONE, seen: 15, hidden: 5 });
    expect.soft(view()?.tookMs).not.toBeNull();

    // During a drag only quick ones are asked for, one at a time; its end asks for all.
    tools.send({ type: 'dragStart', from: at(60, 60), at: at(70, 60), isOn: () => true });
    tools.send({ type: 'dragMove', at: at(80, 60) });
    tools.send({ type: 'dragMove', at: at(90, 60) });
    expect.soft(runs.map(({ isPreviewOnly }) => isPreviewOnly)).toEqual([false, true]);
    runs[1]?.layer('dragged', { isPreview: true });
    expect.soft([...held]).toEqual(['dragged']);
    tools.send({ type: 'dragEnd', at: at(90, 60) });
    runs[1]?.end();
    await settle();
    expect.soft([runs.length, runs[2]?.isPreviewOnly, cancels()]).toEqual([3, false, 0]);

    // The same cells again are not drawn anew, and their second hold ends at once.
    runs[2]?.layer('full');
    runs[2]?.end();
    await settle();
    const before = rasters.get('view-0');
    expect.soft(before).toBeDefined();
    tools.settings.change({ targetMm: 3000 });
    await settle();
    let ends = 0;
    runs[3]?.layer('full', { release: () => (ends += 1), counts: { ...NONE, seen: 4 } });
    expect
      .soft([ends, rasters.get('view-0') === before, view()?.counts.seen])
      .toEqual([1, true, 4]);

    // A large part is copied and given back at once, else there would be no room for the next one.
    runs[3]?.layer('large', { band: 1, cols: 1024, rows: 1024 });
    expect
      .soft([held.has('large'), rasters.get('view-1')?.data.length])
      .toEqual([false, 4_194_304]);

    // Another pack takes the memory back.
    service.store.setState({ status: 'opening' }, true);
    expect.soft([held.size, rasters.size, tools.store.getState().tool]).toEqual([0, 0, null]);
    runs[3]?.layer('late', { band: 1 });
    expect.soft(held.size).toBe(0);
  },
);

test(
  'a line follows the pointer, is asked for its newest end, and its figures skip unknown heights',
  { tags: ['hot:view'] },
  async () => {
    const { tools, profiles } = setUp();
    tools.choose('profile');
    await settle();
    tools.send({ type: 'tap', at: at(100, 100) });
    for (const eastM of [200, 300, 400]) tools.follow(at(eastM, 100));
    await settle();
    expect.soft(profiles).toEqual([200, 400]);
    tools.send({ type: 'tap', at: at(500, 100) });
    tools.follow(at(900, 100));
    await settle();
    expect.soft(profiles.at(-1)).toBe(500);

    // An end that is dragged and taken away goes back; a third tap starts anew.
    const { line } = tools.store.getState().places;
    tools.send({ type: 'dragStart', from: at(500, 100), at: at(600, 100), isOn: () => true });
    tools.send({ type: 'abort' });
    expect.soft(tools.store.getState().places.line).toEqual(line);
    const section = tools.store.getState().line?.section;
    expect.soft(section && figuresOf(section)).toEqual({
      lowestMm: 1000,
      highestMm: 5000,
      climbMm: 6000,
      descentMm: 0,
    });
    expect.soft(section && stationsOf(section, 3)).toEqual([0, 2, 4]);

    // A tap on an end picks it up and the next one puts it down; keys move it by cells of the heights,
    // up to the edge of the grid.
    const eastM = () => {
      const place = tools.store.getState().places.line?.b;
      return place == null ? null : Math.round((gridPointOf(frame, place)?.xMm ?? -1) / 1000);
    };
    tools.send({ type: 'tap', at: at(500, 100), isOn: (place) => place === line?.b });
    expect.soft([tools.store.getState().places.held, eastM()]).toEqual(['b', 500]);
    tools.send({ type: 'tap', at: at(700, 100) });
    expect.soft([tools.store.getState().places.held, eastM()]).toEqual([null, 700]);
    tools.choose(null);
    tools.nudge('b', 10, 0);
    expect.soft(eastM()).toBe(720);
    tools.nudge('b', 10_000, 0);
    expect.soft(eastM()).toBe(4000);
    await settle();
    expect.soft(profiles.at(-1)).toBe(4000);
    tools.choose('profile');
    tools.send({ type: 'tap', at: at(50, 50) });
    expect.soft(tools.store.getState().places.line?.b).toBeNull();
    expect.soft(tools.store.getState().line).toBeNull();
  },
);

test(
  'what is kept stays with its names, heights and picture while the tools go on to the next',
  { tags: ['hot:view'] },
  async () => {
    const { tools, service, runs, held, rasters, profiles } = setUp();
    const state = () => tools.store.getState();
    const find = (id: number) => state().kept.find((each) => each.id === id);
    tools.choose('profile');
    await settle();
    tools.send({ type: 'tap', at: at(100, 100) });
    tools.send({ type: 'tap', at: at(500, 100) });
    await settle();
    tools.keep('line');
    tools.rename(1, { label: 'Way down', names: { a: 'Crest', b: 'Ford' } });
    expect.soft(state().openLine).toBe(1);
    // 400 m on the grid are 0.16 m more on the ground: here the grid is the smaller one by 0.04 %.
    expect.soft(find(1)?.line?.section.lengthMm).toBeCloseTo(400_160, -1);

    // An end that moves is the kept line's too; one that is taken back is as before.
    const { line } = state().places;
    tools.send({
      type: 'dragStart',
      from: at(500, 100),
      at: at(600, 100),
      isOn: (p) => p === line?.b,
    });
    expect.soft(find(1)?.b).not.toEqual(line?.b);
    tools.send({ type: 'abort' });
    expect.soft([state().openLine, find(1)?.b]).toEqual([1, line?.b]);
    // A drag from bare ground makes a new line, and taken back it opens the kept one again.
    tools.send({ type: 'dragStart', from: at(900, 900), at: at(950, 900), isOn: () => false });
    expect.soft([state().openLine, find(1)?.b]).toEqual([null, line?.b]);
    tools.send({ type: 'abort' });
    expect.soft(state().openLine).toBe(1);
    // A tap elsewhere starts the next one.
    tools.send({ type: 'tap', at: at(50, 50) });
    expect
      .soft([state().openLine, state().places.line?.b, find(1)?.b])
      .toEqual([null, null, line?.b]);
    tools.clearLine();

    // A closed view lies on the map as a copy, and gives the service its memory back.
    tools.from('view', at(60, 60));
    runs[0]?.layer('one');
    runs[0]?.end();
    await settle();
    tools.keep('view');
    tools.clearView();
    await settle();
    expect.soft([held.size, rasters.size, runs.length]).toEqual([0, 0, 2]);
    runs[1]?.layer('one', { isPreview: true });
    runs[1]?.layer('one');
    runs[1]?.end();
    await settle();
    expect.soft([held.size, [...rasters.keys()]]).toEqual([0, ['kept-2-0']]);
    expect.soft(rasters.get('kept-2-0')?.style?.targetMm).toBe(1000);

    // Other heights are for what is open; a kept one brings its own back.
    tools.settings.change({ targetMm: 5000 });
    expect.soft(find(2)?.targetMm).toBe(1000);
    tools.open(2);
    expect.soft([tools.settings.store.getState().targetMm, rasters.size]).toEqual([1000, 0]);
    runs.at(-1)?.end();
    await settle();
    tools.setHidden(2, true);
    expect.soft([state().openView, rasters.size, find(2)?.isHidden]).toEqual([null, 0, true]);

    // Another pack answers for what is kept, and knows nothing of the one before.
    const ready = service.store.getState();
    const asked = profiles.length;
    service.store.setState({ status: 'opening' }, true);
    service.store.setState({ ...ready }, true);
    await settle();
    expect.soft([profiles.length > asked, state().kept.length]).toEqual([true, 2]);
    tools.remove(1);
    expect.soft(state().kept.map(({ id }) => id)).toEqual([2]);

    // Of the pack beside, the open question is asked again when the way on leads there, and only then.
    const change = () => {
      service.store.setState({ status: 'opening' }, true);
      service.store.setState({ ...ready, manifest: {} } as unknown as TerrainState, true);
      return Promise.resolve();
    };
    tools.from('view', at(80, 80));
    const { observer } = state().places;
    await tools.carryOver(change);
    expect.soft(state().places.observer).toBe(observer);
    await change();
    expect.soft(state().places.observer).toBeNull();
  },
);

test(
  'what is kept is saved with the project: one step for a drag or a word, undone on the map, and read back',
  { tags: ['hot:view'] },
  async () => {
    const { tools, service, profiles } = setUp();
    const document = createProjectDocument();
    let pack = { id: 'p', name: 'P', contentHash: PACK, patches: [] as string[] };
    const opened = createStore<{ openings: number; openedWith: typeof pack | null }>()(() => ({
      openings: 0,
      openedWith: null,
    }));
    const project = { document, store: opened } as unknown as Parameters<typeof keepInProject>[2];
    const changes = createAnswerChanges();
    keepInProject(tools, service, project, () => pack, changes);
    const state = () => tools.store.getState();
    const saved = () => document.get(KEPT_PART);
    /** How many steps can be taken back, which are then made again. */
    const steps = (): number => {
      let count = 0;
      while (document.store.getState().canUndo) {
        document.undo();
        count += 1;
      }
      for (let i = 0; i < count; i += 1) document.redo();
      return count;
    };
    tools.choose('profile');
    await settle();
    tools.send({ type: 'tap', at: at(100, 100) });
    tools.send({ type: 'tap', at: at(500, 100) });
    await settle();
    expect.soft(saved().kept).toEqual([]);
    tools.keep('line');
    // A question that is noted in the same moment does not take it away.
    const overview = { kind: 'several', ids: [1] } as const;
    document.note(KEPT_PART, (now) => ({ ...now, overview }));
    await settle();
    const { line } = state().places;
    expect.soft(saved().kept[0]?.answer).toMatchObject({ pack: PACK, lowestMm: 1000 });

    // A drag is one step however far it went, and so is a word that is typed.
    const isOn = (place: Geodetic): boolean => place === line?.b;
    tools.send({ type: 'dragStart', from: at(500, 100), at: at(510, 100), isOn });
    for (const eastM of [600, 700]) {
      tools.send({ type: 'dragMove', at: at(eastM, 100) });
      await settle();
    }
    expect.soft(saved().kept[0]?.b).toBe(line?.b);
    tools.send({ type: 'dragEnd', at: at(800, 100) });
    await settle();
    for (const label of ['W', 'Wa', 'Way']) {
      tools.rename(1, { label });
      await settle();
    }
    expect.soft(steps()).toBe(3);
    await settle();
    expect.soft([state().kept[0]?.label, profiles.at(-1)]).toEqual(['Way', 800]);

    // An undo of a word leaves the card open, and one of a drag moves the end back under it and
    // asks for that line again.
    tools.open(1);
    document.undo();
    expect.soft([state().openLine, state().kept[0]?.label]).toEqual([1, '']);
    document.undo();
    await settle();
    expect.soft([state().openLine, state().places.line?.b === line?.b]).toEqual([1, true]);
    expect.soft([state().kept[0]?.label, profiles.at(-1)]).toEqual(['', 500]);
    // The answers that came back meanwhile are no new step, which would end the way forward.
    expect.soft(document.store.getState().canRedo).toBe(true);
    document.undo();
    expect.soft([state().kept, state().openLine]).toEqual([[], null]);
    // The number of what was taken back is not given again.
    tools.send({ type: 'tap', at: at(100, 200) });
    tools.send({ type: 'tap', at: at(300, 200) });
    tools.keep('line');
    tools.setHidden(2, true);
    await settle();
    expect.soft(saved()).toMatchObject({ lastId: 2, kept: [{ id: 2, isHidden: true }] });

    // Read back on another pack, what the first one said stays until the question changes.
    const entry = KEPT_PART.write(saved());
    // Odd values are held at the end of what is saved, so that they are read again.
    const odd = saved().kept.map((each) => ({
      ...each,
      label: `${'x'.repeat(399)}😀`,
      names: { a: '\ud800', b: 'y'.repeat(999) },
      a: { latDeg: 90.1, lonDeg: Number.NaN },
      observerMm: -0.4,
      radiusM: 1e12,
    }));
    const oddEntry = KEPT_PART.write({ ...saved(), kept: odd });
    expect.soft(oddEntry && KEPT_PART.read(oddEntry.data).ok).toBe(true);
    document.load(new Map());
    expect.soft([state().kept, state().places.line]).toEqual([[], null]);
    const openedWith = pack;
    pack = { ...pack, contentHash: 'b'.repeat(64) };
    const read = entry === null ? null : KEPT_PART.read(entry.data);
    if (read?.ok !== true) throw new Error('not read');
    const [first] = read.value.kept;
    const was = first?.answer;
    if (was == null) throw new Error('no answer');
    const higher = { ...was, highestMm: (was.highestMm ?? 0) + 5000 };
    const kept = [first, { ...first, id: 3, answer: higher }] as typeof read.value.kept;
    document.load(new Map([[KEPT_PART.path, { ...read.value, lastId: 3, kept }]]));
    opened.setState({ openings: 1, openedWith });
    service.store.setState({
      manifest: { contentHash: 'b'.repeat(64) },
    } as unknown as TerrainState);
    await settle();
    // 200 m of the grid, whose scale here is 0.9996, are this much on the ground.
    expect.soft(state().kept[0]?.line?.section.lengthMm).toBeCloseTo(200_080, -1);
    expect.soft(saved().kept[0]?.answer?.pack).toBe(PACK);
    expect.soft(document.store.getState()).toMatchObject({ work: 0, canUndo: false });
    // Only what reads otherwise is told, and nothing once the project is that pack's own.
    const { highestMm } = was;
    expect
      .soft(changes.getState())
      .toMatchObject({ again: 2, changed: [{ id: 3, was: higher, now: { highestMm } }] });
    opened.setState({ openings: 2, openedWith: pack });
    await settle();
    expect.soft(changes.getState()).toEqual({ again: 0, changed: [] });
    expect.soft(saved().kept[1]?.answer).toMatchObject({ pack: pack.contentHash, highestMm });
  },
);
