/**
 * The synthetic inputs of the pack `fixture-analytic`: ground whose every height follows from a formula
 * (M2 plan 10.1).
 *
 * @remarks
 * Owns: writing `analyticPackCell` as rasters, two roads to see it by, and the build configuration.
 * Does not own: the formulas (`@miltiadis/terrain/testing/analytic`) or building the pack.
 * Runs in: Node 24 and 26 only.
 *
 * The pack is never committed: its content hash is, in `fixture-analytic.golden.test.ts`.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { GeoStatus, InvariantError, tmInverse } from '@miltiadis/domain';
import { ANALYTIC_PACK_CELLS, analyticPackCell } from '@miltiadis/terrain/testing/analytic';
import type { PackBuildConfig } from './config.ts';
import { stableJson } from './stable-json.ts';

const SIDE = ANALYTIC_PACK_CELLS;

/** The south-west corner in zone 34, a multiple of 512 m. */
const CORNER = { eastingM: 512 * 1400, northingM: 512 * 8200 } as const;

const NO_DATA = -9999;

const source = (title: string) => ({
  title,
  licence: 'CC0-1.0',
  attribution: 'Fictional data made by Miltiadis.',
});

/** Longitude and latitude of a point in metres of the pack. */
function lonLat(x: number, y: number): [number, number] {
  const out = new Float64Array(4);
  const status = tmInverse(21, false, CORNER.eastingM + x, CORNER.northingM + y, out);
  if (status !== GeoStatus.Ok) throw new InvariantError('pack.synth-position');
  return [out[1] ?? 0, out[0] ?? 0];
}

/** A raster of the pack, row after row from the north edge. */
const newRaster = (): Float32Array<ArrayBuffer> => new Float32Array(SIDE * SIDE);

function writeRaster(folder: string, name: string, values: Float32Array<ArrayBuffer>): string {
  writeFileSync(join(folder, `${name}.bin`), new Uint8Array(values.buffer));
  const header = [
    'ENVI',
    `samples = ${String(SIDE)}`,
    `lines = ${String(SIDE)}`,
    'bands = 1',
    'header offset = 0',
    'file type = ENVI Standard',
    'data type = 4',
    'interleave = bsq',
    'byte order = 0',
    `data ignore value = ${String(NO_DATA)}`,
    `map info = {UTM, 1, 1, ${String(CORNER.eastingM)}, ${String(CORNER.northingM + SIDE)}, 1, 1, 34, North, WGS-84}`,
    '',
  ];
  writeFileSync(join(folder, `${name}.hdr`), header.join('\n'));
  return `${name}.bin`;
}

/** Writes the inputs into `outDir`; returns the path of the configuration. */
export function analyticInputs(outDir: string): string {
  mkdirSync(outDir, { recursive: true });
  const [ground, top, trees, codes] = [newRaster(), newRaster(), newRaster(), newRaster()];
  for (let row = 0; row < SIDE; row += 1) {
    for (let col = 0; col < SIDE; col += 1) {
      const at = (SIDE - 1 - row) * SIDE + col;
      const cell = analyticPackCell(col, row);
      ground[at] = cell.groundCm === null ? NO_DATA : cell.groundCm / 100;
      top[at] = cell.groundCm === null ? NO_DATA : (cell.groundCm + cell.objectCm) / 100;
      trees[at] = cell.canopyCm / 100;
      codes[at] = cell.landcover;
    }
  }
  const heights = writeRaster(outDir, 'dem', ground);
  const surface = writeRaster(outDir, 'dsm', top);
  const canopy = writeRaster(outDir, 'canopy', trees);
  const landcover = writeRaster(outDir, 'landcover', codes);

  const road = (from: [number, number], to: [number, number]) => ({
    type: 'Feature',
    properties: { highway: 'track' },
    geometry: { type: 'LineString', coordinates: [lonLat(...from), lonLat(...to)] },
  });
  const middle = SIDE / 2;
  const features = [road([0, middle], [SIDE, middle]), road([middle, 0], [middle, SIDE])];
  writeFileSync(join(outDir, 'osm.geojson'), stableJson({ type: 'FeatureCollection', features }));

  // A box well inside the rectangle, whose sides the builder rounds outward to 512 m.
  const corners = [
    lonLat(100, 100),
    lonLat(100, SIDE - 100),
    lonLat(SIDE - 100, 100),
    lonLat(SIDE - 100, SIDE - 100),
  ];
  const lon = corners.map(([value]) => value);
  const lat = corners.map(([, value]) => value);
  const config: PackBuildConfig = {
    kind: 'pack-build-config',
    schemaVersion: 1,
    id: 'fixture-analytic',
    name: 'Fixture analytic (fictional)',
    description:
      'Synthetic ground for tests: a ridge, a wall, a cone, a slope with a hole, the sea.',
    fictional: true,
    builtOn: '2026-12-24',
    extent: {
      minLon: Math.min(...lon),
      minLat: Math.min(...lat),
      maxLon: Math.max(...lon),
      maxLat: Math.max(...lat),
    },
    utmZone: 34,
    elevation: [
      {
        ...source('Analytic ground'),
        path: heights,
        verticalDatum: 'EPSG:3855',
        acquiredOn: '2026-12-24',
      },
    ],
    vector: {
      ...source('Two roads'),
      path: 'osm.geojson',
      layers: {
        road: { sql: 'SELECT geometry, highway AS class FROM osm ORDER BY rowid', minZoom: 8 },
      },
    },
    imagery: null,
    contours: { intervalM: 5, indexEvery: 5, fromCellM: 4 },
    demStepInv: 64,
    grid: {
      verticalErrorMm: 100,
      verticalErrorBasis: 'declared-by-user',
      frameCellMm: 'auto',
      dsm: { ...source('Analytic surface'), path: surface },
      canopy: { ...source('Analytic trees'), path: canopy },
      landcover: { ...source('Analytic land cover'), path: landcover },
      classes: [
        { code: 1, key: 'open', label: 'Open ground' },
        { code: 2, key: 'wood', label: 'Wood' },
        { code: 3, key: 'built', label: 'Built-up' },
        { code: 4, key: 'water', label: 'Water' },
      ],
    },
    licence: 'CC0-1.0',
  };
  const file = join(outDir, 'pack.json');
  writeFileSync(file, stableJson(config));
  return file;
}
