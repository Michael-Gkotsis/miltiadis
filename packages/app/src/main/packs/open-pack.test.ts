import {
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  truncateSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { aPackLayer } from '@miltiadis/domain/testing';
import { afterAll, beforeAll, expect, test, vi, type MockInstance } from 'vitest';
import type { PackErrorCode } from '../../ipc-contract/errors.ts';
import { NOW_MS, openLibrary } from '../storage/library.testing.ts';
import { createPackPlace } from '../pack-builder/pack-place.ts';
import { createPackMounts } from './mounts.ts';
import { openOverview, openPack } from './open-pack.ts';
import {
  addGrid,
  anArchive,
  packShelf,
  recordingOpen,
  writeManifest,
  type PackFolder,
} from './pack-folder.testing.ts';

let shelf: ReturnType<typeof packShelf>;
beforeAll(() => {
  shelf = packShelf();
});
afterAll(() => {
  shelf.remove();
});

/** Moves a file of the pack out of its folder and leaves a symbolic link to it in its place. */
function linkOut(folder: string, file: string): void {
  const outside = `${folder}.${file.replace('/', '.')}.outside`;
  renameSync(join(folder, file), outside);
  symlinkSync(outside, join(folder, file), 'file');
}

/** Lists a second layer under `path`, which the manifest schema has to refuse. */
function listElevationAs({ folder, manifest }: PackFolder, path: string): void {
  writeManifest(folder, {
    ...manifest,
    layers: [aPackLayer('basemap'), aPackLayer('elevation', { path })],
  });
}

/**
 * One way a pack from another person can be wrong. `spoil` changes a good pack. The elevation
 * archive is the second to be checked, so a handle is already held.
 */
type Hostile = readonly [label: string, code: PackErrorCode, spoil: (pack: PackFolder) => void];

const HOSTILE: readonly Hostile[] = [
  [
    'no manifest',
    'pack.missing',
    ({ folder }) => {
      rmSync(join(folder, 'manifest.json'));
    },
  ],
  [
    'a manifest of 9 MiB',
    'pack.invalid',
    ({ folder }) => {
      const file = join(folder, 'manifest.json');
      writeFileSync(file, readFileSync(file, 'utf8') + ' '.repeat(9 * 1_048_576));
    },
  ],
  [
    'lists ../x.pmtiles',
    'pack.invalid',
    (pack) => {
      listElevationAs(pack, '../x.pmtiles');
    },
  ],
  [
    'lists an absolute path',
    'pack.invalid',
    (pack) => {
      listElevationAs(pack, join(shelf.root, 'x.pmtiles'));
    },
  ],
  [
    'a manifest linked out',
    'pack.invalid',
    ({ folder }) => {
      linkOut(folder, 'manifest.json');
    },
  ],
  [
    'an archive linked out',
    'pack.invalid',
    ({ folder }) => {
      linkOut(folder, 'elevation.pmtiles');
    },
  ],
  [
    'a newer manifest',
    'pack.newer-schema',
    ({ folder, manifest }) => {
      writeManifest(folder, { ...manifest, schemaVersion: 5 });
    },
  ],
  [
    'a field that is not shown yet',
    'pack.newer-schema',
    ({ folder, manifest }) => {
      const said = { crs: null, verticalDatum: null, shapes: 'height' } as const;
      const kept = { sourceIx: 0, name: 'points.csv', path: 'originals/0/points.csv' };
      const original = { ...kept, bytes: 1, sha256: 'ab'.repeat(32), said };
      writeManifest(folder, { ...manifest, originals: [original] });
    },
  ],
  [
    'a missing archive',
    'pack.file-missing',
    ({ folder }) => {
      rmSync(join(folder, 'elevation.pmtiles'));
    },
  ],
  [
    'a folder for an archive',
    'pack.file-missing',
    ({ folder }) => {
      rmSync(join(folder, 'elevation.pmtiles'));
      mkdirSync(join(folder, 'elevation.pmtiles'));
    },
  ],
  [
    'an archive one byte short',
    'pack.size-mismatch',
    ({ folder }) => {
      truncateSync(join(folder, 'elevation.pmtiles'), 4095);
    },
  ],
  [
    'an archive one byte long',
    'pack.size-mismatch',
    ({ folder }) => {
      truncateSync(join(folder, 'elevation.pmtiles'), 4097);
    },
  ],
  [
    'not PMTiles',
    'pack.not-pmtiles',
    ({ folder }) => {
      writeFileSync(join(folder, 'elevation.pmtiles'), new Uint8Array(4096));
    },
  ],
  [
    'PMTiles version 2',
    'pack.not-pmtiles',
    ({ folder }) => {
      const archive = anArchive(2);
      archive[7] = 2;
      writeFileSync(join(folder, 'elevation.pmtiles'), archive);
    },
  ],
  [
    'shorter than a PMTiles header',
    'pack.not-pmtiles',
    ({ folder, manifest }) => {
      writeFileSync(join(folder, 'elevation.pmtiles'), anArchive(2, 126));
      writeManifest(folder, {
        ...manifest,
        layers: [aPackLayer('basemap'), aPackLayer('elevation', { bytes: 126 })],
      });
    },
  ],
  [
    'a grid file that is another',
    'pack.invalid',
    (pack) => {
      const file = join(addGrid(pack).folder, 'grid', 'elevation.tgs');
      const bytes = readFileSync(file);
      bytes[100] = (bytes[100] ?? 0) ^ 1;
      writeFileSync(file, bytes);
    },
  ],
  [
    'a grid file linked out',
    'pack.invalid',
    (pack) => {
      linkOut(addGrid(pack).folder, 'grid/elevation.tgs');
    },
  ],
];

// `slow` (test-strategy Rule 4): about 90 ms against the 50 ms cap of a unit test; it writes and
// opens eighteen pack folders.
test(
  'a pack that is hostile or broken gives its data code, mounts nothing and leaves no handle open',
  { tags: ['security', 'slow'] },
  async () => {
    /** A good pack, spoilt, with the folder to open and the id it would mount under. */
    const spoilt = HOSTILE.map(([label, code, spoil], index) => {
      const pack = shelf.pack(`hostile-${String(index)}`);
      spoil(pack);
      return [label, code, pack.folder] as const;
    });
    const good = shelf.pack('good');
    const nowhere = [
      ['no such folder', 'pack.missing', join(shelf.root, 'nowhere.tpack')],
      ['a file for a folder', 'pack.missing', join(good.folder, 'manifest.json')],
    ] as const;
    const id = good.manifest.contentHash.slice(0, 16);
    const placeOf = (folder: string) => {
      const catalogue = () => Promise.resolve({ folder, damaged: false });
      return createPackPlace({ catalogue: catalogue, addedFolder: '' })(1);
    };
    expect.soft(await placeOf(good.folder)).toMatchObject({ patches: [] });
    for (const [label, code, folder] of [...spoilt, ...nowhere]) {
      const mounts = createPackMounts();
      const files = recordingOpen();
      const reads: MockInstance[] = [];
      const opened = await openPack(folder, mounts, {
        addedFolder: '',
        openPath: async (path, flags) => {
          const handle = await files.open(path, flags);
          reads.push(vi.spyOn(handle, 'read'));
          return handle;
        },
      });
      expect.soft(opened, label).toEqual({ ok: false, error: code });
      expect.soft(mounts.find(id), label).toBeUndefined();
      expect.soft(files.stillOpen(), `${label}: open handles`).toBe(0);
      // Nor may it be joined with others, which reads its files without a mount.
      expect.soft(await placeOf(folder), label).toBeNull();
      if (label === 'a manifest of 9 MiB') {
        expect
          .soft(
            reads.map((read) => read.mock.calls.length),
            `${label}: not read`,
          )
          .toEqual([0]);
      }
    }
  },
);

// `slow` (test-strategy Rule 4): it writes a library and its database.
test(
  'an overview is a row of its own in the library, is mounted beside the packs and is refused to work in',
  { tags: ['security', 'slow'] },
  async () => {
    const own = packShelf();
    try {
      const overview = own.overview('region');
      const pack = own.pack('area');
      const library = openLibrary(own.root);
      try {
        await library.call('library.add', { path: own.root, nowMs: NOW_MS });
        await library.idle();
        const { rows } = await library.call('packs.list', { sort: 'name', limit: 10 });
        expect(rows).toMatchObject([
          { name: pack.manifest.name, isOverview: false, utmZone: 34 },
          { name: 'Overview region', isOverview: true, utmZone: null, status: 'ok' },
        ]);
      } finally {
        library.close();
      }

      const mounts = createPackMounts();
      const files = recordingOpen();
      const refused = await openPack(overview.folder, mounts, {
        addedFolder: '',
        openPath: files.open,
      });
      expect(refused).toEqual({ ok: false, error: 'pack.overview' });
      expect(await openOverview(pack.folder, mounts, files.open)).toMatchObject({ ok: false });
      expect(files.stillOpen()).toBe(0);
      const mountId = 'e'.repeat(16);
      expect(await openOverview(overview.folder, mounts, files.open)).toEqual({
        ok: true,
        value: { mountId, manifest: overview.manifest },
      });
      expect(mounts.find(mountId)?.size).toBe(2);
      await mounts.closeAll();
    } finally {
      own.remove();
    }
  },
);
