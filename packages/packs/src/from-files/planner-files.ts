/**
 * Which files a planner's choice names: folders are looked through, zips are unpacked, and a file that only
 * belongs to another one is left to it.
 *
 * @remarks
 * Owns: `listPlannerFiles`, `filesOfSet`, the endings of companion files and the limits.
 * Does not own: what a file holds (`inspect.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * SECURITY: a zip is unpacked by GDAL into a folder of its own below `workDir`. GDAL leaves out a name that
 * would lead outside it. A zip is not unpacked when its list says more than 10,000 files, more than 200 bytes
 * for each of its own, or more than the disk has room for (`judgeZip`). Test: `from-files.test.ts`.
 */
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import * as z from 'zod/mini';
import { hasRoom } from '../disk-room.ts';
import { isInDataset, mainFileOf, stemOf } from '../file-names.ts';
import type { GdalRunner } from '../gdal/runner.ts';
import { pointsInTextFile } from '../point-cloud/other-points.ts';
import type { ShapeAnswer } from './feature-rules.ts';
import { isWorkingFolder, spareIn, type SpareSort } from './spare-files.ts';

/** What the planner says of a file that does not say it itself. */
export interface FileAnswer {
  /** The coordinate system, such as `EPSG:2100`. */
  readonly crs: string | null;
  readonly shapes: ShapeAnswer | null;
  /** What single layers of a drawing show, by their names; null for one that is not used. */
  readonly layers?: Readonly<Record<string, ShapeAnswer | null>>;
}

/** A file to look at. `shownName` is what the planner knows it by. */
export interface PlannerFile {
  readonly path: string;
  readonly shownName: string;
  /** The planner's own file, where `path` is a copy that was made of it. */
  readonly ownPath?: string;
  /**
   * `path` is a frame without values, which are still in `ownPath`: the pixels of a picture
   * (`packed-pictures.ts`) or laser points (`point-files.ts`).
   */
  readonly packed?: 'pixels' | 'points';
  /** What the planner said of it. */
  readonly said?: FileAnswer;
  /** Files that GDAL reads with it although they do not carry its name. */
  readonly parts?: readonly string[];
  /** It holds nothing itself and names other files, as a virtual raster does. */
  readonly isList?: true;
  /** A folder or zip that is a finished pack already; it is not looked into. */
  readonly isPack?: true;
  /** It holds nothing for a map and is not looked into; it stands for this many others of its sort too. */
  readonly spare?: { readonly sort: SpareSort; readonly others: number };
}

/** The most files of one choice; a folder with more is not a set of map files. */
export const MAX_FILES = 2000;

/** How deep a folder is looked through. */
const MAX_DEPTH = 4;

/** Files that belong to the file of the same name beside them. */
const COMPANION =
  /\.(?:prj|dbf|shx|cpg|qix|sbn|sbx|qmd|qml|sld|tfw|tifw|jgw|jpw|j2w|pgw|wld|aux|xml|ovr|hdr|id|map|dat|ind|mid|clr|stx|rrd|txt|pdf|html?|md|csvt|lyr|gfs|xsd|sgrd|mgrd)$/i;

/** The name that the planner knows a file by: that of the folder for a grid of Esri. */
const shownNameOf = (path: string): string => basename(/\.adf$/i.test(path) ? dirname(path) : path);

/** Whether these names, with forward slashes, are those of a finished pack: a manifest beside map tiles. */
function isPackOf(names: readonly string[]): boolean {
  return names.some((name) => {
    const top = /^((?:[^/]+\/)?)manifest\.json$/.exec(name)?.[1];
    return (
      top !== undefined &&
      names.some(
        (other) => other.startsWith(top) && /^[^/]+\.pmtiles$/.test(other.slice(top.length)),
      )
    );
  });
}

/** The files of a choice: those to look into, and those of each sort that hold nothing for a map. */
interface Found {
  readonly files: Set<string>;
  readonly spare: Map<SpareSort, string[]>;
  /** With more files than this, looking stops. */
  readonly most: number;
  /** Looking stopped, so there may be files that are not named. */
  isCut: boolean;
}

const nothingFound = (most: number): Found => ({
  ...{ files: new Set<string>(), spare: new Map<SpareSort, string[]>() },
  ...{ most, isCut: false },
});

function setAside(path: string, sort: SpareSort, { spare }: Found): void {
  const same = spare.get(sort);
  if (same === undefined) spare.set(sort, [path]);
  else same.push(path);
}

