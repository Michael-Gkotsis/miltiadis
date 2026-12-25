/**
 * Packs from a planner's own files, with a real GDAL. Skipped, with a note, where no GDAL is installed.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { PMTiles } from 'pmtiles';
import { expect, onTestFinished, test } from 'vitest';
import { createProcessRunner } from '../gdal/process-runner.ts';
import type { GdalProgram, GdalRunner } from '../gdal/runner.ts';
import { dumpGrid, gridLayerFacts } from '../grid/read-layer.ts';
import { tileRange } from '../raster/mercator.ts';
import type { PackQuality } from '../quality.ts';
import { NodeFileSource } from '../pmtiles/node-file-source.ts';
import { makePatch } from '../patch/make-patch.ts';
import { verifyPack } from '../verify.ts';
import { GEOID_FILE } from './above-sea.ts';
import { gatherFeatures } from './gather-features.ts';
import { plainPictures } from './gather-rasters.ts';
import { ELLIPSOID, inspectFile, type InspectedFile } from './inspect.ts';
import { idOf, makePack, packDatum, sourceTextOf } from './make-pack.ts';
import { listPlannerFiles } from './planner-files.ts';
import { previewHeights } from './preview.ts';

/** The GDAL of `MILTIADIS_GDAL_BIN`, or else the pinned one of `ci/gdal.sh` when it is installed. */
function gdalBin(): string | undefined {
  const named = process.env['MILTIADIS_GDAL_BIN'];
  if (named !== undefined) return named;
  const script = resolve(import.meta.dirname, '../../../..', 'ci/gdal.sh');
  const pinned = spawnSync('bash', [script, 'bin'], { encoding: 'utf8' });
  return pinned.status === 0 ? pinned.stdout.trim() : undefined;
}

/** A small place with every kind of feature, tagged as OpenStreetMap does. */
const OSM = `<?xml version="1.0" encoding="UTF-8"?>
<osm version="0.6"><bounds minlat="38.0" minlon="24.0" maxlat="38.01" maxlon="24.01"/>
<node id="1" lat="38.001" lon="24.001"/><node id="2" lat="38.005" lon="24.005"/>
<node id="3" lat="38.005" lon="24.006"/><node id="4" lat="38.004" lon="24.006"/>
<node id="5" lat="38.002" lon="24.002"><tag k="place" v="village"/><tag k="name" v="Χωριό"/><tag k="name:en" v="Village"/></node>
<node id="6" lat="38.003" lon="24.002"><tag k="natural" v="peak"/><tag k="ele" v="512"/></node>
<way id="10"><nd ref="1"/><nd ref="2"/><tag k="highway" v="track"/><tag k="bridge" v="yes"/></way>
<way id="11"><nd ref="1"/><nd ref="3"/><tag k="highway" v="proposed"/></way>
<way id="12"><nd ref="2"/><nd ref="3"/><nd ref="4"/><nd ref="2"/><tag k="building" v="yes"/></way>
<way id="13"><nd ref="2"/><nd ref="3"/><nd ref="4"/><nd ref="2"/><tag k="natural" v="water"/><tag k="water" v="lake"/></way>
</osm>
`;

interface Bench {
  readonly folder: string;
  readonly runner: GdalRunner;
  /** Runs a program that has to work. */
  readonly gdal: (program: GdalProgram, ...args: string[]) => Promise<void>;
  /** What the files below hold, by the name that the planner sees. */
  readonly inspect: (...paths: string[]) => Promise<Record<string, InspectedFile>>;
}

function bench(binDir: string): Bench {
  const folder = mkdtempSync(join(tmpdir(), 'from-files-'));
  onTestFinished(() => {
    rmSync(folder, { recursive: true, force: true });
  });
  const work = join(folder, 'work');
  mkdirSync(work);
  const runner = createProcessRunner({ binDir, env: process.env });
  return {
    folder,
    runner,
    async gdal(program, ...args) {
      const run = await runner.run(program, args);
      if (!run.ok) throw run.error;
    },
    async inspect(...paths) {
      const files = await listPlannerFiles(paths, runner, work);
      const found: Record<string, InspectedFile> = {};
      for (const file of files) found[file.shownName] = await inspectFile(file, runner, work);
      return found;
    },
  };
}

