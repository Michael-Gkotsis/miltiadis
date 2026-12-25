import { resolve } from 'node:path';
import { expect, test } from 'vitest';
import { parsePackBuildConfig } from './config.ts';
import { aBuildConfig } from './testing.ts';

test(
  'a build configuration is read with absolute paths, and one that would give a wrong pack is refused',
  { tags: ['format'] },
  () => {
    const folder = resolve('configs');
    const parse = (json: unknown) => parsePackBuildConfig(JSON.stringify(json), folder);
    const good = aBuildConfig();

    const read = parse(good);
    expect(read).toMatchObject({
      ok: true,
      value: {
        demStepInv: 64,
        elevation: [{ path: resolve(folder, 'dem.tif') }],
        vector: { path: resolve(folder, 'osm.geojson') },
      },
    });

    const { elevation, vector } = good;
    const road = (sql: string) => ({ ...vector, layers: { road: { sql, minZoom: 8 } } });
    const long = [{ ...elevation[0], attribution: 'y'.repeat(120) }];
    const refused: [string, string, unknown][] = [
      [
        'two vertical datums',
        'elevation',
        { ...good, elevation: [...elevation, { ...elevation[0], verticalDatum: 'EPSG:5714' }] },
      ],
      [
        'a virtual path',
        'path',
        { ...good, vector: { ...vector, path: '/vsicurl/https://x/a.pbf' } },
      ],
      ['SQL with no order', 'vector.layers.road.sql', { ...good, vector: road('SELECT * FROM a') }],
      [
        'the outline as a layer',
        'vector.layers.boundary',
        { ...good, vector: { ...vector, layers: { boundary: vector.layers.road } } },
      ],
      ['an empty extent', 'extent', { ...good, extent: { ...good.extent, maxLon: 23 } }],
      ['an unknown key', '(file)', { ...good, output: '/tmp' }],
      ['a step the encoding cannot hold', 'demStepInv', { ...good, demStepInv: 100 }],
      [
        'notices too long for a manifest',
        'attribution',
        { ...good, vector: { ...vector, attribution: 'x'.repeat(1990) }, elevation: long },
      ],
      [
        'a file of a source that is not there',
        'originals.sets',
        { ...good, originals: { isKept: true, sets: [{ of: 'canopy', files: ['a.tif'] }] } },
      ],
      [
        'land cover without its classes',
        'grid.classes',
        {
          ...good,
          grid: {
            verticalErrorMm: 100,
            verticalErrorBasis: 'rmse',
            landcover: { ...elevation[0], verticalDatum: undefined, acquiredOn: undefined },
          },
        },
      ],
    ];
    for (const [name, field, json] of refused) {
      const result = parse(json);
      expect.soft(!result.ok && result.error.code, name).toBe('pack.config-invalid');
      expect.soft(!result.ok && result.error.field, name).toBe(field);
    }
  },
);
