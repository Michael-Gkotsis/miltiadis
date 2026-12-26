/**
 * What the tests of the pack builder start from: one build configuration.
 *
 * @remarks
 * Owns: `aBuildConfig`.
 * Does not own: input files (each test writes the ones it needs) or a real GDAL (`gdal/gdal-bin.testing.ts`).
 * Runs in: Node 24 and 26 only, in tests.
 */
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
