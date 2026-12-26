/**
 * The pack builder process: it reads a planner's files and builds a pack, or a map sheet, of them, away from
 * main and the window (M2 plan 1.6, T26; M15-T04).
 *
 * @remarks
 * Owns: one request from start to answer, telling how far it is, and stopping the program that runs.
 * Does not own: the steps (`@miltiadis/packs`), the messages (`builder-messages.ts`), or the folders,
 * which main makes and removes.
 * Runs in: an Electron utility process, one for each request. The build gives it an entry of its own,
 * `out/main/pack-builder-entry.js`.
 *
 * SECURITY: a damaged or hostile file is read by a program that this process starts, which has no network and
 * ends when it takes too long. The exception are JPEG 2000 pictures: this process finds their tiles, with checked
 * reads, and a WebAssembly module with a memory of its own decodes them (`packages/packs/src/decoders.ts`).
 */
import { createHash } from 'node:crypto';
import { createReadStream, mkdirSync, readFileSync } from 'node:fs';
import { copyFile } from 'node:fs/promises';
import { constants, setPriority } from 'node:os';
import { dirname, join } from 'node:path';
import { DataError, errorFacts, parseTerrainPatch, UserError } from '@miltiadis/domain';
import {
  buildSheet,
  createProcessRunner,
  estimateJoin,
  estimatePack,
  gatherFiles,
  gatherSheet,
  inspectFile,
  inspectKept,
  isDiskFull,
  joinPacks,
  listPlannerFiles,
  newFiles,
  makeAreaOverview,
  makePack,
  makePatch,
  planArea,
  pictureOfPacks,
  previewHeights,
  readManifestOf,
  readSheet,
  sourceTextOf,
  writeSheetView,
  type GatheredSheet,
  type GdalRunner,
  type JoinedPack,
  type SheetPicture,
} from '@miltiadis/packs';
import type { BuildStep } from '../../ipc-contract/new-pack.ts';
import type {
  BuilderMessage,
  BuilderOrder,
  BuilderReply,
  BuilderRequest,
  FileDigest,
  PlacedPack,
  ReadFile,
} from './builder-messages.ts';
import { keyOf } from './file-key.ts';

/** The files among which those of an area that was begun are looked for. */
const MOST_LOOKED_AT = 50_000;

const send = (message: BuilderMessage): void => {
  process.parentPort.postMessage(message);
};

/** The steps of the builder as the window shows them; one that is not here goes with the one before. */
const SHOWN: Readonly<Record<string, BuildStep>> = {
  gather: 'files',
  'dem-utm': 'heights',
  grid: 'grid',
  contours: 'contours',
  basemap: 'features',
  join: 'features',
  elevation: 'map',
  verify: 'check',
};

const refused = (error: UserError | DataError): BuilderReply => ({
  kind: 'refused',
  code: error.code,
  // A sheet that cannot be used is described by the part of it that is wrong.
  message: error instanceof DataError ? (error.field ?? error.message) : error.message,
});

/** The size and the SHA-256 of a file, which may have gigabytes. */
async function digestOf(path: string): Promise<FileDigest> {
  const hash = createHash('sha256');
  let bytes = 0;
  for await (const chunk of createReadStream(path, { highWaterMark: 1 << 20 })) {
    // SAFETY: a stream without an encoding gives buffers.
    const part = chunk as Buffer;
    hash.update(part);
    bytes += part.length;
  }
  return { bytes, sha256: hash.digest('hex') };
}

const onStep = (name: string): void => {
  const step = SHOWN[name];
  if (step !== undefined)
    send({ kind: 'progress', progress: { kind: 'building', step, pack: null } });
};

