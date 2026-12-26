/**
 * Packs from a planner's own files, with a real GDAL. Skipped, with a note, where no GDAL is installed.
 */
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { PMTiles } from 'pmtiles';
import { expect, onTestFinished, test } from 'vitest';
import { gdalBin } from '../gdal/gdal-bin.testing.ts';
import { createProcessRunner } from '../gdal/process-runner.ts';
import type { GdalProgram, GdalRunner } from '../gdal/runner.ts';
import { dumpGrid, gridLayerFacts } from '../grid/read-layer.ts';
import { tileRange } from '../raster/mercator.ts';
import { NodeFileSource } from '../pmtiles/node-file-source.ts';
import { makePatch } from '../patch/make-patch.ts';
import { verifyPack } from '../verify.ts';
import { GEOID_FILE } from './above-sea.ts';
import { gatherFeatures } from './gather-features.ts';
import { plainPictures } from './gather-rasters.ts';
import { crsName, ELLIPSOID } from './file-facts.ts';
import { inspectFile, type InspectedFile } from './inspect.ts';
import { inspectKept } from './from-pack.ts';
import { contoursFor, idOf, inSurveys, makePack, packDatum, sourceTextOf } from './make-pack.ts';
import { listPlannerFiles, MAX_FILES, newFiles, type FileAnswer } from './planner-files.ts';
import { isPlaceIn } from './position.ts';
import { previewHeights } from './preview.ts';

/** A small place with every kind of feature, tagged as OpenStreetMap does. */
const OSM = `<?xml version="1.0" encoding="UTF-8"?>
<osm version="0.6"><bounds minlat="38.0" minlon="24.0" maxlat="38.01" maxlon="24.01"/>
<node id="1" lat="38.001" lon="24.001"/><node id="2" lat="38.005" lon="24.005"/>
<node id="3" lat="38.005" lon="24.006"/><node id="4" lat="38.004" lon="24.006"/>
<node id="5" lat="38.002" lon="24.002"><tag k="place" v="village"/><tag k="name" v="Χωριό"/><tag k="name:en" v="Village"/></node>
<node id="6" lat="38.003" lon="24.002"><tag k="natural" v="peak"/><tag k="ele" v="512"/></node>
<way id="10"><nd ref="1"/><nd ref="2"/><tag k="highway" v="track"/><tag k="bridge" v="yes"/></way>
<way id="11"><nd ref="1"/><nd ref="3"/><tag k="highway" v="proposed"/></way>
<way id="12"><nd ref="2"/><nd ref="3"/><nd ref="4"/><nd ref="2"/><tag k="building" v="yes"/><tag k="height" v="40 ft"/></way>
<way id="14"><nd ref="2"/><nd ref="3"/><nd ref="4"/><nd ref="2"/><tag k="building" v="house"/><tag k="building:levels" v="2"/></way>
<way id="13"><nd ref="2"/><nd ref="3"/><nd ref="4"/><nd ref="2"/><tag k="natural" v="water"/><tag k="water" v="lake"/></way>
</osm>
`;

const WGS_84 =
  'GEOGCS["GCS_WGS_1984",DATUM["D_WGS_1984",SPHEROID["WGS_1984",6378137.0,298.257223563]],' +
  'PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]]';
/** The Greek Grid as a .prj of ESRI has it, which names no EPSG number. */
const GREEK_GRID =
  'PROJCS["Greek_Grid",GEOGCS["GCS_GGRS_1987",DATUM["D_GGRS_1987",SPHEROID["GRS_1980",6378137.0,298.257222101]],' +
  'PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]],PROJECTION["Transverse_Mercator"],' +
  'PARAMETER["False_Easting",500000.0],PARAMETER["False_Northing",0.0],PARAMETER["Central_Meridian",24.0],' +
  'PARAMETER["Scale_Factor",0.9996],PARAMETER["Latitude_Of_Origin",0.0],UNIT["Meter",1.0]]';

