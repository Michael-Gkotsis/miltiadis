/**
 * Contour lines and spot heights as heights of a pack, with a real GDAL. Skipped, with a note, where no GDAL
 * is installed.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, onTestFinished, test } from 'vitest';
import { createProcessRunner } from '../gdal/process-runner.ts';
import { hasThousands } from '../from-shapes/vertices.ts';
import { gdalBin } from '../gdal/gdal-bin.testing.ts';
import { statedDatum, unitsOf } from './file-facts.ts';
import { heightLayerOf, readableHeights } from './height-shapes.ts';
import { inspectFile } from './inspect.ts';

/** A valley that runs north: 200 m at its floor and rising 1 m every 20 m to both sides. */
const VALLEY = { lon: 24.02, lat: 38.01, metresPerDegree: 87_800 } as const;
const groundAt = (lon: number): number =>
  200 + (Math.abs(lon - VALLEY.lon) * VALLEY.metresPerDegree) / 20;

test(
  'contour lines and spot heights of two files give one ground, with an error that holds',
  { tags: ['format', 'slow'], timeout: 60_000 },
  async ({ skip }) => {
    const binDir = gdalBin();
    if (binDir === undefined) return skip('no GDAL: run `bash ci/gdal.sh install`');
    const folder = mkdtempSync(join(tmpdir(), 'height-shapes-'));
    onTestFinished(() => {
      rmSync(folder, { recursive: true, force: true });
    });
    const work = join(folder, 'work');
    mkdirSync(work);
    const runner = createProcessRunner({ binDir, env: process.env });
    const context = { runner, workDir: work };

    // A line every 5 m of height, on both sides, and none on the floor.
    const lines = Array.from({ length: 8 }, (_, i) => 205 + 5 * i).flatMap((height) =>
      [-1, 1].map((side) => {
        const lon = VALLEY.lon + (side * (height - 200) * 20) / VALLEY.metresPerDegree;
        const coordinates = Array.from({ length: 201 }, (_, i) => [lon, 38 + i * 0.0001]);
        const geometry = { type: 'LineString', coordinates };
        return { type: 'Feature', properties: { ID: height, ELEV_M: height }, geometry };
      }),
    );
    const contours = join(folder, 'contours.geojson');
    writeFileSync(contours, JSON.stringify({ type: 'FeatureCollection', features: lines }));
    const floor = Array.from(
      { length: 50 },
      (_, i) => `${String(VALLEY.lon)};${String(38 + i * 0.0004)};200,0`,
    );
    const spots = join(folder, 'points.csv');
    writeFileSync(spots, `lon;lat;z\n${floor.join('\n')}\n`);

    const found = await Promise.all(
      [contours, spots].map((path) => inspectFile({ path, shownName: '' }, context)),
    );
    expect(found).toMatchObject([
      { kind: 'heights', minM: 205, maxM: 240, shapes: { layers: [{ field: 'ELEV_M' }] } },
      { kind: 'heights', minM: 200, maxM: 200, shapes: { layers: [{ field: 'z' }] } },
    ]);
    const files = found.filter((file) => file.kind === 'heights');
    const statedM = (files[0]?.shapes?.errorMm ?? 0) / 1000;
    // At most the height between two lines, and more than nothing.
    expect(statedM).toBeGreaterThan(0);
    expect(statedM).toBeLessThan(5);

    const box = [24.013, 38.001, 24.027, 38.018] as const;
    // Cut into several blocks, as a large area is.
    const detail = { leastCellMm: 1000, blockPoints: 700 };
    const read = await readableHeights(files, box, detail, context);
    if (!read.ok) throw read.error;
    expect(read.value).toHaveLength(1);
    // An area of many packs, wider than one zone reaches, and one that the files lie beside.
    const coarse = { leastCellMm: 50_000 };
    const wide = await readableHeights(files, [18, 36, 30, 40], coarse, context);
    expect(wide).toMatchObject({ ok: true, value: [{ raster: { kind: 'heights' } }] });
    const beside = await readableHeights(files, [24.5, 38, 24.6, 38.1], coarse, context);
    expect(beside).toEqual({ ok: true, value: [] });
    const size = 40;
    const raw = join(work, 'ground.bin');
    const warped = await runner.run('gdalwarp', [
      ...['-q', '-of', 'ENVI', '-r', 'bilinear', '-t_srs', 'EPSG:4326', '-te', ...box.map(String)],
      ...['-ts', String(size), '1', read.value[0]?.raster.path ?? '', raw],
    ]);
    if (!warped.ok) throw warped.error;
    const heights = new Float32Array(new Uint8Array(readFileSync(raw)).buffer);
    // The floor comes from the other file: with the lines alone it would lie at 205 m.
    for (const [i, height] of heights.entries()) {
      const lon = box[0] + ((i + 0.5) * (box[2] - box[0])) / size;
      expect(Math.abs(height - groundAt(lon)), `at ${String(lon)}`).toBeLessThan(0.6);
    }

    // Only what a file calls a height counts as one.
    const road = { name: 'roads', file: 'roads', geometry: 'LineString', fields: ['level', 'z'] };
    expect(heightLayerOf(road)).toBeNull();
    const peaks = { name: 'poi', file: 'poi', geometry: 'Point', fields: ['name', 'ele'] };
    expect(heightLayerOf(peaks)).toBeNull();
  },
);

/** New York Long Island, in US survey feet. */
const IN_FEET = 'EPSG:2263';

