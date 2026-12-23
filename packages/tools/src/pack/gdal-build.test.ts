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
