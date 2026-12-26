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
  cpSync,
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
import {
  frameHashOf,
  gridFrameOf,
  packFrameOf,
  type OverviewManifest,
  type PackManifest,
  type TerrainPatch,
} from '@miltiadis/domain';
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

/** What a test asks of a pack. */
interface PackChange {
  readonly contentHash?: string;
  readonly basemapBytes?: number;
  readonly manifest?: Partial<PackManifest>;
}

/** A temporary folder for packs; `remove` deletes it. */
export function packShelf(): {
  readonly root: string;
  /** A pack of a basemap and an elevation archive under `name`, a path below `root`. */
  pack(name: string, change?: PackChange): PackFolder;
  /** An overview pack under `name`, with the files of `pack`. */
  overview(name: string): { readonly folder: string; readonly manifest: OverviewManifest };
  remove(): void;
} {
  // The native realpath spells a Windows 8.3 short name in full.
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), 'miltiadis-packs-')));
  const shelf = {
    root,
    pack(
      name: string,
      { contentHash, basemapBytes = ARCHIVE_BYTES, manifest: fields = {} }: PackChange = {},
    ) {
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
    overview(name: string) {
      const { folder, manifest: pack } = shelf.pack(name);
      const [basemap, elevation] = pack.layers;
      if (basemap === undefined || elevation === undefined) throw new Error('the pack has layers');
      const zooms = { minZoom: 4, maxZoom: 8 };
      const manifest: OverviewManifest = {
        kind: 'overview-pack',
        schemaVersion: 1,
        id: name,
        name: `Overview ${name}`,
        description: pack.description,
        fictional: true,
        contentHash: 'e'.repeat(64),
        builtOn: pack.builtOn,
        builder: pack.builder,
        extentE7: pack.extentE7,
        sources: [
          {
            id: 'synthetic',
            title: 'Generated surface',
            role: 'elevation',
            licence: pack.licence,
            attribution: pack.attribution,
            acquiredOn: null,
            fileSha256: pack.inputsHash,
            fileCount: 1,
          },
        ],
        licence: pack.licence,
        attribution: pack.attribution,
        layers: [
          { ...basemap, ...zooms, key: 'basemap' },
          { ...elevation, ...zooms, key: 'elevation' },
        ],
        area: null,
      };
      writeManifest(folder, manifest);
      return { folder, manifest };
    },
    remove() {
      rmSync(root, { recursive: true, force: true });
    },
  };
  return shelf;
}

/** Adds a made-up grid file to a pack of `packShelf`: `grid/elevation.tgs`, and the manifest that lists it. */
export function addGrid({ folder, manifest }: PackFolder): PackFolder {
  const cellMm = 32_000;
  const frame = gridFrameOf(packFrameOf(manifest), cellMm);
  // The magic and the content hash where the header states it; a terrain worker would refuse the rest.
  const contentHash = 'c'.repeat(64);
  const fileBytes = 4096;
  const file = anArchive(4, fileBytes);
  file.set([0x54, 0x47, 0x53, 0x31]);
  file.fill(0xcc, 80, 112);
  mkdirSync(join(folder, 'grid'));
  writeFileSync(join(folder, 'grid', 'elevation.tgs'), file);
  const withGrid: PackManifest = {
    ...manifest,
    sources: manifest.sources.map((source) => ({
      ...source,
      acquiredOn: '2020-05-01',
      verticalErrorMm: 500,
      verticalErrorBasis: 'rmse',
    })),
    analysisGrid: {
      frame: { ...frame, cellMm, frameHash: frameHashOf(frame) },
      layers: [
        {
          key: 'elevation',
          format: 'gridstore',
          file: 'elevation.tgs',
          bytes: fileBytes,
          contentHash,
          nativeLevel: 0,
          planes: ['value'],
          sourceIxs: [0],
          verticalErrorMm: 500,
          acquiredOn: '2020-05-01',
          saturatedCells: 0,
        },
      ],
      surfaceClasses: [],
      quantisation: 'floor(m*100+0.5)',
      objects: null,
    },
  };
  writeManifest(folder, withGrid);
  return { folder, manifest: withGrid };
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

/** Writes better heights for a pack of `addGrid` into `folder`: its grid file once more, and the `patch.json` over it. */
export function writePatch(
  { folder: packFolder, manifest }: PackFolder,
  folder: string,
  patchId: string,
  change: Partial<TerrainPatch> = {},
): TerrainPatch {
  const { analysisGrid } = manifest;
  const [layer] = analysisGrid?.layers ?? [];
  const [own] = manifest.sources;
  if (analysisGrid === null || layer === undefined || own === undefined) {
    throw new Error('the pack has no heights');
  }
  // A patch has the source of version 2 of the manifest.
  const source = { ...own, fileCount: undefined, difference: undefined, isEstimate: undefined };
  const patch: TerrainPatch = {
    kind: 'terrain-patch',
    schemaVersion: 1,
    patchId,
    packId: manifest.id,
    frameHash: analysisGrid.frame.frameHash,
    name: 'Mound',
    source,
    madeFrom: { crs: 'GGRS87 / Greek Grid', verticalDatum: null, files: 1 },
    verticalDatum: manifest.verticalDatum,
    footprint: { col0: 0, row0: 0, cols: 8, rows: 8 },
    layers: [layer],
    contentHash: layer.contentHash,
    seam: { samples: 0, meanOffsetMm: 0, rmsOffsetMm: 0, p95AbsOffsetMm: 0, maxAbsOffsetMm: 0 },
    noDataCells: 0,
    terrainModelVersion: 1,
    ...change,
  };
  mkdirSync(folder, { recursive: true });
  cpSync(join(packFolder, 'grid', 'elevation.tgs'), join(folder, 'elevation.tgs'));
  writeFileSync(join(folder, 'patch.json'), JSON.stringify(patch));
  return patch;
}