interface Bench {
  readonly folder: string;
  readonly runner: GdalRunner;
  /** Runs a program that has to work. */
  readonly gdal: (program: GdalProgram, ...args: string[]) => Promise<void>;
  /** What the files below hold, by the name that the planner sees. */
  readonly inspect: (...paths: string[]) => Promise<Record<string, InspectedFile>>;
  /** What one file holds with an answer of the planner. */
  readonly inspectAs: (path: string, answer: FileAnswer) => Promise<InspectedFile>;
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
      const { files } = await listPlannerFiles(paths, runner, work);
      const found: Record<string, InspectedFile> = {};
      for (const file of files)
        found[file.shownName] = await inspectFile(file, { runner, workDir: work });
      return found;
    },
    inspectAs: (path, answer) =>
      inspectFile({ path, shownName: '' }, { runner, workDir: work }, answer),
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
  { tags: ['format', 'slow'], timeout: 60_000 },
  async ({ skip }) => {
    const binDir = gdalBin();
    if (binDir === undefined) return skip('no GDAL: run `bash ci/gdal.sh install`');
    const { folder, runner, gdal, inspect, inspectAs } = bench(binDir);
    // Files beyond the most of one choice are left out, and it is said.
    const many = join(folder, 'many');
    mkdirSync(many);
    for (let at = 0; at < MAX_FILES + 3; at += 1)
      writeFileSync(join(many, `${String(at)}.tif`), '');
    const paths = readdirSync(many).map((name) => join(many, name));
    // The folder and each of its files are the same files; those that are set aside take no place.
    const photos = Array.from({ length: 5 }, (_, at) => join(many, `${String(at)}.jpg`));
    for (const path of photos) writeFileSync(path, '');
    const listed = (named: string[], most: number) => listPlannerFiles(named, runner, folder, most);
    for (const named of [[many], [...photos, ...paths]])
      expect((await listed(named, MAX_FILES)).isCut).toBe(true);
    const whole = await listed([many, ...paths], MAX_FILES + 3);
    expect([whole.isCut, whole.files.length]).toEqual([false, MAX_FILES + 4]);
    // Files that are there already take no second place, and what is set aside only one that is left.
    const aside = { path: 'c', shownName: 'c', spare: { sort: 'no-position', others: 4 } } as const;
    const [a, b] = [{ path: 'a', shownName: 'a' } as const, { path: 'b', shownName: 'b' } as const];
    const three = { files: [a, aside, b], isCut: false };
    expect(newFiles(three, new Set(['a']), 1)).toEqual({ files: [b], isCut: false });
    expect(newFiles(three, new Set(), 1)).toEqual({ files: [a], isCut: true });
    expect(newFiles(three, new Set(['b']), 5)).toEqual({ files: [a, aside], isCut: false });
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
    const numbers = 'ESA_WorldCover_10m_2021_v200_Map.tif';
    await gdal('gdalwarp', ...warp, '-ot', 'Byte', plain, tiff(numbers));
    writeHeights(chosen, 'nowhere');
    writeFileSync(join(chosen, 'map.osm'), OSM);
    writeFileSync(join(chosen, 'notes.txt'), 'no map file');
    writeFileSync(join(chosen, 'broken.tif'), 'not a picture');
    // What a drone survey leaves beside its maps. Heights that are named so stay heights.
    const survey = join(chosen, 'survey');
    for (const inside of ['images', 'opensfm', '14/3']) {
      mkdirSync(join(survey, inside), { recursive: true });
    }
    for (const name of ['images/1.JPG', 'images/2.JPG', '14/3/9.kml', 'model.obj'])
      writeFileSync(join(survey, name), '');
    for (const name of ['dtm.asc', 'dtm.original.asc', 'site_ndvi.asc', 'thermal_dem.asc']) {
      writeHeights(survey, name.slice(0, -4));
      writeFileSync(join(survey, name.replace('.asc', '.prj')), WGS_84);
    }
    // A plain of 10 m with one peak of 500 m, which a sample of its rows would miss.
    const rows = Array.from({ length: 200 }, (_, row) =>
      Array.from({ length: 200 }, (_cell, col) => (row === 5 && col === 5 ? 500 : 10)).join(' '),
    );
    const head = 'ncols 200\nnrows 200\nxllcorner 24\nyllcorner 38\ncellsize 0.0001';
    writeFileSync(join(survey, 'thermal_dem.asc'), [head, ...rows, ''].join('\n'));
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
    // The name of a zip says nothing of the grids in it.
    const inNamed = `/vsizip/${join(chosen, 'clc2018.zip')}/N38E024.tif`;
    await gdal('gdalwarp', ...warp, '-ot', 'Int16', plain, join(folder, 'N38E024.tif'));
    await gdal('gdal', 'vsi', 'copy', '-q', join(folder, 'N38E024.tif'), inNamed);
    // 30 MB of zeros in 30 kB: 1,000 to 1.
    writeFileSync(join(folder, 'zeros.geojson'), Buffer.alloc(30_000_000));
    const bomb = `/vsizip/${join(chosen, 'bomb.zip')}/zeros.geojson`;
    await gdal('gdal', 'vsi', 'copy', '-q', join(folder, 'zeros.geojson'), bomb);

    const found = await inspect(chosen);
    expect(Object.keys(found).sort()).toEqual([
      '9.kml',
      'ESA_WorldCover_10m_2021_v200_Map.tif',
      'bomb.zip',
      'broken.tif',
      'clc2018.zip › N38E024.tif',
      'done.tpack.zip',
      'dtm.asc',
      'dtm.original.asc',
      'f.tif',
      'greek_grid.tif',
      'grey.tif',
      'map.osm',

      'more.zip › dromoi.geojson',
      'nowhere.asc',
      'site_ndvi.asc',
      'thermal_dem.asc',
    ]);
    expect(found['9.kml']).toMatchObject({ reason: 'no-position', spare: { others: 2 } });
    expect(found['dtm.original.asc']).toMatchObject({ reason: 'no-map', spare: { others: 2 } });
    expect(found['site_ndvi.asc']).toMatchObject({ reason: 'no-heights' });
    expect(found['thermal_dem.asc']).toMatchObject({ kind: 'heights', minM: 10, maxM: 500 });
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
    expect(found['clc2018.zip › N38E024.tif']).toMatchObject({ kind: 'heights' });
    expect(found[numbers]).toMatchObject({ kind: 'cover', map: 'worldcover' });
    expect(found['map.osm']).toMatchObject({
      isOpenStreetMap: true,
      box: [24, 38, 24.01, 38.01],
      holds: ['building', 'landcover', 'place', 'road', 'water', 'waterway'],
      buildings: { withHeight: 1, withFloors: 1, withNeither: 0 },
    });
    expect(found['more.zip › dromoi.geojson']).toMatchObject({ kind: 'features', holds: ['road'] });
    // Two layers in another system, of which the second has to be placed too; and a file that only names others.
    const layered = join(folder, 'layered.gpkg');
    for (const name of ['roads', 'rivers']) {
      const greek = ['-update', '-t_srs', 'EPSG:2100', '-nln', name, layered];
      if (name === 'roads') greek.shift();
      await gdal('ogr2ogr', '-q', '-f', 'GPKG', ...greek, join(folder, 'dromoi.geojson'));
    }
    expect((await inspect(layered))['layered.gpkg']).toMatchObject({
      holds: ['road', 'waterway'],
      leftOut: [],
    });
    const list = join(folder, 'list.vrt');
    await gdal('gdal', 'raster', 'convert', '-q', '--of', 'VRT', tiff('greek_grid.tif'), list);
    expect((await inspect(list))['list.vrt']).toMatchObject({ kind: 'heights', isList: true });
    // Numbers without a system are not placed until the planner, or a .prj beside a picture, says which it is.
    expect(found['nowhere.asc']).toMatchObject({ kind: 'unusable', reason: 'no-system' });
    const said = { crs: 'EPSG:4326', shapes: null };
    expect(await inspectAs(join(chosen, 'nowhere.asc'), said)).toMatchObject({
      kind: 'heights',
      minM: 100,
    });
    expect(await inspectAs(join(chosen, 'nowhere.asc'), { ...said, crs: '/a/file' })).toMatchObject(
      {
        reason: 'no-system',
      },
    );
    // A drawing or grid that counts from a corner of its own lies in no zone.
    const zone =
      'PROJCRS["unknown",ENSEMBLE["World Geodetic System 1984 ensemble"],METHOD["Transverse Mercator"],PARAMETER["Longitude of natural origin",21],PARAMETER["Scale factor at natural origin",0.9996],PARAMETER["False easting",500000],PARAMETER["False northing",0]]';
    expect(crsName(zone)).toBe('WGS 84 / UTM zone 34N');
    expect(isPlaceIn(zone, [0, 0, 1200, 900])).toBe(false);
    expect(isPlaceIn(zone, [4_200_000, 457_000, 4_200_900, 457_900])).toBe(false);
    expect(isPlaceIn(zone, [-30_000, 6_700_000, -29_000, 6_701_000])).toBe(true);
    // Degrees are no metres of the Greek Grid, and a reference of heights places nothing.
    for (const crs of ['EPSG:2100', 'EPSG:5773']) {
      const wrong = await inspectAs(join(chosen, 'nowhere.asc'), { ...said, crs });
      expect(wrong).toMatchObject({ kind: 'unusable', reason: 'no-system' });
    }
    const beside = join(folder, 'beside');
    mkdirSync(beside);
    const [photo, wktFile] = [join(beside, 'photo.png'), join(beside, 'PHOTO.PRJ')];
    await gdal('gdal', 'raster', 'convert', '-q', tiff('grey.tif'), photo);
    rmSync(`${photo}.aux.xml`, { force: true });
    expect((await inspect(photo))['photo.png']).toMatchObject({ reason: 'no-position' });
    writeFileSync(join(beside, 'photo.pgw'), '35\n0\n0\n-35\n500000\n4200000\n');
    expect((await inspect(photo))['photo.png']).toMatchObject({ reason: 'no-system' });
    writeFileSync(wktFile, GREEK_GRID);
    expect((await inspect(photo))['photo.png']).toMatchObject({ kind: 'picture', ownPath: photo });
    // A table of points: degrees by the names of its columns, anything else as the planner says.
    writeFileSync(join(beside, 'points.csv'), 'name;Lon;Lat\nΠηγή;24,001;38,002\n');
    writeFileSync(join(beside, 'metres.csv'), 'name,x,y\nA,500000,4200000\n');
    const tables = await inspect(join(beside, 'points.csv'), join(beside, 'metres.csv'));
    expect(tables['points.csv']).toMatchObject({ kind: 'features', holds: ['place'] });
    expect(tables['points.csv']).toMatchObject({ box: [24.001, 38.002, 24.001, 38.002] });
    expect(tables['metres.csv']).toMatchObject({ reason: 'no-system' });
    const peaks = { crs: 'EPSG:2100', shapes: 'peak' } as const;
    expect(await inspectAs(join(beside, 'metres.csv'), peaks)).toMatchObject({
      kind: 'features',
      holds: ['place'],
      answer: 'peak',
      mayBe: ['place', 'peak', 'height'],
    });
    expect(found['done.tpack.zip']).toMatchObject({ reason: 'finished-pack' });
    expect((await inspect(pack))['done.tpack']).toMatchObject({ reason: 'finished-pack' });
    expect(found['bomb.zip']).toMatchObject({ kind: 'unusable', reason: 'unreadable' });
    expect(found['broken.tif']).toMatchObject({ kind: 'unusable', reason: 'unreadable' });
  },
);