/** Heights that rise to the east, 30 by 30 cells over 0.012 degrees, in the format of ESRI. */
function writeHeights(folder: string, name: string, perMetre = 1): string {
  const rows = Array.from({ length: 30 }, () =>
    Array.from({ length: 30 }, (_, column) => String((100 + column * 4) * perMetre)).join(' '),
  );
  const head = 'ncols 30\nnrows 30\nxllcorner 23.999\nyllcorner 37.999\ncellsize 0.0004\n';
  const path = join(folder, `${name}.asc`);
  writeFileSync(path, `${head}${rows.join('\n')}\n`);
  return path;
}

test(
  'heights, pictures, features and zips are told apart, with what the pack needs to know of each',
  { tags: ['format', 'slow'] },
  async ({ skip }) => {
    const binDir = gdalBin();
    if (binDir === undefined) return skip('no GDAL: run `bash ci/gdal.sh install`');
    const { folder, gdal, inspect } = bench(binDir);
    const chosen = join(folder, 'chosen');
    mkdirSync(chosen);
    const plain = writeHeights(folder, 'plain');
    const tiff = (name: string): string => join(chosen, name);
    // US survey feet above sea level (NAVD88), as American files have them.
    await gdal(
      'gdal',
      'raster',
      'convert',
      '-q',
      writeHeights(folder, 'feet', 3937 / 1200),
      tiff('f.tif'),
    );
    await gdal('gdal', 'raster', 'edit', '-q', '--crs', 'EPSG:4326+6360', tiff('f.tif'));
    const warp = ['-q', '-s_srs', 'EPSG:4326', '-t_srs', 'EPSG:2100', '-r', 'bilinear'];
    await gdal('gdalwarp', ...warp, '-ot', 'Float32', plain, tiff('greek_grid.tif'));
    await gdal('gdalwarp', ...warp, '-ot', 'Byte', plain, tiff('grey.tif'));
    writeHeights(chosen, 'nowhere');
    writeFileSync(join(chosen, 'map.osm'), OSM);
    writeFileSync(join(chosen, 'notes.txt'), 'no map file');
    writeFileSync(join(chosen, 'broken.tif'), 'not a picture');
    // A finished pack is named as one, not taken apart.
    const pack = join(folder, 'done.tpack');
    mkdirSync(pack);
    for (const name of ['manifest.json', 'elevation.pmtiles'])
      writeFileSync(join(pack, name), '{}');
    const packZip = `/vsizip/${join(chosen, 'done.tpack.zip')}/done.tpack`;
    await gdal('gdal', 'vsi', 'copy', '-q', '-r', `${pack}/`, packZip);
    const inZip = `/vsizip/${join(chosen, 'more.zip')}/dromoi.geojson`;
    const line = {
      type: 'LineString',
      coordinates: [
        [24, 38],
        [24.01, 38.01],
      ],
    };
    writeFileSync(
      join(folder, 'dromoi.geojson'),
      JSON.stringify({ type: 'Feature', properties: {}, geometry: line }),
    );
    await gdal('gdal', 'vsi', 'copy', '-q', join(folder, 'dromoi.geojson'), inZip);
    // 30 MB of zeros in 30 kB: 1,000 to 1.
    writeFileSync(join(folder, 'zeros.geojson'), Buffer.alloc(30_000_000));
    const bomb = `/vsizip/${join(chosen, 'bomb.zip')}/zeros.geojson`;
    await gdal('gdal', 'vsi', 'copy', '-q', join(folder, 'zeros.geojson'), bomb);

    const found = await inspect(chosen);
    expect(Object.keys(found).sort()).toEqual([
      'bomb.zip',
      'broken.tif',
      'done.tpack.zip',
      'f.tif',
      'greek_grid.tif',
      'grey.tif',
      'map.osm',
      'more.zip › dromoi.geojson',
      'nowhere.asc',
    ]);
    expect(found['f.tif']).toMatchObject({ kind: 'heights', minM: 100, maxM: 216 });
    expect(found['greek_grid.tif']).toMatchObject({
      kind: 'heights',
      crs: 'GGRS87 / Greek Grid',
      verticalDatum: null,
      toMetres: 1,
    });
    expect(found['grey.tif']).toMatchObject({
      kind: 'picture',
      changes: [{ how: 'pick-bands', bands: [1, 1, 1] }],
    });
    expect(found['map.osm']).toMatchObject({
      isOpenStreetMap: true,
      box: [24, 38, 24.01, 38.01],
      holds: ['building', 'landcover', 'place', 'road', 'water', 'waterway'],
    });
    expect(found['more.zip › dromoi.geojson']).toMatchObject({ kind: 'features', holds: ['road'] });
    expect(found['nowhere.asc']).toMatchObject({ kind: 'unusable', reason: 'no-position' });
    expect(found['done.tpack.zip']).toMatchObject({ reason: 'finished-pack' });
    expect((await inspect(pack))['done.tpack']).toMatchObject({ reason: 'finished-pack' });
    expect(found['bomb.zip']).toMatchObject({ kind: 'unusable', reason: 'unreadable' });
    expect(found['broken.tif']).toMatchObject({ kind: 'unusable', reason: 'unreadable' });
  },
);

