import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { aPackManifest } from '@miltiadis/domain/testing';
import type { AreaCut, InspectedFile } from '@miltiadis/packs';
import { expect, onTestFinished, test } from 'vitest';
import { packShelf, writeManifest } from '../packs/pack-folder.testing.ts';
import { withoutPaths } from './builder-call.ts';
import type { BuilderReply, BuilderRequest } from './builder-messages.ts';
import { answerOf, createPackMaker } from './pack-maker.ts';

const source = { title: 'Heights', licence: 'CC-BY-4.0', attribution: '' };
const area = [24, 38, 24.1, 38.1] as [number, number, number, number];

const heights = (path: string): InspectedFile => ({
  kind: 'heights',
  path,
  shownName: 'north.tif',
  crs: 'GGRS87 / Greek Grid',
  cellMm: 1000,
  minM: 0,
  maxM: 700,
  box: area,
  verticalDatum: null,
  toMetres: 1,
  isScaled: false,
  known: null,
});

/** A maker whose builder process is `answer`, and what it was asked and told. */
function harness(
  answer: (request: BuilderRequest, signal: AbortSignal) => Promise<BuilderReply>,
  cut: AreaCut | null = null,
  packsFolder = mkdtempSync(join(tmpdir(), 'pack-maker-')),
) {
  onTestFinished(() => {
    rmSync(packsFolder, { recursive: true, force: true });
  });
  const reported: string[] = [];
  const added: string[] = [];
  const lookedFor: (readonly string[] | null)[] = [];
  const disk = { free: 1e12 };
  const maker = createPackMaker({
    ask: async (request, _tell, signal) => {
      switch (request.kind) {
        case 'inspect':
          lookedFor.push(request.only);
          mkdirSync(request.workDir, { recursive: true });
          return {
            kind: 'inspect',
            files: request.paths.map((path) => ({ file: heights(path), source })),
            isCut: false,
          };
        case 'preview': {
          const size = { utmZone: 34, widthM: 8704, heightM: 11_264 };
          const cost = { packBytes: 100, workBytes: 1000, seconds: 5 };
          const costs = { exact: cost, smaller: cost, originalBytes: 10 };
          const plan = cut && { exact: [cut], smaller: [cut] };
          return { kind: 'preview', size: cut ? null : { ...size, ...costs }, plan, picture: null };
        }
        case 'gather':
          mkdirSync(request.workDir, { recursive: true });
          return {
            kind: 'gather',
            gathered: {
              ...{ ground: [], surface: [], canopy: [], pictures: [], cover: [] },
              features: { path: 'features.gpkg', layers: {} },
            },
          };
        case 'look-at-join':
          return { kind: 'look-at-join', size: null, picture: null };
        case 'inspect-kept':
          return {
            kind: 'inspect-kept',
            kept: {
              files: [
                {
                  file: heights('/pack/originals/0/north.tif'),
                  source,
                  originals: [],
                  role: 'surface',
                },
              ],
              answers: {
                area,
                verticalDatum: 'EPSG:5716',
                verticalErrorMm: 300,
                buildingHeights: null,
              },
            },
          };
        case 'inspect-again': {
          // The copy that says where the file lies.
          const own = { ownPath: request.file.path, said: request.answer };
          const file = { ...heights('/tmp/copy.vrt'), ...own };
          return { kind: 'inspect', files: [{ file, source }], isCut: false };
        }
        case 'build':
        case 'patch':
        case 'overview':
        case 'join':
          return answer(request, signal);
        case 'sheet-view':
        case 'sheet-build':
          throw new Error('no sheets here');
      }
    },
    gdal: () => Promise.resolve(null),
    kernelsFile: '',
    geoidFile: '',
    decodersFile: '',
    packsFolder,
    filesFolder: join(packsFolder, '.new-pack-files'),
    folderOf: () => Promise.resolve(null),
    addFolder: () => Promise.resolve(),
    addPack: (folder) => Promise.resolve(added.push(folder)),
    tell: () => undefined,
    report: (code) => void reported.push(code),
    turn: { isTaken: false },
    now: () => Date.UTC(2026, 11, 25),
    freeBytes: () => Promise.resolve(disk.free),
  });
  const build = async () => {
    const files = await maker.add(['/home/a planner/maps/north.tif'], [1]);
    if (!files.ok) throw new Error(files.error);
    const layers = [{ name: 'FRAME', shapes: 'wood' as const }];
    if (cut) await maker.answer(1, answerOf({ crs: null, shapes: null, layers }));
    return maker.build({
      name: 'North',
      area,
      files: files.value.files.map(({ id }) => ({ id, source, role: 'ground' as const })),
      ...({ quality: 'exact', isKeepingFiles: true } as const),
      verticalDatum: 'EPSG:5716',
      verticalErrorMm: 2000,
      buildingHeights: { typicalMm: 8000, floorMm: 3000 },
      isPublishedError: false,
      sideM: cut?.sideM ?? null,
      rootId: null,
    });
  };
  const left = (): string[] => readdirSync(packsFolder).filter((name) => !name.endsWith('files'));
  return { maker, build, left, added, lookedFor, reported, disk, packsFolder };
}

