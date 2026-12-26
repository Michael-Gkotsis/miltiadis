/**
 * The packs of a large area, built one after another (M16 plan T14).
 *
 * @remarks
 * Owns: the folder of an area, which of its packs are finished, the order, the overview at the end, and what one failed pack means for
 * the others.
 * Does not own: where the area is cut (`@miltiadis/packs`), building one pack and its place on the disk
 * (`pack-maker.ts`), or remembering an area that is not finished (`unfinished-areas.ts`).
 * Runs in: Electron main.
 *
 * The files are read once, into a folder beside the packs that goes at the end. Each pack is then built by a
 * process of its own, so that one that breaks does not take the others with it.
 *
 * INVARIANT: a finished pack is never built again. It says itself which area it is of, and the identifier of the
 * area holds everything that was asked for. So the same request goes on where the last one ended, whether that
 * was stopped, failed or cut off with the power.
 */
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { err, ok, type Result } from '@miltiadis/domain';
import type { AreaCut, GatheredFiles, PackFile, PackWishes } from '@miltiadis/packs';
import type { AreaAnswer, BuildFailureCode, NewPackProgress } from '../../ipc-contract/new-pack.ts';
import { isAbsent } from '../packs/pack-file.ts';
import { isOverview, parseAnyManifest } from '../packs/shown-manifest.ts';
import { plainName } from '../packs/unpack-pack.ts';
import type { PackFault } from './pack-maker.ts';

/** What became of one pack. */
export type PartAnswer =
  | { readonly outcome: 'built'; readonly item: number; readonly bytes: number }
  | { readonly outcome: 'failed'; readonly code: BuildFailureCode; readonly details: string };

/** An area that is to be built. */
export interface AreaJob {
  /** `areaIdOf` of all that was asked for. */
  readonly id: string;
  /** Its own folder. */
  readonly folder: string;
  /** What its packs have in common; the box is that of the area. */
  readonly wishes: PackWishes;
  readonly cut: AreaCut;
}

/** What `buildArea` needs of the maker. */
export interface AreaTools {
  /** Reads the files into `workDir`. */
  readonly gather: (
    wishes: PackWishes,
    workDir: string,
  ) => Promise<Result<GatheredFiles, PackFault | Extract<PartAnswer, { outcome: 'failed' }>>>;
  /** Builds one pack into `folder` and puts it into the library. */
  readonly build: (
    folder: string,
    wishes: PackWishes,
    gathered: GatheredFiles,
    tell: (progress: NewPackProgress) => void,
  ) => Promise<Result<PartAnswer, PackFault>>;
  /** Makes the overview of the area in `folder` and puts it into the library; false when that failed. */
  readonly overview: (
    folder: string,
    wishes: PackWishes,
    gathered: GatheredFiles,
    area: { readonly id: string; readonly name: string },
  ) => Promise<Result<boolean, PackFault>>;
  /** The number in the library of a pack that is there already. */
  readonly itemOf: (folder: string) => Promise<number>;
  /** Whether the disk of the folder has room for so many bytes. */
  readonly hasRoom: (folder: string, bytes: number) => Promise<boolean>;
  readonly tell: (progress: NewPackProgress) => void;
}

/** Files that were read for all packs of an area. */
const GATHERED = '.files';

/** What stops an area, because every further pack would fail in the same way. */
const ENDS_ALL: readonly BuildFailureCode[] = ['no-space', 'tools-missing'];

/** The bytes of a file; null for one that is gone, which reading the files then says. */
async function sizeOf(path: string): Promise<number | null> {
  try {
    return (await stat(path)).size;
  } catch (error) {
    if (isAbsent(error)) return null;
    throw error;
  }
}

/** Lower-case letters and digits that stand for everything that was asked for. */
export async function areaIdOf(
  wishes: PackWishes,
  sideM: number,
  keyOf: (file: PackFile['file']) => string,
): Promise<string> {
  const files = await Promise.all(
    wishes.files.map(async ({ file, source, role = 'ground' }) => [
      keyOf(file),
      await sizeOf(file.ownPath ?? file.path),
      file.said ?? null,
      source,
      role,
    ]),
  );
  const { name, box, verticalDatum, verticalErrorMm, quality, isKeepingFiles } = wishes;
  const { typicalMm, floorMm } = wishes.buildingHeights ?? {};
  const asked = [
    ...[name, box, verticalDatum, verticalErrorMm, quality, isKeepingFiles, sideM],
    ...[typicalMm, floorMm, files],
  ];
  return `area-${createHash('sha256').update(JSON.stringify(asked)).digest('hex').slice(0, 16)}`;
}

/** The name of the folder of an area. */
export const areaFolderOf = (name: string, id: string): string =>
  `${plainName(name)}-${id.slice(-8)}`;

