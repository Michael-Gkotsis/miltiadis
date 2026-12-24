import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, onTestFinished, test } from 'vitest';
import { COLUMNS, forLargeAreas } from './build-area.ts';
import { RecordedRunner } from './gdal/recorded-runner.ts';
import { writeArchive } from './steps/pmtiles-archive.ts';

test(
  'the contours are written from short lines, every layer of them at its own zoom',
  { tags: ['format'] },
  async () => {
    const recorded = new RecordedRunner(() => '');
    const layers = { contour_100: 11, contour_5: 14 };
    const spec = { name: 'contours', zooms: { min: 11, max: 15 }, layers };
    const path = join(tmpdir(), 'no-such-folder', 'contours.pmtiles');
    await writeArchive(forLargeAreas(recorded), 'lines.gpkg', { ...spec, path });

    const [first, second, last] = recorded.calls.map(({ args }) => args.join(' '));
    expect(first).toMatch(/^-f GPKG lines_short\.gpkg lines\.gpkg -nln contour_100 .*ST_Subdivide/);
    expect(second).toMatch(/^-f GPKG -update -append lines_short\.gpkg .* -nln contour_5 /);
    expect(last).toContain('contours.pmtiles lines_short.gpkg ');
    expect(last).toContain('{"contour_100":{"minzoom":11,"maxzoom":15},"contour_5":{"minzoom":14,');
    expect(recorded.calls).toHaveLength(3);
  },
);

test(
  'footpaths start at a higher zoom than main roads, in one road layer of the basemap',
  { tags: ['format'] },
  async () => {
    const folder = mkdtempSync(join(tmpdir(), 'area-'));
    onTestFinished(() => {
      rmSync(folder, { recursive: true, force: true });
    });
    const recorded = new RecordedRunner(() => '');
    const spec = { name: 'basemap', zooms: { min: 8, max: 15 }, layers: { road: 8, water: 8 } };
    const path = join(folder, 'basemap.pmtiles');
    await writeArchive(forLargeAreas(recorded), 'layers.gpkg', { ...spec, path });

    const last = recorded.calls.at(-1)?.args ?? [];
    const conf = last.find((arg) => arg.startsWith('CONF=')) ?? '';
    const layers = JSON.parse(conf.slice(5)) as Record<string, unknown>;
    expect(layers).toMatchObject({
      road_a: { target_name: 'road', minzoom: 8, maxzoom: 15 },
      road_d: { target_name: 'road', minzoom: 12, maxzoom: 15 },
      water: { minzoom: 8, maxzoom: 15 },
    });
    expect(layers).not.toHaveProperty('road');
    // Only the named layers are written, so the uncut ones stay behind; each part was cut before.
    expect(last.slice(-Object.keys(layers).length)).toEqual(Object.keys(layers));
    const cut = recorded.calls.slice(0, -1).map(({ args }) => args[args.indexOf('-nln') + 1]);
    expect(cut).toEqual(Object.keys(layers).filter((name) => /_[a-d]$/.test(name)));
  },
);

test(
  'every property that is fetched has its type set before the first feature is read',
  { tags: ['format'] },
  () => {
    const script = join(import.meta.dirname, '../../../../packs/sample-public-01.fetch.py');
    const written = /\n {4}properties = \{\n(.*?)\n {4}\}/s.exec(readFileSync(script, 'utf8'))?.[1];
    const names = [...(written ?? '').matchAll(/^ {8}'(\w+)':/gm)].map(([, name]) => name);
    expect(Object.keys(COLUMNS.properties)).toEqual(names);
    expect(COLUMNS.properties.ele).toBeTypeOf('number');
  },
);