/** What the packs say of themselves; main has checked each of them and its added heights. */
function readPacks(placed: readonly PlacedPack[]): JoinedPack[] {
  return placed.map(({ folder, patches }) => {
    const manifest = readManifestOf(folder);
    if (typeof manifest === 'string')
      throw new UserError('pack.manifest-invalid', { message: manifest });
    return {
      folder,
      manifest,
      patches: patches.map((patchDir) => {
        const patch = parseTerrainPatch(readFileSync(join(patchDir, 'patch.json')));
        if (!patch.ok) throw patch.error;
        return { folder: patchDir, patch: patch.value };
      }),
    };
  });
}

async function perform(request: BuilderRequest, runner: GdalRunner): Promise<BuilderReply> {
  const { workDir, decodersFile } = request;
  const own = { runner, workDir, decodersFile, signal: stop.signal };
  mkdirSync(workDir, { recursive: true });
  switch (request.kind) {
    case 'inspect': {
      const { only, paths, known, mostFiles } = request;
      const keys = only && new Set(only);
      const most = keys ? MOST_LOOKED_AT : undefined;
      const found = await listPlannerFiles(paths, runner, workDir, most);
      const wanted = found.files.filter((file) => keys?.has(keyOf(file, workDir)) ?? true);
      const added = newFiles({ ...found, files: wanted }, new Set(known), mostFiles);
      const files: ReadFile[] = [];
      const total = added.files.length;
      for (const file of added.files) {
        send({ kind: 'progress', progress: { kind: 'reading', done: files.length, total } });
        const inspected = await inspectFile(file, own);
        files.push({ file: inspected, source: sourceTextOf(inspected) });
      }
      return { kind: 'inspect', files, isCut: added.isCut };
    }
    case 'inspect-kept': {
      const manifest = readManifestOf(request.packDir);
      if (typeof manifest === 'string') {
        return { kind: 'refused', code: 'pack.manifest-invalid', message: manifest };
      }
      const kept = await inspectKept(manifest, request.packDir, own, (done, total) => {
        send({ kind: 'progress', progress: { kind: 'reading', done, total } });
      });
      return { kind: 'inspect-kept', kept };
    }
    case 'inspect-again': {
      const file = await inspectFile(request.file, own, request.answer);
      return { kind: 'inspect', files: [{ file, source: sourceTextOf(file) }], isCut: false };
    }
    case 'preview': {
      const { files, trees, area, picture } = request;
      const size = estimatePack(files, area, trees);
      const planned = size === null ? planArea(files, area, trees) : null;
      const plan = planned?.ok ? planned.value : null;
      if (picture === null) return { kind: 'preview', size, plan, picture: null };
      const { box, width } = picture;
      const drawn = await previewHeights(picture.files, box, width, own);
      if (!drawn.ok) return refused(drawn.error);
      return { kind: 'preview', size, plan, picture: drawn.value };
    }
    case 'gather': {
      const { wishes, frames, geoidFile } = request;
      onStep('gather');
      const gathered = await gatherFiles(wishes, { ...own, geoidFile }, frames);
      return gathered.ok ? { kind: 'gather', gathered: gathered.value } : refused(gathered.error);
    }
    case 'build': {
      const { wishes, gathered, outDir, kernelsFile, geoidFile } = request;
      const context = { ...own, outDir, kernelsFile, geoidFile, onStep };
      const built = await makePack(wishes, context, gathered);
      return built.ok ? { kind: 'build' } : refused(built.error);
    }
    case 'overview': {
      const { wishes, gathered, area, outDir } = request;
      const made = await makeAreaOverview(wishes, gathered, area, { runner, workDir, outDir });
      return made.ok ? { kind: 'overview' } : refused(made.error);
    }
    case 'look-at-join': {
      const { area, picture, kernelsFile } = request;
      const packs = readPacks(request.packs);
      const size = estimateJoin(packs, area);
      if (picture === null) return { kind: 'look-at-join', size, picture: null };
      const { box, width } = picture;
      const drawn = await pictureOfPacks(packs, box, width, { ...own, kernelsFile });
      return drawn.ok ? { kind: 'look-at-join', size, picture: drawn.value } : refused(drawn.error);
    }
    case 'join': {
      const { wishes, outDir, kernelsFile, geoidFile } = request;
      const context = { ...own, outDir, kernelsFile, geoidFile, onStep };
      const joined = await joinPacks({ ...wishes, packs: readPacks(request.packs) }, context);
      return joined.ok ? { kind: 'join' } : refused(joined.error);
    }
    case 'patch': {
      const { packDir, wishes, outDir, kernelsFile, geoidFile } = request;
      const context = { ...own, outDir, kernelsFile, geoidFile, onStep };
      const made = await makePatch(packDir, wishes, context);
      return made.ok ? { kind: 'patch' } : refused(made.error);
    }
    case 'sheet-view': {
      const { from, viewDir } = request;
      let gathered: GatheredSheet | null = null;
      let picture: SheetPicture;
      if ('drawn' in from) picture = from.drawn;
      else {
        let file = from;
        if ('many' in file) {
          const { path, many, near } = file;
          const made = await gatherSheet(
            path,
            many === 'archive',
            near,
            runner,
            workDir,
            stop.signal,
          );
          if (!made.ok) return refused(made.error);
          file = gathered = made.value;
        }
        const read = await readSheet(file.path, file.format, runner, workDir);
        if (!read.ok) return refused(read.error);
        picture = read.value;
      }
      const lastZoom = await writeSheetView(picture, viewDir, runner, workDir);
      if (!lastZoom.ok) return refused(lastZoom.error);
      return { kind: 'sheet-view', picture, lastZoom: lastZoom.value, gathered };
    }
    case 'sheet-build': {
      const { picture, wishes, tilesPath, sourcePath, copyPath, source: known } = request;
      const built = await buildSheet(picture, wishes, tilesPath, runner, workDir);
      if (!built.ok) return refused(built.error);
      if (copyPath !== null) await copyFile(sourcePath, copyPath);
      // The copy is what a later placing reads, so its digest is the one that is kept.
      const source = known ?? (await digestOf(copyPath ?? sourcePath));
      return { kind: 'sheet-build', built: built.value, tiles: await digestOf(tilesPath), source };
    }
  }
}

