import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { tileIdFromZxy } from '@miltiadis/domain/pmtiles';
import { expect, onTestFinished, test } from 'vitest';
import { PmtilesWriter } from './pmtiles/writer.ts';
import { parsePackBuildConfig } from './config.ts';
import { RecordedRunner, type GdalCall } from './gdal/recorded-runner.ts';
import { buildPack } from './pipeline.ts';
import { validate } from './steps/validate.ts';
import { aBuildConfig } from './testing.ts';

/** A configuration in a folder of its own, with stand-ins for its inputs. */
function project(elevation = 'heights') {
  const folder = mkdtempSync(join(tmpdir(), 'pack-'));
  onTestFinished(() => {
    rmSync(folder, { recursive: true, force: true });
  });
  writeFileSync(join(folder, 'dem.tif'), elevation);
  writeFileSync(join(folder, 'osm.geojson'), 'features');
  const config = parsePackBuildConfig(JSON.stringify(aBuildConfig()), folder);
  if (!config.ok) throw config.error;
  return { folder, config: config.value };
}

/** Recorded from GDAL 3.13.4, cut to what the steps read. */
const WGS84 = 'GEOGCRS["WGS 84",\n    ID["EPSG",4326]]';
const corners = [
  [23.984, 38.0088],
  [23.9834, 37.9908],
  [24.0176, 37.99],
  [24.0183, 38.008],
  [23.984, 38.0088],
];
const RECORDED = {
  version: 'GDAL 3.13.4 "Iowa City", released 2026/12/07\n',
  build: 'OGR_ENABLED=YES\nPROJ_BUILD_VERSION=9.9.0\nPROJ_RUNTIME_VERSION=9.9.1\n',
  raster: (path: string, wkt: string) => ({
    files: [path],
    size: [1500, 1000],
    coordinateSystem: { wkt },
    wgs84Extent: wkt === '' ? undefined : { type: 'Polygon', coordinates: [corners] },
    bands: [{ band: 1 }],
  }),
  vector: { layers: [{ name: 'osm', geometryFields: [{ coordinateSystem: { wkt: WGS84 } }] }] },
  counts: { layers: [{ featureCount: 4 }, { featureCount: 11 }, { featureCount: 60 }] },
  stats: {
    size: [1, 1],
    bands: [{ metadata: { '': { STATISTICS_VALID_PERCENT: '100', STATISTICS_MINIMUM: '0' } } }],
  },
};

/** A vector archive of one tile, for the call that would have GDAL write one. */
async function standIn(): Promise<string> {
  const folder = mkdtempSync(join(tmpdir(), 'standin-'));
  onTestFinished(() => {
    rmSync(folder, { recursive: true, force: true });
  });
  const path = join(folder, 'vector.pmtiles');
  const writer = new PmtilesWriter(path, {
    tileType: 'mvt',
    tileCompression: 'gzip',
    bounds: { minLonE7: 0, minLatE7: 0, maxLonE7: 1, maxLatE7: 1 },
    center: { lonE7: 0, latE7: 0, zoom: 8 },
    metadata: { vector_layers: [{ id: 'road' }] },
  });
  writer.add(tileIdFromZxy(8, 0, 0), gzipSync('tile'));
  await writer.finish();
  return path;
}

/** The raster that `gdalwarp ... -ts <columns> <rows> ... <out>` would write, all at 0 m. */
function writeRaster(args: readonly string[]): void {
  const size = args.indexOf('-ts');
  const bytes = Number(args[size + 1]) * Number(args[size + 2]) * 4;
  writeFileSync(args.at(-1) ?? '', new Uint8Array(bytes));
}

function recorded(change: Partial<typeof RECORDED> & { wkt?: string } = {}, archive = '') {
  const output = { ...RECORDED, wkt: 'PROJCRS["WGS 84 / UTM zone 34N"]', ...change };
  return new RecordedRunner(({ program, args }: GdalCall) => {
    const last = args.at(-1) ?? '';
    if (args[0] === '--version') return output.version;
    if (args[0] === '--build') return output.build;
    if (args.includes('-stats')) return JSON.stringify(output.stats);
    if (args.includes('ENVI')) writeRaster(args);
    if (args[1] === 'PMTiles') {
      mkdirSync(join(args[2] ?? '', '..'), { recursive: true });
      copyFileSync(archive, args[2] ?? '');
    }
    if (program === 'gdalinfo') return JSON.stringify(output.raster(last, output.wkt));
    if (program === 'ogrinfo') {
      return JSON.stringify(last.endsWith('.gpkg') ? output.counts : output.vector);
    }
    return '';
  });
}