test(
  'features keep their class, names and Greek letters, and an unknown class is left out',
  { tags: ['format', 'slow'], timeout: 60_000 },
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
    const buildings = rows(
      'SELECT round(height, 3) AS height, CAST(floors AS REAL) AS floors FROM building',
    );
    gathered.close();
    expect(buildings).toEqual([
      { height: 12.192, floors: null },
      { height: null, floors: 2 },
    ]);
    expect(road).toEqual([{ class: 'track', bridge: 1, tunnel: 0 }]);
    expect(place).toEqual([
      { class: 'peak', name: null, name_en: null, ele_m: '512' },
      { class: 'town', name: 'Σουφλί', name_en: null, ele_m: null },
      { class: 'village', name: 'Χωριό', name_en: 'Village', ele_m: null },
    ]);
    expect(water).toEqual([{ class: 'lake' }]);
  },
);

/** The wishes for a small pack of heights in the Greek Grid, and OpenStreetMap features unless a test needs none. */
async function smallPack({ folder, gdal, inspect }: Bench, hasFeatures = true) {
  const heights = join(folder, 'heights.tif');
  const warp = ['-q', '-s_srs', 'EPSG:4326', '-t_srs', 'EPSG:2100', '-r', 'bilinear'];
  await gdal('gdalwarp', ...warp, '-ot', 'Float32', writeHeights(folder, 'plain'), heights);
  const osm = join(folder, 'map.osm');
  writeFileSync(osm, OSM);
  const files = Object.values(await inspect(heights, ...(hasFeatures ? [osm] : [])));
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
  { tags: ['format', 'slow'], timeout: 60_000 },
  async ({ skip }) => {
    const binDir = gdalBin();
    if (binDir === undefined) return skip('no GDAL: run `bash ci/gdal.sh install`');
    const own = bench(binDir);
    const { folder, runner, inspect } = own;
    const wishes = await smallPack(own);
    const slope = wishes.files.map(({ file }) => file).filter((file) => file.kind === 'heights');
    const drawn = await previewHeights(slope, [23.99, 38, 24.01, 38.01], 40, {
      runner,
      workDir: folder,
    });
    if (!drawn.ok) throw drawn.error;
    const { width, height, rgba } = drawn.value;
    expect([width, height]).toEqual([40, 25]);
    // Ground that rises to the east is drawn; west of the file there is nothing.
    const middle = 12 * width * 4;
    expect([rgba[middle + 3], rgba[middle + 30 * 4 + 3]]).toEqual([0, 255]);

    // The same ground 4 % higher, as the tops of trees: it lies over the ground and does not replace it.
    writeHeights(folder, 'tops', 1.04);
    writeFileSync(join(folder, 'tops.prj'), WGS_84);
    const [tops] = Object.values(await inspect(join(folder, 'tops.asc')));
    if (tops === undefined) throw new Error('no surface');
    const files = [
      ...wishes.files,
      { file: tops, source: sourceTextOf(tops), role: 'surface' as const },
    ];

    const outDir = join(folder, 'made.tpack');
    const built = await makePack(
      { ...wishes, files },
      { runner, workDir: join(folder, 'work', 'a'), outDir },
    );
    if (!built.ok) throw built.error;
    const { manifest } = built.value;
    expect(manifest).toMatchObject({ id: 'voreio-ypsoma', verticalDatum: 'EPSG:5716' });
    expect(manifest.analysisGrid?.layers.map(({ key }) => key)).toEqual(['elevation', 'surface']);
    expect(manifest.layers.map(({ key }) => key)).toContain('surface');
    // The stated error holds for both, or a sight line over the surface would have no margin.
    expect(manifest.analysisGrid?.layers[1]?.verticalErrorMm).toBe(
      manifest.analysisGrid?.layers[0]?.verticalErrorMm,
    );
    // The tops are compared as well: 12.5 cm is what quarters of a metre leave of a height.
    const { p95Mm = 0, places = 0 } = manifest.sources[2]?.difference ?? {};
    expect(p95Mm).toBeGreaterThan(20);
    expect(p95Mm).toBeLessThan(150);
    expect(places).toBeGreaterThan(500);
    // The tops have no gap, so the outlines of the houses give no height and are not named for one.
    expect(manifest.analysisGrid?.objects).toBeNull();
    expect(manifest.sources.map(({ title }) => title)).toEqual([
      ...['heights.tif', 'OpenStreetMap data, map.osm', 'tops.asc'],
    ]);
    expect((await verifyPack(outDir)).problems).toEqual([]);
  },
);