/** What is finished of an area. */
interface Finished {
  /** The folders of its packs, by their number in it. */
  readonly parts: ReadonlyMap<number, string>;
  readonly hasOverview: boolean;
}

/** What is finished of the area `id` in `folder`. */
export async function finishedOf(folder: string, id: string): Promise<Finished> {
  const parts = new Map<number, string>();
  let hasOverview = false;
  let names: string[];
  try {
    names = await readdir(folder);
  } catch (error) {
    if (isAbsent(error)) return { parts, hasOverview };
    throw error;
  }
  for (const name of names.filter((each) => each.endsWith('.tpack'))) {
    let bytes: Uint8Array;
    try {
      bytes = await readFile(join(folder, name, 'manifest.json'));
    } catch (error) {
      if (isAbsent(error)) continue;
      throw error;
    }
    const read = parseAnyManifest(bytes);
    if (!read.ok || read.value.area?.id !== id) continue;
    if (isOverview(read.value)) hasOverview = true;
    else parts.set(read.value.area.part, join(folder, name));
  }
  return { parts, hasOverview };
}

/** The bytes of the files in a pack. */
async function bytesOf(folder: string): Promise<number> {
  const entries = await readdir(folder, { recursive: true, withFileTypes: true });
  const sizes = entries
    .filter((entry) => entry.isFile())
    .map(async ({ parentPath, name }) => (await stat(join(parentPath, name))).size);
  return (await Promise.all(sizes)).reduce((sum, size) => sum + size, 0);
}

/**
 * Builds the packs of `job` that are not there yet.
 *
 * @returns Which packs are in the library now and which failed; `cancelled` after a stop, with the finished ones
 *   in the library.
 */
export async function buildArea(
  { id, folder, wishes, cut }: AreaJob,
  tools: AreaTools,
): Promise<Result<AreaAnswer, PackFault>> {
  const { parts } = cut;
  const failed: AreaAnswer['failed'] = [];
  const items: number[] = [];
  let bytes = 0;

  await mkdir(folder, { recursive: true });
  const { parts: finished, ...before } = await finishedOf(folder, id);
  let { hasOverview } = before;
  const answer = (): Result<AreaAnswer, PackFault> =>
    ok({ outcome: 'area', parts: parts.length, items, bytes, hasOverview, failed });
  for (const own of finished.values()) {
    items.push(await tools.itemOf(own));
    bytes += await bytesOf(own);
  }
  const waiting = parts.map((_, i) => i + 1).filter((part) => !finished.has(part));
  if (waiting.length === 0 && hasOverview) return answer();
  const next = waiting[0] ?? parts.length;

  const { packBytes, workBytes } = cut.cost;
  const kept = wishes.isKeepingFiles ? cut.originalBytes : 0;
  const stillBytes = ((packBytes + kept) * waiting.length) / parts.length;
  if (waiting.length > 0 && !(await tools.hasRoom(folder, stillBytes + workBytes - packBytes))) {
    failed.push({ part: next, code: 'no-space', details: '' });
    return answer();
  }

  const shared = join(folder, GATHERED);
  await rm(shared, { recursive: true, force: true });
  try {
    tools.tell({ kind: 'building', step: 'files', pack: { at: next, of: parts.length } });
    const gathered = await tools.gather(wishes, shared);
    if (!gathered.ok) {
      if (typeof gathered.error === 'string') return err(gathered.error);
      const { code, details } = gathered.error;
      failed.push({ part: next, code, details });
      return answer();
    }
    for (const part of waiting) {
      const own = parts[part - 1];
      if (own === undefined) continue;
      const area = { id, name: wishes.name, part, parts: parts.length };
      const built = await tools.build(
        folder,
        {
          ...wishes,
          name: `${wishes.name.slice(0, 94)} ${String(part)}`,
          box: own.box,
          part: { utmZone: own.frame.utmZone, area },
        },
        gathered.value,
        (progress) => {
          const pack = { at: part, of: parts.length };
          tools.tell(progress.kind === 'building' ? { ...progress, pack } : progress);
        },
      );
      if (!built.ok) return built;
      if (built.value.outcome === 'built') {
        items.push(built.value.item);
        bytes += built.value.bytes;
        continue;
      }
      const { code, details } = built.value;
      failed.push({ part, code, details });
      if (ENDS_ALL.includes(code)) break;
    }
    // Last, so that a planner who stops early has packs and not only a coarse map.
    if (!hasOverview && !failed.some(({ code }) => code !== 'no-heights')) {
      const made = await tools.overview(folder, wishes, gathered.value, { id, name: wishes.name });
      if (!made.ok) return made;
      hasOverview = made.value;
    }
    return answer();
  } finally {
    await rm(shared, { recursive: true, force: true, maxRetries: 5 });
  }
}
