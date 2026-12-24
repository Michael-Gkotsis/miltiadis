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
 * dates. Three things differ from `pnpm tools pack build`:
 * - the features are first put into a GeoPackage, from which SQLite answers the selections much faster;
 * - contours are cut into short lines (`inShortLines`), for speed on wide, flat ground;
 * - a class of road or place starts at its own zoom, or the low zooms of a 100 km pack would hold every
 *   footpath. A configuration has one first zoom for a layer, so the last call of `ogr2ogr` is changed
 *   on its way to GDAL (`inParts`).
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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

/** The most points of a contour line in the archive (`inShortLines`). */
const LINE_POINTS = 256;

/** A feature with a value of the right type in every property that `packs/fetch_areas.py` writes. */
export const COLUMNS = {
  type: 'Feature',
  properties: {
    kind: 'columns',
    shape: 'point',
    subtype: '',
    class: '',
    name: '',
    name_el: '',
    name_en: '',
    name_latin: '',
    ref: '',
    bridge: 0,
    tunnel: 0,
    intermittent: 0,
    ele: 0,
    id: '',
  },
  geometry: { type: 'Point', coordinates: [0, 0] },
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
      // What the source promises for the whole earth: 4 m at 90 % (LE90), over 1.6449 for the RMSE. The
      // sample's own two tiles state less.
      grid: { verticalErrorMm: 2432, verticalErrorBasis: 'le90-converted' },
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

/** The call that writes one archive of a pack: its source, its layers, and the call for others. */
function archiveCall(args: readonly string[]) {
  const at = args.findIndex((arg) => arg.startsWith('CONF='));
  const [conf, source] = [args[at], args[3]];
  if (conf === undefined || source === undefined) {
    return fail('the builder calls ogr2ogr in another way than `forLargeAreas` expects');
  }
  const layers = JSON.parse(conf.slice('CONF='.length)) as Record<string, object>;
  const withLayers = (changed: ReadonlyMap<string, object>): string[] => [
    ...args.with(at, `CONF=${JSON.stringify(Object.fromEntries(changed))}`),
    ...changed.keys(),
  ];
  return { source, layers: new Map(Object.entries(layers)), withLayers };
}

/** Writes the basemap with the layers of `PARTS` cut into their parts. */
async function inParts(real: GdalRunner, args: readonly string[]): ReturnType<GdalRunner['run']> {
  const { source, layers, withLayers } = archiveCall(args);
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
  return real.run('ogr2ogr', withLayers(layers));
}

/**
 * Writes the contours with each line cut into pieces of at most `LINE_POINTS`. GDAL clips a whole line
 * again for every tile it meets, and a contour of flat ground has tens of thousands of points.
 */
async function inShortLines(
  real: GdalRunner,
  args: readonly string[],
): ReturnType<GdalRunner['run']> {
  const { source, layers } = archiveCall(args);
  const short = source.replace(/\.gpkg$/, '_short.gpkg');
  for (const [i, layer] of [...layers.keys()].entries()) {
    const sql = `SELECT elev_m, ST_Subdivide(geom, ${String(LINE_POINTS)}) AS geom FROM ${layer} ORDER BY fid`;
    const append = i === 0 ? [] : ['-update', '-append'];
    const made = await real.run(
      'ogr2ogr',
      [
        '-f',
        'GPKG',
        ...append,
        short,
        source,
        '-nln',
        layer,
        '-dialect',
        'SQLite',
        '-sql',
        sql,
      ].concat('-explodecollections', '-nlt', 'LINESTRING'),
    );
    if (!made.ok) return made;
  }
  return real.run('ogr2ogr', args.with(3, short));
}

/** `real`, with the calls that write the two vector archives changed for areas up to 100 km. */
export function forLargeAreas(real: GdalRunner): GdalRunner {
  return {
    run(program, args) {
      const archive = program === 'ogr2ogr' && args[1] === 'PMTiles' ? args[2] : undefined;
      if (archive?.endsWith('basemap.pmtiles') === true) return inParts(real, args);
      if (archive?.endsWith('contours.pmtiles') === true) return inShortLines(real, args);
      return real.run(program, args);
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
  // In pieces of 60 MB: GDAL holds about 20 times the size of a GeoJSON file in memory.
  const pieces = join(folder, 'pieces');
  rmSync(pieces, { recursive: true, force: true });
  mkdirSync(pieces);
  const lines = join(folder, 'osm.geojsonl');
  // GDAL takes the types of the columns from the first piece, and heights may be missing in all of it.
  // This feature sets them; no layer selects its kind.
  writeFileSync(join(pieces, 'columns'), `${JSON.stringify(COLUMNS)}\n`);
  execFileSync('split', ['-C', '60m', '-d', '-a', '4', lines, join(pieces, 'part')]);
  for (const [i, piece] of readdirSync(pieces).sort().entries()) {
    const how =
      i === 0
        ? ['-f', 'GPKG', '-lco', 'GEOMETRY_NAME=geometry', '-lco', 'SPATIAL_INDEX=NO'].concat(
            '-nlt',
            'GEOMETRY',
          )
        : ['-update', '-append'];
    const from = `GeoJSONSeq:${join(pieces, piece)}`;
    execFileSync(
      join(bin, 'ogr2ogr'),
      [...how, config.vector.path, from, '-nln', 'osm', '-gt', '100000'].concat(
        '-oo',
        'NATIVE_DATA=NO',
      ),
      { env, stdio: 'inherit' },
    );
  }
  rmSync(pieces, { recursive: true, force: true });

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
    runner: forLargeAreas(real),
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
