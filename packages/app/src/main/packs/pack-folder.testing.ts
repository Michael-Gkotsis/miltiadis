/**
 * Writes small terrain pack folders for the tests of main. Imported by tests only, so no build
 * holds it.
 *
 * @remarks
 * Owns: a temporary folder with pack folders in it (a manifest with the digests of its archives,
 * which start as PMTiles version 3 and hold a made-up pattern, no terrain) and an `OpenFile` that
 * keeps every handle, so a test can ask which are still open.
 * Does not own: the manifest builders (`@miltiadis/domain/testing`) or what is under test.
 * Runs in: Node 24 and 26 (tests).
 */
import { createHash } from 'node:crypto';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  truncateSync,
  writeFileSync,
} from 'node:fs';
import { open, type FileHandle } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { PackManifest } from '@miltiadis/domain';
import { aPackLayer, aPackManifest } from '@miltiadis/domain/testing';
import type { OpenFile } from './pack-file.ts';

/** The size of an archive when a test asks for no other, in bytes. */
const ARCHIVE_BYTES = 4096;

/** The bytes of a made-up archive: the magic and version 3, then a pattern that depends on `seed`. */
export function anArchive(seed: number, bytes = ARCHIVE_BYTES): Uint8Array {
  const out = Uint8Array.from({ length: bytes }, (_, i) => (i * 7 + seed) & 0xff);
  out.set([0x50, 0x4d, 0x54, 0x69, 0x6c, 0x65, 0x73, 3].slice(0, bytes));
  return out;
}

/** One pack folder on disk. */
export interface PackFolder {
  readonly folder: string;
  readonly manifest: PackManifest;
}

/** Writes `manifest` as the manifest of `folder`. */
export function writeManifest(folder: string, manifest: unknown): void {
  writeFileSync(join(folder, 'manifest.json'), JSON.stringify(manifest));
}

/** A temporary folder for packs; `remove` deletes it. */
export function packShelf(): {
  readonly root: string;
  /** A pack of a basemap and an elevation archive under `name`, a path below `root`. */
  pack(
    name: string,
    change?: { contentHash?: string; basemapBytes?: number; manifest?: Partial<PackManifest> },
  ): PackFolder;
  remove(): void;
} {
  // The native realpath spells a Windows 8.3 short name in full.
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), 'miltiadis-packs-')));
  return {
    root,
    pack(name, { contentHash, basemapBytes = ARCHIVE_BYTES, manifest: fields = {} } = {}) {
      const folder = join(root, `${name}.tpack`);
      mkdirSync(folder, { recursive: true });
      writeFileSync(join(folder, 'basemap.pmtiles'), anArchive(1));
      // A larger basemap is sparse, so a test of the 8 MiB cap writes a few kilobytes.
      truncateSync(join(folder, 'basemap.pmtiles'), basemapBytes);
      writeFileSync(join(folder, 'elevation.pmtiles'), anArchive(2));
      const digestOf = (file: string): string =>
        createHash('sha256')
          .update(readFileSync(join(folder, file)))
          .digest('hex');
      const manifest = aPackManifest({
        ...(contentHash === undefined ? {} : { contentHash }),
        ...fields,
        layers: [
          aPackLayer('basemap', {
            bytes: basemapBytes,
            fileSha256: digestOf('basemap.pmtiles'),
          }),
          aPackLayer('elevation', { fileSha256: digestOf('elevation.pmtiles') }),
        ],
      });
      writeManifest(folder, manifest);
      return { folder, manifest };
    },
    remove() {
      rmSync(root, { recursive: true, force: true });
    },
  };
}

/** An `OpenFile` that records its handles. */
export function recordingOpen(): {
  readonly open: OpenFile;
  readonly handles: FileHandle[];
  /** How many of the handles are still open. */
  stillOpen(): number;
} {
  const handles: FileHandle[] = [];
  return {
    handles,
    open: async (path, flags) => {
      const handle = await open(path, flags);
      handles.push(handle);
      return handle;
    },
    // A closed `FileHandle` has the descriptor -1.
    stillOpen: () => handles.filter((handle) => handle.fd !== -1).length,
  };
}