test(
  'features keep their class, names and Greek letters, and an unknown class is left out',
  { tags: ['format', 'slow'] },
  async ({ skip }) => {
    const binDir = gdalBin();
    if (binDir === undefined) return skip('no GDAL: run `bash ci/gdal.sh install`');
    const { folder, runner, gdal, inspect } = bench(binDir);
    const osm = join(folder, 'map.osm');
    writeFileSync(osm, OSM);
    const point = { type: 'Point', coordinates: [24.004, 38.004] };
    const places = join(folder, 'places.geojson');
    const properties = { fclass: 'town', name: 'Σουφλί' };
    writeFileSync(places, JSON.stringify({ type: 'Feature', properties, geometry: point }));
    // A shapefile of an agency: Windows Greek, and nothing that says so.
    const shapes = join(folder, 'places.shp');
    await gdal('ogr2ogr', '-f', 'ESRI Shapefile', '-lco', 'ENCODING=CP1253', shapes, places);
    rmSync(join(folder, 'places.cpg'), { force: true });
    const db = join(folder, 'places.dbf');
    const table = readFileSync(db);
    table[29] = 0;
    writeFileSync(db, table);

    const files = Object.values(await inspect(osm, shapes)).filter((f) => f.kind === 'features');
    const made = await gatherFeatures(files, [24, 38, 24.01, 38.01], runner, folder);
    if (!made.ok) throw made.error;
    expect(Object.keys(made.value.layers)).toEqual(['building', 'place', 'road', 'water']);
    const gathered = new DatabaseSync(made.value.path, { readOnly: true });
    const rows = (sql: string): unknown[] =>
      gathered
        .prepare(sql)
        .all()
        .map((row) => ({ ...row }));
    const [road, place, water] = [
      rows('SELECT class, bridge, tunnel FROM road'),
      rows('SELECT class, name, name_en, ele_m FROM place ORDER BY class'),
      rows('SELECT class FROM water'),
    ];
    gathered.close();
    expect(road).toEqual([{ class: 'track', bridge: 1, tunnel: 0 }]);
    expect(place).toEqual([
      { class: 'peak', name: null, name_en: null, ele_m: '512' },
      { class: 'town', name: 'Σουφλί', name_en: null, ele_m: null },
      { class: 'village', name: 'Χωριό', name_en: 'Village', ele_m: null },
    ]);
    expect(water).toEqual([{ class: 'lake' }]);
  },
);

