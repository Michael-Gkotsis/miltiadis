/**
 * Two packs of a cut area beside the one pack of the same ground, with a real GDAL. Skipped, with a note, where
 * no GDAL is installed.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { frameExtentE7, packFrameOf, type PackManifest } from '@miltiadis/domain';
import { expect, onTestFinished, test } from 'vitest';
import { gdalBin } from '../gdal/gdal-bin.testing.ts';
import { createProcessRunner } from '../gdal/process-runner.ts';
import { dumpGrid } from '../grid/read-layer.ts';
import { extentOf, type Frame } from '../steps/frame.ts';
import { estimatePack } from './estimate.ts';
import { readableHeights } from './height-shapes.ts';
import { inspectFile, type Box } from './inspect.ts';
import { gatherFiles, makePack, sourceTextOf, type PackWishes } from './make-pack.ts';

const [LON, LAT, CELL, SIDE] = [23.95, 38.06, 0.0003, 260] as const;

/** Hills in cells of 0.0003 degrees, about 30 m, which lie turned against the grid of a pack. */
function writeHills(path: string): string {
  const heights = Float32Array.from({ length: SIDE * SIDE }, (_, i) => {
    const [x, y] = [i % SIDE, Math.floor(i / SIDE)];
    return 400 + 120 * Math.sin(x / 9) * Math.cos(y / 7) + ((x * 7 + y * 13) % 5);
  });
  const size = [`samples = ${String(SIDE)}`, `lines = ${String(SIDE)}`, 'bands = 1'];
  const place = ['Geographic Lat/Lon', 1, 1, LON, LAT, CELL, CELL, 'WGS-84'].join(', ');
  const header = ['ENVI', ...size, 'data type = 4', 'interleave = bsq', 'byte order = 0'];
  writeFileSync(path.replace(/bin$/, 'hdr'), [...header, `map info = {${place}}`, ''].join('\n'));
  writeFileSync(path, new Uint8Array(heights.buffer));
  return path;
}

/** A photo of 3 by 1.5 km from `westM` on, in cells of 3 m. It shows ground only in its eastern sixth. */
function writePhoto(path: string, westM: number, northM: number): string {
  const [across, down] = [1024, 512];
  const band = Uint8Array.from({ length: across * down }, (_, i) => (i % across < 860 ? 0 : 200));
  const place = ['UTM', 1, 1, westM, northM, 3, 3, 34, 'North', 'WGS-84'].join(', ');
  const size = [`samples = ${String(across)}`, `lines = ${String(down)}`, 'bands = 3'];
  const header = ['ENVI', ...size, 'data type = 1', 'interleave = bsq', 'byte order = 0'];
  header.push(`map info = {${place}}`, 'data ignore value = 0', '');
  writeFileSync(path.replace(/bin$/, 'hdr'), header.join('\n'));
  writeFileSync(path, Buffer.concat([band, band, band]));
  return path;
}

/** The box of a pack with this frame. */
function boxOf(frame: Frame): Box {
  const extent = frameExtentE7(packFrameOf({ frame }));
  if (!extent.ok) throw new Error(extent.error.code);
  const { minLonE7, minLatE7, maxLonE7, maxLatE7 } = extent.value;
  const box = extentOf(frame, {
    minLon: minLonE7 / 1e7,
    minLat: minLatE7 / 1e7,
    maxLon: maxLonE7 / 1e7,
    maxLat: maxLatE7 / 1e7,
  });
  return [box.minLon, box.minLat, box.maxLon, box.maxLat];
}

/** Every height of the finest level, in centimetres, by its place in the grid of the zone. */
async function heightsOf(folder: string, { frame, analysisGrid }: PackManifest) {
  const [layer] = analysisGrid?.layers ?? [];
  if (!analysisGrid || !layer) throw new Error('no grid');
  const cellM = (analysisGrid.frame.cellMm * 2 ** layer.nativeLevel) / 1000;
  const across = Math.ceil(frame.widthM / cellM / 512);
  const up = Math.ceil(frame.heightM / cellM / 512);
  const found = new Map<string, string>();
  for (let tileX = 0; tileX < across; tileX += 1) {
    for (let tileY = 0; tileY < up; tileY += 1) {
      const at = [layer.nativeLevel, tileX, tileY].join('/');
      const lines = await dumpGrid(join(folder, 'grid', 'elevation.tgs'), at);
      for (const [fromTop, line] of lines.entries()) {
        const y = frame.originNorthingM + (tileY * 512 + 511 - fromTop) * cellM;
        for (const [column, height] of line.split(' ').entries()) {
          const x = frame.originEastingM + (tileX * 512 + column) * cellM;
          if (height !== '-') found.set(`${String(x)} ${String(y)}`, height);
        }
      }
    }
  }
  return found;
}

