import { mkdirSync, renameSync, rmSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DiagnosticData } from '@miltiadis/domain';
import { afterEach, expect, test } from 'vitest';
import { anArchive, packShelf, writeManifest } from '../../packs/pack-folder.testing.ts';
import { openFile } from '../../packs/pack-file.ts';
import { NOW_MS, openLibrary } from '../library.testing.ts';
import { temporaryCatalogue } from '../temp-folder.ts';

const removals: (() => void)[] = [];
afterEach(() => {
  for (const remove of removals.splice(0)) remove();
});

/** The one form of `FileHandle.read` that the product uses. */
type ReadAt = (
  buffer: Buffer,
  offset: number,
  length: number,
  position: number,
) => Promise<{ bytesRead: number }>;

/** A library folder `maps` with one pack for each way a folder can look. */
function aLibrary() {
  const shelf = packShelf();
  removals.push(() => {
    shelf.remove();
  });
  const maps = join(shelf.root, 'maps');
  const pack = (name: string) =>
    shelf.pack(`maps/${name}`, { manifest: { id: name, name, description: `Άμυνα ${name}` } });

  const good = pack('good');
  const newer = pack('newer');
  writeManifest(newer.folder, { ...newer.manifest, schemaVersion: 4, added: true });
  const short = pack('short');
  truncateSync(join(short.folder, 'elevation.pmtiles'), 4095);
  // The listed size and another content: only the digest shows it.
  const flipped = pack('flipped');
  writeFileSync(join(flipped.folder, 'elevation.pmtiles'), anArchive(3));
  const unknown = pack('unknown-key');
  writeManifest(unknown.folder, { ...unknown.manifest, extra: 1 });
  const garbled = pack('garbled');
  writeFileSync(join(garbled.folder, 'manifest.json'), '{"kind":');
  const linked = pack('linked-out');
  renameSync(join(linked.folder, 'basemap.pmtiles'), join(shelf.root, 'outside.pmtiles'));
  symlinkSync(join(shelf.root, 'outside.pmtiles'), join(linked.folder, 'basemap.pmtiles'), 'file');
  rmSync(join(pack('no-manifest').folder, 'manifest.json'));
  writeFileSync(join(maps, 'a-file.tpack'), 'not a folder');
  mkdirSync(join(maps, 'photos'));
  // Not looked at: a library folder is read one level deep.
  shelf.pack('maps/photos/deeper');
  symlinkSync(join(maps, 'nowhere'), join(maps, 'dangling.tpack'), 'dir');
  return { shelf, maps, short, good, flipped };
}