/** The wishes for a small pack of heights in the Greek Grid and OpenStreetMap features. */
async function smallPack({ folder, gdal, inspect }: Bench) {
  const heights = join(folder, 'heights.tif');
  const warp = ['-q', '-s_srs', 'EPSG:4326', '-t_srs', 'EPSG:2100', '-ot', 'Float32'];
  await gdal('gdalwarp', ...warp, writeHeights(folder, 'plain'), heights);
  writeFileSync(join(folder, 'map.osm'), OSM);
  const files = Object.values(await inspect(heights, join(folder, 'map.osm')));
  return {
    name: 'Βόρειο ύψωμα',
    box: [24.001, 38.001, 24.007, 38.007] as const,
    verticalDatum: 'EPSG:5716',
    verticalErrorMm: 2000,
    verticalErrorBasis: 'declared-by-user' as const,
    builtOn: '2026-12-25',
    files: files.map((file) => ({ file, source: sourceTextOf(file) })),
  };
}

test(
  'a pack is built from files alone, on an area that is shown first',
  { tags: ['format', 'slow'] },
  async ({ skip }) => {
    const binDir = gdalBin();
    if (binDir === undefined) return skip('no GDAL: run `bash ci/gdal.sh install`');
    const own = bench(binDir);
    const { folder, runner } = own;
    const wishes = await smallPack(own);
    const slope = wishes.files.map(({ file }) => file).filter((file) => file.kind === 'heights');
    const drawn = await previewHeights(slope, [23.99, 38, 24.01, 38.01], 40, runner, folder);
    if (!drawn.ok) throw drawn.error;
    const { width, height, rgba } = drawn.value;
    expect([width, height]).toEqual([40, 25]);
    // Ground that rises to the east is drawn; west of the file there is nothing.
    const middle = 12 * width * 4;
    expect([rgba[middle + 3], rgba[middle + 30 * 4 + 3]]).toEqual([0, 255]);

    const outDir = join(folder, 'made.tpack');
    const built = await makePack(wishes, { runner, workDir: join(folder, 'work', 'a'), outDir });
    if (!built.ok) throw built.error;
    const { manifest } = built.value;
    expect(manifest).toMatchObject({ id: 'voreio-ypsoma', verticalDatum: 'EPSG:5716' });
    expect(manifest.analysisGrid?.layers).toHaveLength(1);
    expect(manifest.sources.map(({ licence }) => licence)).toEqual(['Not stated', 'ODbL-1.0']);
    expect((await verifyPack(outDir)).problems).toEqual([]);
  },
);

