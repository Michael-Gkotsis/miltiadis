/**
 * `pnpm tools pack area`: the pack of one area from what `packs/fetch_areas.py` fetched; `packs/make.sh`
 * runs it.
 *
 * @remarks
 * Owns: the row of an area in an areas file, the build configuration made from it, and the first zoom of
 * each class of road and place.
 * Does not own: fetching (`packs/fetch_areas.py`), zipping (`packs/make.sh`), the steps of a build
 * (`pipeline.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * The configuration is that of `packs/sample-public-01.json` with the area's box, name, sources and
 * dates. Two things differ from `pnpm tools pack build`:
 * - the features are first put into a GeoPackage, from which SQLite answers the selections much faster;
 * - a class of road or place starts at its own zoom, or the low zooms of a 100 km pack would hold every
 *   footpath. A configuration has one first zoom for a layer, so the last call of `ogr2ogr` is changed
 *   on its way to GDAL (`inParts`).
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parsePackBuildConfig } from './config.ts';
import { createProcessRunner } from './gdal/process-runner.ts';
import type { GdalRunner } from './gdal/runner.ts';
import { buildPack } from './pipeline.ts';
import { frame } from './steps/frame.ts';

interface Area {
  readonly name: string;
  readonly about: string;
  /** West, south, east, north in degrees. */
  readonly box: readonly [number, number, number, number];
  /** The UTM zone of the working grid; that of the centre when left out. */
  readonly zone?: number;
}
interface Inputs {
  readonly release: string;
  readonly dem: readonly string[];
}

/** The configuration of the public sample pack. */
const SAMPLE = join(import.meta.dirname, '../../../../packs/sample-public-01.json');

/** The release that the texts of the sample's configuration speak of, with its dates. */
const SAMPLE_RELEASE = '2026-12-16.0';

/** For a layer: its parts, each with a name, its first zoom and its classes. */
const PARTS: Readonly<Record<string, readonly (readonly [string, number, string])[]>> = {
  road: [
    ['road_a', 8, "'motorway','primary'"],
    ['road_b', 9, "'secondary'"],
    ['road_c', 11, "'minor'"],
    ['road_d', 12, "'track','path'"],
  ],
  place: [
    ['place_a', 8, "'city','town'"],
    ['place_b', 10, "'village'"],
    ['place_c', 11, "'hamlet','peak'"],
  ],
};

function fail(message: string): never {
  throw new Error(`pack area: ${message}`);
}

const readJson = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8'));

function areaOf(file: string, id: string): Area {
  const area = (readJson(file) as Partial<Record<string, Area>>)[id];
  return area ?? fail(`${file} has no area ${id}`);
}

/** The text of the build configuration of an area. */
function configOf(id: string, area: Area, data: string, inputs: Inputs): string {
  const sample = readJson(SAMPLE) as {
    description: string;
    elevation: object[];
    vector: { title: string };
  };
  const [minLon, minLat, maxLon, maxLat] = area.box;
  // The sample's texts name the accuracy of its own two tiles and the dates of its own release.
  let sources = sample.description
    .slice(sample.description.indexOf('Elevation:'))
    .replace(/ Absolute vertical accuracy.*?is worse\./, ' Steep and wooded ground is less exact.');
  let title = sample.vector.title;
  if (inputs.release !== SAMPLE_RELEASE) {
    sources = sources.replace(
      /OpenStreetMap as of .*?\)\./,
      `OpenStreetMap, from Overture Maps release ${inputs.release}.`,
    );
    title = `OpenStreetMap data from Overture Maps release ${inputs.release}`;
  }
  return JSON.stringify(
    {
      ...sample,
      id,
      name: area.name,
      description: `${area.about} For testing; not for navigation. ${sources}`,
      builtOn: new Date().toISOString().slice(0, 10),
      extent: { minLon, minLat, maxLon, maxLat },
      utmZone: area.zone ?? 'auto',
      elevation: inputs.dem.map((tile) => ({
        ...sample.elevation[0],
        path: join(data, 'dem', `${tile}.tif`),
        title: `Copernicus DEM GLO-30, tile ${tile.slice(22, 25)} ${tile.slice(29, 33)}, surface model of TanDEM-X data 2011-2014`,
      })),
      vector: { ...sample.vector, title, path: join(data, id, 'features.gpkg') },
    },
    null,
    2,
  );
}

/** The configuration of an area as the builder reads it; ends the program when a pack cannot hold it. */
function parsed(id: string, area: Area, data: string, inputs: Inputs) {
  const text = configOf(id, area, data, inputs);
  const config = parsePackBuildConfig(text, data);
  if (!config.ok) return fail(`${id}: ${config.error.message}`);
  const framing = frame(config.value);
  if (!framing.ok) return fail(`${id}: ${framing.error.message}`);
  return { text, config: config.value, frame: framing.value.frame };
}

