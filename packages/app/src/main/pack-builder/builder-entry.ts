/**
 * The pack builder process: it reads a planner's files and builds a pack of them, away from main and the
 * window (M2 plan 1.6, T26).
 *
 * @remarks
 * Owns: one request from start to answer, telling how far it is, and stopping the program that runs.
 * Does not own: the steps (`@miltiadis/packs`), the messages (`builder-messages.ts`), or the folders,
 * which main makes and removes.
 * Runs in: an Electron utility process, one for each request. The build gives it an entry of its own,
 * `out/main/pack-builder-entry.js`.
 *
 * SECURITY: a damaged or hostile file is read by a program that this process starts, never in this
 * process, and that program has no network and ends when it takes too long.
 */
import { mkdirSync } from 'node:fs';
import { errorFacts, UserError } from '@miltiadis/domain';
import {
  createProcessRunner,
  estimatePack,
  inspectFile,
  keptFiles,
  listPlannerFiles,
  makePack,
  makePatch,
  previewHeights,
  readManifestOf,
  type GdalRunner,
  sourceTextOf,
} from '@miltiadis/packs';
import type { BuildStep } from '../../ipc-contract/new-pack.ts';
import type {
  BuilderMessage,
  BuilderOrder,
  BuilderReply,
  BuilderRequest,
  ReadFile,
} from './builder-messages.ts';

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
  elevation: 'map',
  verify: 'check',
};

const refused = ({ code, message }: { code: string; message: string }): BuilderReply => ({
  kind: 'refused',
  code,
  message,
});

const onStep = (name: string): void => {
  const step = SHOWN[name];
  if (step !== undefined) send({ kind: 'progress', progress: { kind: 'building', step } });
};

async function perform(request: BuilderRequest, runner: GdalRunner): Promise<BuilderReply> {
  const { workDir } = request;
  mkdirSync(workDir, { recursive: true });
  switch (request.kind) {
    case 'inspect': {
      const found = await listPlannerFiles(request.paths, runner, workDir);
      const files: ReadFile[] = [];
      const total = Math.min(found.length, request.mostFiles);
      for (const file of found.slice(0, total)) {
        send({ kind: 'progress', progress: { kind: 'reading', done: files.length, total } });
        const inspected = await inspectFile(file, runner, workDir);
        files.push({ file: inspected, source: sourceTextOf(inspected) });
      }
      return { kind: 'inspect', files };
    }
    case 'inspect-kept': {
      const manifest = readManifestOf(request.packDir);
      if (typeof manifest === 'string') {
        return { kind: 'refused', code: 'pack.manifest-invalid', message: manifest };
      }
      const kept = keptFiles(manifest, request.packDir);
      const files: ReadFile[] = [];
      for (const { file, source, isSurface } of kept) {
        const progress = { kind: 'reading', done: files.length, total: kept.length } as const;
        send({ kind: 'progress', progress });
        const inspected = await inspectFile(file, runner, workDir, file.said);
        files.push({ file: inspected, source, isSurface });
      }
      return { kind: 'inspect', files };
    }
    case 'inspect-again': {
      const file = await inspectFile(request.file, runner, workDir, request.answer);
      return { kind: 'inspect', files: [{ file, source: sourceTextOf(file) }] };
    }
    case 'preview': {
      const { files, area, picture } = request;
      const size = estimatePack(files, area);
      if (picture === null) return { kind: 'preview', size, picture: null };
      const { box, width } = picture;
      const drawn = await previewHeights(picture.files, box, width, runner, workDir);
      if (!drawn.ok) return refused(drawn.error);
      return { kind: 'preview', size, picture: drawn.value };
    }
    case 'build': {
      const { wishes, outDir, kernelsFile, geoidFile } = request;
      const context = { runner, workDir, outDir, kernelsFile, geoidFile, onStep };
      const built = await makePack(wishes, context);
      return built.ok ? { kind: 'build' } : refused(built.error);
    }
    case 'patch': {
      const { packDir, wishes, outDir, kernelsFile, geoidFile } = request;
      const context = { runner, workDir, outDir, kernelsFile, geoidFile, onStep };
      const made = await makePatch(packDir, wishes, context);
      return made.ok ? { kind: 'patch' } : refused(made.error);
    }
  }
}

const fault = (error: unknown): void => {
  send({ kind: 'fault', facts: errorFacts(error) });
};
process.on('uncaughtException', fault);
// Electron only warns of an unhandled rejection; Node's default would raise it as an exception.
process.on('unhandledRejection', fault);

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
  const { gdal } = request;
  const runner = createProcessRunner({
    ...(gdal === null ? {} : { binDir: gdal }),
    env: process.env,
    signal: stop.signal,
  });
  void perform(request, runner).then(send);
});
