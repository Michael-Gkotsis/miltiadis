/**
 * Land cover as cells, each with a number for what grows or stands there (M2 plan 1.9, T186).
 *
 * @remarks
 * Owns: which published maps of land cover are known, by the names of their files or by what they say of
 * themselves, what their numbers mean, and the copies of them with one set of numbers for all.
 * Does not own: the words for the classes (`ground-kinds.ts` of the application knows their keys) or bringing
 * them onto the cells of the pack (`../steps/grid.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * @see `docs/decisions/0072-the-kind-of-ground-under-the-pointer.md`
 */
import { join } from 'node:path';
import {
  InvariantError,
  frameExtentE7,
  ok,
  packFrameOf,
  type Result,
  type UserError,
} from '@miltiadis/domain';
import type { GdalRunner } from '../gdal/runner.ts';
import type { Frame } from '../steps/frame.ts';
import type { Box, CoverFile, KnownSource } from './inspect.ts';

/** The classes in a pack. Codes up to 100 are those of ESA WorldCover. */
export const COVER_CLASSES = [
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
  { code: 110, key: 'open', label: 'Open ground' },
  { code: 120, key: 'rock', label: 'Bare rock' },
  { code: 130, key: 'sand', label: 'Sand' },
] as const;
type CoverKey = (typeof COVER_CLASSES)[number]['key'];

/** The maps of land cover that are known. CLCplus comes first of the two that may say CORINE in their names. */
export const COVER_MAPS = ['worldcover', 'io-lulc', 'clcplus', 'corine'] as const;
/** One of them. */
export type CoverMap = (typeof COVER_MAPS)[number];

/** First and last number of a class in the source; numbers that no row has say nothing of the ground. */
type Row = readonly [from: number, to: number, key: CoverKey];

interface Known {
  readonly name: RegExp;
  readonly title: string;
  /** Null where the publisher's terms were not checked: the planner is asked. */
  readonly licence: string | null;
  /** `{year}` is where that of the file goes, when its name has one. */
  readonly attribution: string;
  readonly rows: readonly Row[];
}

/** The 44 classes of CORINE, which a raster numbers from 1 and other copies write as 111 to 523. */
const CORINE: readonly Row[] = [
  [1, 11, 'built'],
  [12, 22, 'field'],
  [23, 25, 'wood'],
  [26, 26, 'grass'],
  [27, 29, 'scrub'],
  [30, 30, 'sand'],
  [31, 31, 'rock'],
  // Sparse plants, and burnt ground.
  [32, 33, 'bare'],
  [34, 34, 'snow'],
  [35, 39, 'wetland'],
  [40, 44, 'water'],
  [111, 142, 'built'],
  [211, 244, 'field'],
  [311, 313, 'wood'],
  [321, 321, 'grass'],
  [322, 324, 'scrub'],
  [331, 331, 'sand'],
  [332, 332, 'rock'],
  [333, 334, 'bare'],
  [335, 335, 'snow'],
  [411, 423, 'wetland'],
  [511, 523, 'water'],
];

const MAPS: Readonly<Record<CoverMap, Known>> = {
  worldcover: {
    // Beside each map lies a picture of how good its data was.
    name: /ESA[ _-]?WorldCover(?!.*InputQuality)/i,
    title: 'ESA WorldCover, land cover from Sentinel-1 and Sentinel-2 images',
    licence: 'CC-BY-4.0',
    attribution:
      '© ESA WorldCover project / Contains modified Copernicus Sentinel data{year} processed by ESA WorldCover consortium',
    rows: COVER_CLASSES.filter(({ code }) => code <= 100).map(({ code, key }) => [code, code, key]),
  },
  'io-lulc': {
    // One file for each zone and row of latitude, such as `34T_2024.tif` or `34T_20240101-20250101.tif`.
    name: /^\d{2}[C-HJ-NP-X]_20\d{2}(?:0101-20\d{2}0101)?\.tiff?$/i,
    title: '10m Annual Land Use Land Cover (9-class)',
    licence: 'CC-BY-4.0',
    attribution:
      'Impact Observatory, Microsoft and Esri; contains modified Copernicus Sentinel data{year}',
    rows: [
      [1, 1, 'water'],
      [2, 2, 'wood'],
      // Only the first map, of 2020, has 3 and 6; later ones say 11 for both.
      [3, 3, 'grass'],
      [4, 4, 'wetland'],
      [5, 5, 'field'],
      [6, 6, 'scrub'],
      [7, 7, 'built'],
      [8, 8, 'bare'],
      [9, 9, 'snow'],
      // 10 is cloud. Rangeland is grass and scrub in one.
      [11, 11, 'open'],
    ],
  },
  clcplus: {
    name: /CLC[ _-]?plus/i,
    title: 'CLCplus Backbone, Copernicus Land Monitoring Service',
    licence: null,
    attribution: "European Union's Copernicus Land Monitoring Service information",
    rows: [
      [1, 1, 'built'],
      [2, 4, 'wood'],
      [5, 5, 'scrub'],
      [6, 6, 'grass'],
      // Plants for a part of the year.
      [7, 7, 'field'],
      [8, 8, 'moss'],
      [9, 9, 'bare'],
      [10, 10, 'water'],
      [11, 11, 'snow'],
      // Water along the coast.
      [253, 253, 'water'],
    ],
  },
  corine: {
    // `U2018_CLC2018_V2020_20u1.tif`, or `g100_clc12_V18_5.tif` of older ones.
    name: /(?<![a-z])(?:corine(?!l(?!and))|clc[ _-]?(?:(?:19|20)\d{2}|(?:90|00|06|12|18|24)(?!\d)))/i,
    title: 'CORINE Land Cover, Copernicus Land Monitoring Service',
    licence: null,
    attribution: "European Union's Copernicus Land Monitoring Service information",
    rows: CORINE,
  },
};