test(
  'a finished pack gets its name in the library, and what a crash left there goes',
  { tags: ['format'] },
  async () => {
    const shelf = packShelf();
    onTestFinished(() => {
      shelf.remove();
    });
    const { maker, build, left, added, packsFolder } = harness((request) => {
      if (request.kind === 'build')
        cpSync(shelf.pack('north').folder, request.outDir, { recursive: true });
      return Promise.resolve({ kind: 'build' });
    });
    mkdirSync(join(packsFolder, '.building-0123'));
    const compared = {
      hasEveryPixel: null,
      heights: null,
      surface: null,
      originals: 0,
      leftOut: [],
      bytes: expect.any(Number) as number,
    };
    expect(await build()).toEqual({ ok: true, value: { outcome: 'built', item: 1, compared } });
    expect(left()).toHaveLength(1);
    expect(left()[0]).toMatch(/-[0-9a-f]{16}\.tpack$/);
    expect(added).toEqual([join(packsFolder, left()[0] ?? '')]);
    // The files that a pack kept take the place of those that were there, under numbers of their own.
    expect(await maker.addKept('/pack')).toMatchObject({
      value: {
        files: [
          {
            file: { id: 2, name: 'north.tif' },
            role: 'surface',
            crs: null,
            shapes: null,
            layers: [],
          },
        ],
        answers: { area, verticalDatum: 'EPSG:5716', verticalErrorMm: 300, buildingHeights: null },
      },
    });
    // A file that was taken off the list is forgotten: added again it is a new one.
    const again = await maker.add(['/home/a planner/maps/north.tif'], []);
    expect(again.ok && again.value.files.map(({ id }) => id)).toEqual([3]);
  },
);

test(
  'a failure, a full disk and a stop leave nothing behind and say why, without a path',
  { tags: ['format'] },
  async () => {
    const begun = Promise.withResolvers<boolean>();
    let mode: 'refuse' | 'wait' = 'refuse';
    const made = harness(async (request, signal) => {
      mkdirSync(request.workDir, { recursive: true });
      writeFileSync(join(request.workDir, 'dem_utm.tif'), 'half');
      if (mode === 'wait') {
        begun.resolve(true);
        await new Promise((resolve) => {
          signal.addEventListener('abort', resolve);
        });
      }
      const message = `gdalwarp failed (1)\nERROR 1: ${request.workDir}/dem_utm.tif, /home/a planner/maps/north.tif: bad`;
      return { kind: 'refused', code: 'pack.gdal-failed', message };
    });
    const { build, left, maker, disk, reported, packsFolder } = made;
    const details = 'pack.gdal-failed\ngdalwarp failed (1)\nERROR 1: dem_utm.tif, north.tif: bad';
    expect(await build()).toEqual({
      ok: true,
      value: { outcome: 'failed', code: 'failed', details },
    });
    expect(left()).toEqual([]);

    disk.free = 1000;
    await maker.cancel(true);
    expect(await build()).toMatchObject({ value: { outcome: 'failed', code: 'no-space' } });
    disk.free = 1e12;
    mode = 'wait';
    await maker.cancel(true);
    const stopped = build();
    await begun.promise;
    // Another pack of the library waits for its turn, joined or not.
    const second = await maker.join([], { name: 'Joined', area });
    expect(second).toMatchObject({ value: { code: 'busy' } });
    await maker.cancel(true);
    expect(await stopped).toEqual({ ok: false, error: 'cancelled' });
    expect(left()).toEqual([]);
    expect(existsSync(join(packsFolder, '.new-pack-files'))).toBe(false);
    expect(reported).toEqual(['failed', 'no-space', 'busy']);
  },
);