test(
  'packs beside each other have the heights of one pack over both, and their contours meet at the cut',
  { tags: ['format', 'slow'], timeout: 60_000 },
  async ({ skip }) => {
    const binDir = gdalBin();
    if (binDir === undefined) return skip('no GDAL: run `bash ci/gdal.sh install`');
    const folder = mkdtempSync(join(tmpdir(), 'split-area-'));
    onTestFinished(() => {
      rmSync(folder, { recursive: true, force: true });
    });
    const runner = createProcessRunner({ binDir, env: process.env });
    const scratch = (name: string): string => {
      const made = join(folder, 'work', name);
      mkdirSync(made, { recursive: true });
      return made;
    };
    const path = writeHills(join(folder, 'hills.bin'));
    const file = await inspectFile(
      { path, shownName: 'hills' },
      { runner, workDir: scratch('look') },
    );

    const whole: Frame = {
      utmZone: 34,
      hemisphere: 'N',
      originEastingM: 760_320,
      originNorthingM: 4_209_664,
      widthM: 3072,
      heightM: 1536,
    };
    // One house in the whole area. It stands in the eastern half.
    const ring = [
      [23.9925, 38.004],
      [23.993, 38.004],
      [23.993, 38.0045],
      [23.9925, 38.004],
    ];
    const geometry = { type: 'Polygon', coordinates: [ring] };
    const house = { type: 'Feature', properties: { building: 'yes', height: 8 }, geometry };
    const outlinePath = join(folder, 'house.geojson');
    writeFileSync(outlinePath, JSON.stringify({ type: 'FeatureCollection', features: [house] }));
    const outline = await inspectFile(
      { path: outlinePath, shownName: 'house' },
      { runner, workDir: scratch('look-house') },
    );
    // The box of the photo covers the whole area and its ground only the eastern half. The other photo is of
    // another place.
    const northM = whole.originNorthingM + whole.heightM;
    const photos = await Promise.all(
      [whole.originEastingM, 700_000].map((westM, i) => {
        const shownName = i === 0 ? 'photo' : 'photo of another place';
        const at = writePhoto(join(folder, `photo-${String(i)}.bin`), westM, northM);
        return inspectFile(
          { path: at, shownName },
          { runner, workDir: scratch(`look-${String(i)}`) },
        );
      }),
    );
    const wishesFor = (name: string, frame: Frame): PackWishes => ({
      name,
      box: boxOf(frame),
      quality: 'exact',
      verticalDatum: 'EPSG:5716',
      verticalErrorMm: 1000,
      verticalErrorBasis: 'declared-by-user',
      builtOn: '2026-12-25',
      files: [file, outline, ...photos].map((each) => ({ file: each, source: sourceTextOf(each) })),
    });
    const cutM = whole.originEastingM + 1536;
    const left = { ...whole, widthM: 1536 };
    const right = { ...left, originEastingM: cutM };
    const gathered = await gatherFiles(wishesFor('Area', whole), {
      runner,
      workDir: scratch('files'),
    });
    if (!gathered.ok) throw gathered.error;
    const built = async (name: string, frame: Frame, part?: number) => {
      const area = { id: 'an-area', name: 'Area', part: part ?? 1, parts: 2 };
      const outDir = join(folder, `${name}.tpack`);
      const made = await makePack(
        { ...wishesFor(name, frame), ...(part && { part: { utmZone: 34, area } }) },
        { runner, workDir: scratch(name), outDir },
        part === undefined ? undefined : gathered.value,
      );
      if (!made.ok) throw made.error;
      const { manifest } = made.value;
      expect(manifest.frame).toEqual(frame);
      expect(manifest.area).toEqual(part === undefined ? null : area);
      return { manifest, heights: await heightsOf(outDir, manifest) };
    };
    const [one, west, east] = await Promise.all([
      built('one', whole),
      built('west', left, 1),
      built('east', right, 2),
    ]);
    // Only the pack with the house holds an estimate.
    expect(west.manifest.analysisGrid?.objects).toBeNull();
    expect(east.manifest.analysisGrid?.objects).toMatchObject({ withHeight: 1 });
    // A photo that shows nothing of a pack is left out of it, and named in no other place either.
    const photosOf = ({ layers, sources }: PackManifest) => [
      layers.filter(({ key }) => key === 'imagery').length,
      ...sources.filter(({ id }) => id === 'imagery').map(({ title }) => title),
    ];
    expect([one, west, east].map(({ manifest }) => photosOf(manifest))).toEqual([
      [1, 'photo'],
      [0],
      [1, 'photo'],
    ]);
    // Heights of trees that lie outside an area do not make its pack larger.
    if (file.kind !== 'heights') throw new Error('no heights');
    const trees = { ...file, box: [25, 38, 25.1, 38.1] as const };
    expect(estimatePack([file], boxOf(left), [trees])).toEqual(estimatePack([file], boxOf(left)));

    const beside = new Map([...west.heights, ...east.heights]);
    expect(beside.size).toBe(west.heights.size + east.heights.size);
    expect(beside.size).toBeGreaterThan(100_000);
    const other = [...one.heights].filter(([at, height]) => beside.get(at) !== height);
    expect(other.slice(0, 5)).toEqual([]);
    expect(beside.size).toBe(one.heights.size);

    /** The contours that end at the cut: their height and how far north, in tenths of a metre. */
    const endsAtCut = async (name: string): Promise<string[]> => {
      const lines = join(folder, 'work', name, 'steps', 'contour_layers.gpkg');
      const ends: string[] = [];
      for (const layer of ['contour_5', 'contour_25', 'contour_100']) {
        const table = join(folder, `${name}-${layer}.csv`);
        const run = await runner.run('ogr2ogr', [
          ...['-f', 'CSV', '-lco', 'GEOMETRY=AS_WKT', table, lines, layer],
        ]);
        if (!run.ok) throw run.error;
        for (const line of readFileSync(table, 'utf8').split('\n').slice(1)) {
          const height = line.split(',').at(-1) ?? '';
          for (const [, x, y] of line.matchAll(/(\d+(?:\.\d+)?) (\d+(?:\.\d+)?)/g)) {
            if (Number(x) === cutM) ends.push(`${height} ${Number(y).toFixed(1)}`);
          }
        }
      }
      return ends.sort();
    };
    const ends = await endsAtCut('west');
    expect(ends.length).toBeGreaterThan(10);
    expect(await endsAtCut('east')).toEqual(ends);

    // Contours in an area of many packs, wider than one zone reaches: those far apart make a raster for each zone.
    const sheet = async (lon: number) => {
      const lines = Array.from({ length: 12 }, (_, i) => ({
        type: 'Feature',
        properties: { elevation: 300 + i * 5 },
        geometry: {
          type: 'LineString',
          coordinates: Array.from({ length: 40 }, (_, j) => [lon + j * 0.0002, 38 + i * 0.0004]),
        },
      }));
      const name = `contours-${String(lon)}`;
      const path = join(folder, `${name}.geojson`);
      writeFileSync(path, JSON.stringify({ type: 'FeatureCollection', features: lines }));
      const found = await inspectFile(
        { path, shownName: name },
        { runner, workDir: scratch(name) },
      );
      if (found.kind !== 'heights') throw new Error('no heights');
      return found;
    };
    const sheets = await Promise.all([19.9, 22.9, 28.2].map(sheet));
    const named = (of: Awaited<ReturnType<typeof readableHeights>>) => {
      if (!of.ok) throw of.error;
      return of.value.map(({ files }) => files.map(({ shownName }) => shownName));
    };
    const read = async (box: Box) =>
      named(
        await readableHeights(
          sheets,
          box,
          { leastCellMm: 1000 },
          { runner, workDir: scratch('read') },
        ),
      );
    expect(await read([18, 36, 30, 40])).toEqual([
      ['contours-19.9', 'contours-22.9'],
      ['contours-28.2'],
    ]);
    expect(await read([22.8, 37.9, 23, 38.1])).toEqual([['contours-22.9']]);
    expect(await read([24.5, 38, 24.6, 38.1])).toEqual([]);
  },
);
