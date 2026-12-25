/**
 * What the tests of the pack builder start from: one build configuration, and a real GDAL.
 *
 * @remarks
 * Owns: `aBuildConfig`, `gdalBin`.
 * Does not own: input files (each test writes the ones it needs).
 * Runs in: Node 24 and 26 only, in tests.
 */
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const source = { title: 'Synthetic', licence: 'CC0-1.0', attribution: 'Synthetic data' };

/** The text of a fictional configuration, straddling 24 degrees east, its paths relative. */
export function aBuildConfig() {
  return {
    kind: 'pack-build-config',
    schemaVersion: 1,
    id: 'fixture-tiny',
    name: 'Fixture',
    description: 'Synthetic terrain',
    fictional: true,
    builtOn: '2026-12-23',
    extent: { minLon: 23.996, minLat: 37.998, maxLon: 24.008, maxLat: 38.008 },
    utmZone: 34,
    elevation: [{ ...source, path: 'dem.tif', verticalDatum: 'EPSG:3855', acquiredOn: null }],
    vector: {
      ...source,
      path: 'osm.geojson',
      layers: {
        water: {
          sql: `SELECT geometry, 'lake' AS class FROM osm WHERE "natural" = 'water' ORDER BY rowid`,
          minZoom: 8,
        },
        road: {
          sql: 'SELECT geometry, highway AS class FROM osm WHERE highway IS NOT NULL ORDER BY rowid',
          minZoom: 9,
        },
      },
    },
    imagery: null,
    contours: { intervalM: 5, indexEvery: 5, fromCellM: 10 },
    licence: 'CC0-1.0',
  };
}

/** The GDAL of `MILTIADIS_GDAL_BIN`, or else the pinned one of `ci/gdal.sh` when it is installed. */
export function gdalBin(): string | undefined {
  const named = process.env['MILTIADIS_GDAL_BIN'];
  if (named !== undefined) return named;
  const script = resolve(import.meta.dirname, '../../..', 'ci/gdal.sh');
  const pinned = spawnSync('bash', [script, 'bin'], { encoding: 'utf8' });
  return pinned.status === 0 ? pinned.stdout.trim() : undefined;
}
