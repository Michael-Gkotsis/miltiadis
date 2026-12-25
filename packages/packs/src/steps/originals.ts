/**
 * Step `originals`: the files that a pack was made of, hashed, and kept byte for byte in its folder
 * `originals/` when the planner wants that (M2 plan 1.9; ADR-0088).
 *
 * @remarks
 * Owns: the place of each file in the folder and its safe name.
 * Does not own: which files belong to which source (`../config.ts`, `../from-files/make-pack.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * Files that belong together share a numbered folder and the start of their names, or a program that opens
 * the shapefile there would not find its table.
 */
import { createHash } from 'node:crypto';
import { constants, createReadStream, copyFileSync, mkdirSync, statSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';
import type { PackManifest } from '@miltiadis/domain';
import type { PackBuildConfig } from '../config.ts';
import { latin } from '../latin.ts';

/** The folder of the kept files in a pack. */
export const ORIGINALS_FOLDER = 'originals';

type Original = PackManifest['originals'][number];

/** The files behind one source of the manifest. */
export interface SourceFiles {
  /** The `id` of the source. */
  readonly of: string;
  readonly fileSha256: string;
  readonly fileCount: number;
}

/** What the step makes. */
export interface Originals {
  readonly sources: readonly SourceFiles[];
  /** The kept files, with the `id` of their source; none when they are left out. */
  readonly kept: readonly (Omit<Original, 'sourceIx'> & { readonly of: string })[];
}

/** SHA-256 of the bytes of a file, in hexadecimal. */
export async function hashFile(path: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const block of createReadStream(path)) hash.update(block as Buffer);
  return hash.digest('hex');
}

/** One hash for the files with these hashes: its own for a single file. */
export const hashOfAll = (hashes: readonly string[]): string =>
  hashes.length === 1
    ? (hashes[0] ?? '')
    : createHash('sha256').update(hashes.join('')).digest('hex');

/** `name` in letters that every system and every zip keeps. */
const safe = (name: string, most: number): string =>
  latin(name)
    .replace(/[^A-Za-z0-9._-]+/g, '_')
    .replace(/^[^A-Za-z0-9]+/, 'x')
    .slice(0, most) || 'x';

/** Splits `name` at its first dot, so that `dem.tif` and `dem.tif.aux.xml` start alike. */
function parted(name: string): readonly [string, string] {
  const dot = name.indexOf('.', 1);
  return dot < 0 ? [name, ''] : [name.slice(0, dot), name.slice(dot)];
}

/** Names that Windows keeps for devices, whatever their ending. */
const DEVICE = /^(?:con|prn|aux|nul|com\d|lpt\d)$/i;

/** The safe name of a file: its ending stays whole, for programs go by it. */
function safeName(name: string): string {
  const [stem, ending] = parted(name);
  const end = safe(`x${ending}`, 40).slice(1).replace(/\.+$/, '');
  const start = safe(stem, 60);
  return `${DEVICE.test(start) ? `${start}_` : start}${end}`;
}

/** The places of the files of one set inside its numbered folder. */
function placesOf(paths: readonly string[]): string[] {
  const top = paths[0] === undefined ? '' : dirname(paths[0]);
  const taken = new Set<string>();
  return paths.map((path) => {
    // The files of an Esri geodatabase lie in a folder that is the data set.
    const inner = /\.gdb$/i.test(top) ? [basename(top), relative(top, path)] : [basename(path)];
    const place = inner.map(safeName).join('/');
    const [first, ending] = parted(basename(place));
    let own = place;
    for (let n = 2; taken.has(own.toLowerCase()); n += 1) {
      own = `${place.slice(0, place.length - basename(place).length)}${first}-${String(n)}${ending}`;
    }
    taken.add(own.toLowerCase());
    return own;
  });
}

/** Hashes the files that `config` names as originals and copies them into `outDir` when it keeps them. */
export async function originals(
  config: PackBuildConfig,
  outDir: string,
): Promise<Originals | null> {
  if (config.originals === undefined) return null;
  const { isKept, sets } = config.originals;
  const hashes = new Map<string, string[]>();
  const kept: Originals['kept'][number][] = [];
  for (const [index, { of, name, said = null, files }] of sets.entries()) {
    const folder = `${ORIGINALS_FOLDER}/${String(index)}`;
    const places = placesOf(files);
    const own = hashes.get(of) ?? [];
    hashes.set(of, own);
    for (const [i, file] of files.entries()) {
      const path = `${folder}/${places[i] ?? ''}`;
      let from = file;
      if (isKept) {
        from = join(outDir, path);
        mkdirSync(dirname(from), { recursive: true });
        copyFileSync(file, from, constants.COPYFILE_FICLONE);
      }
      // The copy is read back, so its hash says what lies in the pack.
      const sha256 = await hashFile(from);
      own.push(sha256);
      if (!isKept) continue;
      const shown = i === 0 && name !== undefined ? name : basename(file);
      kept.push({
        ...{ of, name: shown.slice(0, 255), path, bytes: statSync(from).size, sha256 },
        said: i === 0 ? said : null,
      });
    }
  }
  const sources = [...hashes].map(([of, own]) => ({
    of,
    fileSha256: hashOfAll(own),
    fileCount: own.length,
  }));
  return { sources, kept };
}
