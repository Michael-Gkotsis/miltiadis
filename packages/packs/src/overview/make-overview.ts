/**
 * The overview pack of a region: a coarse map down to zoom 8, for orientation between the terrain packs
 * (M16 plan T07).
 *
 * @remarks
 * Owns: which zooms and which classes of features an overview has, and writing its two archives and its
 * manifest.
 * Does not own: warping and cutting heights (`../steps/elevation.ts`, `../raster/dem-tiler.ts`), selecting
 * features (`../steps/basemap.ts`) or the format (`@miltiadis/domain`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * It has no frame: the box is in longitude and latitude, and a region may be wider than a zone. Heights are read
 * from the sources once, for the last zoom; each zoom above is the mean of the one below it.
 *
 * DETERMINISM: as for a pack: one thread, tiles in tile-id order, and no clock (`builtOn` is given).
 */
import { createHash } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  InvariantError,
  ok,
  OVERVIEW_ZOOM_MAX,
  parseOverviewManifest,
  type ExtentE7,
  type OverviewManifest,
  type Result,
} from '@miltiadis/domain';
import { BOUNDARY_LAYER } from '../config.ts';
import { overviewContentHash } from '../content-hash.ts';
import { MIN_GDAL, probeGdal, type GdalRunner } from '../gdal/runner.ts';
import { PmtilesWriter } from '../pmtiles/writer.ts';
import { zlibDeflate } from '../pmtiles/zlib-deflate.ts';
import { tileElevation } from '../raster/dem-tiler.ts';
import { pixelMetres, tileRange } from '../raster/mercator.ts';
import { ELEVATION_TILE_PX } from '../read-archive.ts';
import { stableJson } from '../stable-json.ts';
import { addOutline, selectLayers, type Selections } from '../steps/basemap.ts';
import { warpToTiles } from '../steps/elevation.ts';
import { layerOf } from '../steps/manifest.ts';
import { hashFile } from '../steps/originals.ts';
import { writeArchive } from '../steps/pmtiles-archive.ts';
import { BUILDER_VERSION, type PackError } from '../steps/validate.ts';

/** The first zoom of an overview: a country fills a few tiles there. */
const OVERVIEW_MIN_ZOOM = 4;
/** Heights are shown in steps of 1/4 m: a pixel is 230 m wide. */
const STEP_INV = 4;

/** The classes that an overview shows, with the zoom at which each layer starts. */
const SHOWN: Readonly<Record<string, readonly [minZoom: number, classes: readonly string[]]>> = {
  place: [6, ['city', 'town']],
  road: [6, ['motorway', 'primary']],
  water: [OVERVIEW_MIN_ZOOM, ['sea', 'river', 'lake']],
};

/** One source of an overview, with the files that were read. */
export interface OverviewSource extends Pick<
  OverviewManifest['sources'][number],
  'id' | 'title' | 'licence' | 'attribution' | 'acquiredOn'
> {
  readonly role: 'elevation' | 'vector';
  readonly files: readonly string[];
}

/** What an overview is made of. */
export interface OverviewWishes extends Pick<
  OverviewManifest,
  'id' | 'name' | 'description' | 'fictional' | 'builtOn' | 'extentE7' | 'licence' | 'area'
> {
  /** Rasters of heights in metres; a later one lies over an earlier one. */
  readonly heights: readonly string[];
  /** Map features with the selections of a terrain pack, of which only the larger classes are taken. */
  readonly features: Selections;
  readonly sources: readonly OverviewSource[];
}

/** Where an overview is made. */
export interface OverviewContext {
  readonly runner: GdalRunner;
  readonly workDir: string;
  /** The `.tpack` folder. */
  readonly outDir: string;
}

/** Writes the heights of all zooms into `path`. */
async function writeHeights(
  heights: readonly string[],
  extentE7: ExtentE7,
  { runner, workDir }: OverviewContext,
  path: string,
): Promise<Result<void, PackError>> {
  const rawOf = (zoom: number): string => join(workDir, `overview-z${String(zoom)}.bin`);
  for (let zoom = OVERVIEW_ZOOM_MAX; zoom >= OVERVIEW_MIN_ZOOM; zoom -= 1) {
    const from = zoom === OVERVIEW_ZOOM_MAX ? heights : [rawOf(zoom + 1)];
    const run = await warpToTiles(
      from,
      tileRange(extentE7, zoom),
      'average',
      0,
      rawOf(zoom),
      runner,
    );
    if (!run.ok) return run;
  }
  const writer = new PmtilesWriter(path, {
    tileType: 'png',
    tileCompression: 'none',
    bounds: extentE7,
    center: {
      lonE7: Math.round((extentE7.minLonE7 + extentE7.maxLonE7) / 2),
      latE7: Math.round((extentE7.minLatE7 + extentE7.maxLatE7) / 2),
      zoom: OVERVIEW_MIN_ZOOM,
    },
    metadata: { name: 'elevation', encoding: 'terrarium' },
  });
  try {
    for (let zoom = OVERVIEW_MIN_ZOOM; zoom <= OVERVIEW_ZOOM_MAX; zoom += 1) {
      const range = tileRange(extentE7, zoom);
      await tileElevation(rawOf(zoom), range, STEP_INV, writer, zlibDeflate);
    }
    await writer.finish();
  } finally {
    writer.abort();
  }
  return ok(undefined);
}