test(
  'better heights from another coordinate system come onto the cells of a pack, and their edge is measured',
  { tags: ['format', 'slow'], timeout: 60_000 },
  async ({ skip }) => {
    const binDir = gdalBin();
    if (binDir === undefined) return skip('no GDAL: run `bash ci/gdal.sh install`');
    const own = bench(binDir);
    const { folder, runner, gdal, inspect } = own;
    const packDir = join(folder, 'made.tpack');
    const built = await makePack(await smallPack(own), {
      runner,
      workDir: join(folder, 'work', 'a'),
      outDir: packDir,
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
    const warp = ['-q', '-s_srs', 'EPSG:4326', '-t_srs', 'EPSG:2100'];
    await gdal('gdalwarp', ...warp, '-r', 'bilinear', plain, fine);
    const [file] = Object.values(await inspect(fine));
    if (file?.kind !== 'heights') throw new Error('no heights');

    const outDir = join(folder, 'p0001');
    const wishes = {
      patchId: 'p0001',
      name: 'Λόφος',
      source: sourceTextOf(file),
      acquiredOn: null,
      verticalDatum: 'EPSG:5716',
      verticalErrorMm: 300,
      files: [file],
      verticalErrorBasis: 'declared-by-user' as const,
    };
    const context = { runner, workDir: join(folder, 'work', 'p'), outDir };
    const made = await makePatch(packDir, wishes, context);
    if (!made.ok) throw made.error;
    const { seam, layers, madeFrom, footprint, noDataCells } = made.value;
    expect(madeFrom).toEqual({ crs: 'GGRS87 / Greek Grid', verticalDatum: null, files: 1 });
    expect(Math.abs(seam.meanOffsetMm - 3000)).toBeLessThan(20);
    expect(seam.p95AbsOffsetMm).toBeLessThan(3500);
    expect(seam.samples).toBeGreaterThan(20);
    // About 175 m by 222 m of the pack, of which a sixteenth is the empty corner.
    const grid = built.value.manifest.analysisGrid;
    const cellM = (grid?.frame.cellMm ?? 0) / 1000;
    const heightM = cellM * 2 ** (grid?.layers[0]?.nativeLevel ?? 0);
    expect(Math.abs(footprint.cols * cellM - 180)).toBeLessThan(2 * heightM);
    expect(Math.abs(footprint.rows * cellM - 225)).toBeLessThan(2 * heightM);
    expect(noDataCells * heightM * heightM).toBeGreaterThan(1500);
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
  { tags: ['format', 'slow'], timeout: 60_000 },
  async ({ skip }) => {
    const binDir = gdalBin();
    if (binDir === undefined) return skip('no GDAL: run `bash ci/gdal.sh install`');
    const own = bench(binDir);
    const wishes = await smallPack(own, false);
    const outDir = join(own.folder, 'lost.tpack');
    const context = { runner: own.runner, workDir: join(own.folder, 'work', 'b'), outDir };
    const outside = { ...wishes, box: [25, 38, 25.01, 38.01] as const };
    expect(await makePack(outside, context)).toMatchObject({
      error: { code: 'pack.no-heights' },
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
    // A manifest names 64 sources: the sheets of one survey are one, coarser heights below them another.
    const source = { title: '', licence: 'CC0-1.0', attribution: '' };
    const sizes = (sheets: number) => {
      const files = [coarse, ...Array.from({ length: sheets }, () => heights(1000, null))];
      const ground = files.map((file) => {
        if (file.kind !== 'heights') throw new Error(file.kind);
        return { own: [{ file, source }], path: '' };
      });
      return inSurveys(ground).map(({ length }) => length);
    };
    expect(sizes(3)).toEqual([1, 1, 1, 1]);
    expect(sizes(1000)).toEqual([1, 1000]);
    // Lines of every metre only where all heights are finer than that; the others keep theirs.
    const metres = (finest: number, coarsest = finest) => contoursFor(finest, coarsest).intervalM;
    expect([metres(100), metres(999), metres(1000), metres(100, 30_000)]).toEqual([1, 1, 5, 5]);
    expect([metres(10_000), metres(30_000)]).toEqual([10, 20]);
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
  'an exact pack holds every pixel of a picture and every height on its grid',
  { tags: ['format', 'slow'], timeout: 60_000 },
  async ({ skip }) => {
    const binDir = gdalBin();
    if (binDir === undefined) return skip('no GDAL: run `bash ci/gdal.sh install`');
    const { folder, runner, gdal, inspect } = bench(binDir);
    const place = { west: 760_000, north: 4_211_000, cell: 2 };
    // Rough ground of 1.2 km in whole centimetres, and a picture in which no two pixels are alike.
    const heights = Float32Array.from({ length: 600 * 600 }, (_, i) => ((i * 7919) % 5000) / 100);
    const colours = [0, 8, 16].map((shift) =>
      Uint8Array.from({ length: 100 * 100 }, (_, i) => ((i * 397 + 1) >> shift) & 255),
    );
    const [ground, zone] = [join(folder, 'Έδαφος 1.tif'), 'EPSG:32634'];
    await gdal(
      'gdalwarp',
      ...['-s_srs', zone, '-t_srs', zone],
      writeUtm(folder, 'raw', place, [heights]),
      ground,
    );
    // With a transparency band, as a drone's picture has: it must not count as one more colour.
    const photo = join(folder, 'photo.v1.tif');
    await gdal(
      'gdalwarp',
      ...['-s_srs', zone, '-t_srs', zone, '-dstalpha'],
      writeUtm(folder, 'pixels', { west: 760_400, north: 4_210_600, cell: 1.7 }, colours),
      photo,
    );
    // A coarser picture over the same ground: the finer one lies on top.
    const white = colours.map((band) => new Uint8Array(band.length).fill(255));
    const coarse = writeUtm(folder, 'coarse', { ...place, cell: 6 }, white);
    // Land cover in the numbers of CORINE: rows of sand (30), of nothing (48) and of a lake (41).
    const kinds = Uint8Array.from(
      { length: 40 * 40 },
      (_, i) => [30, 48, 41][((i / 40) | 0) % 3] ?? 0,
    );
    const cover = writeUtm(folder, 'CLC2018', { west: 759_000, north: 4_212_000, cell: 100 }, [
      kinds,
    ]);
    const paths = [ground, photo, coarse, cover];
    const files = Object.values(await inspect(...paths));
    const outDir = join(folder, 'exact');
    const wishes = {
      ...({ name: 'exact', quality: 'exact', box: [23.963, 37.998, 23.971, 38.005] } as const),
      verticalDatum: 'EPSG:5716',
      verticalErrorMm: 100,
      builtOn: '2026-12-25',
      verticalErrorBasis: 'declared-by-user' as const,
      isKeepingFiles: true,
      files: files.map((file) => ({ file, source: sourceTextOf(file) })),
    };
    const built = await makePack(wishes, {
      runner,
      workDir: join(folder, 'work', 'exact'),
      outDir,
    });
    if (!built.ok) throw built.error;
    const { analysisGrid: grid } = built.value.manifest;
    expect((grid?.frame.cellMm ?? 0) << (grid?.layers[0]?.nativeLevel ?? 0)).toBe(2000);

    // Sand and water at the edge of the frame too, in the codes of a pack, and nothing where the file says nothing.
    const layer = grid?.layers.find(({ key }) => key === 'landcover');
    const tile = `${String(layer?.nativeLevel)}/0/0`;
    const cells = await dumpGrid(join(outDir, 'grid', layer?.file ?? ''), tile);
    expect([...new Set(cells.flatMap((row) => row.split(' ')))].sort()).toEqual(['-', '130', '80']);

    // The measured difference, and the planner's own files, the ones that lie beside them included.
    const { sources, originals } = built.value.manifest;
    expect(sources[0]?.difference).toMatchObject({ rmsMm: 0, p95Mm: 0, largestMm: 0 });
    expect(sources[0]?.difference?.places).toBeGreaterThan(200_000);
    expect(originals.map(({ path, sourceIx }) => [path, sourceIx])).toEqual([
      ['originals/0/Edafos_1.tif', 0],
      ['originals/1/photo.v1.tif', 2],
      ['originals/2/coarse.bin', 2],
      ['originals/2/coarse.hdr', 2],
      ['originals/3/CLC2018.bin', 3],
      ['originals/3/CLC2018.hdr', 3],
    ]);
    expect(originals[0]?.name).toBe('Έδαφος 1.tif');
    // Another pack can be made of them: one file for each set, and what the planner said of the heights.
    expect(originals.map(({ said }) => said?.verticalDatum ?? null)).toEqual([
      ...['EPSG:5716', null, null, null, null, null],
    ]);
    const read = () =>
      inspectKept(built.value.manifest, outDir, { runner, workDir: join(folder, 'work') });
    const again = await read();
    expect(again.files.map(({ file, role }) => [file.kind, file.path, role])).toEqual([
      ['heights', join(outDir, 'originals/0/Edafos_1.tif'), 'ground'],
      ['picture', join(outDir, 'originals/1/photo.v1.tif'), 'ground'],
      ['picture', join(outDir, 'originals/2/coarse.bin'), 'ground'],
      ['cover', join(outDir, 'originals/3/CLC2018.bin'), 'ground'],
    ]);
    expect(again.files[0]?.file.shownName).toBe('Έδαφος 1.tif');
    expect(again.answers).toMatchObject({ verticalDatum: 'EPSG:5716', verticalErrorMm: 100 });
    const kept = join(outDir, originals[0]?.path ?? '');
    expect(readFileSync(kept)).toEqual(readFileSync(ground));
    // A pack of another person: a link, a file that is not the listed one, and one that names other files.
    const kindOfFirst = async () => (await read()).files[0]?.file.kind;
    renameSync(kept, `${kept}.moved`);
    symlinkSync(`${kept}.moved`, kept);
    expect(await kindOfFirst()).toBe('unusable');
    rmSync(kept);
    const list = `<VRTDataset rasterXSize="1" rasterYSize="1"><SourceFilename>${ground}</SourceFilename>`;
    writeFileSync(kept, list);
    const [first] = originals;
    if (first === undefined) throw new Error('nothing kept');
    const honest = { bytes: list.length, sha256: createHash('sha256').update(list).digest('hex') };
    const listed = { ...built.value.manifest, originals: [{ ...first, ...honest }] };
    const named = await inspectKept(listed, outDir, { runner, workDir: join(folder, 'work') });
    expect(named.files[0]?.file).toMatchObject({ kind: 'unusable', reason: 'unreadable' });
    const said = await verifyPack(outDir);
    expect(said.problems).toEqual([
      'originals: originals/0/Edafos_1.tif is not the file that the manifest lists',
    ]);

    // The colours in the tiles of the last zoom under the finer picture, read back by GDAL.
    const source = await NodeFileSource.open(join(outDir, 'imagery.pmtiles'));
    const archive = new PMTiles(source);
    const { maxZoom: z } = await archive.getHeader();
    const [corner, far] = [lonLatToTile(23.9655, 38.0058, z), lonLatToTile(23.968, 38.0038, z)];
    const found = new Set<number>();
    for (let x = corner[0]; x <= far[0]; x += 1) {
      for (let y = corner[1]; y <= far[1]; y += 1) {
        const tile = await archive.getZxy(z, x, y);
        if (tile === undefined) continue;
        const [webp, raw] = [join(folder, 'tile.webp'), join(folder, 'tile.raw')];
        writeFileSync(webp, new Uint8Array(tile.data));
        const [from, to] = ['SRC_METHOD=NO_GEOTRANSFORM', 'DST_METHOD=NO_GEOTRANSFORM'];
        const inPixels = ['-of', 'ENVI', '-to', from, '-to', to];
        await gdal('gdalwarp', '-q', '-overwrite', ...inPixels, webp, raw);
        const bytes = readFileSync(raw);
        const size = 256 * 256;
        for (let i = 0; i < size; i += 1) {
          if (bytes[3 * size + i] === 0) continue;
          const [red = 0, green = 0, blue = 0] = [0, 1, 2].map((band) => bytes[band * size + i]);
          found.add(red | (green << 8) | (blue << 16));
        }
      }
    }
    await source.close();
    const wanted = Array.from({ length: 100 * 100 }, (_, i) => i * 397 + 1);
    expect(wanted.filter((colour) => !found.has(colour))).toEqual([]);
    // The heights of the first tile, from its north edge, against those of the file.
    const { originEastingMm = 0, originNorthingMm = 0 } = grid?.frame ?? {};
    const rows = await dumpGrid(join(outDir, 'grid', 'elevation.tgs'), '1/0/0');
    let [compared, wrong] = [0, 0];
    rows.forEach((line, fromTop) => {
      const north = originNorthingMm / 1000 + (512 - fromTop) * 2;
      line.split(' ').forEach((cm, col) => {
        const [x, y] = [originEastingMm / 1000 + col * 2 - place.west, place.north - north];
        if (cm === '-' || x < 0 || y < 0 || x >= 1200 || y >= 1200) return;
        compared += 1;
        if (Number(cm) !== Math.floor((heights[(y / 2) * 600 + x / 2] ?? 0) * 100 + 0.5))
          wrong += 1;
      });
    });
    expect(wrong).toBe(0);
    expect(compared).toBeGreaterThan(50_000);
  },
);

test(
  'a picture of 16 bits keeps its colours and its gaps, whatever its transparency counts to',
  { tags: ['format', 'slow'], timeout: 60_000 },
  async ({ skip }) => {
    const binDir = gdalBin();
    if (binDir === undefined) return skip('no GDAL: run `bash ci/gdal.sh install`');
    const { folder, runner, gdal, inspect } = bench(binDir);
    // Colours of 16 bits with a transparency that counts to 255, as some programs write it; the left half is a gap.
    const side = 100;
    const place = { west: 760_000, north: 4_211_000, cell: 2 };
    const bands = (gap: number, opacity: number[]) =>
      [1, 1, 1, ...opacity].map((full, of) =>
        Uint16Array.from({ length: side * side }, (_, i) => {
          if (of === 3) return i % side < 50 ? 0 : full;
          return i % side < 50 ? gap : 1000 + 20 * (i % side);
        }),
      );
    const raw = writeUtm(folder, 'raw', place, bands(0, [255]));
    const deep = join(folder, 'deep.tif');
    const names = ['edit', '--color-interpretation', 'red,green,blue,alpha'];
    await gdal('gdal', 'raster', 'pipeline', '-q', 'read', raw, '!', ...names, '!', 'write', deep);
    // The same ground turned by 30 degrees, with a value for its gaps that is brighter than any ground.
    const turned = writeUtm(folder, 'turned', place, bands(65_535, []));
    const head = join(folder, 'turned.hdr');
    const placed = readFileSync(head, 'utf8').replace('WGS-84}', 'WGS-84, rotation=30}');
    writeFileSync(head, `${placed}data ignore value = 65535\n`);
    const found = Object.values(await inspect(deep, turned));
    const pictures = found.filter((file) => file.kind === 'picture');
    expect(pictures.map(({ isStraight }) => isStraight)).toEqual([true, false]);
    const made = await plainPictures(pictures, runner, folder);
    if (!made.ok) throw made.error;
    for (const path of made.value) {
      const plain = join(folder, 'plain.raw');
      const inPixels = ['SRC_METHOD', 'DST_METHOD'].flatMap((of) => [
        '-to',
        `${of}=NO_GEOTRANSFORM`,
      ]);
      const asItIs = ['-q', '-overwrite', '-nosrcalpha', '-of', 'ENVI', ...inPixels];
      await gdal('gdalwarp', ...asItIs, path, plain);
      const bytes = readFileSync(plain);
      const at = (col: number) => [0, 3].map((of) => bytes[of * side * side + col]);
      expect(at(10)[1]).toBe(0);
      expect(at(50)).toEqual([1, 255]);
      expect(at(99)).toEqual([255, 255]);
      expect(at(75)[0]).toBeGreaterThan(110);
      expect(at(75)[0]).toBeLessThan(150);
    }
  },
);