test(
  'better heights from another coordinate system come onto the cells of a pack, and their edge is measured',
  { tags: ['format', 'slow'] },
  async ({ skip }) => {
    const binDir = gdalBin();
    if (binDir === undefined) return skip('no GDAL: run `bash ci/gdal.sh install`');
    const own = bench(binDir);
    const { folder, runner, gdal, inspect } = own;
    const packDir = join(folder, 'made.tpack');
    const built = await makePack(await smallPack(own), {
      ...{ runner, workDir: join(folder, 'work', 'a'), outDir: packDir },
    });
    if (!built.ok) throw built.error;

    // The ground of the pack, 3 m higher, in cells of about 5 m; a corner of it has no height.
    const cell = 0.000_05;
    const rows = Array.from({ length: 40 }, (_, row) =>
      Array.from({ length: 40 }, (_, col) => {
        const lon = 24.003 + (col + 0.5) * cell;
        return row < 10 && col < 10 ? -9999 : 101 + ((lon - 23.999) / 0.0004) * 4;
      }).join(' '),
    );
    const head = `ncols 40\nnrows 40\nxllcorner 24.003\nyllcorner 38.003\ncellsize ${String(cell)}\n`;
    const plain = join(folder, 'fine.asc');
    writeFileSync(plain, `${head}NODATA_value -9999\n${rows.join('\n')}\n`);
    const fine = join(folder, 'fine.tif');
    await gdal('gdalwarp', '-q', '-s_srs', 'EPSG:4326', '-t_srs', 'EPSG:2100', plain, fine);
    const [file] = Object.values(await inspect(fine));
    if (file?.kind !== 'heights') throw new Error('no heights');

    const outDir = join(folder, 'p0001');
    const wishes = {
      ...{ patchId: 'p0001', name: 'Λόφος', source: sourceTextOf(file), acquiredOn: null },
      ...{ verticalDatum: 'EPSG:5716', verticalErrorMm: 300, files: [file] },
      verticalErrorBasis: 'declared-by-user' as const,
    };
    const context = { runner, workDir: join(folder, 'work', 'p'), outDir };
    const made = await makePatch(packDir, wishes, context);
    if (!made.ok) throw made.error;
    const { seam, layers, madeFrom, footprint, noDataCells } = made.value;
    expect(madeFrom).toEqual({ crs: 'GGRS87 / Greek Grid', verticalDatum: null, files: 1 });
    expect(Math.abs(seam.meanOffsetMm - 3000)).toBeLessThan(150);
    // The pack's own heights were taken from the nearest cell of 35 m, up to 2 m beside the slope.
    expect(seam.p95AbsOffsetMm).toBeLessThan(5500);
    expect(seam.samples).toBeGreaterThan(20);
    // About 175 m by 222 m of the pack, of which a sixteenth is the empty corner.
    const cellM = (built.value.manifest.analysisGrid?.frame.cellMm ?? 0) / 1000;
    expect(Math.abs(footprint.cols * cellM - 180)).toBeLessThan(2 * cellM);
    expect(Math.abs(footprint.rows * cellM - 225)).toBeLessThan(2 * cellM);
    expect(noDataCells * cellM * cellM).toBeGreaterThan(1500);
    const facts = await gridLayerFacts(join(outDir, 'elevation.tgs'));
    expect(facts).toMatchObject({
      faults: [],
      contentHash: made.value.contentHash,
      nativeLevel: layers[0]?.nativeLevel,
    });

    // The same numbers above the ellipsoid: EGM96 lies 39.16 m above it here (PROJ's cs2cs says so too).
    const ellipsoid = { ...wishes, verticalDatum: ELLIPSOID };
    const converted = await makePatch(packDir, ellipsoid, context);
    if (!converted.ok) throw converted.error;
    expect(converted.value.source.verticalErrorMm).toBe(1044);
    const offsetMm = converted.value.seam.meanOffsetMm - seam.meanOffsetMm;
    expect(Math.abs(offsetMm + 39_160)).toBeLessThan(30);
    expect(converted.value.noDataCells).toBe(noDataCells);
    const beside = { ...file, box: [25, 38, 25.01, 38.01] as const };
    expect(await makePatch(packDir, { ...wishes, files: [beside] }, context)).toMatchObject({
      error: { code: 'patch.outside' },
    });
    const manifestPath = join(packDir, 'manifest.json');
    const onEllipsoid = readFileSync(manifestPath, 'utf8').replaceAll('EPSG:5716', ELLIPSOID);
    writeFileSync(manifestPath, onEllipsoid);
    expect(await makePatch(packDir, wishes, context)).toMatchObject({
      error: { code: 'pack.datums-apart' },
    });
    expect(existsSync(outDir)).toBe(false);
  },
);

test(
  'nothing is left of a pack that fails or is stopped',
  { tags: ['format', 'slow'] },
  async ({ skip }) => {
    const binDir = gdalBin();
    if (binDir === undefined) return skip('no GDAL: run `bash ci/gdal.sh install`');
    const own = bench(binDir);
    const wishes = await smallPack(own);
    const outDir = join(own.folder, 'lost.tpack');
    const context = { runner: own.runner, workDir: join(own.folder, 'work', 'b'), outDir };
    const outside = { ...wishes, box: [25, 38, 25.01, 38.01] as const };
    expect(await makePack(outside, context)).toMatchObject({
      error: { code: 'pack.input-invalid' },
    });
    expect(existsSync(outDir)).toBe(false);

    const stop = new AbortController();
    const stopped = await makePack(wishes, {
      ...context,
      runner: createProcessRunner({ binDir, env: process.env, signal: stop.signal }),
      onStep: (step) => {
        if (step === 'contours') stop.abort();
      },
    });
    expect(stopped).toMatchObject({ error: { code: 'pack.cancelled' } });
    expect(existsSync(outDir)).toBe(false);
  },
);