const fault = (error: unknown): void => {
  send({ kind: 'fault', facts: errorFacts(error) });
};
process.on('uncaughtException', fault);
// Electron only warns of an unhandled rejection; Node's default would raise it as an exception.
process.on('unhandledRejection', fault);

/** What a person waits for at the window. Everything else goes on while they plan. */
const IS_WAITED_FOR: Partial<Record<BuilderRequest['kind'], true>> = {
  inspect: true,
  'inspect-kept': true,
  'inspect-again': true,
  preview: true,
  'look-at-join': true,
  'sheet-view': true,
};

/** Lets the map and the calculations go first. The programs that this process starts inherit it. */
function standBack(): void {
  try {
    setPriority(constants.priority.PRIORITY_BELOW_NORMAL);
  } catch {
    // A system that refuses this still builds, only not behind the rest.
  }
}

const stop = new AbortController();
process.parentPort.once('message', ({ data }) => {
  // SAFETY: only main holds the other end, and it sends its request first (`builder-client.ts`).
  const request = data as BuilderRequest;
  process.parentPort.on('message', ({ data: order }) => {
    // SAFETY: as above; after the request main sends orders only.
    if ((order as BuilderOrder) === 'stop') stop.abort(new UserError('pack.cancelled'));
    // Main has the answer when it says so: only then is it safe to end.
    else process.exit(0);
  });
  if (IS_WAITED_FOR[request.kind] !== true) standBack();
  const { gdal, workDir } = request;
  const folders = [workDir, ...('outDir' in request ? [dirname(request.outDir)] : [])];
  const runner = createProcessRunner({
    ...(gdal === null ? {} : { binDir: gdal }),
    env: process.env,
    signal: stop.signal,
    isDiskFull: () => folders.some(isDiskFull),
  });
  void perform(request, runner).then(send);
});