// slow: it writes a library of pack folders and scans it several times.
test(
  'a scan lists what it can read, names what it cannot, checks digests afterwards and marks what vanished',
  { tags: ['security', 'slow'] },
  async () => {
    const { shelf, maps, short, good, flipped } = aLibrary();
    const catalogue = temporaryCatalogue();
    removals.push(catalogue.remove);

    // Every read of a digest waits until the test lets it go.
    let release = (): void => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    let digestReads = 0;
    const library = openLibrary(catalogue.folder, async (path, flags) => {
      const handle = await openFile(path, flags);
      const read = handle.read.bind(handle) as ReadAt;
      const gated: ReadAt = async (buffer, ...rest) => {
        // A digest reads in whole mebibytes; a manifest and a header are smaller.
        if (buffer.byteLength === 1024 * 1024) {
          digestReads += 1;
          await gate;
        }
        return read(buffer, ...rest);
      };
      return Object.assign(handle, { read: gated });
    });
    const scan = (force = false) => library.call('library.scan', { force, nowMs: NOW_MS });
    const problems = async () => {
      const { rows } = await library.call('library.problems', { limit: 200 });
      return rows.map((row) => `${row.relPath}: ${row.code}`);
    };

    await library.call('library.add', { path: maps, nowMs: NOW_MS });
    // The rows are there, and queries are answered, while no digest has been read to its end.
    expect(await scan()).toMatchObject({ problems: 5 });
    expect(await library.statuses()).toEqual([
      ['flipped', 'ok'],
      ['good', 'ok'],
      ['linked-out', 'invalid'],
      ['newer', 'newer_schema'],
      ['short', 'invalid'],
    ]);
    release();
    await library.idle();
    expect(await library.statuses()).toEqual([
      ['flipped', 'invalid'],
      ['good', 'ok'],
      ['linked-out', 'invalid'],
      ['newer', 'newer_schema'],
      ['short', 'invalid'],
    ]);
    expect(await problems()).toEqual([
      'flipped.tpack: hash_mismatch',
      'garbled.tpack: parse',
      'linked-out.tpack: io',
      'newer.tpack: newer_schema',
      'short.tpack: hash_mismatch',
      'unknown-key.tpack: schema',
    ]);
    // Sources, descriptions and names are searched folded.
    const found = library.driver
      .prepare<[], { n: number }>(
        `SELECT count(*) AS n FROM search_fts WHERE search_fts MATCH 'αμυνα good'`,
      )
      .get();
    expect(found?.n).toBe(1);
    // What goes to the log is counts and codes: the log would refuse anything else.
    for (const { event, ...data } of library.reports) {
      expect.soft(DiagnosticData[event].safeParse(data).success, event).toBe(true);
    }

    // Nothing changed: nothing is written, announced or read again.
    const before = { reads: digestReads, changed: library.counts.changed };
    expect(await scan()).toMatchObject({ indexed: 0, problems: 6 });
    await library.idle();
    expect({ reads: digestReads, changed: library.counts.changed }).toEqual(before);
    // A copy that was still under way comes good at the next scan.
    writeFileSync(join(short.folder, 'elevation.pmtiles'), anArchive(2));
    expect(await scan()).toMatchObject({ indexed: 1, problems: 5 });
    await library.idle();
    // A wrong digest is read again only when the person asks.
    const reads = digestReads;
    expect(await scan(true)).toMatchObject({ indexed: 1 });
    // While it is read again it is still damaged.
    expect((await library.statuses())[0]).toEqual(['flipped', 'invalid']);
    await library.idle();
    expect(digestReads).toBeGreaterThan(reads);
    // The archive is replaced, the manifest is as it was.
    writeFileSync(join(flipped.folder, 'elevation.pmtiles'), anArchive(2));
    expect(await scan(true)).toMatchObject({ indexed: 1 });
    await library.idle();
    expect((await library.statuses())[0]).toEqual(['flipped', 'ok']);
    expect(await problems()).toHaveLength(4);

    // The drive is pulled out, and put back.
    const listed = await library.statuses();
    renameSync(maps, `${maps}-away`);
    await scan();
    expect((await library.statuses()).map(([, status]) => status)).toEqual(
      Array(5).fill('missing'),
    );
    expect((await library.call('library.roots', {})).roots).toMatchObject([
      { label: `${shelf.root.split(/[\\/]/).at(-1) ?? ''}/maps`, status: 'missing' },
    ]);
    renameSync(`${maps}-away`, maps);
    // A pack folder that vanishes by itself stays in the list too.
    rmSync(good.folder, { recursive: true });
    await scan();
    await library.idle();
    expect(await library.statuses()).toEqual(
      listed.map(([name, status]) => [name, name === 'good' ? 'missing' : status]),
    );

    await library.call('library.remove', { rootId: 1 });
    expect(await library.statuses()).toEqual([]);
    expect(await problems()).toEqual([]);
    for (const table of ['terrain_layer', 'search_fts'] as const) {
      expect.soft(rowsIn(library.driver, table), table).toBe(0);
    }
    library.close();
  },
);

const rowsIn = (
  driver: ReturnType<typeof openLibrary>['driver'],
  table: 'terrain_layer' | 'search_fts',
): number => {
  const layers = 'SELECT count(*) AS n FROM terrain_layer';
  const search = 'SELECT count(*) AS n FROM search_fts';
  const statement = table === 'search_fts' ? driver.prepare(search) : driver.prepare(layers);
  return (statement.get() as { n: number }).n;
};

// slow: it writes two database files and waits for the disk.
test(
  'a database that is deleted and rebuilt from the library has the same pack rows',
  { tags: ['format', 'slow'] },
  async () => {
    const { maps } = aLibrary();
    const catalogue = temporaryCatalogue();
    removals.push(catalogue.remove);
    const read = async (): Promise<unknown[][]> => {
      const library = openLibrary(catalogue.folder);
      await library.call('library.add', { path: maps, nowMs: NOW_MS });
      await library.idle();
      const item = 'SELECT * FROM item ORDER BY root_id, rel_path';
      const pack = 'SELECT * FROM terrain_pack ORDER BY item_pk';
      const layer = 'SELECT * FROM terrain_layer ORDER BY item_pk, layer_key';
      const dump = [
        library.driver.prepare(item).all(),
        library.driver.prepare(pack).all(),
        library.driver.prepare(layer).all(),
      ];
      library.close();
      return dump;
    };
    const first = await read();
    expect(first.map((rows) => rows.length)).toEqual([5, 4, 8]);
    rmSync(join(catalogue.folder, 'catalogue.db'));
    expect(await read()).toEqual(first);
  },
);
