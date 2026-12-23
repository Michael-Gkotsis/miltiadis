import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, onTestFinished, test } from 'vitest';
import { parsePackBuildConfig } from './config.ts';
import { RecordedRunner, type GdalCall } from './gdal/recorded-runner.ts';
import { buildPack } from './pipeline.ts';
import type { FrameGeodesy } from './steps/frame.ts';
import { aBuildConfig } from './testing.ts';

/** Any geodesy: what it answers only has to reach the command lines. */
const geodesy: FrameGeodesy = {
  utmZoneOf: () => ({ ok: true, value: 34 }),
  tmForward: (_lon0, _south, lat, lon, out) => {
    out.set([763_000 + (lon - 23.996) * 1e5, 4_210_000 + (lat - 37.998) * 1e5]);
    return 0;
  },
  tmInverse: (_lon0, _south, easting, northing, out) => {
    out.set([37.998 + (northing - 4_210_000) / 1e5, 23.996 + (easting - 763_000) / 1e5]);
    return 0;
  },
  fitGrid: () => ({ maxScaleErrorPpm: 0, convergence: { c0: 0, cE: 0, cN: 0, maxFitError: 0 } }),
};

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
};

function recorded(change: Partial<typeof RECORDED> & { wkt?: string } = {}) {
  const output = { ...RECORDED, wkt: 'PROJCRS["WGS 84 / UTM zone 34N"]', ...change };
  return new RecordedRunner(({ program, args }: GdalCall) => {
    const last = args.at(-1) ?? '';
    if (args[0] === '--version') return output.version;
    if (args[0] === '--build') return output.build;
    if (program === 'gdalinfo') return JSON.stringify(output.raster(last, output.wkt));
    if (program === 'ogrinfo') {
      return JSON.stringify(last.endsWith('.gpkg') ? output.counts : output.vector);
    }
    return '';
  });
}

test(
  'the steps give GDAL the same command lines and the same inputs hash wherever the inputs lie',
  // Slow: it writes and hashes files in three folders.
  { tags: ['determinism', 'slow'] },
  async () => {
    const build = async (elevation?: string) => {
      const { folder, config } = project(elevation);
      const runner = recorded();
      const context = {
        runner,
        geodesy,
        workDir: join(folder, 'w'),
        outDir: join(folder, 'o'),
      };
      const built = await buildPack(config, context);
      if (!built.ok) throw built.error;
      const calls = runner.calls.map(({ program, args }) =>
        [program, ...args].join(' ').replaceAll(folder, '.').replaceAll('\\', '/'),
      );
      return { calls, built: built.value };
    };
    const first = await build();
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
        ' -dsco MINZOOM=8 -dsco MAXZOOM=15 -dsco CONF={' +
        `${layer('road', 9)},${layer('water', 8)},${layer('boundary', 8)}}` +
        ` -dsco ${most}`,
    ]);
    expect(first.built.validated.versions).toEqual({ gdal: '3.13.4', proj: '9.9.1' });

    const moved = await build();
    const changed = await build('other heights');
    expect(moved.built.validated.inputsHash).toBe(first.built.validated.inputsHash);
    expect(changed.built.validated.inputsHash).not.toBe(first.built.validated.inputsHash);
  },
);

test(
  'a build that cannot give a right pack stops at the first step, and says why',
  { tags: ['format'] },
  async () => {
    const { folder, config } = project();
    const stops = async (runner: RecordedRunner) => {
      const context = { runner, geodesy, workDir: join(folder, 'w'), outDir: join(folder, 'o') };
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
  },
);
