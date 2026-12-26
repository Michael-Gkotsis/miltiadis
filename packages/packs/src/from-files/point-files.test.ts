/**
 * Laser points as heights of a pack, with a real GDAL. Skipped, with a note, where no GDAL is installed.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DataError } from '@miltiadis/domain';
import { expect, onTestFinished, test } from 'vitest';
import { openDecoders } from '../decoders.ts';
import { createProcessRunner } from '../gdal/process-runner.ts';
import { joinPacks } from '../join/join-packs.ts';
import { withFile } from '../open-file.ts';
import { openLas, pointsOf } from '../point-cloud/las.ts';
import { titleOf } from '../patch/make-patch.ts';
import { gdalBin } from '../gdal/gdal-bin.testing.ts';
import { readableHeights } from './height-shapes.ts';
import { inspectFile } from './inspect.ts';
import { makePack, sourceTextOf } from './make-pack.ts';

const [WEST, SOUTH, SIDE] = [600_000, 4_400_000, 60] as const;
const CLASS = { unsorted: 1, ground: 2, house: 6, noise: 7, water: 9, wire: 14 } as const;

/** A slope that rises 1 m in 10 to the east and 1 in 20 to the north. */
const slope = (x: number, y: number): number => 300 + x / 10 + y / 20;
const inHouse = (x: number, y: number): boolean => x >= 20 && x < 32 && y >= 20 && y < 30;

/** Written once by laspy with LASzip: LAS 1.4, the points of `plainSlope` marked as ground, EPSG:32634. */
const PACKED = resolve(import.meta.dirname, '../../fixtures/slope.laz');

/** The keys of a GeoTIFF for a system, and with it for the vertical one of NAVD88 in US survey feet. */
const ONLY_UTM = [1, 1, 0, 2, 1024, 0, 1, 1, 3072, 0, 1, 32_634];
const WITH_FEET = [1, 1, 0, 4, ...ONLY_UTM.slice(4), 4096, 0, 1, 6360, 4099, 0, 1, 9003];