/** `real`, with the layers of `PARTS` cut into their parts before the basemap is written. */
export function inParts(real: GdalRunner): GdalRunner {
  return {
    async run(program, args) {
      const isBasemap = program === 'ogr2ogr' && args[2]?.endsWith('basemap.pmtiles') === true;
      if (!isBasemap) return real.run(program, args);
      const at = args.findIndex((arg) => arg.startsWith('CONF='));
      const [conf, source] = [args[at], args[3]];
      if (conf === undefined || source === undefined) {
        return fail('the builder calls ogr2ogr in another way than `inParts` expects');
      }
      const layers = new Map(
        Object.entries(JSON.parse(conf.slice('CONF='.length)) as Record<string, object>),
      );
      for (const [layer, parts] of Object.entries(PARTS)) {
        for (const [name, minzoom, classes] of parts) {
          const sql = `SELECT * FROM ${layer} WHERE class IN (${classes}) ORDER BY fid`;
          const cut = ['-f', 'GPKG', '-update', '-append', source, source, '-nln', name];
          const made = await real.run('ogr2ogr', [...cut, '-dialect', 'SQLite', '-sql', sql]);
          if (!made.ok) return made;
          layers.set(name, { target_name: layer, minzoom, maxzoom: 15 });
        }
        layers.delete(layer);
      }
      const changed = args.with(at, `CONF=${JSON.stringify(Object.fromEntries(layers))}`);
      return real.run(program, [...changed, ...layers.keys()]);
    },
  };
}

/** Prints the size and zone of each area; throws for one that a pack cannot hold. */
export function checkAreas(file: string, ids: readonly string[]): void {
  const dem = ['Copernicus_DSM_COG_10_N00_00_E000_00_DEM'];
  for (const id of ids) {
    const inputs = { release: SAMPLE_RELEASE, dem };
    const { widthM, heightM, utmZone } = parsed(id, areaOf(file, id), '/', inputs).frame;
    console.log(
      `${id}: ${String(widthM / 1000)} by ${String(heightM / 1000)} km, zone ${String(utmZone)}`,
    );
  }
}

/** What `buildArea` takes. The paths are absolute. */
export interface AreaBuild {
  /** The areas file. */
  readonly file: string;
  /** The folder that `fetch_areas.py` filled. */
  readonly data: string;
  readonly id: string;
  /** The folder of the GDAL programs, with `share/` beside it. */
  readonly bin: string;
  /** The folder that gets `<id>.tpack`. */
  readonly out: string;
}

/** Builds the pack of one fetched area; throws when a step fails. */
export async function buildArea({ file, data, id, bin, out }: AreaBuild): Promise<void> {
  const folder = join(data, id);
  const inputs = readJson(join(folder, 'inputs.json')) as Inputs;
  const { text, config } = parsed(id, areaOf(file, id), data, inputs);
  writeFileSync(join(folder, 'config.json'), text);

  const share = join(bin, '..', 'share');
  const env = {
    ...process.env,
    PROJ_DATA: join(share, 'proj'),
    GDAL_DATA: join(share, 'gdal'),
  };
  rmSync(config.vector.path, { force: true });
  execFileSync(
    join(bin, 'ogr2ogr'),
    ['-f', 'GPKG', config.vector.path, `GeoJSONSeq:${join(folder, 'osm.geojsonl')}`]
      .concat('-nln', 'osm', '-lco', 'GEOMETRY_NAME=geometry', '-nlt', 'GEOMETRY')
      .concat('-gt', '100000', '-oo', 'NATIVE_DATA=NO'),
    { env, stdio: 'inherit' },
  );

  const workDir = join(folder, 'work');
  rmSync(workDir, { recursive: true, force: true });
  mkdirSync(workDir, { recursive: true });
  const real = createProcessRunner({
    binDir: bin,
    env: process.env,
    timeoutMs: 4 * 3_600_000, // one call on 100 by 100 km with a city takes longer than the usual limit
    sourceDateEpoch: Date.parse(`${config.builtOn}T00:00:00Z`) / 1000,
  });
  const built = await buildPack(config, {
    runner: inParts(real),
    workDir,
    outDir: join(out, `${id}.tpack`),
    onStep: (step) => {
      console.log(`${id}: ${step}`);
    },
  });
  if (!built.ok) fail(`${id}: ${built.error.code}: ${built.error.message}`);
  rmSync(workDir, { recursive: true, force: true });
  for (const warning of built.value.warnings) console.log(`${id}: warning: ${warning}`);
  console.log(`${id}: built, content hash ${built.value.manifest.contentHash}`);
}
