import { renameSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, expect, test } from 'vitest';
import { createPackMounts } from '../packs/mounts.ts';
import { openPack } from '../packs/open-pack.ts';
import { addGrid, anArchive, packShelf } from '../packs/pack-folder.testing.ts';
import { nodeFilePort } from './files.ts';
import { createAppHandler, type Rejection } from './handler.ts';
import { createPackRange, PACK_RANGE_MAX_BYTES, PackCounter } from './pack-range.ts';
import { createRootRegistry } from './roots.ts';

const shelf = packShelf();
afterAll(() => {
  shelf.remove();
});

// `slow` (test-strategy Rule 4): about 100 ms against the 50 ms cap of a unit test; it sends the
// largest range, 8 MiB, from a real file.
test(
  '~pack serves one range of at most 8 MiB of a listed archive from its open handle, answers 416 or 404 otherwise and counts what it sends',
  { tags: ['security', 'slow'] },
  async () => {
    const large = PACK_RANGE_MAX_BYTES + 4096;
    const { folder, manifest } = addGrid(shelf.pack('served', { basemapBytes: large }));
    writeFileSync(join(folder, 'other.pmtiles'), anArchive(3));
    const mounts = createPackMounts();
    expect((await openPack(folder, mounts, { patchesFolder: '' })).ok).toBe(true);
    const id = manifest.contentHash.slice(0, 16);

    const rejected: Rejection[] = [];
    const packs = createPackRange(mounts);
    const roots = createRootRegistry();
    // The pack mounts alone may have this name.
    expect(() => {
      roots.mount('~pack', folder);
    }).toThrow('protocol.mount.reserved');
    const handle = createAppHandler({
      bundleDir: shelf.root,
      roots,
      // A pack request reaches no path: it is answered from the handles that opening made.
      files: {
        ...nodeFilePort,
        size: () => Promise.reject(new Error('a path was asked about')),
        realPath: () => Promise.reject(new Error('a path was asked about')),
      },
      packs,
      report: (rejection) => rejected.push(rejection),
    });
    const get = (path: string, range?: string, method = 'GET'): Promise<Response> =>
      handle({
        method,
        url: `app://bundle/~pack/${path}`,
        headers: new Headers(range === undefined ? {} : { Range: range }),
      });
    const basemap = `${id}/basemap.pmtiles`;
    const elevation = `${id}/elevation.pmtiles`;

    // What was opened stays what is served: the name now leads out of the pack.
    writeFileSync(join(shelf.root, 'secret.bin'), 'secret'.repeat(1000));
    renameSync(join(folder, 'elevation.pmtiles'), join(folder, 'moved'));
    symlinkSync(join(shelf.root, 'secret.bin'), join(folder, 'elevation.pmtiles'), 'file');

    const part = await get(elevation, 'bytes=0-126');
    expect.soft(part.status).toBe(206);
    for (const [name, value] of Object.entries({
      'Content-Type': 'application/octet-stream',
      'Content-Length': '127',
      'Content-Range': 'bytes 0-126/4096',
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-store',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'X-Content-Type-Options': 'nosniff',
    })) {
      expect.soft(part.headers.get(name), name).toBe(value);
    }
    expect.soft(new Uint8Array(await part.arrayBuffer())).toEqual(anArchive(2).subarray(0, 127));

    const grid = await get(`${id}/grid/elevation.tgs`, 'bytes=0-3');
    expect.soft(grid.headers.get('Content-Type')).toBe('application/octet-stream');
    expect.soft(await grid.text()).toBe('TGS1');

    const tail = await get(elevation, 'bytes=4000-999999');
    expect.soft(tail.headers.get('Content-Range')).toBe('bytes 4000-4095/4096');
    expect.soft(new Uint8Array(await tail.arrayBuffer())).toEqual(anArchive(2).subarray(4000));

    const largest = await get(basemap, `bytes=0-${String(PACK_RANGE_MAX_BYTES - 1)}`);
    expect.soft(largest.status).toBe(206);
    expect.soft((await largest.arrayBuffer()).byteLength).toBe(PACK_RANGE_MAX_BYTES);

    const head = await get(elevation, 'bytes=0-9', 'HEAD');
    expect.soft(head.status).toBe(206);
    expect.soft((await head.arrayBuffer()).byteLength).toBe(0);
    expect.soft(rejected).toEqual([]);

    const unsatisfiable: readonly [path: string, range: string | undefined, size: number][] = [
      [elevation, undefined, 4096],
      [elevation, 'bytes=0-1,4-5', 4096],
      [elevation, 'bytes=abc', 4096],
      [elevation, 'bytes=5-2', 4096],
      [elevation, 'bytes=4096-', 4096],
      [basemap, `bytes=0-${String(PACK_RANGE_MAX_BYTES)}`, large],
      [basemap, 'bytes=0-', large],
      [basemap, `bytes=-${String(PACK_RANGE_MAX_BYTES + 1)}`, large],
    ];
    for (const [path, range, size] of unsatisfiable) {
      const response = await get(path, range);
      expect.soft(response.status, range).toBe(416);
      expect.soft(response.headers.get('Content-Range'), range).toBe(`bytes */${String(size)}`);
      expect.soft((await response.arrayBuffer()).byteLength, range).toBe(0);
      expect.soft(rejected.at(-1), range).toEqual({ status: 416, reason: 'range' });
    }

    expect.soft(Array.from(packs.counters)).toEqual([4, 127 + 4 + 96 + PACK_RANGE_MAX_BYTES]);
    expect.soft(packs.counters[PackCounter.Requests]).toBe(4);

    const refused: readonly [path: string, reason: string][] = [
      [`${id}/manifest.json`, 'not-found'],
      [`${id}/other.pmtiles`, 'not-found'],
      [`${id}/Elevation.pmtiles`, 'not-found'],
      [`${id}/sub/elevation.pmtiles`, 'not-found'],
      [`${id}/elevation.tgs`, 'not-found'],
      [`${id}/grid/surface.tgs`, 'not-found'],
      [`${id}/grid/`, 'empty-segment'],
      ['elevation.pmtiles', 'not-found'],
      ['0000000000000000/elevation.pmtiles', 'unknown-mount'],
      [`${id}/..%2fsecret.bin`, 'dot-segment'],
    ];
    for (const [path, reason] of refused) {
      const response = await get(path, 'bytes=0-9');
      expect.soft(response.status, path).toBe(reason.endsWith('-segment') ? 400 : 404);
      expect.soft(rejected.at(-1)?.reason, path).toBe(reason);
    }

    // An archive that shrank under its handle gives no part of an answer.
    truncateSync(join(folder, 'moved'), 8);
    expect.soft((await get(elevation, 'bytes=0-9')).status).toBe(404);
    expect.soft(rejected.at(-1)?.reason).toBe('read-failed');

    await mounts.close(id);
    expect.soft((await get(basemap, 'bytes=0-9')).status).toBe(404);
    expect.soft(rejected.at(-1)?.reason).toBe('unknown-mount');
  },
);