/** A LAS 1.2 file with the tags of a GeoTIFF, points every 0.5 m, in order from the south. */
function lasOf(
  points: readonly (readonly [number, number, number, number])[],
  tags = ONLY_UTM,
): Buffer {
  const [headerBytes, noteBytes, recordBytes] = [227, 54, 20];
  const keys = Uint16Array.from(tags);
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
// Water alone does not say that somebody sorted the points.
points.push([59.6, 59.6, slope(59.6, 59.6), CLASS.water]);
points.push([40, 40, 100, CLASS.noise], [41, 41, 900, CLASS.noise], [45, 45, 340, CLASS.wire]);

test.for([
  { points: 'sorted', isEstimate: false },
  { points: 'unsorted', isEstimate: true },
])(
  '$points laser points give the ground under a house and the roof above it',
  { tags: ['format', 'slow'], timeout: 60_000 },
  async ({ isEstimate }, { skip }) => {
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
    const sorted = points.map(([x, y, z, kind]): (typeof points)[number] => {
      const isLeft = !isEstimate || kind === CLASS.noise || kind === CLASS.wire;
      return [x, y, z, isLeft ? kind : CLASS.unsorted];
    });
    writeFileSync(path, lasOf(sorted));

    const file = await inspectFile({ path, shownName: '' }, context);
    expect(file).toMatchObject({
      ...{ kind: 'heights', cellMm: 500, crs: 'WGS 84 / UTM zone 34N' },
      points: { isEstimate },
    });
    if (file.kind !== 'heights') return;
    expect(titleOf('Survey', [file])).toBe(isEstimate ? 'Survey (estimated ground)' : 'Survey');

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
        ...['-q', '-of', 'ENVI', '-overwrite', '-r', 'bilinear', '-te', ...box],
        ...['-ts', '120', '120', raster, plain],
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
    if (!isEstimate) return;

    // Ground that was estimated is called so in the pack, and in one that is joined from it.
    const { box } = file;
    const wishes = { name: 'Points', box, builtOn: '2026-12-25' };
    const outDir = join(folder, 'points.tpack');
    const built = await makePack(
      {
        ...{ ...wishes, verticalDatum: 'EPSG:5716', verticalErrorMm: 300 },
        verticalErrorBasis: 'declared-by-user',
        files: [{ file, source: sourceTextOf(file) }],
      },
      { ...context, workDir: join(folder, 'pack'), outDir },
    );
    if (!built.ok) throw built.error;
    const { manifest } = built.value;
    const joined = await joinPacks(
      { ...wishes, packs: [{ folder: outDir, manifest, patches: [] }] },
      { ...context, workDir: join(folder, 'join'), outDir: join(folder, 'joined.tpack') },
    );
    if (!joined.ok) throw joined.error;
    for (const { sources } of [manifest, joined.value.manifest]) {
      expect(sources.map(({ id, isEstimate: is }) => [id, is])).toEqual([
        ['elevation-1', true],
        ['vector', false],
        ['dsm', false],
      ]);
    }
  },
);

test(
  'packed points read as plain ones, with the unit that the file states, and damaged files are refused',
  { tags: ['security', 'slow'], timeout: 60_000 },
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
    const look = async (bytes: Buffer) => {
      const path = join(folder, 'points.las');
      writeFileSync(path, bytes);
      return inspectFile({ path, shownName: '' }, context);
    };
    const steps = Array.from({ length: 120 }, (_, i) => 0.1 + i / 2);
    const plainSlope = steps.flatMap((y) =>
      steps.map((x) => [x, y, slope(x, y), CLASS.ground] as const),
    );
    const plain = lasOf(plainSlope);
    const packed = readFileSync(PACKED);

    const files = [await look(plain), await look(packed)];
    for (const file of files) {
      expect(file).toMatchObject({ kind: 'heights', cellMm: 500, minM: 300, maxM: 309 });
      expect(file).toMatchObject({ points: { count: 14_400, isEstimate: false } });
    }
    const [first, second] = files.map((file) =>
      file.kind === 'heights' ? readFileSync(file.points?.sample.path ?? '') : null,
    );
    expect(second?.equals(first ?? Buffer.alloc(0))).toBe(true);

    // 300 to 309 feet, which would look like metres, under a header that states a box 300 km wide.
    const lying = lasOf(plainSlope, WITH_FEET);
    lying.writeDoubleLE(WEST + 300_000, 179);
    lying.writeDoubleLE(WEST + 100, 187);
    const inFeet = await look(lying);
    expect(inFeet).toMatchObject({ cellMm: 500, minM: 91, maxM: 94, verticalDatum: 'EPSG:6360' });

    for (const whole of [plain, packed]) {
      for (const share of [0.02, 0.5, 0.98]) {
        const cut = await look(whole.subarray(0, Math.floor(whole.length * share)));
        expect(cut).toMatchObject({ kind: 'unusable', reason: 'unreadable' });
      }
    }
    // Read as a build does, without GDAL: any change gives points or an error of the file.
    const decoders = await openDecoders();
    const outcomes = { refused: 0, read: 0 };
    for (let i = 0; i < 150; i += 1) {
      const changed = Buffer.from(packed);
      changed[(i * 7919) % packed.length] = (i * 101 + 255) % 256;
      const path = join(folder, 'changed.laz');
      writeFileSync(path, changed);
      const isRead = await withFile(path, (file) => {
        const las = openLas(file);
        if (las === null) return false;
        try {
          const reader = pointsOf(file, las, decoders);
          for (let run = reader.next(); run !== null; run = reader.next()) run.classOf(0);
          return true;
        } catch (error) {
          if (error instanceof DataError) return false;
          throw error;
        }
      });
      outcomes[isRead ? 'read' : 'refused'] += 1;
    }
    expect(outcomes.refused).toBeGreaterThan(5);
    expect(outcomes.read).toBeGreaterThan(5);
  },
);
