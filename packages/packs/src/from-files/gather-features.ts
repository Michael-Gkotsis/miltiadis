/**
 * Brings the map features of a planner's files into one GeoPackage, in the layers and classes of a pack.
 *
 * @remarks
 * Owns: reading each file once into a copy cut to the area of the pack, and the selections from the copies.
 * Does not own: what a layer holds (`feature-rules.ts`); the tiles (`../steps/basemap.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * A file of a whole country is read once: every selection reads the copy, which holds only the area.
 */
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ok, type Result, type UserError } from '@miltiadis/domain';
import * as z from 'zod/mini';
import type { PackBuildConfig } from '../config.ts';
import type { GdalRunner } from '../gdal/runner.ts';
import { FEATURE_KINDS, selectionsOf, type FeatureKind } from './feature-rules.ts';
import type { Box, FeaturesFile } from './inspect.ts';
import { OSM_LAYERS } from './osm-tags.ts';
import { stemOf } from '../file-names.ts';

/** The first zoom of each layer, as in our own packs. */
const MIN_ZOOM: Readonly<Record<FeatureKind, number>> = {
  building: 13,
  landcover: 8,
  place: 8,
  road: 8,
  water: 8,
  waterway: 11,
};

/** The columns of each layer after the geometry. */
const COLUMNS: Readonly<Record<FeatureKind, string>> = {
  building: '',
  landcover: ', class',
  place: ', class, name, name_el, name_en, ele_m',
  road: ', class, bridge, tunnel, name, ref',
  water: ', class',
  waterway: ', class, intermittent',
};

const Layers = z.object({
  layers: z.array(
    z.object({
      name: z.string(),
      featureCount: z._default(z.number(), 0),
      fields: z._default(z.array(z.object({ name: z.string() })), []),
      geometryFields: z._default(z.array(z.object({ type: z.string() })), []),
    }),
  ),
});

/** The layers of a GeoPackage that this module wrote. */
async function layersOf(
  file: string,
  runner: GdalRunner,
): Promise<Result<z.infer<typeof Layers>['layers'], UserError>> {
  const info = await runner.run('ogrinfo', ['-json', file]);
  if (!info.ok) return info;
  return ok(Layers.parse(JSON.parse(info.value.stdout)).layers);
}

const quoted = (name: string): string => `"${name.replaceAll('"', '""')}"`;

/** What a configuration says of the gathered features. */
export type GatheredFeatures = Pick<PackBuildConfig['vector'], 'path' | 'layers'>;

/** Reads the outlines of buildings from the gathered features, with what their files say of their heights. */
export const OUTLINES_SQL = 'SELECT geom AS geometry, height, floors FROM building ORDER BY fid';

/** Writes `features.gpkg` into `workDir` from `files`, cut to `box`. */
export async function gatherFeatures(
  files: readonly FeaturesFile[],
  box: Box,
  runner: GdalRunner,
  workDir: string,
): Promise<Result<GatheredFeatures, UserError>> {
  const gathered = join(workDir, 'features.gpkg');
  rmSync(gathered, { force: true });
  let isFirst = true;
  for (const [i, file] of files.entries()) {
    const copy = join(workDir, `features-${String(i)}.gpkg`);
    rmSync(copy, { force: true });
    const readWith = (tolerance: readonly string[]) =>
      runner.run('ogr2ogr', [
        ...['-f', 'GPKG', '-t_srs', 'EPSG:4326', '-lco', 'GEOMETRY_NAME=geom', '-lco', 'FID=fid'],
        ...['-spat', ...box.map(String), '-spat_srs', 'EPSG:4326'],
        ...['-nlt', 'GEOMETRY', '-dim', 'XY', '-unsetFid', ...tolerance],
        ...file.openWith,
        copy,
        file.path,
        ...(file.isOpenStreetMap ? OSM_LAYERS : []),
      ]);
    let read = await readWith(['-gt', '65536']);
    if (!read.ok) {
      // A damaged shape must not stop the rest. Leaving it out is much slower, so it comes second.
      rmSync(copy, { force: true });
      read = await readWith(['-skipfailures']);
    }
    if (!read.ok) return read;
    const layers = await layersOf(copy, runner);
    if (!layers.ok) return layers;
    for (const { name, fields, geometryFields, featureCount } of layers.value) {
      if (featureCount === 0) continue;
      const facts = {
        name,
        file: stemOf(file.ownPath ?? file.path),
        geometry: geometryFields[0]?.type ?? '',
        fields: fields.map((field) => field.name),
      };
      for (const { kind, columns, where } of selectionsOf(facts, file.answer)) {
        const comma = columns === '' ? '' : ', ';
        const sql = `SELECT geom${comma}${columns} FROM ${quoted(name)} WHERE ${where} ORDER BY fid`;
        const added = await runner.run('ogr2ogr', [
          ...['-f', 'GPKG', ...(isFirst ? [] : ['-update', '-append']), gathered, copy],
          ...['-nln', kind, '-nlt', 'GEOMETRY', '-lco', 'GEOMETRY_NAME=geom', '-lco', 'FID=fid'],
          ...['-dialect', 'SQLite', '-sql', sql],
        ]);
        if (!added.ok) return added;
        isFirst = false;
      }
    }
    rmSync(copy, { force: true });
  }

  const made = isFirst ? ok([]) : await layersOf(gathered, runner);
  if (!made.ok) return made;
  const full = new Set(made.value.filter((layer) => layer.featureCount > 0).map((l) => l.name));
  const kinds = FEATURE_KINDS.filter((kind) => full.has(kind));
  if (kinds.length === 0) {
    // A pack without map features still has the outline of its area.
    const nothing = join(workDir, 'no-features.geojson');
    writeFileSync(nothing, JSON.stringify({ type: 'FeatureCollection', features: [] }));
    return ok({ path: nothing, layers: {} });
  }
  return ok({
    path: gathered,
    layers: Object.fromEntries(
      kinds.map((kind) => [
        kind,
        {
          sql: `SELECT geom AS geometry${COLUMNS[kind]} FROM ${kind} ORDER BY fid`,
          minZoom: MIN_ZOOM[kind],
        },
      ]),
    ),
  });
}
