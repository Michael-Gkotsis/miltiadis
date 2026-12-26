import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { expect, onTestFinished, test } from 'vitest';
import { RecordedRunner } from './gdal/recorded-runner.ts';
import { forLargeAreas } from './large-areas.ts';
import { writeArchive } from './steps/pmtiles-archive.ts';

/** A GeoPackage geometry: a line of `points` points, x counting up from `x0`. */
function aLine(points: number, x0: number): Uint8Array {
  const blob = new Uint8Array(8 + 9 + points * 16);
  const view = new DataView(blob.buffer);
  blob.set([0x47, 0x50, 0, 1]);
  view.setInt32(4, 32634, true);
  view.setUint8(8, 1);
  view.setUint32(9, 2, true);
  view.setUint32(13, points, true);
  for (let i = 0; i < points; i += 1) view.setFloat64(17 + i * 16, x0 + i, true);
  return blob;
}

/** The x of the first and the last point of a line. */
function endsOf(blob: Uint8Array): [number, number] {
  const view = new DataView(blob.buffer, blob.byteOffset, blob.byteLength);
  return [view.getFloat64(17, true), view.getFloat64(blob.length - 16, true)];
}

test(
  'the contours are written from short lines that meet, every layer at its own zoom',
  { tags: ['format'] },
  async () => {
    const folder = mkdtempSync(join(tmpdir(), 'lines-'));
    onTestFinished(() => {
      rmSync(folder, { recursive: true, force: true });
    });
    const source = join(folder, 'lines.gpkg');
    const db = new DatabaseSync(source);
    db.exec(`CREATE TABLE gpkg_extensions (extension_name TEXT);
      CREATE TABLE gpkg_ogr_contents (table_name TEXT, feature_count INTEGER);
      INSERT INTO gpkg_ogr_contents VALUES ('contour_100', 2), ('contour_5', 0);
      CREATE TABLE contour_100 (fid INTEGER PRIMARY KEY AUTOINCREMENT, geom BLOB, elev_m INTEGER);
      CREATE TABLE contour_5 (fid INTEGER PRIMARY KEY AUTOINCREMENT, geom BLOB, elev_m INTEGER);`);
    const insert = (points: number, elevM: number): void => {
      db.prepare('INSERT INTO contour_100 (geom, elev_m) VALUES (?, ?)').run(
        aLine(points, 1000 * elevM),
        elevM,
      );
    };
    insert(600, 100);
    insert(2, 200);
    // GDAL's own triggers call functions that only GDAL has.
    db.exec(
      `CREATE TRIGGER rtree_contour AFTER INSERT ON contour_100 BEGIN SELECT ST_IsEmpty(NEW.geom); END`,
    );
    db.close();

    const recorded = new RecordedRunner(() => '');
    const layers = { contour_100: 11, contour_5: 14 };
    const spec = { name: 'contours', zooms: { min: 11, max: 15 }, layers };
    await writeArchive(forLargeAreas(recorded), source, {
      ...spec,
      path: join(folder, 'contours.pmtiles'),
    });

    const short = join(folder, 'lines_short.gpkg');
    expect(recorded.calls).toHaveLength(1);
    const call = recorded.calls[0]?.args.join(' ');
    expect(call).toContain(`contours.pmtiles ${short} `);
    expect(call).toContain('{"contour_100":{"minzoom":11,"maxzoom":15},"contour_5":{"minzoom":14,');
    const cut = new DatabaseSync(short, { readOnly: true });
    const pieces = cut.prepare('SELECT elev_m, geom FROM contour_100 ORDER BY fid').all();
    const counted = cut.prepare('SELECT feature_count AS n FROM gpkg_ogr_contents').all();
    cut.close();
    expect(pieces.map(({ elev_m, geom }) => [elev_m, endsOf(geom as Uint8Array)])).toEqual([
      [100, [100_000, 100_255]],
      [100, [100_255, 100_510]],
      [100, [100_510, 100_599]],
      [200, [200_000, 200_001]],
    ]);
    expect(counted.map(({ n }) => n)).toEqual([4, 0]);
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
    const spec = { name: 'basemap', zooms: { min: 5, max: 15 }, layers: { road: 5, water: 5 } };
    const path = join(folder, 'basemap.pmtiles');
    await writeArchive(forLargeAreas(recorded), 'layers.gpkg', { ...spec, path });

    const last = recorded.calls.at(-1)?.args ?? [];
    const conf = last.find((arg) => arg.startsWith('CONF=')) ?? '';
    const layers = JSON.parse(conf.slice(5)) as Record<string, unknown>;
    expect(layers).toMatchObject({
      road_a: { target_name: 'road', minzoom: 5, maxzoom: 15 },
      road_d: { target_name: 'road', minzoom: 12, maxzoom: 15 },
      water: { minzoom: 5, maxzoom: 15 },
    });
    expect(layers).not.toHaveProperty('road');
    // Only the named layers are written, so the uncut ones stay behind; each part was cut before.
    expect(last.slice(-Object.keys(layers).length)).toEqual(Object.keys(layers));
    const cut = recorded.calls.slice(0, -1).map(({ args }) => args[args.indexOf('-nln') + 1]);
    expect(cut).toEqual(Object.keys(layers).filter((name) => /_[a-d]$/.test(name)));
  },
);
