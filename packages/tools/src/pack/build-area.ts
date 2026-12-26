/**
 * `pnpm tools pack area`: the pack of one area from what `packs/fetch_areas.py` fetched; `packs/make.sh`
 * runs it.
 *
 * @remarks
 * Owns: the row of an area in an areas file and the build configuration made from it.
 * Does not own: the overview of a region (`build-overview.ts`), fetching (`packs/fetch_areas.py`), zipping (`packs/make.sh`), the steps of a build and
 * what changes in them for a large area (`@miltiadis/packs`).
 * Runs in: Node 24 and 26 only.
 *
 * The configuration is that of `packs/sample-public-01.json` with the area's box, name, sources and
 * dates. Two things differ from `pnpm tools pack build`: the features are first put into a GeoPackage, from
 * which SQLite answers the selections much faster, and the vector archives are written for a large area
 * (`forLargeAreas`).
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  buildPack,
  createProcessRunner,
  forLargeAreas,
  frame,
  parsePackBuildConfig,
} from '@miltiadis/packs';
import { buildOverview } from './build-overview.ts';

/** Files of the planner's own that an area takes, with what their licence asks for. */
interface OwnFiles {
  /** Absolute paths; a later file lies over an earlier one. */
  readonly files: readonly string[];
  readonly title: string;
  readonly licence: string;
  readonly attribution: string;
  /** What the description of the pack says about them. */
  readonly about: string;
}
export interface Area {
  readonly name: string;
  readonly about: string;
  /** West, south, east, north in degrees. */
  readonly box: readonly [number, number, number, number];
  /** A coarse overview of a region of any size in place of a pack (`build-overview.ts`). */
  readonly isOverview?: boolean;
  /** The UTM zone of the working grid; that of the centre when left out. */
  readonly zone?: number;
  /** How much of the sources the pack keeps; smaller when left out. */
  readonly quality?: 'exact' | 'smaller';
  /** An aerial or satellite picture, all files with the same bands. */
  readonly photo?: OwnFiles;
  /** False leaves out the estimated heights of buildings and trees, for a smaller and quicker pack. */
  readonly objects?: boolean;
  /** Heights in place of the Copernicus tiles. */
  readonly heights?: OwnFiles & {
    readonly verticalDatum: string;
    /** Their error as a root mean square. */
    readonly verticalErrorMm: number;
  };
}
export interface Inputs {
  readonly release: string;
  readonly dem: readonly string[];
  readonly cover: readonly string[];
  readonly canopy: readonly string[];
}

/** The configuration of the public sample pack. */
export const SAMPLE = join(import.meta.dirname, '../../../../packs/sample-public-01.json');

/** The release that the texts of the sample's configuration speak of, with its dates. */
const SAMPLE_RELEASE = '2026-12-16.0';

/**
 * The land cover beside the map's own: ESA WorldCover 2021, whose codes are its own. The application knows
 * the keys (`ground-kinds.ts`) and says them in its own words.
 */
const COVER = {
  title: 'ESA WorldCover 10 m 2021 v200, land cover from Sentinel-1 and Sentinel-2 images of 2021',
  licence: 'CC-BY-4.0',
  attribution:
    '© ESA WorldCover project / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium',
};
const COVER_CLASSES = [
  { code: 10, key: 'wood', label: 'Tree cover' },
  { code: 20, key: 'scrub', label: 'Shrubland' },
  { code: 30, key: 'grass', label: 'Grassland' },
  { code: 40, key: 'field', label: 'Cropland' },
  { code: 50, key: 'built', label: 'Built-up' },
  { code: 60, key: 'bare', label: 'Bare or sparse vegetation' },
  { code: 70, key: 'snow', label: 'Snow and ice' },
  { code: 80, key: 'water', label: 'Permanent water bodies' },
  { code: 90, key: 'wetland', label: 'Herbaceous wetland' },
  { code: 95, key: 'mangrove', label: 'Mangroves' },
  { code: 100, key: 'moss', label: 'Moss and lichen' },
];

/** The heights of trees, which a model of Meta and the World Resources Institute read from pictures. */
const CANOPY = {
  title: 'Canopy Height Maps version 2 (2026) by Meta and the World Resources Institute',
  licence: 'CC-BY-4.0',
  attribution:
    'High Resolution Canopy Height Maps version 2 by WRI and Meta, 2026. Source imagery © Vantor',
};

/** Buildings and trees as blocks of estimated height, on the outlines of the map. */
const OUTLINES_SQL =
  "SELECT geometry, height, floors FROM osm WHERE kind = 'building' AND shape = 'area' ORDER BY rowid";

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
    height: 0.5,
    floors: 0,
  },
  geometry: { type: 'Point', coordinates: [0, 0] },
};

function fail(message: string): never {
  throw new Error(`pack area: ${message}`);
}

export const readJson = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8'));

function areaOf(file: string, id: string): Area {
  const area = (readJson(file) as Partial<Record<string, Area>>)[id];
  return area ?? fail(`${file} has no area ${id}`);
}

/** The land cover tiles of an area as one raster. */
const coverFileOf = (data: string, id: string): string => join(data, id, 'cover.vrt');

/** The part of a grid that lets buildings and trees stand as blocks. */
function objectsOf(data: string, { canopy }: Inputs, features: string, attribution: string) {
  const tiles = canopy.map((tile) => join(data, 'canopy', `${tile}.tif`));
  return {
    ...(tiles.length === 0
      ? {}
      : { canopy: { ...CANOPY, path: tiles.at(-1), under: tiles.slice(0, -1) } }),
    objects: {
      buildings: {
        title: 'Building outlines of OpenStreetMap and Microsoft, with estimated heights',
        licence: 'ODbL-1.0',
        attribution,
        path: features,
        sql: OUTLINES_SQL,
      },
    },
  };
}