test(
  'the finest heights give the vertical reference, and heights above the ellipsoid are converted',
  { tags: ['format'] },
  () => {
    const heights = (cellMm: number, verticalDatum: string | null): InspectedFile => ({
      kind: 'heights',
      path: '',
      shownName: '',
      crs: '',
      cellMm,
      minM: 0,
      maxM: 0,
      box: [0, 0, 1, 1],
      verticalDatum,
      toMetres: 1,
      isScaled: false,
      known: null,
    });
    const [fine, coarse] = [heights(1000, null), heights(30_000, 'EPSG:3855')];
    expect(packDatum([fine, coarse], 'EPSG:5716')).toBe('EPSG:5716');
    expect(packDatum([coarse], 'EPSG:5716')).toBe('EPSG:3855');
    expect(packDatum([fine, coarse], ELLIPSOID)).toBe('EPSG:5773');
    const geoid = createHash('sha256').update(readFileSync(GEOID_FILE)).digest('hex');
    expect(geoid).toBe('db493027562c9b004d7220fa881f5603adada4e1c5029b933fa7de4547b0e78d');
    expect(idOf('Ω')).toMatch(/^pack-[0-9a-f]{12}$/);
  },
);

/** The tile of zoom `z` in which a place lies. */
function lonLatToTile(lon: number, lat: number, z: number): [number, number] {
  const { minX, minY } = tileRange(
    { minLonE7: lon * 1e7, maxLonE7: lon * 1e7, minLatE7: lat * 1e7, maxLatE7: lat * 1e7 },
    z,
  );
  return [minX, minY];
}

/** A raster in UTM zone 34 as GDAL reads it: `bands` one after another, rows from the north. */
function writeUtm(
  folder: string,
  name: string,
  { west, north, cell }: { readonly west: number; readonly north: number; readonly cell: number },
  bands: readonly (Uint8Array | Uint16Array | Float32Array)[],
): string {
  const side = Math.sqrt(bands[0]?.length ?? 0);
  // The numbers that ENVI gives to its types.
  const type = bands[0] instanceof Uint8Array ? 1 : bands[0] instanceof Uint16Array ? 12 : 4;
  const place = ['UTM', 1, 1, west, north, cell, cell, 34, 'North', 'WGS-84'].join(', ');
  const header = ['ENVI', `samples = ${String(side)}`, `lines = ${String(side)}`];
  header.push(`bands = ${String(bands.length)}`, `data type = ${String(type)}`);
  header.push('interleave = bsq', 'byte order = 0', `map info = {${place}}`, '');
  writeFileSync(join(folder, `${name}.hdr`), header.join('\n'));
  const path = join(folder, `${name}.bin`);
  writeFileSync(path, Buffer.concat(bands.map((band) => new Uint8Array(band.buffer))));
  return path;
}

