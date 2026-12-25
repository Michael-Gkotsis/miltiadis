/**
 * Laser points as heights of a pack, with a real GDAL. Skipped, with a note, where no GDAL is installed.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, onTestFinished, test } from 'vitest';
import { createProcessRunner } from '../gdal/process-runner.ts';
import { gdalBin } from '../testing.ts';
import { readableHeights } from './height-shapes.ts';
import { inspectFile } from './inspect.ts';

const [WEST, SOUTH, SIDE] = [600_000, 4_400_000, 60] as const;
const CLASS = { unsorted: 1, ground: 2, house: 6, noise: 7, wire: 14 } as const;

/** A slope that rises 1 m in 10 to the east and 1 in 20 to the north. */
const slope = (x: number, y: number): number => 300 + x / 10 + y / 20;
const inHouse = (x: number, y: number): boolean => x >= 20 && x < 32 && y >= 20 && y < 30;

/** A LAS 1.2 file with the tags of a GeoTIFF for EPSG:32634, points every 0.5 m, in order from the south. */
function lasOf(points: readonly (readonly [number, number, number, number])[]): Buffer {
  const [headerBytes, noteBytes, recordBytes] = [227, 54, 20];
  const keys = Uint16Array.from([1, 1, 0, 2, 1024, 0, 1, 1, 3072, 0, 1, 32_634]);
  const start = headerBytes + noteBytes + keys.byteLength;
  const file = Buffer.alloc(start + points.length * recordBytes);
  file.write('LASF', 0, 'latin1');
  file.writeUInt8(1, 24);
  file.writeUInt8(2, 25);
  file.writeUInt16LE(headerBytes, 94);
  file.writeUInt32LE(start, 96);
  file.writeUInt32LE(1, 100);
  file.writeUInt16LE(recordBytes, 105);
  file.writeUInt32LE(points.length, 107);
  const offset = [WEST, SOUTH, 0] as const;
  for (const axis of [0, 1, 2] as const) {
    const all = points.map((point) => point[axis] + offset[axis]);
    file.writeDoubleLE(0.001, 131 + 8 * axis);
    file.writeDoubleLE(offset[axis], 155 + 8 * axis);
    file.writeDoubleLE(Math.max(...all), 179 + 16 * axis);
    file.writeDoubleLE(Math.min(...all), 187 + 16 * axis);
  }
  file.write('LASF_Projection', headerBytes + 2, 'latin1');
  file.writeUInt16LE(34_735, headerBytes + 18);
  file.writeUInt16LE(keys.byteLength, headerBytes + 20);
  Buffer.from(keys.buffer).copy(file, headerBytes + noteBytes);
  for (const [i, [x, y, z, kind]] of points.entries()) {
    const at = start + i * recordBytes;
    for (const [axis, value] of [x, y, z].entries()) {
      file.writeInt32LE(Math.round(value * 1000), at + 4 * axis);
    }
    file.writeUInt8(kind, at + 15);
  }
  return file;
}

const points: (readonly [number, number, number, number])[] = [];
for (let y = 0.1; y < SIDE; y += 0.5) {
  for (let x = 0.2; x < SIDE; x += 0.5) {
    points.push(inHouse(x, y) ? [x, y, 320, CLASS.house] : [x, y, slope(x, y), CLASS.ground]);
  }
}
points.push([40, 40, 100, CLASS.noise], [41, 41, 900, CLASS.noise], [45, 45, 340, CLASS.wire]);

test(
  'sorted laser points give the ground under a house and the roof above it',
  { tags: ['format', 'slow'], timeout: 60_000 },
  async ({ skip }) => {
    const binDir = gdalBin();
    if (binDir === undefined) return skip('no GDAL: run `bash ci/gdal.sh install`');
    const folder = mkdtempSync(join(tmpdir(), 'point-files-'));
    onTestFinished(() => {
      rmSync(folder, { recursive: true, force: true });
    });
    const workDir = join(folder, 'work');
    mkdirSync(workDir);
    const context = { runner: createProcessRunner({ binDir, env: process.env }), workDir };
    const path = join(folder, 'points.las');
    writeFileSync(path, lasOf(points));
    const unsorted = join(folder, 'unsorted.las');
    writeFileSync(unsorted, lasOf(points.map(([x, y, z]) => [x, y, z, CLASS.unsorted])));

    const file = await inspectFile({ path, shownName: '' }, context);
    expect(file).toMatchObject({ kind: 'heights', cellMm: 500, crs: 'WGS 84 / UTM zone 34N' });
    expect(await inspectFile({ path: unsorted, shownName: '' }, context)).toMatchObject({
      reason: 'unsorted-points',
    });
    if (file.kind !== 'heights') return;

    const read = await readableHeights([file], file.box, { leastCellMm: 1 }, context);
    if (!read.ok) throw read.error;
    const [made] = read.value;
    // The slope, the middle of the house, the wire and the noise.
    const places = [
      [10.25, 50.25],
      [55.25, 5.25],
      [26.25, 25.25],
      [45.25, 45.25],
      [40.25, 40.25],
      [41.25, 41.25],
    ] as const;
    const heightsOf = async (raster: string): Promise<number[]> => {
      const plain = join(workDir, 'plain.bin');
      const box = [WEST, SOUTH, WEST + SIDE, SOUTH + SIDE].map(String);
      const read = await context.runner.run('gdalwarp', [
        ...[
          '-q',
          '-of',
          'ENVI',
          '-overwrite',
          '-r',
          'bilinear',
          '-te',
          ...box,
          '-ts',
          '120',
          '120',
          raster,
          plain,
        ],
      ]);
      if (!read.ok) throw read.error;
      const heights = new Float32Array(new Uint8Array(readFileSync(plain)).buffer);
      return places.map(
        ([x, y]) => heights[(119 - Math.floor(y * 2)) * 120 + Math.floor(x * 2)] ?? 0,
      );
    };
    const ground = await heightsOf(made?.raster.path ?? '');
    const surface = await heightsOf(made?.surface?.path ?? '');
    for (const [i, [x, y]] of places.entries()) {
      const isHouse = inHouse(x, y);
      // Within half a cell of the slope; the filling under the house is a little less sure.
      expect(Math.abs((ground[i] ?? 0) - slope(x, y))).toBeLessThan(isHouse ? 0.3 : 0.05);
      expect(Math.abs((surface[i] ?? 0) - (isHouse ? 320 : slope(x, y)))).toBeLessThan(0.1);
    }
  },
);