/** The text of the build configuration of an area. */
function configOf(id: string, area: Area, data: string, inputs: Inputs): string {
  const sample = readJson(SAMPLE) as {
    description: string;
    elevation: object[];
    vector: { title: string; licence: string; attribution: string };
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
  // The sample takes its buildings from OpenStreetMap alone.
  sources = sources.replace(
    /Buildings are those of OpenStreetMap only.*?missing\./,
    'Buildings: outlines of OpenStreetMap and those that Microsoft found in pictures.',
  );
  title += ', with building outlines of Microsoft';
  const attribution = sample.vector.attribution.replace(
    'OpenStreetMap contributors,',
    'OpenStreetMap contributors, Microsoft,',
  );
  const features = join(data, id, 'features.gpkg');
  const { heights, photo } = area;
  if (heights !== undefined) {
    sources = `${heights.about} ${sources.slice(sources.indexOf('Map features:'))}`;
  }

  return JSON.stringify(
    {
      ...sample,
      id,
      name: area.name,
      description: `${area.about} For testing; not for navigation. ${sources}${inputs.cover.length === 0 ? '' : ' Land cover: ESA WorldCover 2021, in cells of 10 m.'}${area.objects === false ? '' : ' Buildings and trees stand as blocks of estimated height: that of the map data, 3 m for each floor or 8 m, and the canopy height map of Meta and WRI.'}${photo === undefined ? '' : ` ${photo.about}`}`,
      builtOn: new Date().toISOString().slice(0, 10),
      extent: { minLon, minLat, maxLon, maxLat },
      utmZone: area.zone ?? 'auto',
      ...(area.quality === undefined ? {} : { quality: area.quality }),
      elevation:
        heights === undefined
          ? inputs.dem.map((tile) => ({
              ...sample.elevation[0],
              path: join(data, 'dem', `${tile}.tif`),
              title: `Copernicus DEM GLO-30, tile ${tile.slice(22, 25)} ${tile.slice(29, 33)}, surface model of TanDEM-X data 2011-2014`,
            }))
          : heights.files.map((path) => ({
              path,
              title: heights.title,
              licence: heights.licence,
              attribution: heights.attribution,
              verticalDatum: heights.verticalDatum,
              acquiredOn: null,
            })),
      ...(photo === undefined
        ? {}
        : {
            imagery: {
              title: photo.title,
              licence: photo.licence,
              attribution: photo.attribution,
              path: photo.files.at(-1),
              under: photo.files.slice(0, -1),
              format: 'webp',
            },
          }),
      vector: { ...sample.vector, title, attribution, path: features },
      // What the source promises for the whole earth: 4 m at 90 % (LE90), over 1.6449 for the RMSE. The
      // sample's own two tiles state less.
      grid: {
        ...(heights === undefined
          ? { verticalErrorMm: 2432, verticalErrorBasis: 'le90-converted' }
          : { verticalErrorMm: heights.verticalErrorMm, verticalErrorBasis: 'declared-by-user' }),
        ...(inputs.cover.length === 0
          ? {}
          : { landcover: { ...COVER, path: coverFileOf(data, id) }, classes: COVER_CLASSES }),
        ...(area.objects === false ? {} : objectsOf(data, inputs, features, attribution)),
      },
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

/** Prints the size and zone of each area; throws for one that a pack cannot hold. */
export function checkAreas(file: string, ids: readonly string[]): void {
  const dem = ['Copernicus_DSM_COG_10_N00_00_E000_00_DEM'];
  for (const id of ids) {
    if (areaOf(file, id).isOverview === true) {
      console.log(`${id}: an overview`);
      continue;
    }
    const inputs = { release: SAMPLE_RELEASE, dem, cover: [], canopy: [] };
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

/** The programs of `bin` find what lies beside them. */
export function gdalEnv(bin: string): NodeJS.ProcessEnv {
  const share = join(bin, '..', 'share');
  return { ...process.env, PROJ_DATA: join(share, 'proj'), GDAL_DATA: join(share, 'gdal') };
}

/** Puts the features that were fetched into `folder` into the new GeoPackage `target`, as its table `osm`. */
export function featuresInto(
  target: string,
  folder: string,
  bin: string,
  env: NodeJS.ProcessEnv,
): void {
  rmSync(target, { force: true });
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
      [...how, target, from, '-nln', 'osm', '-gt', '100000'].concat('-oo', 'NATIVE_DATA=NO'),
      { env, stdio: 'inherit' },
    );
  }
  rmSync(pieces, { recursive: true, force: true });
}

/** Builds the pack of one fetched area; throws when a step fails. */
export async function buildArea({ file, data, id, bin, out }: AreaBuild): Promise<void> {
  const folder = join(data, id);
  const area = areaOf(file, id);
  if (area.isOverview === true) {
    await buildOverview({ id, area, folder, demFolder: join(data, 'dem90'), bin, out });
    return;
  }
  const inputs = readJson(join(folder, 'inputs.json')) as Inputs;
  const { text, config } = parsed(id, area, data, inputs);
  writeFileSync(join(folder, 'config.json'), text);

  const env = gdalEnv(bin);
  const cover = inputs.cover.map((tile) => join(data, 'cover', `${tile}.tif`));
  if (cover.length > 0) {
    execFileSync(join(bin, 'gdalbuildvrt'), ['-overwrite', '-q', coverFileOf(data, id), ...cover], {
      env,
      stdio: 'inherit',
    });
  }
  featuresInto(config.vector.path, folder, bin, env);
  const workDir = join(folder, 'work');
  rmSync(workDir, { recursive: true, force: true });
  mkdirSync(workDir, { recursive: true });
  const real = createProcessRunner({
    binDir: bin,
    env: process.env,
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