/** Whether the file at `path` has the ending of a companion, and is no text full of points. */
const isLeftToOthers = (path: string): boolean =>
  COMPANION.test(path) &&
  !(/\.txt$/i.test(path) && statSync(path).isFile() && pointsInTextFile(path) !== null);

/** One file of each sort that was set aside. */
const spareOf = ({ spare }: Found, nameOf: (path: string) => string): PlannerFile[] =>
  [...spare].flatMap(([sort, [path = '', ...others]]) => ({
    ...{ path, shownName: nameOf(path) },
    spare: { sort, others: others.length },
  }));

/** The files below `path`, companions left out. */
function below(path: string, depth: number, found: Found): void {
  if (found.files.size > found.most) {
    found.isCut = true;
    return;
  }
  const isFolder = statSync(path).isDirectory();
  const main = isFolder ? mainFileOf(path) : path;
  if (main !== null) {
    found.files.add(main);
    return;
  }
  if (depth === 0) return;
  const names = readdirSync(path).sort();
  const sortOf = spareIn(names);
  for (const name of names) {
    const inside = join(path, name);
    if (name.startsWith('.') || name === '__MACOSX' || isLeftToOthers(inside)) continue;
    const sort = isWorkingFolder(name) ? 'no-map' : sortOf(inside, name);
    if (sort === null) below(inside, depth - 1, found);
    else setAside(inside, sort, found);
  }
}

/** The files in the folder at `path`. */
const filesIn = (path: string): string[] =>
  readdirSync(path)
    .sort()
    .map((name) => join(path, name))
    .filter((file) => statSync(file).isFile());

/**
 * Every file that belongs to `file`, the main one first: those inside a folder that is one data set, those of
 * its name beside it, and those that GDAL named.
 */
export function filesOfSet({ path: read, ownPath, parts = [] }: PlannerFile): string[] {
  const path = ownPath ?? read;
  const inside = statSync(path).isDirectory()
    ? filesIn(path)
    : [path, ...(isInDataset(path) ? filesIn(dirname(path)) : [])];
  const own = basename(path);
  const beside = readdirSync(dirname(path))
    .filter(
      (name) =>
        name !== own &&
        COMPANION.test(name) &&
        (name.startsWith(`${own}.`) || stemOf(name) === stemOf(path)),
    )
    .sort()
    .map((name) => join(dirname(path), name))
    .filter((file) => statSync(file).isFile());
  return [...new Set([...inside, ...beside, ...parts])];
}

/** Whether `path` only belongs to another file: a file with its name that is no companion lies beside it. */
function isCompanion(path: string): boolean {
  if (!isLeftToOthers(path)) return false;
  const stem = stemOf(path);
  const own = basename(path);
  return readdirSync(dirname(path)).some(
    (name) =>
      name !== own &&
      !COMPANION.test(name) &&
      (name === own.slice(0, -extname(own).length) || stemOf(name) === stem),
  );
}

/** Limits of a zip, those of a zipped pack (`main/storage/zip.ts` of the application). */
const MAX_ZIP_ENTRIES = 10_000;
const MAX_ZIP_RATIO = 200;
/** Small text files pack well; the ratio counts above this size. */
const RATIO_FROM_BYTES = 1024 * 1024;

const ZipEntry = z.object({ name: z.optional(z.string()), size: z.number().check(z.gte(0)) });
/** Of a zip with a single file GDAL describes that file and makes no list. */
const ZipList = z.union([
  z.array(ZipEntry),
  z.pipe(
    ZipEntry,
    z.transform((entry) => [entry]),
  ),
]);

/**
 * What the list of the zip at `path`, which GDAL reads as `from`, says of it: a finished pack, files within
 * the limits, or neither.
 */
async function judgeZip(
  path: string,
  from: string,
  runner: GdalRunner,
  workDir: string,
): Promise<'pack' | 'files' | 'refused'> {
  const listed = await runner.run('gdal', ['vsi', 'list', '-lR', '--of=JSON', from]);
  if (!listed.ok) return 'refused';
  let entries;
  try {
    entries = ZipList.safeParse(JSON.parse(listed.value.stdout));
  } catch {
    return 'refused';
  }
  if (!entries.success || entries.data.length > MAX_ZIP_ENTRIES) return 'refused';
  if (isPackOf(entries.data.map(({ name }) => name ?? ''))) return 'pack';
  const bytes = entries.data.reduce((sum, { size }) => sum + size, 0);
  const isBomb = bytes > RATIO_FROM_BYTES && bytes > MAX_ZIP_RATIO * statSync(path).size;
  return !isBomb && hasRoom(workDir, bytes) ? 'files' : 'refused';
}