test(
  'the packs of a large area are built once each, also after a stop, a failure and a restart',
  { tags: ['format'] },
  async () => {
    const shelf = packShelf();
    onTestFinished(() => {
      shelf.remove();
    });
    const parts = [1, 2, 3].map(() => ({ box: area, frame: aPackManifest().frame }));
    const cost = { packBytes: 100, workBytes: 1000, seconds: 5 };
    const cut = { sideM: 51_200, isEveryCell: true, parts, emptyParts: 1, cost, originalBytes: 10 };
    const asked: number[] = [];
    let breaking = 0;
    let overviews = 0;
    let onPart: (part: number) => void = () => undefined;
    const answer = (request: BuilderRequest): Promise<BuilderReply> => {
      if (request.kind === 'overview') {
        const { folder, manifest } = shelf.overview('north');
        writeManifest(folder, { ...manifest, area: request.area });
        cpSync(folder, request.outDir, { recursive: true });
        overviews += 1;
        return Promise.resolve({ kind: 'overview' });
      }
      const of = request.kind === 'build' ? request.wishes.part?.area : undefined;
      if (request.kind !== 'build' || of === undefined) throw new Error('only packs of an area');
      asked.push(of.part);
      if (of.part === breaking) {
        return Promise.resolve({ kind: 'refused', code: 'pack.gdal-failed', message: '' });
      }
      const contentHash = String(of.part).repeat(64);
      const { folder } = shelf.pack(String(of.part), {
        contentHash,
        manifest: { schemaVersion: 4, area: of },
      });
      cpSync(folder, request.outDir, { recursive: true });
      onPart(of.part);
      return Promise.resolve({ kind: 'build' });
    };

    const first = harness(answer, cut);
    onPart = (part) => {
      if (part === 2) void first.maker.cancel(false);
    };
    expect(await first.build()).toEqual({ ok: false, error: 'cancelled' });
    onPart = () => undefined;
    expect(asked).toEqual([1, 2]);

    // The application starts anew: the area is there with the pack that was finished.
    const second = harness(answer, cut, first.packsFolder);
    const { areas } = await second.maker.unfinished();
    expect(areas).toMatchObject([{ name: 'North', built: 1, parts: 3 }]);
    const resumed = await second.maker.resume(areas[0]?.id ?? '');
    // Only its own files are looked for: others that were chosen and taken off again take no place.
    expect(second.lookedFor).toEqual([['/home/a planner/maps/north.tif']]);
    expect(resumed).toMatchObject({
      value: {
        files: [{ role: 'ground', layers: [{ name: 'FRAME', shapes: 'wood' }] }],
        answers: { area, sideM: 51_200, quality: 'exact' },
      },
    });
    breaking = 2;
    const failed = [{ part: 2, code: 'failed', details: 'pack.gdal-failed\n' }];
    expect(await second.build()).toMatchObject({
      value: { outcome: 'area', parts: 3, items: [1, 2], hasOverview: false, failed },
    });
    breaking = 0;
    // The coarse map of the area comes last, once all of its packs are there.
    expect(overviews).toBe(0);
    expect(await second.build()).toMatchObject({
      value: { items: { length: 3 }, hasOverview: true, failed: [] },
    });
    expect(overviews).toBe(1);
    expect(asked).toEqual([1, 2, 2, 3, 2]);
    expect(await second.maker.unfinished()).toEqual({ areas: [] });
  },
);

test('no folder of a path reaches the window', { tags: ['security'] }, () => {
  const known = ['C:\\Users\\A Planner\\maps'];
  expect(withoutPaths('ERROR 4: C:\\Users\\A Planner\\maps\\n.tif: `D:/x/y/z.shp`', known)).toBe(
    'ERROR 4: n.tif: `z.shp`',
  );
  expect(withoutPaths('/tmp/a/b.tif, line 3/4 of 10', [])).toBe('b.tif, line 3/4 of 10');
});
