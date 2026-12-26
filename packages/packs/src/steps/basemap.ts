/**
 * Step `basemap`: the layers of the vector input and the outline of the frame, as `basemap.pmtiles`
 * (M1 plan 3.4, 4.9).
 *
 * @remarks
 * Owns: one selection per configured layer into one GeoPackage, the clip to the pack and the boundary.
 * Does not own: the SQL of a layer (the configuration, which maps source tags to `class`); the driver
 * options (`pmtiles-archive.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * DETERMINISM: layers are written in the order of their names and each SQL has an ORDER BY
 * (`../config.ts`).
 */
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ok, type ExtentE7, type Result } from '@miltiadis/domain';
import { BASEMAP_ZOOMS, BOUNDARY_LAYER, type PackBuildConfig } from '../config.ts';
import type { GdalRunner } from '../gdal/runner.ts';
import { utmEpsg, type PackFraming } from './frame.ts';
import { writeArchive, type VectorArchive } from './pmtiles-archive.ts';
import type { PackError, Validated } from './validate.ts';

/** The outline gets a vertex at least this often, so it bends with the grid. */
const OUTLINE_STEP_M = 512;

/** A box as a line round it, in units of its own. */
interface Outline {
  readonly west: number;
  readonly south: number;
  readonly east: number;
  readonly north: number;
  readonly crs: string;
}

function lineOf({ west, south, east, north }: Outline) {
  const coordinates = [
    [west, south],
    [east, south],
    [east, north],
    [west, north],
    [west, south],
  ];
  const geometry = { type: 'LineString', coordinates };
  return { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry }] };
}

/** Map features and what each layer selects from them. */
export interface Selections extends Pick<PackBuildConfig['vector'], 'path' | 'layers'> {
  /** Whether the features are in longitude and latitude. */
  readonly isLonLat: boolean;
}

/** Writes the layers of `from`, cut to the box `extentE7`, into the new GeoPackage `layered`. */
export async function selectLayers(
  { path, layers, isLonLat }: Selections,
  extentE7: ExtentE7,
  layered: string,
  runner: GdalRunner,
): Promise<Result<void, PackError>> {
  rmSync(layered, { force: true });
  const { minLonE7, minLatE7, maxLonE7, maxLatE7 } = extentE7;
  const box = [minLonE7, minLatE7, maxLonE7, maxLatE7].map((e7) => String(e7 / 1e7));
  // `-spat` is in the input's own system (GDAL refuses `-spat_srs` with `-sql`), so it only saves
  // reading for an input in longitude and latitude; `-clipdst` cuts every input to the pack.
  const spat = isLonLat ? ['-spat', ...box] : [];
  const sorted = Object.entries(layers).sort(([a], [b]) => (a < b ? -1 : 1));
  for (const [i, [name, { sql }]] of sorted.entries()) {
    const append = i === 0 ? [] : ['-update', '-append'];
    const run = await runner.run(
      'ogr2ogr',
      ['-f', 'GPKG', ...append, layered, path, '-nln', name, '-dialect', 'SQLite'].concat(
        ['-sql', sql, ...spat],
        ['-t_srs', 'EPSG:4326', '-makevalid', '-clipdst', ...box],
        // A clip leaves single and many-part shapes in one layer.
        ['-nlt', 'PROMOTE_TO_MULTI'],
      ),
    );
    if (!run.ok) return run;
  }
  return ok(undefined);
}

/**
 * Adds the outline of what is shown to the GeoPackage `layered` as the layer `BOUNDARY_LAYER`. So the archive that is made of it holds something, also where there is no map feature: GDAL
 * writes none without.
 */
export async function addOutline(
  layered: string,
  outline: Outline,
  { runner, workDir }: { readonly runner: GdalRunner; readonly workDir: string },
): Promise<Result<void, PackError>> {
  const boundary = join(workDir, 'boundary.geojson');
  writeFileSync(boundary, JSON.stringify(lineOf(outline)));
  const outlined = await runner.run(
    'ogr2ogr',
    ['-f', 'GPKG', '-update', '-append', layered, boundary].concat(
      ['-nln', BOUNDARY_LAYER, '-s_srs', outline.crs],
      ['-segmentize', String(OUTLINE_STEP_M), '-t_srs', 'EPSG:4326'],
    ),
  );
  return outlined.ok ? ok(undefined) : outlined;
}

/** Writes `basemap.pmtiles` into `outDir`. */
export async function basemap(
  config: PackBuildConfig,
  validated: Validated,
  framing: PackFraming,
  runner: GdalRunner,
  workDir: string,
  outDir: string,
): Promise<Result<VectorArchive, PackError>> {
  const layered = join(workDir, 'basemap.gpkg');
  const layers = Object.entries(config.vector.layers).sort(([a], [b]) => (a < b ? -1 : 1));
  const selected = await selectLayers(
    { ...config.vector, isLonLat: validated.isVectorLonLat },
    framing.extentE7,
    layered,
    runner,
  );
  if (!selected.ok) return selected;
  const { originEastingM: west, originNorthingM: south, widthM, heightM } = framing.frame;
  const outline = {
    west,
    south,
    east: west + widthM,
    north: south + heightM,
    crs: utmEpsg(framing.frame),
  };
  const outlined = await addOutline(layered, outline, { runner, workDir });
  if (!outlined.ok) return outlined;

  return writeArchive(runner, layered, {
    path: join(outDir, 'basemap.pmtiles'),
    name: 'basemap',
    zooms: BASEMAP_ZOOMS,
    layers: {
      ...Object.fromEntries(layers.map(([name, layer]) => [name, layer.minZoom])),
      [BOUNDARY_LAYER]: BASEMAP_ZOOMS.min,
    },
  });
}