/**
 * The map of land cover that a file of whole numbers is part of; null when none is known.
 *
 * @param names - Its name, that of its folder where that is the data set, and the title in it. The first that
 *   names a map counts.
 * @param bits - Of a number. Only CORINE is published in numbers of more than 8 bits.
 */
export function coverMapOf(names: readonly string[], bits: 8 | 'more'): CoverMap | null {
  for (const name of names) {
    const map = COVER_MAPS.find((each) => MAPS[each].name.test(name));
    if (map !== undefined) return bits === 8 || map === 'corine' ? map : null;
  }
  return null;
}

/** The name of the file itself, without that of the zip that it came in. */
export const nameInZip = (shownName: string): string => shownName.split(' › ').at(-1) ?? '';

/** The first text for the origin of a file of `map`. */
export function coverSource(
  map: CoverMap,
  shownName: string,
): Pick<KnownSource, 'title' | 'licence' | 'attribution'> {
  const { title, licence, attribution } = MAPS[map];
  const [year] = /(?<!\d)20\d\d/.exec(nameInZip(shownName)) ?? [];
  return {
    title: `${title}, ${shownName}`,
    licence: licence ?? 'Not stated',
    attribution: attribution.replace('{year}', year === undefined ? '' : ` (${year})`),
  };
}

const codeOf = (key: CoverKey): number => COVER_CLASSES.find((each) => each.key === key)?.code ?? 0;

/** How GDAL turns the numbers of `map` into the codes of a pack; 0 is no land cover. */
export const coverMapping = (map: CoverMap): string =>
  [
    ...MAPS[map].rows.map(
      ([from, to, key]) => `[${String(from)},${String(to)}]=${String(codeOf(key))}`,
    ),
    'DEFAULT=0',
  ].join(';');

/** Around the frames, so that the cells at the edge of a pack have theirs: about 100 m. UNITS: degrees. */
const MARGIN_DEG = 0.001;

/** The box around whole packs, which reach beyond the area that the planner drew. */
function boxOf(frames: readonly Frame[]): Box {
  let [west, south, east, north] = [180, 90, -180, -90];
  for (const one of frames) {
    const extent = frameExtentE7(packFrameOf({ frame: one }));
    // Every frame has given its box before, when it was made.
    if (!extent.ok) throw new InvariantError('land-cover.frame');
    const { minLonE7, minLatE7, maxLonE7, maxLatE7 } = extent.value;
    west = Math.min(west, minLonE7 / 1e7 - MARGIN_DEG);
    south = Math.min(south, minLatE7 / 1e7 - MARGIN_DEG);
    east = Math.max(east, maxLonE7 / 1e7 + MARGIN_DEG);
    north = Math.max(north, maxLatE7 / 1e7 + MARGIN_DEG);
  }
  return [west, south, east, north];
}

/** The path of each file, as far as the packs with `frames` reach, with the codes of a pack, written to `workDir`. */
export async function coverInCodes(
  files: readonly CoverFile[],
  frames: readonly Frame[],
  runner: GdalRunner,
  workDir: string,
): Promise<Result<string[], UserError>> {
  const paths: string[] = [];
  const box = boxOf(frames).join(',');
  for (const [i, { path, map }] of files.entries()) {
    const to = join(workDir, `cover-${String(i)}.tif`);
    const run = await runner.run('gdal', [
      ...['raster', 'pipeline', '-q', 'read', path],
      // Where a file has nothing its number is one that no row has, or 0 beyond its edge.
      ...['!', 'edit', '--nodata', 'none'],
      ...['!', 'clip', '--bbox', box, '--bbox-crs', 'EPSG:4326'],
      '--allow-bbox-outside-source',
      ...['!', 'reclassify', '-m', coverMapping(map), '--ot', 'Byte'],
      ...['!', 'edit', '--nodata', '0'],
      ...['!', 'write', '--overwrite', '--co', 'TILED=YES', '--co', 'COMPRESS=DEFLATE'],
      ...['--co', 'BIGTIFF=IF_SAFER', to],
    ]);
    if (!run.ok) return run;
    paths.push(to);
  }
  return ok(paths);
}
