/**
 * The steps with a real GDAL: what the recorded tests cannot show. It is skipped, with a note, where no
 * GDAL is installed.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { PMTiles } from 'pmtiles';
import { expect, onTestFinished, test } from 'vitest';
import { NodeFileSource } from '../pmtiles/node-file-source.ts';
import { parsePackBuildConfig } from './config.ts';
import { createProcessRunner } from './gdal/process-runner.ts';
import { buildPack } from './pipeline.ts';
import { basemap } from './steps/basemap.ts';
import { contours } from './steps/contours.ts';
import { demUtm } from './steps/dem-utm.ts';
import type { PackFraming } from './steps/frame.ts';
import { validate } from './steps/validate.ts';
import { aBuildConfig } from './testing.ts';

/** The GDAL of `MILTIADIS_GDAL_BIN`, or else the pinned one of `ci/gdal.sh` when it is installed. */
function gdalBin(): string | undefined {
  const named = process.env['MILTIADIS_GDAL_BIN'];
  if (named !== undefined) return named;
  const script = resolve(import.meta.dirname, '../../../..', 'ci/gdal.sh');
  const pinned = spawnSync('bash', [script, 'bin'], { encoding: 'utf8' });
  return pinned.status === 0 ? pinned.stdout.trim() : undefined;
}

/** A frame in zone 34 around 24 E 38 N, and its box in WGS 84. */
const framing: PackFraming = {
  frame: {
    utmZone: 34,
    hemisphere: 'N',
    originEastingM: 762_880,
    originNorthingM: 4_209_664,
    widthM: 1536,
    heightM: 1536,
  },
  extentE7: {
    minLonE7: 239_936_961,
    minLatE7: 379_961_191,
    maxLonE7: 240_117_320,
    maxLatE7: 380_103_904,
  },
  grid: { maxScaleErrorPpm: 0, convergence: { c0: 0, cE: 0, cN: 0, maxFitError: 0 } },
};

/** A hill on a slope from 100 m, and features that reach beyond the frame. */
function writeInputs(folder: string): void {
  const [west, south, cell, columns, rows] = [23.98, 37.98, 0.0002, 250, 200];
  const heights = Array.from({ length: rows }, (_, row) =>
    Array.from({ length: columns }, (__, column) => {
      const hill = Math.exp(-((column - 100) ** 2 + (row - 90) ** 2) / 400);
      return (100 + column * 0.4 + 150 * hill).toFixed(2);
    }).join(' '),
  );
  const header = `ncols ${String(columns)}\nnrows ${String(rows)}\nxllcorner ${String(west)}\nyllcorner ${String(south)}\ncellsize ${String(cell)}\n`;
  writeFileSync(join(folder, 'dem.asc'), header + heights.join('\n'));
  writeFileSync(
    join(folder, 'dem.prj'),
    'GEOGCS["GCS_WGS_1984",DATUM["D_WGS_1984",SPHEROID["WGS_1984",6378137,298.257223563]],PRIMEM["Greenwich",0],UNIT["Degree",0.0174532925199433]]',
  );
  const feature = (properties: object, type: string, coordinates: unknown) => ({
    type: 'Feature',
    properties,
    geometry: { type, coordinates },
  });
  const lake = [
    [23.9, 37.9],
    [23.996, 37.9],
    [23.996, 38.1],
    [23.9, 38.1],
    [23.9, 37.9],
  ];
  const features = [
    feature({ highway: 'track' }, 'LineString', [
      [23.9, 38.002],
      [24.1, 38.004],
    ]),
    feature({ natural: 'water' }, 'Polygon', [lake]),
  ];
  writeFileSync(
    join(folder, 'osm.geojson'),
    JSON.stringify({ type: 'FeatureCollection', features }),
  );
}

/** A grey ramp of 8 m pixels in UTM zone 34 over the middle of the frame, as an ENVI raster. */
function writeImagery(folder: string): void {
  const side = 100;
  const pixels = Uint8Array.from({ length: 3 * side * side }, (_, i) => i % 251);
  writeFileSync(join(folder, 'imagery.bin'), pixels);
  const header = [
    'ENVI',
    `samples = ${String(side)}`,
    `lines = ${String(side)}`,
    'bands = 3',
    'data type = 1',
    'interleave = bsq',
    'byte order = 0',
    'map info = {UTM, 1, 1, 763250, 4210800, 8, 8, 34, North, WGS-84}',
    '',
  ];
  writeFileSync(join(folder, 'imagery.hdr'), header.join('\n'));
}

async function describe(path: string) {
  const source = await NodeFileSource.open(path);
  onTestFinished(() => source.close());
  const archive = new PMTiles(source);
  const header = await archive.getHeader();
  const metadata = (await archive.getMetadata()) as { vector_layers: { id: string }[] };
  return { header, layers: metadata.vector_layers.map((layer) => layer.id).sort() };
}