/** Files of a choice; `isCut` when there are others that are left out. */
export interface ListedFiles {
  readonly files: readonly PlannerFile[];
  readonly isCut: boolean;
}

/** The files of `found` that are not `known` yet, as far as there is room. */
export function newFiles(
  found: ListedFiles,
  known: ReadonlySet<string>,
  room: number,
): ListedFiles {
  const added = found.files.filter(({ path }) => !known.has(path));
  const forMap = added.filter(({ spare }) => spare === undefined);
  // Those set aside only take places that are left.
  const files = [...forMap, ...added.filter(({ spare }) => spare !== undefined)].slice(0, room);
  return { files, isCut: found.isCut || forMap.length > room };
}

/**
 * The files that `paths` name, and one of each sort that was set aside. Looking stops soon after `most` files. A zip
 * that cannot be unpacked stays as it is, for `inspect` to refuse.
 */
export async function listPlannerFiles(
  paths: readonly string[],
  runner: GdalRunner,
  workDir: string,
  most = MAX_FILES,
): Promise<ListedFiles> {
  const files: PlannerFile[] = [];
  const all = nothingFound(most);
  // Each folder is read once, however many of its files are named.
  const judges = new Map<string, ReturnType<typeof spareIn>>();
  const judgeOf = (folder: string): ReturnType<typeof spareIn> => {
    const judge = judges.get(folder) ?? spareIn(readdirSync(folder));
    judges.set(folder, judge);
    return judge;
  };
  let forMap = 0;
  for (const named of paths.map((path) => resolve(path))) {
    // Files set aside do not count: they take no place from the others.
    if (forMap > most) {
      all.isCut = true;
      break;
    }
    // Any file of a grid of Esri stands for the whole grid.
    const chosen = /\.adf$/i.test(named) ? (mainFileOf(dirname(named)) ?? named) : named;
    if (!existsSync(chosen)) {
      files.push({ path: chosen, shownName: basename(chosen) });
      continue;
    }
    if (isCompanion(chosen) && !statSync(chosen).isDirectory()) continue;
    if (statSync(chosen).isDirectory() && isPackOf(readdirSync(chosen))) {
      files.push({ path: chosen, shownName: basename(chosen), isPack: true });
      continue;
    }
    // Of photographs that are chosen one by one too, one stands for the others.
    if (!statSync(chosen).isDirectory()) {
      const sort = judgeOf(dirname(chosen))(chosen, basename(chosen));
      if (sort === 'no-position') {
        setAside(chosen, sort, all);
        continue;
      }
    }
    const from = all.files.size;
    below(chosen, MAX_DEPTH, all);
    if (all.files.size === from) continue;
    for (const path of [...all.files].slice(from)) {
      forMap += 1;
      if (!/\.(?:zip|kmz)$/i.test(path) || /\.gdb\.zip$/i.test(path)) {
        files.push({ path, shownName: shownNameOf(path) });
        continue;
      }
      // GDAL wants forward slashes on every system.
      const zip = `/vsizip/${path.replaceAll('\\', '/')}/`;
      const holds = await judgeZip(path, zip, runner, workDir);
      if (holds === 'pack') {
        files.push({ path, shownName: basename(path), isPack: true });
        continue;
      }
      const folder = join(workDir, `unpacked-${String(files.length)}`);
      mkdirSync(folder, { recursive: true });
      const isCopied =
        holds === 'files' &&
        (await runner.run('gdal', ['vsi', 'copy', '-q', '-r', zip, folder])).ok;
      const inside = nothingFound(most);
      if (isCopied) below(folder, MAX_DEPTH, inside);
      const nameOf = (file: string): string => `${basename(path)} › ${shownNameOf(file)}`;
      files.push(...spareOf(inside, nameOf));
      if (inside.files.size === 0 && inside.spare.size === 0)
        files.push({ path, shownName: basename(path) });
      forMap += Math.max(0, inside.files.size - 1);
      all.isCut ||= inside.isCut;
      for (const file of inside.files) {
        files.push({ path: file, shownName: nameOf(file) });
      }
    }
  }
  files.push(...spareOf(all, shownNameOf));
  const seen = new Set<string>();
  const once = files.filter(({ path }) => {
    if (seen.has(path)) return false;
    seen.add(path);
    return true;
  });
  return { files: once, isCut: all.isCut };
}