test(
  'heights count in the unit that the file or its system names, and what was not measured does not count',
  { tags: ['format', 'slow'], timeout: 30_000 },
  async ({ skip }) => {
    const binDir = gdalBin();
    if (binDir === undefined) return skip('no GDAL: run `bash ci/gdal.sh install`');
    const folder = mkdtempSync(join(tmpdir(), 'height-units-'));
    onTestFinished(() => {
      rmSync(folder, { recursive: true, force: true });
    });
    const workDir = join(folder, 'work');
    mkdirSync(workDir);
    const context = { runner: createProcessRunner({ binDir, env: process.env }), workDir };
    /** 100 points, 20 units apart, that rise by 10 to the north from row to row, from 1,000 on. */
    const look = async (crs: string, column: string, written: (height: number) => string) => {
      const path = join(folder, 'points.csv');
      const [east, north] = crs === IN_FEET ? [1_000_000, 200_000] : [600_000, 4_400_000];
      const rows = Array.from({ length: 100 }, (_, i) => {
        const [col, row] = [i % 10, Math.floor(i / 10)];
        const place = `${String(east + 20 * col)};${String(north + 20 * row)}`;
        return `${place};${i === 55 ? '-9999' : written(1000 + 10 * row)}`;
      });
      writeFileSync(path, `x;y;${column}\n${rows.join('\n')}\n`);
      const file = await inspectFile({ path, shownName: '' }, context, { crs, shapes: null });
      if (file.kind !== 'heights') throw new Error(file.kind);
      return file;
    };
    const metres = await look('EPSG:32634', 'z', (height) => `${String(height)},5`);
    expect(metres).toMatchObject({ minM: 1001, maxM: 1091 });
    const parted = (height: number): string =>
      height.toLocaleString('en-US', { minimumFractionDigits: 1 });
    expect(await look('EPSG:32634', 'z', parted)).toMatchObject({ minM: 1000, maxM: 1090 });
    // What stands for "not measured" says nothing of the commas beside it.
    expect(await hasThousands(['950.5', '1,200', '-9999'])).toBe(true);
    expect(await hasThousands(['1,234,567', '1,200'])).toBe(true);
    expect(await hasThousands(['50,125', 'n.a.', '-9999.0'])).toBe(false);
    expect(await hasThousands(['50,25', '503.5'])).toBe(false);
    expect(await hasThousands(['50,125', '0.0', '52.125'])).toBe(false);
    // Nor does a label, or one number that was written in another way than the others.
    expect(await hasThousands(['950.5', '1,200', 'BM 3, old', '1,203.5 m'])).toBe(true);
    expect(await hasThousands(['1,200.5', '1,201.5', '12,5', '0,000.0'])).toBe(true);
    expect(await hasThousands(['50,25', '51,75', '1,200.5'])).toBe(false);
    // The column names feet; then only the system does; then the column says otherwise.
    const plain = String;
    expect(await look('EPSG:32634', 'elev_ft', plain)).toMatchObject({ minM: 305, maxM: 332 });
    expect(await look(IN_FEET, 'z', plain)).toMatchObject({ minM: 305, maxM: 332 });
    expect(await look(IN_FEET, 'z_m', plain)).toMatchObject({ minM: 1000, maxM: 1090 });

    // The system that a file is bound to by a shift has units of its own.
    const bound = `BOUNDCRS[SOURCECRS[PROJCRS["Own",CS[Cartesian,2],LENGTHUNIT["ft",0.3048]]],TARGETCRS[
      GEOGCRS["WGS 84",CS[ellipsoidal,3],LENGTHUNIT["metre",1]]],ABRIDGEDTRANSFORMATION["shift"]]`;
    expect(unitsOf(bound)).toEqual({ across: 0.3048, up: 0.3048, isUpStated: false });
    expect(statedDatum(bound)).toBeNull();

    // Numbered places in even rows are places, not a raster.
    const places = join(folder, 'places.csv');
    writeFileSync(places, 'lon,lat,id\n21,39,1\n21.1,39,2\n21,39.1,3\n21.1,39.1,4\n');
    expect(await inspectFile({ path: places, shownName: '' }, context)).toMatchObject({
      kind: 'features',
      holds: ['place'],
    });

    // Nor are two kinds of height in even rows.
    const rows = (last: string) =>
      [21, 21.1].map((x) => `${String(x)},39,7,${last}\n${String(x)},39.1,8,${last}`);
    writeFileSync(places, `lon,lat,height,elevation\n${rows('125').join('\n')}\n`);
    expect(await inspectFile({ path: places, shownName: '' }, context)).toMatchObject({
      kind: 'features',
    });

    // The north of the raster is the north of the points.
    const read = await readableHeights([metres], metres.box, { leastCellMm: 1000 }, context);
    if (!read.ok) throw read.error;
    const raw = join(workDir, 'rows.bin');
    const warped = await context.runner.run('gdalwarp', [
      ...['-q', '-of', 'ENVI', '-r', 'bilinear', '-ts', '1', '5'],
      ...['-te', '600080', '4400020', '600100', '4400120', read.value[0]?.raster.path ?? '', raw],
    ]);
    if (!warped.ok) throw warped.error;
    const heights = [...new Float32Array(new Uint8Array(readFileSync(raw)).buffer)];
    for (const [i, height] of heights.entries()) expect(height).toBeCloseTo(1055.5 - 10 * i, 0);
  },
);
