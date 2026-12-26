/**
 * "New pack from files" in main: the files of the person, their preview and the build of a pack
 * (M2 plan 1.6, T26).
 *
 * @remarks
 * Owns: the numbers that stand for files, the temporary folders and their removal, the free space, one
 * build at a time, the final place of a pack and why a build failed.
 * Does not own: the order of the packs of a large area (`area-build.ts`), reading files and building
 * (`builder-entry.ts`, asked through `builder-call.ts`), the dialogs and channels
 * (`../ipc/handlers/new-pack.ts`) or the library (`../storage/`).
 * Runs in: Electron main.
 *
 * SECURITY: paths stay in main. What a program said reaches the window without them (`builder-call.ts`).
 *
 * INVARIANT: a folder named `*.tpack` appears only when the whole pack is on the disk and verified: it is
 * built below a temporary folder on the same disk and renamed. A failure, a stop and a quit remove that
 * folder; one that a crash left behind is removed by the next build into the same library folder.
 */
import { randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { err, ok, parsePackManifest, type PackManifest, type Result } from '@miltiadis/domain';
import type {
  AreaCut,
  FileAnswer,
  GatheredFiles,
  HeightsFile,
  InspectedFile,
  PackWishes,
  SourceText,
} from '@miltiadis/packs';
import type { RequestOf, ResponseOf } from '../../ipc-contract/define-channel.ts';
import type { packsAddHeights } from '../../ipc-contract/packs.ts';
import {
  MAX_FILES,
  type BuildFailureCode,
  type Compared,
  type newPackAddDropped,
  type newPackAddKept,
  type newPackBuild,
  type newPackJoin,
  type newPackResume,
  type newPackUnfinished,
  type NewPackFile,
  type newPackLookAtJoin,
  type NewPackDrawing,
  type NewPackHeights,
  type newPackPreview,
  type NewPackProgress,
} from '../../ipc-contract/new-pack.ts';
import { folderNameOf } from '../packs/unpack-pack.ts';
import type { ShelfPlace } from '../packs/beside-pack.ts';
import { parseAnyManifest } from '../packs/any-manifest.ts';
import { areaFolderOf, areaIdOf, buildArea, finishedOf, type PartAnswer } from './area-build.ts';
import {
  createBuilderCall,
  FULL_BYTES,
  systemFreeBytes,
  withoutPaths,
  type BuilderCall,
  type BuilderCallDeps,
  type MakerFault,
} from './builder-call.ts';
import type { BuilderTask, PlacedPack } from './builder-messages.ts';
import { keyOf } from './file-key.ts';
import { createUnfinishedAreas } from './unfinished-areas.ts';

/** Why a call gave nothing: as for every maker, or files of an area that is gone on with are not there. */
export type PackFault = MakerFault | 'files-missing';

type AnyAnswer = ResponseOf<typeof newPackBuild>;
type BuildAnswer = ResponseOf<typeof newPackJoin>;
type FailedAnswer = Extract<BuildAnswer, { outcome: 'failed' }>;
interface AddedAnswer {
  readonly outcome: 'added';
  readonly patchId: string;
}
/** What a planner's files are made into; the heights of buildings are always said. */
type WholeWishes = PackWishes & Required<Pick<PackWishes, 'buildingHeights'>>;
type HeightsRequest = RequestOf<typeof packsAddHeights>;

/** What the maker needs. */
export interface PackMakerDeps extends BuilderCallDeps {
  readonly kernelsFile: string;
  /** The geoid EGM96, for heights that count from the ellipsoid. */
  readonly geoidFile: string;
  /** The application's own library folder. */
  readonly packsFolder: string;
  /** The folder in it for what is read of the files. */
  readonly filesFolder: string;
  /** The path of a library folder; `null` when there is none with this number. */
  readonly folderOf: (rootId: number) => Promise<string | null>;
  /** Shared by the makers that put packs into the library: one is built at a time. */
  readonly turn: { isTaken: boolean };
  /** Adds the folder of a large area to the library, so that its packs belong together there. */
  readonly addFolder: (folder: string) => Promise<void>;
  /** Adds a finished pack to the library and gives its number. */
  readonly addPack: (folder: string) => Promise<number>;
  readonly tell: (progress: NewPackProgress) => void;
  /** Hears of a failed build: a code without a path. */
  readonly report: (code: string) => void;
  /** The wall clock, Unix epoch milliseconds. */
  readonly now: () => number;
  /** The free bytes of the disk of a folder; the system's answer when left out. */
  readonly freeBytes?: (folder: string) => Promise<number>;
}

/** What the handlers and the end of the application call. */
export interface PackMaker {
  /** Reads the files at `paths`; of those of before only the numbers in `kept` stay. */
  readonly add: (
    paths: readonly string[],
    kept: readonly number[],
  ) => Promise<Result<ResponseOf<typeof newPackAddDropped>, PackFault>>;
  /** Reads the files that the pack in `packDir` kept; those that were there before are forgotten. */
  readonly addKept: (
    packDir: string,
  ) => Promise<Result<ResponseOf<typeof newPackAddKept>, PackFault>>;
  /** Reads the file with this number again, with what the person says of it. */
  readonly answer: (
    id: number,
    answer: FileAnswer,
  ) => Promise<Result<{ readonly file: NewPackFile }, PackFault>>;
  readonly preview: (
    request: RequestOf<typeof newPackPreview>,
  ) => Promise<Result<ResponseOf<typeof newPackPreview>, PackFault>>;
  readonly build: (
    request: RequestOf<typeof newPackBuild>,
  ) => Promise<Result<AnyAnswer, PackFault>>;
  /** The large areas that are not finished. */
  readonly unfinished: () => Promise<ResponseOf<typeof newPackUnfinished>>;
  /** Reads the files of an unfinished area again; those that were there before are forgotten. */
  readonly resume: (id: string) => Promise<Result<ResponseOf<typeof newPackResume>, PackFault>>;
  /** Forgets an unfinished area. Its packs stay. */
  readonly forgetArea: (id: string) => Promise<void>;
  /** What a pack joined from `packs` would be; `used` are places in that list. */
  readonly lookAtJoin: (
    packs: readonly PlacedPack[],
    request: Pick<RequestOf<typeof newPackLookAtJoin>, 'area' | 'picture'>,
  ) => Promise<Result<ResponseOf<typeof newPackLookAtJoin>, PackFault>>;
  /** Joins `packs` into a new one in the application's own library folder. */
  readonly join: (
    packs: readonly PlacedPack[],
    request: Pick<RequestOf<typeof newPackJoin>, 'area' | 'name'>,
  ) => Promise<Result<BuildAnswer, PackFault>>;
  /**
   * Cuts heights for the pack in `packDir` out of the files and puts them where `makePlace` says, which is
   * asked once nothing else is being built; null when the pack can take no more.
   */
  readonly addHeights: (
    packDir: string,
    makePlace: () => Promise<ShelfPlace | null>,
    request: HeightsRequest,
  ) => Promise<Result<AddedAnswer | FailedAnswer, PackFault>>;
  /** Stops what is under way; with `forget` the files are forgotten too. Resolves when it is over. */
  readonly cancel: (forget: boolean) => Promise<void>;
}

/** Where a pack is built. */
type BuildFolders = Omit<Extract<BuilderTask, { kind: 'build' }>, 'kind' | 'wishes'>;
/** A pack that goes into a library folder. */
interface LibraryBuild {
  readonly asked: (folders: BuildFolders) => Extract<BuilderTask, { kind: 'build' | 'join' }>;
  /** The files whose folders a message may name. */
  readonly known: readonly InspectedFile[];
  /** The files that the pack was to keep and does not. */
  readonly leftOut: readonly InspectedFile[];
  readonly signal: AbortSignal;
  /** Hears how far the build is; the window when left out. */
  readonly tell?: PackMakerDeps['tell'];
}

/** The overview of a large area that is to be made. */
interface OverviewJob {
  readonly asked: PackWishes;
  readonly gathered: GatheredFiles;
  readonly area: { readonly id: string; readonly name: string };
}

type KeptFile = ResponseOf<typeof newPackAddKept>['files'][number];

const BUILDING = '.building-';
/** Where the application remembers the large areas that are not finished. */
const UNFINISHED = '.unfinished-areas';
/** Left free beside what a build is estimated to need. */
const SPARE_BYTES = 256 * 1024 * 1024;

/** What gives the heights of `file`. */
function givenBy({ points, shapes }: HeightsFile): NewPackHeights['from'] {
  if (points !== undefined) return points.isEstimate ? 'laser-unmarked' : 'laser';
  if (shapes === undefined) return 'cells';
  return shapes.written.facts.isLines ? 'lines' : 'points';
}

/** The heights among `files`, those that drawings give included. */
const heightsIn = (files: readonly InspectedFile[]): HeightsFile[] =>
  files
    .flatMap((file): readonly InspectedFile[] => (file.kind === 'drawing' ? file.gives : [file]))
    .filter((file): file is HeightsFile => file.kind === 'heights');

function heightFactsOf(file: HeightsFile): Omit<NonNullable<NewPackDrawing['heights']>, 'box'> {
  const { crs, cellMm, minM, maxM, isSampled, verticalDatum, known, points, shapes } = file;
  return {
    ...{ crs, cellMm, minM, maxM, verticalDatum, from: givenBy(file) },
    isSampled: isSampled ?? false,
    verticalErrorMm: known?.verticalErrorMm ?? null,
    foundErrorMm: points?.errorMm ?? shapes?.errorMm ?? null,
  };
}

/** What the person said of a file, as the window holds it. */
const saidOf = ({ said }: InspectedFile): Pick<KeptFile, 'crs' | 'shapes' | 'layers'> => ({
  ...{ crs: said?.crs ?? null, shapes: said?.shapes ?? null },
  layers: Object.entries(said?.layers ?? {}).map(([name, shapes]) => ({ name, shapes })),
});

/** What the window or a file of the application holds of it, as the builder takes it. */
export function answerOf({
  crs,
  shapes,
  layers,
}: Pick<KeptFile, 'crs' | 'shapes' | 'layers'>): FileAnswer {
  const ofLayers = Object.fromEntries(layers.map((layer) => [layer.name, layer.shapes]));
  return { crs, shapes, ...(layers.length > 0 ? { layers: ofLayers } : {}) };
}

const describe = (id: number, file: InspectedFile, source: SourceText): NewPackFile => {
  const facts = { id, name: file.shownName };
  const usable = { ...facts, source };
  switch (file.kind) {
    case 'unusable':
      return {
        ...{ kind: file.kind, ...facts, reason: file.reason, mayBe: [...file.mayBe] },
        others: file.spare?.others ?? 0,
      };
    case 'features': {
      const { isOpenStreetMap, box } = file;
      return {
        ...usable,
        kind: file.kind,
        box: [...box],
        isOpenStreetMap,
        holds: [...file.holds],
        buildings: file.buildings,
        mayBe: [...file.mayBe],
        leftOut: [...file.leftOut],
      };
    }
    case 'picture':
      return {
        ...usable,
        kind: file.kind,
        box: [...file.box],
        crs: file.crs,
        cellMm: file.cellMm,
      };
    case 'cover': {
      const { kind, box, crs, cellMm, map } = file;
      return { ...usable, kind, box: [...box], crs, cellMm, map };
    }
    case 'heights':
      return {
        ...{ kind: file.kind, ...usable, box: [...file.box] },
        ...heightFactsOf(file),
        mayBe: [...(file.mayBe ?? [])],
      };
    case 'drawing': {
      const [heights] = heightsIn([file]);
      const buildings = file.gives.find((part) => part.kind === 'features' && part.buildings);
      return {
        ...{ kind: file.kind, ...usable, box: [...file.box], crs: file.crs },
        layers: file.layers.map(({ mayBe, ...layer }) => ({ ...layer, mayBe: [...mayBe] })),
        heights:
          heights === undefined ? null : { box: [...heights.box], ...heightFactsOf(heights) },
        buildings: buildings?.kind === 'features' ? buildings.buildings : null,
      };
    }
  }
};

/** A way to cut an area, as the window learns it. */
const shownCut = ({ parts, cost, ...cut }: AreaCut) => ({
  ...cut,
  ...cost,
  frames: parts.map(({ frame }) => frame),
});

/** The file that the person chose; `path` may be a copy that says where it lies. */
const ownPathOf = ({ path, ownPath }: InspectedFile): string => ownPath ?? path;

/** What a finished pack in `folder` says of itself beside its files. */
async function comparedWith(
  { sources, quality, layers, originals }: PackManifest,
  folder: string,
  leftOut: string[],
): Promise<Compared> {
  const entries = await readdir(folder, { recursive: true, withFileTypes: true });
  const sizes = await Promise.all(
    entries
      .filter((entry) => entry.isFile())
      .map(async ({ parentPath, name }) => (await stat(join(parentPath, name))).size),
  );
  const worst = (ofSurface: boolean): Compared['heights'] => {
    const differences = sources.flatMap(({ id, difference }) =>
      (id === 'dsm') === ofSurface ? (difference ?? []) : [],
    );
    if (differences.length === 0) return null;
    return {
      p95Mm: Math.max(...differences.map(({ p95Mm }) => p95Mm)),
      largestMm: Math.max(...differences.map(({ largestMm }) => largestMm)),
    };
  };
  return {
    bytes: sizes.reduce((sum, size) => sum + size, 0),
    hasEveryPixel: layers.some(({ key }) => key === 'imagery') ? quality === 'exact' : null,
    heights: worst(false),
    surface: worst(true),
    originals: originals.length,
    leftOut,
  };
}

/** The codes of the builder that have words of their own in the window. */
const FAILURES: Readonly<Record<string, BuildFailureCode>> = {
  'pack.no-space': 'no-space',
  'pack.datums-apart': 'datums-apart',
  'pack.extent-too-large': 'too-large',
  'pack.extent-out-of-zone': 'too-large',
  'pack.no-heights': 'no-heights',
  'patch.outside': 'no-heights',
  'pack.gdal-missing': 'tools-missing',
  'pack.gdal-too-old': 'tools-missing',
};

/** Makes a maker: the application has one for new packs and one for heights that are added. */
export function createPackMaker(deps: PackMakerDeps): PackMaker {
  const { packsFolder, filesFolder, turn } = deps;
  const call = createBuilderCall(deps);
  const send: BuilderCall = (task, signal, tell = deps.tell) => call(task, signal, tell);
  const freeBytes = deps.freeBytes ?? systemFreeBytes;
  const files = new Map<number, { file: InspectedFile; source: SourceText }>();
  /** What the person chose, from which the files came; null where a pack kept them. */
  let paths: string[] | null = [];
  const areas = createUnfinishedAreas(join(packsFolder, UNFINISHED));
  let lastId = 0;
  let stop = new AbortController();
  /** What is under way: a cancel waits for it, so that nothing writes where it cleans up. */
  const running = new Set<Promise<unknown>>();
  /** Files that a crash left behind are removed before the first of this run are added. */
  let cleaned: Promise<void> | null = null;

  const track = async <T>(work: Promise<T>): Promise<T> => {
    running.add(work);
    try {
      return await work;
    } finally {
      running.delete(work);
    }
  };

  const chosen = (ids: readonly number[]): InspectedFile[] =>
    ids.flatMap((id) => {
      const found = files.get(id);
      return found === undefined ? [] : [found.file];
    });

  /** The library folder of `rootId`, made when it is the application's own. */
  async function libraryFolder(rootId: number | null): Promise<string | null> {
    if (rootId !== null) return deps.folderOf(rootId);
    await mkdir(packsFolder, { recursive: true });
    return packsFolder;
  }

  const failed = (code: BuildFailureCode, details: string): Result<FailedAnswer, PackFault> => {
    deps.report(code);
    return ok({ outcome: 'failed', code, details });
  };

  /** Why the builder refused; `folders` are those that its message may name, the first the one to write in. */
  async function refusal(
    { code, message }: { readonly code: string; readonly message: string },
    folders: readonly [string, ...string[]],
    used: readonly InspectedFile[],
  ): Promise<Result<FailedAnswer, PackFault>> {
    const isFull = (await freeBytes(folders[0])) < FULL_BYTES;
    const known = [
      ...folders,
      ...used.flatMap((file) => [dirname(file.path), dirname(ownPathOf(file))]),
    ];
    const details = `${code}\n${withoutPaths(message, known)}`;
    return failed(isFull ? 'no-space' : (FAILURES[code] ?? 'failed'), details);
  }

  async function patchInto(
    packDir: string,
    { id: patchId, temporary, keep }: ShelfPlace,
    request: HeightsRequest,
    signal: AbortSignal,
  ): Promise<Result<AddedAnswer | FailedAnswer, PackFault>> {
    const used = heightsIn(chosen(request.files));
    const { name, source, acquiredOn, verticalDatum, verticalErrorMm, isPublishedError } = request;
    const outDir = join(temporary, 'patch');
    try {
      const reply = await send(
        {
          kind: 'patch',
          workDir: join(temporary, 'work'),
          outDir,
          kernelsFile: deps.kernelsFile,
          geoidFile: deps.geoidFile,
          packDir,
          wishes: {
            patchId,
            name,
            source,
            acquiredOn,
            verticalDatum,
            verticalErrorMm,
            files: used,
            verticalErrorBasis: isPublishedError ? 'le90-converted' : 'declared-by-user',
          },
        },
        signal,
      );
      if (!reply.ok) return reply;
      if (reply.value.kind === 'refused') {
        return await refusal(reply.value, [temporary, packDir], used);
      }
      if (reply.value.kind !== 'patch') return failed('failed', reply.value.kind);
      await keep(outDir);
      return ok({ outcome: 'added', patchId });
    } finally {
      await rm(temporary, { recursive: true, force: true, maxRetries: 5 });
    }
  }

  async function buildInto(
    library: string,
    request: RequestOf<typeof newPackBuild>,
    signal: AbortSignal,
  ): Promise<Result<AnyAnswer, PackFault>> {
    const entries = request.files.flatMap(({ id, source, role }) => {
      const file = files.get(id)?.file;
      return file === undefined || file.kind === 'unusable' ? [] : [{ file, source, role }];
    });
    const { area, name, quality, isKeepingFiles, sideM } = request;
    const used = entries.map(({ file }) => file);
    const wishes: WholeWishes = {
      name,
      box: area,
      quality,
      isKeepingFiles,
      buildingHeights: request.buildingHeights,
      verticalDatum: request.verticalDatum,
      verticalErrorMm: request.verticalErrorMm,
      verticalErrorBasis: request.isPublishedError ? 'le90-converted' : 'declared-by-user',
      builtOn: today(),
      files: entries,
    };
    // Asked first, so that a full disk is said in a second and not after minutes.
    const looked = await send(
      {
        kind: 'preview',
        workDir: filesFolder,
        files: entries.filter(({ role }) => role !== 'canopy').map(({ file }) => file),
        trees: entries.filter(({ role }) => role === 'canopy').map(({ file }) => file),
        area,
        picture: null,
      },
      signal,
    );
    if (!looked.ok) return looked;
    if (looked.value.kind === 'preview') {
      const { size, plan } = looked.value;
      if (sideM !== null) {
        const cut = plan?.[quality].find((each) => each.sideM === sideM);
        return cut === undefined
          ? failed('failed', 'the cut is not known')
          : areaInto(library, wishes, cut, signal);
      }
      if (size === null) return failed('no-heights', '');
      const kept = isKeepingFiles ? size.originalBytes : 0;
      const needed = size[quality].workBytes + kept + SPARE_BYTES;
      if ((await freeBytes(library)) < needed) return failed('no-space', '');
    }

    return intoLibrary(library, {
      known: used,
      leftOut: isKeepingFiles ? used.filter(({ isList = false }) => isList) : [],
      signal,
      asked: (folders) => ({ kind: 'build', ...folders, wishes }),
    });
  }

  const keyOfRead = (file: InspectedFile): string =>
    keyOf({ path: ownPathOf(file), shownName: file.shownName }, filesFolder);

  /** Builds the packs of a large area into a folder of their own below `library`. */
  async function areaInto(
    library: string,
    wishes: WholeWishes,
    cut: AreaCut,
    signal: AbortSignal,
  ): Promise<Result<AnyAnswer, PackFault>> {
    const { sideM } = cut;
    const id = await areaIdOf(wishes, sideM, keyOfRead);
    const known = wishes.files.map(({ file }) => file);
    // An area that was begun goes on in its folder, whichever is chosen now.
    const folder = (await areas.get(id))?.folder ?? join(library, areaFolderOf(wishes.name, id));
    await mkdir(folder, { recursive: true });
    await deps.addFolder(folder);
    if (paths !== null) {
      const {
        name,
        box,
        verticalDatum,
        verticalErrorMm,
        quality = 'smaller',
        buildingHeights,
      } = wishes;
      await areas.put({
        version: 1,
        id,
        folder,
        parts: cut.parts.length,
        name,
        area: [...box],
        verticalDatum,
        verticalErrorMm,
        isPublishedError: wishes.verticalErrorBasis === 'le90-converted',
        quality,
        isKeepingFiles: wishes.isKeepingFiles ?? false,
        buildingHeights,
        sideM,
        paths,
        files: wishes.files.map(({ file, source, role = 'ground' }) => ({
          key: keyOfRead(file),
          source,
          role,
          ...saidOf(file),
        })),
      });
    }
    const built = await buildArea(
      { id, folder, wishes, cut },
      {
        tell: deps.tell,
        itemOf: deps.addPack,
        hasRoom: async (at, bytes) => (await freeBytes(at)) >= bytes + SPARE_BYTES,
        async gather(asked, workDir) {
          const { geoidFile } = deps;
          const frames = cut.parts.map(({ frame }) => frame);
          const reply = await send(
            { kind: 'gather', workDir, geoidFile, wishes: asked, frames },
            signal,
          );
          if (!reply.ok) return reply;
          if (reply.value.kind === 'gather') return ok(reply.value.gathered);
          if (reply.value.kind !== 'refused') return err('failed');
          const why = await refusal(reply.value, [library, folder], known);
          return why.ok ? err(why.value) : why;
        },
        build: (into, asked, gathered, tell) => partInto(into, asked, gathered, tell, signal),
        overview: (into, asked, gathered, area) =>
          overviewInto(into, { asked, gathered, area }, signal),
      },
    );
    // Where only packs without heights are missing, nothing is left to do.
    if (built.ok && built.value.failed.every(({ code }) => code === 'no-heights')) {
      await areas.remove(id);
    }
    return built;
  }

  /** Builds one pack of a large area. */
  async function partInto(
    folder: string,
    wishes: PackWishes,
    gathered: GatheredFiles,
    tell: PackMakerDeps['tell'],
    signal: AbortSignal,
  ): Promise<Result<PartAnswer, PackFault>> {
    const built = await intoLibrary(folder, {
      known: wishes.files.map(({ file }) => file),
      leftOut: [],
      signal,
      tell,
      asked: (folders) => ({ kind: 'build', ...folders, wishes, gathered }),
    });
    if (!built.ok || built.value.outcome === 'failed')
      return built as Result<PartAnswer, PackFault>;
    const { item, compared } = built.value;
    return ok({ outcome: 'built', item, bytes: compared.bytes });
  }

  /** Makes the overview of a large area. The packs are what counts, so a failure of it is only reported. */
  async function overviewInto(
    folder: string,
    { asked, gathered, area }: OverviewJob,
    signal: AbortSignal,
  ): Promise<Result<boolean, PackFault>> {
    return inTemporary(folder, async (temporary) => {
      const outDir = join(temporary, 'overview.tpack');
      const workDir = join(temporary, 'work');
      const reply = await send(
        { kind: 'overview', workDir, outDir, wishes: asked, gathered, area },
        signal,
      );
      if (!reply.ok) return reply;
      const manifest =
        reply.value.kind === 'overview'
          ? parseAnyManifest(await readFile(join(outDir, 'manifest.json')))
          : null;
      if (manifest?.ok !== true) {
        deps.report('overview');
        return ok(false);
      }
      const own = join(folder, folderNameOf(manifest.value));
      await rename(outDir, own);
      await deps.addPack(own);
      return ok(true);
    });
  }

  /** The date of the wall clock, as a pack has it. */
  const today = (): string => new Date(deps.now()).toISOString().slice(0, 10);

  /** Has a pack built below a temporary folder of `library` and gives it its place there. */
  async function intoLibrary(
    library: string,
    { asked, known, leftOut, signal, tell }: LibraryBuild,
  ): Promise<Result<BuildAnswer, PackFault>> {
    return inTemporary(library, async (temporary) => {
      const outDir = join(temporary, 'pack.tpack');
      const request = asked({
        workDir: join(temporary, 'work'),
        outDir,
        kernelsFile: deps.kernelsFile,
        geoidFile: deps.geoidFile,
      });
      const reply = await send(request, signal, tell);
      if (!reply.ok) return reply;
      if (reply.value.kind === 'refused') {
        return await refusal(reply.value, [library, temporary], known);
      }
      if (reply.value.kind !== request.kind) return failed('failed', reply.value.kind);
      const manifest = parsePackManifest(await readFile(join(outDir, 'manifest.json')));
      if (!manifest.ok) return failed('failed', manifest.error.code);
      const folder = join(library, folderNameOf(manifest.value));
      // The same files, area and name give the same pack: the one that is there stays.
      await rename(outDir, folder).catch((error: unknown) => {
        if (!(error instanceof Error && 'code' in error)) throw error;
        if (!['ENOTEMPTY', 'EEXIST', 'EPERM'].includes(String(error.code))) throw error;
      });
      const names = leftOut.map(({ shownName }) => shownName);
      const compared = await comparedWith(manifest.value, folder, names);
      return ok({ outcome: 'built', item: await deps.addPack(folder), compared });
    });
  }

  /** Runs `work` with a new folder below `library`, which goes at the end with all that is left in it. */
  async function inTemporary<T>(
    library: string,
    work: (temporary: string) => Promise<T>,
  ): Promise<T> {
    for (const left of await readdir(library)) {
      // One pack is built at a time, so this is what a crash left behind.
      if (left.startsWith(BUILDING))
        await rm(join(library, left), { recursive: true, force: true });
    }
    const temporary = join(library, `${BUILDING}${randomUUID().slice(0, 8)}`);
    try {
      return await work(temporary);
    } finally {
      await rm(temporary, { recursive: true, force: true, maxRetries: 5 });
    }
  }

  /** Runs `work` when no other pack is being built. */
  async function inTurn<T>(
    work: () => Promise<Result<T | FailedAnswer, PackFault>>,
  ): Promise<Result<T | FailedAnswer, PackFault>> {
    if (turn.isTaken) return failed('busy', '');
    turn.isTaken = true;
    try {
      return await track(work());
    } finally {
      turn.isTaken = false;
    }
  }

  /** Reads what the person chose, or `only` the files with these keys of it, and gives each file its number. */
  async function readChosen(
    chosenPaths: readonly string[],
    only: readonly string[] | null = null,
  ): Promise<Result<ResponseOf<typeof newPackAddDropped>, PackFault>> {
    const { signal } = stop;
    cleaned ??= rm(filesFolder, { recursive: true, force: true });
    await cleaned;
    const reply = await send(
      {
        kind: 'inspect',
        workDir: join(filesFolder, randomUUID().slice(0, 8)),
        paths: chosenPaths,
        known: [...files.values()].map(({ file }) => ownPathOf(file)),
        mostFiles: MAX_FILES - files.size,
        only,
      },
      signal,
    );
    if (!reply.ok) return reply;
    if (reply.value.kind !== 'inspect') return err('failed');
    paths = paths && [...new Set([...paths, ...chosenPaths])];
    const added: NewPackFile[] = [];
    for (const { file, source } of reply.value.files) {
      // The same file twice is one file and keeps its number.
      const known = [...files].find(([, entry]) => ownPathOf(entry.file) === ownPathOf(file))?.[0];
      const id = known ?? (lastId += 1);
      files.set(id, { file, source });
      added.push(describe(id, file, source));
    }
    return ok({ files: added, isCut: reply.value.isCut });
  }

  /** Reads the file with this number again, with what the person says of it. */
  async function answered(
    id: number,
    answer: FileAnswer,
  ): Promise<Result<{ file: NewPackFile }, PackFault>> {
    const known = files.get(id);
    if (known === undefined) return err('failed');
    const { shownName } = known.file;
    const reply = await send(
      {
        kind: 'inspect-again',
        answer,
        workDir: join(filesFolder, randomUUID().slice(0, 8)),
        file: { path: ownPathOf(known.file), shownName },
      },
      stop.signal,
    );
    if (!reply.ok) return reply;
    const read = reply.value.kind === 'inspect' ? reply.value.files[0] : undefined;
    if (read === undefined) return err('failed');
    files.set(id, read);
    return ok({ file: describe(id, read.file, read.source) });
  }

  /** Reads the files of an unfinished area again, with what was said of them when it was begun. */
  async function resumed(id: string): Promise<Result<ResponseOf<typeof newPackResume>, PackFault>> {
    const area = await areas.get(id);
    if (area === null) return err('failed');
    files.clear();
    paths = [];
    const keys = area.files.map(({ key }) => key);
    const read = await readChosen(area.paths, keys);
    if (!read.ok) return read;
    const kept: ResponseOf<typeof newPackResume>['files'] = [];
    for (const [number, { file }] of [...files]) {
      const known = area.files.find(({ key }) => key === keyOfRead(file));
      if (known === undefined) {
        // The person had taken it off the list.
        files.delete(number);
        continue;
      }
      const { crs, role, source, layers } = known;
      const { shapes } = known;
      if (crs !== null || shapes !== null || layers.length > 0) {
        const again = await answered(number, answerOf(known));
        if (!again.ok) return again;
      }
      const now = files.get(number)?.file ?? file;
      kept.push({ file: describe(number, now, source), role, crs, shapes, layers });
    }
    // Without all of its files the area would become another one.
    if (kept.length < area.files.length) return err('files-missing');
    return ok({
      files: kept,
      answers: {
        name: area.name,
        area: area.area,
        verticalDatum: area.verticalDatum,
        verticalErrorMm: area.verticalErrorMm,
        quality: area.quality,
        isKeepingFiles: area.isKeepingFiles,
        buildingHeights: area.buildingHeights,
        sideM: area.sideM,
      },
    });
  }

  return {
    unfinished: async () => {
      const found = await areas.list();
      const shown = found.slice(0, 100).map(async ({ id, name, folder, parts }) => ({
        id,
        name,
        built: (await finishedOf(folder, id)).parts.size,
        parts,
      }));
      return { areas: await Promise.all(shown) };
    },
    resume: (id) => track(resumed(id)),
    forgetArea: (id) => areas.remove(id),
    add(chosenPaths, kept) {
      for (const id of [...files.keys()]) if (!kept.includes(id)) files.delete(id);
      return track(readChosen(chosenPaths));
    },

    addKept: (packDir) =>
      track(
        (async () => {
          files.clear();
          paths = null;
          const reply = await send(
            {
              kind: 'inspect-kept',
              packDir,
              workDir: join(filesFolder, randomUUID().slice(0, 8)),
            },
            stop.signal,
          );
          if (!reply.ok) return reply;
          if (reply.value.kind !== 'inspect-kept') return err('failed');
          const { files: kept, answers } = reply.value.kept;
          const described = kept.slice(0, MAX_FILES).map(({ file, source, role }) => {
            const id = (lastId += 1);
            files.set(id, { file, source });
            return { file: describe(id, file, source), role, ...saidOf(file) };
          });
          return ok({ files: described, answers: { ...answers, area: [...answers.area] } });
        })(),
      ),

    answer: (id, answer) => track(answered(id, answer)),

    preview: ({ files: ids, trees, area, rootId, picture }) =>
      track(
        (async () => {
          const library = await libraryFolder(rootId);
          if (library === null) return err('failed');
          const used = chosen(ids);
          const heights = heightsIn(used);
          const reply = await send(
            {
              kind: 'preview',
              workDir: join(filesFolder, 'preview'),
              files: used,
              trees: chosen(trees),
              area,
              picture: picture === null ? null : { ...picture, files: heights },
            },
            stop.signal,
          );
          if (!reply.ok) return reply;
          if (reply.value.kind !== 'preview') return err('failed');
          const { size, plan, picture: drawn } = reply.value;
          return ok({
            size,
            cuts: plan && { exact: plan.exact.map(shownCut), smaller: plan.smaller.map(shownCut) },
            freeBytes: await freeBytes(library),
            picture: drawn,
          });
        })(),
      ),

    build: (request) =>
      inTurn(async () => {
        const library = await libraryFolder(request.rootId);
        if (library === null) return failed('failed', 'library folder missing');
        return buildInto(library, request, stop.signal);
      }),

    lookAtJoin: (packs, { area, picture }) =>
      track(
        (async () => {
          const workDir = join(filesFolder, 'preview');
          const { kernelsFile } = deps;
          const reply = await send(
            { kind: 'look-at-join', workDir, packs, area, picture, kernelsFile },
            stop.signal,
          );
          if (!reply.ok) return reply;
          if (reply.value.kind !== 'look-at-join') return err('failed');
          const { size, picture: drawn } = reply.value;
          const library = await libraryFolder(null);
          return ok({
            size: size && { ...size, used: [...size.used] },
            freeBytes: await freeBytes(library ?? packsFolder),
            picture: drawn,
          });
        })(),
      ),

    join: (packs, { area, name }) =>
      inTurn(async () => {
        const { signal } = stop;
        const { kernelsFile } = deps;
        const looked = await send(
          {
            kind: 'look-at-join',
            workDir: filesFolder,
            packs,
            area,
            picture: null,
            kernelsFile,
          },
          signal,
        );
        if (!looked.ok) return looked;
        if (looked.value.kind !== 'look-at-join') return failed('failed', looked.value.kind);
        const { size } = looked.value;
        if (size === null) return failed('no-heights', '');
        await mkdir(packsFolder, { recursive: true });
        const isRoomy = (await freeBytes(packsFolder)) >= size.workBytes + SPARE_BYTES;
        if (!isRoomy) return failed('no-space', '');
        return intoLibrary(packsFolder, {
          known: [],
          leftOut: [],
          signal,
          asked: (folders) => ({
            kind: 'join',
            ...folders,
            packs: size.used.flatMap((i) => packs[i] ?? []),
            wishes: { name, box: area, builtOn: today() },
          }),
        });
      }),

    async addHeights(packDir, makePlace, request) {
      if (turn.isTaken) return err('cancelled');
      turn.isTaken = true;
      try {
        const { signal } = stop;
        const place = await makePlace();
        if (place === null) return failed('failed', 'patch.too-many');
        return await track(patchInto(packDir, place, request, signal));
      } finally {
        turn.isTaken = false;
      }
    },

    async cancel(forget) {
      stop.abort();
      stop = new AbortController();
      await Promise.allSettled(running);
      if (!forget) return;
      files.clear();
      paths = [];
      await rm(filesFolder, { recursive: true, force: true, maxRetries: 5 });
    },
  };
}