/** The larger classes of the features of `from`. */
function larger(from: Selections): Selections {
  const layers = Object.entries(SHOWN).flatMap(([name, [minZoom, classes]]) => {
    const own = from.layers[name];
    if (own === undefined) return [];
    const list = classes.map((each) => `'${each}'`).join(', ');
    return [
      [name, { sql: `SELECT * FROM (${own.sql}) WHERE class IN (${list})`, minZoom }] as const,
    ];
  });
  return { path: from.path, isLonLat: from.isLonLat, layers: Object.fromEntries(layers) };
}

/** SHA-256 of a file; of several, of their hashes as text one after another. */
async function hashOf(files: readonly string[]): Promise<string> {
  const hashes: string[] = [];
  for (const file of files) hashes.push(await hashFile(file));
  const [only = ''] = hashes;
  return hashes.length === 1 ? only : createHash('sha256').update(hashes.join('')).digest('hex');
}

/** Makes the overview pack of `wishes` in `context.outDir`; the manifest is written last. */
export async function makeOverview(
  wishes: OverviewWishes,
  context: OverviewContext,
): Promise<Result<OverviewManifest, PackError>> {
  const { runner, workDir, outDir } = context;
  const { extentE7 } = wishes;
  const versions = await probeGdal(runner, MIN_GDAL);
  if (!versions.ok) return versions;
  mkdirSync(workDir, { recursive: true });
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });

  const heights = join(outDir, 'elevation.pmtiles');
  const written = await writeHeights(wishes.heights, extentE7, context, heights);
  if (!written.ok) return written;

  const layered = join(workDir, 'overview.gpkg');
  const features = larger(wishes.features);
  const selected = await selectLayers(features, extentE7, layered, runner);
  if (!selected.ok) return selected;
  const [west, south, east, north] = [
    extentE7.minLonE7 / 1e7,
    extentE7.minLatE7 / 1e7,
    extentE7.maxLonE7 / 1e7,
    extentE7.maxLatE7 / 1e7,
  ];
  const outline = { west, south, east, north, crs: 'EPSG:4326' };
  const outlined = await addOutline(layered, outline, context);
  if (!outlined.ok) return outlined;
  const basemap = await writeArchive(runner, layered, {
    path: join(outDir, 'basemap.pmtiles'),
    name: 'basemap',
    zooms: { min: OVERVIEW_MIN_ZOOM, max: OVERVIEW_ZOOM_MAX },
    layers: {
      ...Object.fromEntries(
        Object.entries(features.layers).map(([name, { minZoom }]) => [name, minZoom]),
      ),
      [BOUNDARY_LAYER]: OVERVIEW_MIN_ZOOM,
    },
  });
  if (!basemap.ok) return basemap;

  const centreLat = (extentE7.minLatE7 + extentE7.maxLatE7) / 2e7;
  const unknown = { verticalErrorMm: null, acquiredOn: null };
  const layers = [
    await layerOf(basemap.value.path, {
      key: 'basemap',
      encoding: 'mvt',
      tileSizePx: null,
      sourceCellMm: null,
      demStepInv: null,
      noDataFilled: false,
      ...unknown,
    }),
    await layerOf(heights, {
      key: 'elevation',
      encoding: 'terrarium-png',
      tileSizePx: ELEVATION_TILE_PX,
      sourceCellMm: Math.round(1000 * pixelMetres(OVERVIEW_ZOOM_MAX, centreLat, ELEVATION_TILE_PX)),
      demStepInv: STEP_INV,
      // The sea has no height in most sources.
      noDataFilled: true,
      ...unknown,
    }),
  ] as OverviewManifest['layers'];
  const sources = [];
  for (const { files, ...source } of wishes.sources) {
    sources.push({ ...source, fileSha256: await hashOf(files), fileCount: files.length });
  }
  const notices = new Set(sources.map(({ attribution }) => attribution));
  const manifest: OverviewManifest = {
    kind: 'overview-pack',
    schemaVersion: 1,
    id: wishes.id,
    name: wishes.name,
    description: wishes.description,
    fictional: wishes.fictional,
    contentHash: overviewContentHash({ extentE7, layers }),
    builtOn: wishes.builtOn,
    builder: { version: BUILDER_VERSION, ...versions.value },
    extentE7,
    sources,
    licence: wishes.licence,
    attribution: [...notices].filter((text) => text !== '').join('; '),
    layers,
    area: wishes.area,
  };
  const text = stableJson(manifest);
  // The same door as the application's, so an overview that is built can be opened.
  const checked = parseOverviewManifest(new TextEncoder().encode(text));
  if (checked === null) throw new InvariantError('packs.overview-kind');
  if (!checked.ok) return checked;
  mkdirSync(join(outDir, 'licences'));
  for (const { id, title, licence, attribution } of sources) {
    const notice = `Source: ${title}\nLicence: ${licence}\nAttribution: ${attribution}\n`;
    writeFileSync(join(outDir, 'licences', `${id}.txt`), notice);
  }
  writeFileSync(join(outDir, 'manifest.json'), text);
  return checked;
}