test(
  'a real GDAL writes both vector archives, clipped to the pack, with the same bytes twice',
  // Slow: it runs GDAL itself, a few seconds.
  { tags: ['format', 'slow'], timeout: 120_000 },
  async (context) => {
    const binDir = gdalBin();
    context.skip(binDir === undefined, 'no GDAL: run `bash ci/gdal.sh install`');
    const folder = mkdtempSync(join(tmpdir(), 'gdal-build-'));
    onTestFinished(() => {
      rmSync(folder, { recursive: true, force: true });
    });
    writeInputs(folder);
    const written = aBuildConfig();
    const text = JSON.stringify({
      ...written,
      elevation: [{ ...written.elevation[0], path: 'dem.asc' }],
    });
    const config = parsePackBuildConfig(text, folder);
    if (!config.ok) throw config.error;
    const runner = createProcessRunner({ binDir: binDir ?? '', env: process.env });

    const validated = await validate(config.value, runner);
    if (!validated.ok) throw validated.error;
    // A geographic raster of 0.0002 degrees: 17.6 m east by 22 m north.
    expect(validated.value.finestCellMm / 1000).toBeCloseTo(17.6, 0);
    expect(validated.value.isVectorLonLat).toBe(true);

    const build = async (name: string) => {
      const [work, out] = [join(folder, name, 'work'), join(folder, name, 'pack')];
      for (const made of [work, out]) mkdirSync(made, { recursive: true });
      const dem = await demUtm(config.value, validated.value, framing.frame, runner, work);
      if (!dem.ok) throw dem.error;
      const lines = await contours(config.value, dem.value, runner, work, out);
      if (!lines.ok || lines.value === null) throw new Error('no contours');
      const map = await basemap(config.value, validated.value, framing, runner, work, out);
      if (!map.ok) throw map.error;
      return [map.value.path, lines.value.path] as const;
    };
    const [map, lines] = await build('first');
    const again = await build('second');
    expect(readFileSync(again[0]).equals(readFileSync(map))).toBe(true);
    expect(readFileSync(again[1]).equals(readFileSync(lines))).toBe(true);

    const basemapArchive = await describe(map);
    expect(basemapArchive.layers).toEqual(['boundary', 'road', 'water']);
    expect([basemapArchive.header.minZoom, basemapArchive.header.maxZoom]).toEqual([8, 15]);
    // The road and the lake go on far beyond the pack; the archive does not.
    expect(basemapArchive.header.minLon).toBeGreaterThan(23.99);
    expect(basemapArchive.header.maxLon).toBeLessThan(24.02);
    const contourArchive = await describe(lines);
    expect(contourArchive.layers).toEqual(['contour_100', 'contour_25', 'contour_5']);
    expect([contourArchive.header.minZoom, contourArchive.header.maxZoom]).toEqual([11, 15]);
  },
);

test(
  'a hole in the elevation is filled for display only, and imagery is cut and packed in tile order',
  // Slow: it builds a whole pack with a real GDAL.
  { tags: ['format', 'slow'], timeout: 120_000 },
  async (context) => {
    const binDir = gdalBin();
    context.skip(binDir === undefined, 'no GDAL: run `bash ci/gdal.sh install`');
    const folder = mkdtempSync(join(tmpdir(), 'gdal-holes-'));
    onTestFinished(() => {
      rmSync(folder, { recursive: true, force: true });
    });
    writeInputs(folder);
    writeImagery(folder);
    // A block of cells without data inside the frame.
    const dem = readFileSync(join(folder, 'dem.asc'), 'utf8').split('\n');
    const [rows, header] = [dem.slice(5), [...dem.slice(0, 5), 'NODATA_value -9999']];
    for (let row = 90; row < 110; row += 1) {
      const cells = (rows[row] ?? '').split(' ');
      rows[row] = cells.map((cell, i) => (i >= 90 && i < 110 ? '-9999' : cell)).join(' ');
    }
    writeFileSync(join(folder, 'dem.asc'), [...header, ...rows].join('\n'));
    const written = aBuildConfig();
    const source = { title: 'Ramp', licence: 'CC0-1.0', attribution: 'Synthetic data' };
    const config = parsePackBuildConfig(
      JSON.stringify({
        ...written,
        extent: { minLon: 23.996, minLat: 37.998, maxLon: 24.004, maxLat: 38.004 },
        elevation: [{ ...written.elevation[0], path: 'dem.asc' }],
        imagery: { ...source, path: 'imagery.bin', format: 'png' },
      }),
      folder,
    );
    if (!config.ok) throw config.error;
    const runner = createProcessRunner({ binDir: binDir ?? '', env: process.env });
    const out = join(folder, 'pack');
    const built = await buildPack(config.value, {
      runner,
      workDir: join(folder, 'work'),
      outDir: out,
    });
    // A build ends with `verify`, which has read every tile of every archive back.
    if (!built.ok) throw built.error;

    const [, , heights, pictures] = built.value.manifest.layers;
    expect([heights?.key, heights?.noDataFilled]).toEqual(['elevation', true]);
    expect(pictures).toMatchObject({
      key: 'imagery',
      encoding: 'png',
      tileSizePx: 256,
      sourceCellMm: 8000,
      // 8 m pixels of the source: at zoom 14 a pixel would be 7.5 m, finer than it.
      minZoom: 8,
      maxZoom: 13,
    });
    // The working raster, which M2 reads numbers from, keeps its hole.
    const info = await runner.run('gdalinfo', ['-json', '-stats', built.value.dem.path]);
    expect(info.ok && info.value.stdout).toMatch(/"STATISTICS_VALID_PERCENT":"(?!100")/);
  },
);
