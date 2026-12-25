import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { open } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { createPackMounts } from './mounts.ts';
import { openPack } from './open-pack.ts';
import { packShelf, type PackFolder } from './pack-folder.testing.ts';
import { zipOf, type Part } from './zip.testing.ts';
import { readZippedPack, type UnpackFault } from './unpack-pack.ts';

let shelf: ReturnType<typeof packShelf>;
let pack: PackFolder;
beforeAll(() => {
  shelf = packShelf();
  const kept = Buffer.from('heights as the planner had them');
  const original = {
    ...{ sourceIx: 0, name: 'Υψόμετρα.asc', path: 'originals/0/Ypsometra.asc' },
    ...{ bytes: kept.length, sha256: createHash('sha256').update(kept).digest('hex') },
    said: null,
  };
  pack = shelf.pack('source', { manifest: { originals: [original] } });
  mkdirSync(join(pack.folder, 'originals', '0'), { recursive: true });
  writeFileSync(join(pack.folder, original.path), kept);
});
afterAll(() => {
  shelf.remove();
});

const zipIn = (name: string, parts: readonly Part[], wide = false): string =>
  zipOf(join(shelf.root, name), parts, wide);

/** The files of the pack, below `folder` in the zip. */
const packParts = (folder: string): Part[] =>
  ['manifest.json', 'basemap.pmtiles', 'elevation.pmtiles', 'originals/0/Ypsometra.asc'].map(
    (name, i) => ({
      name: `${folder}${name}`,
      data: readFileSync(join(pack.folder, name)),
      isStored: i === 1,
    }),
  );

/** Unpacks `file` below a library folder of its own; gives the folder of the pack or the fault. */
async function unpacked(
  file: string,
  library: string,
  progress: (done: number, abort: () => void) => void = () => undefined,
): Promise<string | { fault: UnpackFault }> {
  const handle = await open(file);
  try {
    const read = await readZippedPack(handle, (await handle.stat()).size);
    if (!read.ok) return { fault: read.error };
    const stop = new AbortController();
    const abort = (): void => {
      stop.abort();
    };
    const done = await read.value.unpack(
      library,
      (bytes) => {
        progress(bytes, abort);
      },
      stop.signal,
    );
    return done.ok ? done.value : { fault: done.error };
  } finally {
    await handle.close();
  }
}

test(
  'a zipped pack, at the root or in one folder and with 64-bit sizes, becomes a pack folder that opens',
  { tags: ['format'] },
  async () => {
    const extras: Part[] = [
      { name: 'x.tpack/', mode: 0o4_0755, isStored: true },
      { name: 'x.tpack/licences/a.txt', data: Buffer.from('licence') },
      { name: 'x.tpack/run-me.exe', data: Buffer.from('no part of a pack') },
      { name: '__MACOSX/x.tpack/._manifest.json', data: Buffer.from('of the Finder') },
    ];
    const zips = [
      zipIn('root.zip', packParts('')),
      zipIn('folder.zip', [...packParts('x.tpack/'), ...extras], true),
    ];
    for (const [i, zip] of zips.entries()) {
      const library = join(shelf.root, `library-${String(i)}`);
      const seen: number[] = [];
      const folder = await unpacked(zip, library, (done) => seen.push(done));
      if (typeof folder !== 'string') throw new Error(folder.fault);
      expect(readdirSync(library)).toEqual([basename(folder)]);
      expect(existsSync(join(folder, 'run-me.exe'))).toBe(false);
      expect(readFileSync(join(folder, 'originals', '0', 'Ypsometra.asc'), 'utf8')).toBe(
        'heights as the planner had them',
      );
      expect(existsSync(join(folder, 'licences', 'a.txt'))).toBe(i === 1);
      expect(seen).toEqual(seen.toSorted((a, b) => a - b));
      const mounts = createPackMounts();
      expect(await openPack(folder, mounts, { patchesFolder: '' })).toMatchObject({ ok: true });
      await mounts.closeAll();
      // A second time the folder is there, and nothing is written.
      seen.length = 0;
      expect(await unpacked(zip, library, (done) => seen.push(done))).toBe(folder);
      expect(seen).toEqual([]);
    }
  },
);