test(
  'an exact pack holds every pixel of a picture and every height on its grid, a smaller one does not',
  { tags: ['format', 'slow'], timeout: 60_000 },
  async ({ skip }) => {
    const binDir = gdalBin();
    if (binDir === undefined) return skip('no GDAL: run `bash ci/gdal.sh install`');
    const { folder, runner, gdal, inspect } = bench(binDir);
    const place = { west: 760_000, north: 4_211_000, cell: 2 };
    // Rough ground of 1.2 km in whole centimetres, and a picture in which no two pixels are alike.
    const heights = Float32Array.from({ length: 600 * 600 }, (_, i) => ((i * 7919) % 5000) / 100);
    const colours = [0, 8, 16].map((shift) =>
      Uint8Array.from({ length: 200 * 200 }, (_, i) => ((i * 397 + 1) >> shift) & 255),
    );
    const [ground, zone] = [join(folder, 'ground.tif'), 'EPSG:32634'];
    await gdal(
      'gdalwarp',
      ...['-s_srs', zone, '-t_srs', zone],
      writeUtm(folder, 'raw', place, [heights]),
      ground,
    );
    // With a transparency band, as a drone's picture has: it must not count as one more colour.
    const photo = join(folder, 'photo.tif');
    await gdal(
      'gdalwarp',
      ...['-s_srs', zone, '-t_srs', zone, '-dstalpha'],
      writeUtm(folder, 'pixels', { west: 760_400, north: 4_210_600, cell: 1.7 }, colours),
      photo,
    );
    // A coarser picture over the same ground: the finer one lies on top.
    const white = colours.map((band) => new Uint8Array(band.length).fill(255));
    const coarse = writeUtm(folder, 'coarse', { ...place, cell: 6 }, white);
    const paths = [ground, photo, coarse];
    const files = Object.values(await inspect(...paths));
    const build = async (quality: PackQuality) => {
      const outDir = join(folder, quality);
      const wishes = {
        ...{ name: quality, quality, box: [23.963, 37.998, 23.971, 38.005] as const },
        ...{ verticalDatum: 'EPSG:5716', verticalErrorMm: 100, builtOn: '2026-12-25' },
        verticalErrorBasis: 'declared-by-user' as const,
        files: files.map((file) => ({ file, source: sourceTextOf(file) })),
      };
      const context = { runner, workDir: join(folder, 'work', quality), outDir };
      const built = await makePack(wishes, context);
      if (!built.ok) throw built.error;
      const { analysisGrid: grid, layers } = built.value.manifest;
      const cellMm = (grid?.frame.cellMm ?? 0) << (grid?.layers[0]?.nativeLevel ?? 0);

      // The colours in the tiles of the last zoom, read back by GDAL.
      const source = await NodeFileSource.open(join(outDir, 'imagery.pmtiles'));
      const archive = new PMTiles(source);
      const { minLon, maxLon, minLat, maxLat, maxZoom: z } = await archive.getHeader();
      const [corner, far] = [lonLatToTile(minLon, maxLat, z), lonLatToTile(maxLon, minLat, z)];
      const found = new Set<number>();
      for (let x = corner[0]; x <= far[0]; x += 1) {
        for (let y = corner[1]; y <= far[1]; y += 1) {
          const tile = await archive.getZxy(z, x, y);
          if (tile === undefined) continue;
          const [webp, raw] = [join(folder, 'tile.webp'), join(folder, 'tile.raw')];
          writeFileSync(webp, new Uint8Array(tile.data));
          await gdal(
            'gdalwarp',
            '-q',
            '-overwrite',
            '-of',
            'ENVI',
            '-to',
            'SRC_METHOD=NO_GEOTRANSFORM',
            '-to',
            'DST_METHOD=NO_GEOTRANSFORM',
            webp,
            raw,
          );
          const bytes = readFileSync(raw);
          const size = 256 * 256;
          for (let i = 0; i < size; i += 1) {
            if (bytes[3 * size + i] === 0) continue;
            found.add(
              (bytes[i] ?? 0) | ((bytes[size + i] ?? 0) << 8) | ((bytes[2 * size + i] ?? 0) << 16),
            );
          }
        }
      }
      await source.close();
      const kept = Array.from({ length: 200 * 200 }, (_, i) => i * 397 + 1).filter((c) =>
        found.has(c),
      );
      return {
        cellMm,
        kept: kept.length,
        zoom: layers.at(-1)?.maxZoom,
        outDir,
        frame: grid?.frame,
      };
    };
    const exact = await build('exact');
    const smaller = await build('smaller');
    expect(exact).toMatchObject({ cellMm: 2000, kept: 40_000 });
    expect(smaller.kept).toBeLessThan(4000);
    // The heights of the first tile, from its north edge, against those of the file.
    const { originEastingMm = 0, originNorthingMm = 0 } = exact.frame ?? {};
    const rows = await dumpGrid(join(exact.outDir, 'grid', 'elevation.tgs'), '1/0/0');
    let compared = 0;
    rows.forEach((line, fromTop) => {
      const north = originNorthingMm / 1000 + (512 - fromTop) * 2;
      line.split(' ').forEach((cm, col) => {
        const [x, y] = [originEastingMm / 1000 + col * 2 - place.west, place.north - north];
        if (cm === '-' || x < 0 || y < 0 || x >= 1200 || y >= 1200) return;
        compared += 1;
        expect(Number(cm)).toBe(Math.floor((heights[(y / 2) * 600 + x / 2] ?? 0) * 100 + 0.5));
      });
    });
    expect(compared).toBeGreaterThan(50_000);
  },
);

