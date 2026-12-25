/**
 * The overview of a region from what `packs/fetch_areas.py` fetched for a row with `isOverview` (M16 plan T07).
 *
 * @remarks
 * Owns: the texts and sources of such an overview.
 * Does not own: the row (`build-area.ts`), fetching (`packs/fetch_areas.py`) or what an overview holds
 * (`makeOverview` of `@miltiadis/packs`).
 * Runs in: Node 24 and 26 only.
 */
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { createProcessRunner, makeOverview, type OverviewSource } from '@miltiadis/packs';
import { featuresInto, gdalEnv, readJson, SAMPLE, type Area, type Inputs } from './build-area.ts';

/** What the overview takes from the configuration of the sample: licence texts and selections. */
interface Sample {
  readonly elevation: readonly [Pick<OverviewSource, 'licence' | 'attribution'>];
  readonly vector: Pick<OverviewSource, 'licence' | 'attribution'> & {
    readonly layers: Readonly<Record<string, { readonly sql: string; readonly minZoom: number }>>;
  };
}

/** What `buildOverview` takes. The paths are absolute. */
export interface OverviewBuild {
  readonly id: string;
  readonly area: Area;
  /** The folder of the area that `fetch_areas.py` filled. */
  readonly folder: string;
  readonly demFolder: string;
  readonly bin: string;
  /** The folder that gets `<id>.tpack`. */
  readonly out: string;
}

/** Builds the overview of one fetched region; throws when a step fails. */
export async function buildOverview(build: OverviewBuild): Promise<void> {
  const { id, area, folder, demFolder, bin, out } = build;
  const inputs = readJson(join(folder, 'inputs.json')) as Inputs;
  const sample = readJson(SAMPLE) as Sample;
  const [elevation] = sample.elevation;
  const heights = inputs.dem.map((tile) => join(demFolder, `${tile}.tif`));
  const gpkg = join(folder, 'features.gpkg');
  featuresInto(gpkg, folder, bin, gdalEnv(bin));
  const workDir = join(folder, 'work');
  rmSync(workDir, { recursive: true, force: true });
  mkdirSync(workDir, { recursive: true });
  const [west, south, east, north] = area.box.map((degrees) => Math.round(degrees * 1e7));
  const builtOn = new Date().toISOString().slice(0, 10);
  const runner = createProcessRunner({
    binDir: bin,
    env: process.env,
    sourceDateEpoch: Date.parse(`${builtOn}T00:00:00Z`) / 1000,
  });
  const made = await makeOverview(
    {
      id,
      name: area.name,
      description: `${area.about} For orientation between terrain packs; nothing is calculated from it. Not for navigation. Elevation: Copernicus DEM GLO-90. Map features: OpenStreetMap, from Overture Maps release ${inputs.release}: larger water, main roads, cities and towns.`,
      fictional: false,
      builtOn,
      extentE7: {
        minLonE7: west ?? 0,
        minLatE7: south ?? 0,
        maxLonE7: east ?? 0,
        maxLatE7: north ?? 0,
      },
      licence: 'Elevation: Copernicus DEM GLO-90 licence. Map features: ODbL-1.0 (OpenStreetMap).',
      area: null,
      heights,
      features: { path: gpkg, layers: sample.vector.layers, isLonLat: true },
      sources: [
        {
          id: 'elevation',
          title: 'Copernicus DEM GLO-90, surface model of TanDEM-X data 2011-2014',
          role: 'elevation',
          licence: elevation.licence.replaceAll('GLO-30', 'GLO-90'),
          attribution: elevation.attribution.replaceAll('WorldDEM-30', 'WorldDEM™-90'),
          acquiredOn: null,
          files: heights,
        },
        {
          id: 'vector',
          title: `OpenStreetMap data from Overture Maps release ${inputs.release}`,
          role: 'vector',
          licence: sample.vector.licence,
          attribution: sample.vector.attribution,
          acquiredOn: null,
          files: [gpkg],
        },
      ],
    },
    { runner, workDir, outDir: join(out, `${id}.tpack`) },
  );
  if (!made.ok) throw new Error(`pack area: ${id}: ${made.error.code}: ${made.error.message}`);
  rmSync(workDir, { recursive: true, force: true });
  console.log(`${id}: built, content hash ${made.value.contentHash}`);
}
