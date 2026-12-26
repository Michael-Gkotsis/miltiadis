/**
 * Reads an ASAR archive and says whether it holds anything but the application's own build.
 *
 * @remarks
 * Owns: the parser of the archive header, the list of what a packaged archive may and must hold, and
 * the source map policy.
 * Does not own: putting the files there (`stage.ts`, electron-builder) or checking the rest of an
 * artefact (`check-fuses.ts`).
 * Runs in: Node 24 and 26 only, where `fs` does not open archives by itself.
 *
 * Source map policy: no packaged artefact holds a source map. The build emits none, and a `.map` file
 * is not on the list below, so one that appears fails the packaging.
 *
 * SECURITY: the archive is the only code the release application loads (`onlyLoadAppFromAsar`), so a
 * stray dependency, spike page or local file in it ships. The list is an allow-list: a new kind of
 * build output is added here on purpose.
 */
import { closeSync, openSync, readSync } from 'node:fs';

/** One entry of an archive; directories are not listed. */
export interface ArchiveEntry {
  /** The path inside the archive, with forward slashes. */
  readonly path: string;
  readonly kind: 'file' | 'link';
  /** The content lies outside the archive, in `app.asar.unpacked`. */
  readonly unpacked: boolean;
}

/** An archive that has been read. */
export interface Archive {
  readonly entries: readonly ArchiveEntry[];
  /** The content of one file; throws when the archive holds no such file. */
  readonly read: (path: string) => Buffer;
}

/** A node of the header's tree. */
interface Node {
  readonly files?: Readonly<Record<string, Node>>;
  readonly link?: string;
  readonly unpacked?: boolean;
  readonly offset?: string;
  readonly size?: number;
}

function readAt(file: string, position: number, length: number): Buffer {
  const fd = openSync(file, 'r');
  try {
    const buffer = Buffer.alloc(length);
    if (readSync(fd, buffer, 0, length, position) !== length) {
      throw new Error(`asar.truncated: ${file}`);
    }
    return buffer;
  } finally {
    closeSync(fd);
  }
}

/**
 * Reads the header of an archive.
 *
 * @remarks
 * The layout is two Chromium pickles, then the files: bytes 4 to 8 give the length of the second
 * pickle, bytes 12 to 16 the length of the JSON text in it, which starts at byte 16. A file's `offset`
 * counts from the end of the second pickle.
 */
export function readArchive(file: string): Archive {
  const start = readAt(file, 0, 16);
  const headerSize = start.readUInt32LE(4);
  const json = readAt(file, 16, start.readUInt32LE(12)).toString('utf8');
  const entries: ArchiveEntry[] = [];
  const nodes = new Map<string, Node>();
  const walk = (node: Node, prefix: string): void => {
    for (const [name, child] of Object.entries(node.files ?? {})) {
      const path = `${prefix}${name}`;
      if (child.files !== undefined) {
        walk(child, `${path}/`);
        continue;
      }
      const kind = child.link === undefined ? 'file' : 'link';
      entries.push({ path, kind, unpacked: child.unpacked === true });
      nodes.set(path, child);
    }
  };
  walk(JSON.parse(json) as Node, '');
  return {
    entries,
    read: (path) => {
      const node = nodes.get(path);
      if (node?.offset === undefined || node.size === undefined) {
        throw new Error(`asar.no-file: ${path}`);
      }
      return readAt(file, 8 + headerSize + Number(node.offset), node.size);
    },
  };
}

/** The kernel module's path in the archive. */
export const KERNELS_PATH = 'out/renderer/kernels.wasm';

/** What an archive may hold. */
const ALLOWED: readonly RegExp[] = [
  /^package\.json$/,
  /^build-manifest\.json$/,
  /^gdal-files\.json$/,
  /^out\/main\/[\w-]+\.js$/,
  /^out\/main\/egm96-15\.tif$/,
  /^out\/main\/decoders\.wasm$/,
  // What the PDF reader loads while it reads: character maps, a colour profile, fonts and decoders (ADR-0098).
  /^out\/main\/pdf-data\/cmaps\/[\w-]+\.bcmap$/,
  /^out\/main\/pdf-data\/iccs\/[\w-]+\.icc$/,
  /^out\/main\/pdf-data\/standard_fonts\/[\w-]+\.(pfb|ttf)$/,
  /^out\/main\/pdf-data\/wasm\/(jbig2|openjpeg|qcms_bg)\.wasm$/,
  /^out\/preload\/index\.cjs$/,
  /^out\/renderer\/index\.html$/,
  /^out\/renderer\/kernels\.wasm$/,
  /^out\/renderer\/assets\/[\w.-]+\.(js|css|woff2)$/,
  /^out\/renderer\/assets\/pdf\.worker\.min-[\w-]+\.mjs$/,
];

/** What it must hold. */
const REQUIRED: readonly string[] = [
  'package.json',
  'build-manifest.json',
  'gdal-files.json',
  'out/main/index.js',
  'out/preload/index.cjs',
  'out/main/utility-entry.js',
  'out/main/pack-builder-entry.js',
  'out/main/egm96-15.tif',
  'out/main/decoders.wasm',
  'out/main/pdf-data/iccs/CGATS001Compat-v2-micro.icc',
  'out/renderer/assets/pdf-page.js',
  'out/renderer/index.html',
  KERNELS_PATH,
];

/** The name of a spike's page, script or entry (`s01.html`, `s12-entry.js`). */
const SPIKE_NAME = /(^|\/)s\d\d[-.][^/]*$/;

/** What is wrong with the entries of a release or end-to-end archive; empty when nothing is. */
export function archiveProblems(entries: readonly ArchiveEntry[]): string[] {
  const problems: string[] = [];
  for (const { path, kind, unpacked } of entries) {
    if (kind === 'link') problems.push(`${path}: a link in the archive`);
    else if (unpacked) problems.push(`${path}: unpacked beside the archive`);
    else if (SPIKE_NAME.test(path) || !ALLOWED.some((pattern) => pattern.test(path))) {
      problems.push(`${path}: not part of the application's build`);
    }
  }
  const held = new Set(entries.map((entry) => entry.path));
  for (const path of REQUIRED) {
    if (!held.has(path)) problems.push(`${path}: missing from the archive`);
  }
  return problems;
}