test(
  'a drone survey keeps the slope of the coarse heights around it, and its 16-bit picture keeps its colours',
  { tags: ['format', 'slow'], timeout: 60_000 },
  async ({ skip }) => {
    const binDir = gdalBin();
    if (binDir === undefined) return skip('no GDAL: run `bash ci/gdal.sh install`');
    const { folder, runner, gdal, inspect } = bench(binDir);
    // An even slope of half a metre in every metre to the east, in cells of 20 m and of 10 cm.
    const [west, north] = [760_000, 4_211_000];
    const slope = (side: number, cell: number, from: number) =>
      Float32Array.from(
        { length: side * side },
        (_, i) => 100 + (from + ((i % side) + 0.5) * cell) / 2,
      );
    const paths = [
      writeUtm(folder, 'around', { west, north, cell: 20 }, [slope(60, 20, 0)]),
      writeUtm(folder, 'survey', { west: west + 600, north: north - 600, cell: 0.1 }, [
        slope(400, 0.1, 600),
      ]),
    ];
    const files = Object.values(await inspect(...paths));
    const outDir = join(folder, 'survey.tpack');
    const built = await makePack(
      {
        ...{ name: 'survey', quality: 'exact', box: [23.967, 38.0, 23.969, 38.002] },
        ...{ verticalDatum: 'EPSG:5716', verticalErrorMm: 100, builtOn: '2026-12-25' },
        verticalErrorBasis: 'declared-by-user',
        files: files.map((file) => ({ file, source: sourceTextOf(file) })),
      },
      { runner, workDir: join(folder, 'work', 'survey'), outDir },
    );
    if (!built.ok) throw built.error;
    expect(built.value.manifest.analysisGrid?.frame.cellMm).toBe(250);
    // The tile of 128 m with the survey in it: every cell of it lies 12.5 cm above its neighbour.
    const rows = await dumpGrid(join(outDir, 'grid', 'elevation.tgs'), '0/2/5');
    const steps = rows.flatMap((line) => {
      const cells = line.split(' ');
      return cells.flatMap((cm, i) => {
        const before = cells[i - 1];
        return before === undefined || cm === '-' || before === '-'
          ? []
          : [Number(cm) - Number(before)];
      });
    });
    expect(steps.length).toBe(512 * 511);
    expect(new Set(steps)).toEqual(new Set([12, 13]));

    // Colours of 16 bits with a transparency that counts to 255, as some programs write it; the left half is a gap.
    const side = 100;
    const band = (of: (col: number) => number) =>
      Uint16Array.from({ length: side * side }, (_, i) => of(i % side));
    const colour = band((col) => (col < 50 ? 0 : 1000 + 20 * col));
    const opacity = band((col) => (col < 50 ? 0 : 255));
    const raw = writeUtm(folder, 'deep', { west, north, cell: 2 }, [
      colour,
      colour,
      colour,
      opacity,
    ]);
    const deep = join(folder, 'deep.tif');
    const names = ['edit', '--color-interpretation', 'red,green,blue,alpha'];
    await gdal('gdal', 'raster', 'pipeline', '-q', 'read', raw, '!', ...names, '!', 'write', deep);
    const pictures = Object.values(await inspect(deep)).filter((file) => file.kind === 'picture');
    const made = await plainPictures(pictures, runner, folder);
    if (!made.ok) throw made.error;
    const plain = join(folder, 'plain.raw');
    await gdal('gdalwarp', '-q', '-nosrcalpha', '-of', 'ENVI', made.value[0] ?? '', plain);
    const bytes = readFileSync(plain);
    const at = (col: number) => [0, 3].map((of) => bytes[of * side * side + col]);
    expect(at(10)[1]).toBe(0);
    expect(at(50)).toEqual([1, 255]);
    expect(at(99)).toEqual([255, 255]);
    expect(at(75)[0]).toBeGreaterThan(110);
    expect(at(75)[0]).toBeLessThan(150);
  },
);
