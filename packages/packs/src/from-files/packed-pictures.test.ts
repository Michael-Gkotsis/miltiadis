/**
 * JPEG 2000 pictures of a planner: every pixel as the program that wrote the file had it, and damaged files.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, onTestFinished, test } from 'vitest';
import { openDecoders } from '../decoders.ts';
import { createProcessRunner } from '../gdal/process-runner.ts';
import { openJpeg2000 } from '../jpeg2000/boxes.ts';
import { withFile } from '../open-file.ts';
import { tileOf } from '../jpeg2000/codestream.ts';
import { gdalBin } from '../gdal/gdal-bin.testing.ts';
import { inspectFile, type Box } from './inspect.ts';
import { unpackPictures } from './packed-pictures.ts';

/**
 * Written once by GDAL with OpenJPEG, without loss, from `pixelAt`: tiles of 64 pixels, upper left corner at
 * 500000, 4500000 in EPSG:32634, cells of 10 m. The GDAL of the application writes no JPEG 2000.
 */
const SLOPE = resolve(import.meta.dirname, '../../fixtures/slope-90x150.jp2');
const [WIDTH, HEIGHT] = [150, 90];
const pixelAt = (x: number, y: number): number[] => [
  ...[x + 60, 2 * y + 20, (x + y) % 256],
  x + y < 60 ? 0 : 255,
];

function aFolder(): string {
  const folder = mkdtempSync(join(tmpdir(), 'packed-pictures-'));
  onTestFinished(() => {
    rmSync(folder, { recursive: true, force: true });
  });
  return folder;
}

test(
  'a JPEG 2000 picture lies where it says, and a pack gets every pixel of the part it needs',
  { tags: ['format', 'slow'], timeout: 30_000 },
  async ({ skip }) => {
    const binDir = gdalBin();
    if (binDir === undefined) return skip('no GDAL: run `bash ci/gdal.sh install`');
    const work = aFolder();
    const runner = createProcessRunner({ binDir, env: process.env });
    const unpacked = async (area?: Box): Promise<Buffer> => {
      const file = await inspectFile(
        { path: SLOPE, shownName: 'slope' },
        { runner, workDir: work },
      );
      if (file.kind !== 'picture') throw new Error(`it is ${file.kind}`);
      expect(file).toMatchObject({ crs: 'WGS 84 / UTM zone 34N', cellMm: 10_000, changes: [] });
      expect(file.corners[0]?.[0]).toBeCloseTo(21, 6);
      const done = await unpackPictures([file], area ?? file.box, {});
      if (!done.ok) throw done.error;
      // As GDAL reads it, not as it was written.
      const plain = `${file.path}.bin`;
      const read = await runner.run('gdalwarp', [
        ...['-q', '-of', 'ENVI', '-co', 'INTERLEAVE=BIP', '-nosrcalpha', file.path, plain],
      ]);
      if (!read.ok) throw read.error;
      return readFileSync(plain);
    };

    const all = Array.from({ length: WIDTH * HEIGHT }, (_, i) =>
      pixelAt(i % WIDTH, Math.floor(i / WIDTH)),
    );
    expect((await unpacked()).equals(Buffer.from(all.flat()))).toBe(true);

    // The upper left 10 by 10 pixels: the tile in the opposite corner is left packed.
    const part = await unpacked([21, 40.65, 21.001, 40.651]);
    expect([...part.subarray(0, 4)]).toEqual(pixelAt(0, 0));
    expect([...part.subarray(-4)]).toEqual([0, 0, 0, 0]);
  },
);

test(
  'a damaged JPEG 2000 picture is refused or decoded, and never breaks the builder',
  { tags: ['security'] },
  async () => {
    const work = aFolder();
    mkdirSync(work, { recursive: true });
    const whole = readFileSync(SLOPE);
    const path = join(work, 'damaged.jp2');
    const outcomes = { refused: 0, decoded: 0 };
    const tryIt = async (bytes: Buffer): Promise<void> => {
      writeFileSync(path, bytes);
      const samples = await withFile(path, async (file) => {
        const picture = openJpeg2000(file);
        if (picture === null) return null;
        const { codestream } = picture;
        const [tile] = codestream.tiles;
        if (tile === undefined || tile.width * tile.height > 1_000_000) return null;
        const decoders = await openDecoders();
        const pixels = tile.width * tile.height;
        return decoders.jpeg2000Tile(
          tileOf(file, codestream, tile),
          codestream.components,
          codestream.depth === 8 ? 1 : 2,
          pixels,
        );
      });
      outcomes[samples === null ? 'refused' : 'decoded'] += 1;
    };
    for (let i = 0; i < 150; i += 1) {
      const at = (i * 7919) % whole.length;
      await tryIt(whole.subarray(0, at));
      const changed = Buffer.from(whole);
      // Most of the harm is done in the headers, which are the first kilobyte or so.
      changed[i < 75 ? (i * 31) % 2400 : at] = (i * 101 + 255) % 256;
      await tryIt(changed);
    }
    // A description of the position that a pattern would search for hours, before the good one.
    const gml = Buffer.from(`<RectifiedGrid>${'<pos'.repeat(1_000_000)}</RectifiedGrid>`);
    const head = Buffer.alloc(8);
    head.writeUInt32BE(gml.length + 8);
    head.write('xml ', 4, 'latin1');
    writeFileSync(path, Buffer.concat([whole.subarray(0, 12), head, gml, whole.subarray(12)]));
    expect(await withFile(path, openJpeg2000)).toMatchObject({ gml: { crs: 'EPSG:32634' } });

    expect(outcomes.refused).toBeGreaterThan(100);
    expect(outcomes.decoded).toBeGreaterThan(0);
  },
);