test(
  'a zip that is unsafe, damaged, false or cancelled gives its reason and leaves nothing behind',
  { tags: ['security'] },
  async () => {
    const good = packParts('');
    const [manifest, basemap, ...rest] = good as [Part, Part, ...Part[]];
    const data = basemap.data ?? new Uint8Array();
    const changed = Uint8Array.from(data, (byte, i) => (i === 4000 ? byte ^ 1 : byte));
    const cases: Record<string, [parts: readonly Part[], fault: UnpackFault]> = {
      'a name that climbs': [[...good, { name: '../evil.txt' }], 'zip.unsafe'],
      'an absolute name': [[...good, { name: '/evil.txt' }], 'zip.unsafe'],
      'a name with a drive': [[...good, { name: 'c:evil.txt' }], 'zip.unsafe'],
      'a separator of Windows': [[...good, { name: '..\\evil.txt' }], 'zip.unsafe'],
      'a device of Windows': [[...good, { name: 'licences/NUL.txt' }], 'zip.unsafe'],
      'a link': [[...good, { name: 'licences/a.txt', mode: 0o12_0777 }], 'zip.unsafe'],
      'a device': [[...good, { name: 'licences/a.txt', mode: 0o2_0666 }], 'zip.unsafe'],
      'an encrypted file': [[...good, { name: 'a', flags: 1 }], 'zip.unsafe'],
      'one name twice': [[...good, { ...manifest, name: 'Manifest.json' }], 'zip.unsafe'],
      'a bomb': [[...good, { name: 'a', bytes: 2 ** 31 }], 'zip.unsafe'],
      'no pack': [[{ name: 'holiday.jpg', data }], 'zip.no-pack'],
      'two packs': [[...packParts('a.tpack/'), ...packParts('b.tpack/')], 'zip.several-packs'],
      'a file too few': [[manifest, basemap], 'pack.file-missing'],
      'a size that is not the listed one': [
        [manifest, { ...basemap, data: data.subarray(1) }, ...rest],
        'pack.size-mismatch',
      ],
      'more bytes than stated': [
        [
          manifest,
          { ...basemap, data: Buffer.concat([data, data]), bytes: data.length, isStored: false },
          ...rest,
        ],
        'zip.damaged',
      ],
      'another CRC-32': [[manifest, { ...basemap, crc: 1 }, ...rest], 'zip.damaged'],
      'a kept file that is another one': [
        good.map((part) =>
          part.name.startsWith('originals/') ? { ...part, data: part.data?.toReversed() } : part,
        ) as Part[],
        'zip.damaged',
      ],
      'other bytes than the manifest says': [
        [manifest, { ...basemap, data: changed }, ...rest],
        'zip.damaged',
      ],
    };
    const library = join(shelf.root, 'library-refused');
    for (const [i, [name, [parts, fault]]] of Object.entries(cases).entries()) {
      const zip = zipIn(`refused-${String(i)}.zip`, parts);
      expect.soft(await unpacked(zip, library), name).toEqual({ fault });
    }
    const zip = zipIn('good.zip', good);
    const whole = readFileSync(zip);
    for (const bytes of [0, 21, 100, whole.length - 30]) {
      const cut = join(shelf.root, 'cut.zip');
      writeFileSync(cut, whole.subarray(0, bytes));
      expect.soft(await unpacked(cut, library), String(bytes)).toEqual({ fault: 'zip.damaged' });
    }
    expect(
      await unpacked(zip, library, (_done, abort) => {
        abort();
      }),
    ).toEqual({ fault: 'cancelled' });
    expect(readdirSync(library)).toEqual([]);
    expect(readdirSync(shelf.root).filter((entry) => entry.includes('evil'))).toEqual([]);
  },
);
