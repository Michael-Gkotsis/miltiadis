import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, onTestFinished, test } from 'vitest';
import { forLargeAreas } from './build-area.ts';
import { RecordedRunner } from './gdal/recorded-runner.ts';
import { writeArchive } from './steps/pmtiles-archive.ts';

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