test(
  'the steps give GDAL the same command lines and the same inputs hash wherever the inputs lie',
  // Slow: it builds a pack, with its elevation tiles, and hashes files in three folders.
  { tags: ['determinism', 'slow'], timeout: 60_000 },
  async () => {
    const { folder, config } = project();
    const runner = recorded({}, await standIn());
    const context = { runner, workDir: join(folder, 'w'), outDir: join(folder, 'o') };
    const built = await buildPack(config, context);
    if (!built.ok) throw built.error;
    const calls = runner.calls.map(({ program, args }) =>
      [program, ...args].join(' ').replaceAll(folder, '.').replaceAll('\\', '/'),
    );
    // Contours and base map are made side by side, so only the order within each of them is fixed.
    const archiveOf = (call: string) => /contour|basemap/.exec(call)?.[0];
    const others = calls.filter((call) => archiveOf(call) === undefined);
    others.splice(
      calls.findIndex((call) => archiveOf(call) !== undefined),
      0,
      ...calls.filter((call) => archiveOf(call) === 'contour'),
      ...calls.filter((call) => archiveOf(call) === 'basemap'),
    );
    const first = { calls: others, built: built.value };
    const [minLon, minLat, maxLon, maxLat] = [
      first.built.framing.extentE7.minLonE7,
      first.built.framing.extentE7.minLatE7,
      first.built.framing.extentE7.maxLonE7,
      first.built.framing.extentE7.maxLatE7,
    ].map((e7) => String(e7 / 1e7));
    const box = `${String(minLon)} ${String(minLat)} ${String(maxLon)} ${String(maxLat)}`;
    const cut = `-spat ${box} -t_srs EPSG:4326 -makevalid -clipdst ${box} -nlt PROMOTE_TO_MULTI`;
    const line = 'SELECT CAST(elev_m AS INTEGER) AS elev_m, geom FROM contour WHERE';
    const h = 'CAST(elev_m AS INTEGER)';
    const most = 'MAX_SIZE=1000000000 -dsco MAX_FEATURES=1000000000';
    const layer = (name: string, minzoom: number) =>
      `"${name}":{"minzoom":${String(minzoom)},"maxzoom":15}`;

    // The box of the pack is under one tile wide up to zoom 13 and two tiles at zoom 14.
    const zooms = first.calls.filter((call) => call.includes(' -of ENVI '));
    expect(zooms.map((call) => /z(\d+)\.bin$/.exec(call)?.[1])).toEqual([
      '5',
      '6',
      '7',
      '8',
      '9',
      '10',
      '11',
      '12',
      '13',
      '14',
    ]);
    expect(zooms.at(-1)).toMatch(
      /^gdalwarp -q -overwrite -t_srs EPSG:3857 -te [\d. ]+ -ts \d+ \d+ -r bilinear -ot Float32 -dstnodata -9999 -of ENVI \.\/w\/dem_utm\.tif \.\/w\/elevation\/z14\.bin$/,
    );
    expect(zooms[0]).toContain(' -r average ');
    expect(first.calls).toEqual([
      'gdalinfo --version',
      'gdalinfo --build',
      'gdalinfo -json ./dem.tif',
      'ogrinfo -json ./osm.geojson',
      'gdalwarp -q -t_srs EPSG:32634 -tr 2 2 -tap -te 762880 4209664 764416 4211200 -r bilinear' +
        ' -ot Float32 -dstnodata -9999 -co TILED=YES -co BLOCKXSIZE=512 -co BLOCKYSIZE=512' +
        ' -co COMPRESS=DEFLATE -co PREDICTOR=3 -co BIGTIFF=IF_SAFER ./dem.tif ./w/dem_utm.tif',
      'gdalwarp -q -tr 10 10 -tap -r average -dstnodata -9999 ./w/dem_utm.tif ./w/dem_contour.tif',
      'gdal_contour -q -a elev_m -i 5 -f GPKG -nln contour ./w/dem_contour.tif ./w/contour.gpkg',
      'ogr2ogr -f GPKG ./w/contour_layers.gpkg ./w/contour.gpkg -nln contour_100 -dialect SQLite' +
        ` -sql ${line} ${h} % 100 = 0 ORDER BY elev_m, fid`,
      'ogr2ogr -f GPKG -update -append ./w/contour_layers.gpkg ./w/contour.gpkg -nln contour_25' +
        ` -dialect SQLite -sql ${line} ${h} % 25 = 0 AND ${h} % 100 <> 0 ORDER BY elev_m, fid`,
      'ogr2ogr -f GPKG -update -append ./w/contour_layers.gpkg ./w/contour.gpkg -nln contour_5' +
        ` -dialect SQLite -sql ${line} ${h} % 25 <> 0 ORDER BY elev_m, fid`,
      'ogrinfo -json ./w/contour_layers.gpkg',
      'ogr2ogr -f PMTiles ./o/contours.pmtiles ./w/contour_layers.gpkg -dsco NAME=contours' +
        ' -dsco MINZOOM=11 -dsco MAXZOOM=15 -dsco CONF={' +
        `${layer('contour_100', 11)},${layer('contour_25', 13)},${layer('contour_5', 14)}}` +
        ` -dsco ${most}`,
      'ogr2ogr -f GPKG ./w/basemap.gpkg ./osm.geojson -nln road -dialect SQLite -sql ' +
        `${aBuildConfig().vector.layers.road.sql} ${cut}`,
      'ogr2ogr -f GPKG -update -append ./w/basemap.gpkg ./osm.geojson -nln water -dialect SQLite' +
        ` -sql ${aBuildConfig().vector.layers.water.sql} ${cut}`,
      'ogr2ogr -f GPKG -update -append ./w/basemap.gpkg ./w/boundary.geojson -nln boundary' +
        ' -s_srs EPSG:32634 -segmentize 512 -t_srs EPSG:4326',
      'ogr2ogr -f PMTiles ./o/basemap.pmtiles ./w/basemap.gpkg -dsco NAME=basemap' +
        ' -dsco MINZOOM=5 -dsco MAXZOOM=15 -dsco CONF={' +
        `${layer('road', 9)},${layer('water', 8)},${layer('boundary', 5)}}` +
        ` -dsco ${most}`,
      'gdalinfo -json -stats ./w/dem_utm.tif',
      ...zooms,
    ]);
    const { manifest } = first.built;
    expect(manifest.builder).toEqual({ version: '2', gdal: '3.13.4', proj: '9.9.1' });
    expect(manifest.layers.map((made) => [made.key, made.maxZoom, made.sourceCellMm])).toEqual([
      ['basemap', 8, null],
      ['contours', 8, null],
      ['elevation', 14, first.built.validated.finestCellMm],
    ]);
    expect(manifest.sources.map((made) => made.id)).toEqual(['elevation-1', 'vector']);
    expect(manifest.sources.map((made) => made.fileSha256)).toEqual(
      first.built.validated.fileSha256,
    );
    // WMM2025 near 24 E 38 N at the end of 2026: between 5 and 6 degrees east, growing.
    expect(manifest.magnetic.declinationMicroDeg).toBeGreaterThan(5_000_000);
    expect(manifest.magnetic.declinationMicroDeg).toBeLessThan(6_000_000);
    expect(manifest.magnetic.annualChangeMicroDeg).toBeGreaterThan(0);

    const inputsHashOf = async (elevation?: string): Promise<string> => {
      const validated = await validate(project(elevation).config, recorded());
      if (!validated.ok) throw validated.error;
      return validated.value.inputsHash;
    };
    expect(await inputsHashOf()).toBe(first.built.validated.inputsHash);
    expect(await inputsHashOf('other heights')).not.toBe(first.built.validated.inputsHash);
  },
);

test(
  'a build that cannot give a right pack stops at the first step, and says why',
  { tags: ['format'] },
  async () => {
    const { folder, config } = project();
    const stops = async (runner: RecordedRunner) => {
      const context = { runner, workDir: join(folder, 'w'), outDir: join(folder, 'o') };
      const built = await buildPack(config, context);
      return built.ok ? 'built' : `${built.error.code}: ${built.error.message}`;
    };
    expect(await stops(recorded({ version: 'GDAL 3.6.2, released 2023/01/02' }))).toBe(
      'pack.gdal-too-old: GDAL 3.6.2 is too old: this build needs GDAL 3.8 or newer',
    );
    expect(await stops(recorded({ wkt: '' }))).toBe(
      'pack.input-invalid: dem.tif: the raster names no coordinate reference system',
    );
    rmSync(join(folder, 'osm.geojson'));
    expect(await stops(recorded())).toBe('pack.input-invalid: osm.geojson: no such file');
    // A build never writes over a pack.
    mkdirSync(join(folder, 'o'));
    writeFileSync(join(folder, 'o', 'manifest.json'), '{}');
    expect(await stops(recorded())).toBe(
      'pack.output-exists: the folder already holds a pack: name a new folder',
    );
  },
);
