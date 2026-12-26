/**
 * A pack from a planner's own files: the build configuration made of what the files hold and of the few
 * things that the planner says, and the build.
 *
 * @remarks
 * Owns: `makePack`, `packDatum`, `sourceTextOf`, the identifier of a pack from its name and the distance of
 * the contours.
 * Does not own: what a file holds (`inspect.ts`), the steps of the build (`../pipeline.ts`) or how the
 * result reaches the library (the application).
 * Runs in: Node 24 and 26, and an Electron utility process.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { DataError, err, PACK_ATTRIBUTION_MAX, UserError, type Result } from '@miltiadis/domain';
import { parsePackBuildConfig, type PackBuildConfig } from '../config.ts';
import { latin } from '../latin.ts';
import { forLargeAreas } from '../large-areas.ts';
import { buildPack, type BuildContext, type PackBuild } from '../pipeline.ts';
import { frame } from '../steps/frame.ts';
import { leastGridCellMm } from '../steps/grid.ts';
import type { PackQuality } from '../quality.ts';
import type { PackError } from '../steps/validate.ts';
import { convertedErrorMm, EGM96 } from './above-sea.ts';
import { gatherFeatures, OUTLINES_SQL } from './gather-features.ts';
import { coarsestFirst, heightsInMetres, plainPictures } from './gather-rasters.ts';
import { readableHeights, type ReadableHeights } from './height-shapes.ts';
import { ELLIPSOID } from './file-facts.ts';
import {
  type Box,
  type FeaturesFile,
  type HeightsFile,
  type InspectedFile,
  type PictureFile,
  partsOf,
  type SingleFile,
} from './inspect.ts';
import { unpackPictures } from './packed-pictures.ts';
import { filesOfSet } from './planner-files.ts';

/** What is said about one source: its title, its licence and the notice that the licence asks for. */
export interface SourceText {
  readonly title: string;
  readonly licence: string;
  readonly attribution: string;
}

/**
 * What a file with heights shows: the bare ground, the ground with trees and buildings on it, or how high the
 * trees stand above the ground.
 */
export type HeightsRole = 'ground' | 'surface' | 'canopy';

/** A file of the pack and what is said about it. */
export interface PackFile {
  readonly file: InspectedFile;
  readonly source: SourceText;
  /** For a file with heights; the ground when left out. */
  readonly role?: HeightsRole;
}

/** One thing that a file gives to the pack. */
type SinglePart = PackFile & { readonly file: SingleFile };

/** What the planner decides about a pack. */
export interface PackWishes {
  readonly name: string;
  readonly box: Box;
  /** From where the heights of the files are measured that do not say so themselves. */
  readonly verticalDatum: string;
  readonly verticalErrorMm: number;
  readonly verticalErrorBasis: 'le90-converted' | 'declared-by-user';
  /** How much of the files the pack keeps; smaller when left out. */
  readonly quality?: PackQuality;
  /** Whether the pack holds a copy of the files; not when left out. */
  readonly isKeepingFiles?: boolean;
  /** The height of a building of which only the outline is known, and of one floor; the usual when left out. */
  readonly buildingHeights?: { readonly typicalMm: number; readonly floorMm: number };
  /** The date of the build, `YYYY-MM-DD`. */
  readonly builtOn: string;
  readonly files: readonly PackFile[];
}

/**
 * The vertical reference of a pack: that of its finest heights, or the planner's answer when they state
 * none. Heights above the ellipsoid are converted, so they count as heights above EGM96. `null` without
 * heights.
 *
 * Heights above the sea are taken together although their zeros differ by up to about a metre
 * (EGM2008, EGM96, a national tide gauge): the coarser file only fills the ground around the finer one, and
 * its own error is larger. The description of the pack names every file that has another reference.
 */
export function packDatum(files: readonly InspectedFile[], answer: string): string | null {
  const heights = coarsestFirst(files.filter((file) => file.kind === 'heights'));
  const datums = heights.map(({ verticalDatum }) => verticalDatum ?? answer);
  const own = datums.at(-1) ?? null;
  return own === ELLIPSOID ? EGM96 : own;
}

/** The first text for the sources of `file`; the planner can change it. */
export function sourceTextOf(file: InspectedFile): SourceText {
  if (file.kind === 'heights' && file.known !== null) {
    const { title, licence, attribution } = file.known;
    return { title, licence, attribution };
  }
  if (file.kind === 'features' && file.isOpenStreetMap) {
    return {
      title: `OpenStreetMap data, ${file.shownName}`,
      licence: 'ODbL-1.0',
      attribution: '© OpenStreetMap contributors',
    };
  }
  return { title: file.shownName, licence: 'Not stated', attribution: '' };
}

/** The identifier of a pack with this name. */
export function idOf(name: string): string {
  const id = latin(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48)
    .replace(/-$/, '');
  if (id.length >= 3) return id;
  return `pack-${createHash('sha256').update(name).digest('hex').slice(0, 12)}`;
}

/** The contours for heights with cells of `cellMm`: fine data carries lines that lie closer. */
function contoursFor(cellMm: number): PackBuildConfig['contours'] {
  if (cellMm <= 6000) return { intervalM: 5, indexEvery: 5, fromCellM: 10 };
  if (cellMm <= 15_000) return { intervalM: 10, indexEvery: 5, fromCellM: 15 };
  return { intervalM: 20, indexEvery: 5, fromCellM: 30 };
}

/** Texts one after another, each once, cut to what the manifest takes. */
const together = (texts: readonly string[], most: number): string =>
  [...new Set(texts.filter((text) => text !== ''))].join('; ').slice(0, most).toWellFormed();

/** With more files of heights than this, sheets of one survey become one source: a manifest names 64 at most. */
const MOST_SINGLE = 32;

/**
 * `ground` in the parts that become one source each: neighbours in the order of the build with the same cells,
 * system and notice, once there are many.
 */
export function inSurveys(
  ground: readonly ReadableHeights[],
  sourceOf: (raster: HeightsFile) => SourceText,
): ReadableHeights[][] {
  const surveys: ReadableHeights[][] = [];
  let before = '';
  for (const one of ground) {
    const { raster } = one;
    const { licence, attribution } = sourceOf(raster);
    const isSheet = raster.points === undefined && raster.shapes === undefined;
    const { crs, cellMm, verticalDatum } = raster;
    const survey = JSON.stringify([crs, cellMm, verticalDatum, licence, attribution]);
    const last = surveys.at(-1);
    if (ground.length > MOST_SINGLE && isSheet && last !== undefined && survey === before) {
      last.push(one);
    } else {
      surveys.push([one]);
    }
    before = isSheet ? survey : '';
  }
  return surveys;
}

/** The configuration of `wishes`; the inputs that have to be changed first are written into `workDir`. */
async function configOf(
  wishes: PackWishes,
  context: BuildContext,
): Promise<Result<PackBuildConfig, PackError>> {
  const { runner, workDir } = context;
  const { box, name } = wishes;
  // A drawing gives a part for each sort of thing in it.
  const files: readonly SinglePart[] = wishes.files.flatMap((entry) =>
    partsOf(entry.file).map((file) => ({ ...entry, file })),
  );
  const of = <K extends SingleFile['kind']>(kind: K) =>
    files.filter(
      (entry): entry is SinglePart & { file: Extract<SingleFile, { kind: K }> } =>
        entry.file.kind === kind,
    );
  const entryOf = (file: InspectedFile): PackFile =>
    files.find((entry) => entry.file === file) ?? { file, source: sourceTextOf(file) };
  const joined = (entries: readonly PackFile[], none: string): SourceText => ({
    title:
      together(
        entries.map(({ source }) => source.title),
        200,
      ) || none,
    licence: together(
      entries.map(({ source }) => source.licence),
      120,
    ),
    attribution: together(
      entries.map(({ source }) => source.attribution),
      PACK_ATTRIBUTION_MAX,
    ),
  });
  const ofHeights = (role: HeightsRole) =>
    of('heights').filter((entry) => (entry.role ?? 'ground') === role);
  const [heights, surfaces, canopies] = (['ground', 'surface', 'canopy'] as const).map((role) =>
    coarsestFirst(ofHeights(role).map(({ file }) => file satisfies HeightsFile)),
  ) as [HeightsFile[], HeightsFile[], HeightsFile[]];
  const finest = heights.at(-1);
  if (finest === undefined) {
    return err(
      new DataError('pack.input-invalid', { field: 'elevation' }, { message: 'no heights' }),
    );
  }

  const [west, south, east, north] = box;
  const meets = ({ box: own }: HeightsFile): boolean =>
    own[0] < east && own[2] > west && own[1] < north && own[3] > south;
  if (!heights.some(meets)) {
    const message = 'no file has heights in the area';
    return err(new DataError('pack.input-invalid', { field: 'elevation' }, { message }));
  }
  const verticalDatum = packDatum(heights, wishes.verticalDatum) ?? wishes.verticalDatum;
  const isToSea = (file: HeightsFile): boolean =>
    (file.verticalDatum ?? wishes.verticalDatum) === ELLIPSOID;
  const others = [...heights, ...surfaces].filter(
    (file) =>
      isToSea(file) || (file.verticalDatum !== null && file.verticalDatum !== verticalDatum),
  );
  // Very fine heights over a large area: the grid takes the finest cells that such a pack can have.
  const extent = { minLon: west, minLat: south, maxLon: east, maxLat: north };
  const framed = frame({ extent, utmZone: 'auto' });
  if (!framed.ok) return framed;
  const leastMm = leastGridCellMm(framed.value.frame);
  const detail = { leastCellMm: leastMm };

  const ground = await readableHeights(heights, box, detail, context);
  if (!ground.ok) return ground;
  const elevation: PackBuildConfig['elevation'] = [];
  const surveys = inSurveys(ground.value, (raster) => entryOf(raster).source);
  let number = 0;
  for (const survey of surveys) {
    const paths: string[] = [];
    for (const { raster } of survey) {
      const name = `heights-${String(number)}`;
      number += 1;
      const path = await heightsInMetres(raster, name, isToSea(raster), context);
      if (!path.ok) return path;
      paths.push(path.value);
    }
    const own = survey.flatMap((one) => one.files);
    const under = paths.slice(0, -1);
    elevation.push({
      ...joined(own.map(entryOf), ''),
      path: paths.at(-1) ?? '',
      ...(under.length > 0 ? { under } : {}),
      verticalDatum,
      acquiredOn: null,
      ...(own.some(({ points }) => points?.isEstimate) ? { isEstimate: true } : {}),
    });
  }

  const surfacePaths: string[] = [];
  const above = await readableHeights(surfaces, box, detail, context);
  if (!above.ok) return above;
  // Laser points give the heights of trees and buildings too.
  const withPoints = ofHeights('ground').filter(({ file }) => file.points !== undefined);
  const withSurface = ground.value.flatMap(({ surface }) =>
    surface === undefined ? [] : [surface],
  );
  const tops = coarsestFirst([
    ...withSurface,
    ...above.value.map(({ raster, surface }) => surface ?? raster),
  ]);
  for (const [i, raster] of tops.entries()) {
    const path = await heightsInMetres(raster, `surface-${String(i)}`, isToSea(raster), context);
    if (!path.ok) return path;
    surfacePaths.push(path.value);
  }
  const treePaths: string[] = [];
  for (const [i, file] of canopies.entries()) {
    const path = await heightsInMetres(file, `canopy-${String(i)}`, false, context);
    if (!path.ok) return path;
    treePaths.push(path.value);
  }

  const featureFiles = of('features');
  const features = await gatherFeatures(
    featureFiles.map(({ file }) => file satisfies FeaturesFile),
    box,
    runner,
    workDir,
  );
  if (!features.ok) return features;
  const pictures = of('picture');
  const sheets = coarsestFirst(pictures.map(({ file }) => file satisfies PictureFile));
  const unpacked = await unpackPictures(sheets, box, context);
  if (!unpacked.ok) return unpacked;
  const picture = await plainPictures(sheets, runner, workDir);
  if (!picture.ok) return picture;
  const under = picture.value.slice(0, -1);
  const onTop = picture.value.at(-1);

  /** The rasters at `paths`, from coarse to fine, as one source of the grid; nothing without any. */
  const rasterOf = (
    key: 'dsm' | 'canopy',
    entries: readonly PackFile[],
    paths: readonly string[],
  ) =>
    paths.length === 0
      ? {}
      : {
          [key]: {
            ...joined(entries, ''),
            path: paths.at(-1),
            ...(paths.length > 1 ? { under: paths.slice(0, -1) } : {}),
          },
        };
  const hasOutlines = features.value.layers['building'] !== undefined;
  // Where a surface was measured none of them is used; the builder finds its gaps.
  const hasEstimates = hasOutlines || treePaths.length > 0;
  const objects = {
    buildings: hasOutlines
      ? {
          ...joined(
            featureFiles.filter(({ file }) => file.holds.includes('building')),
            '',
          ),
          path: features.value.path,
          sql: OUTLINES_SQL,
        }
      : null,
    ...wishes.buildingHeights,
  };

  const keptBefore = new Set<string>();
  const setOf = (of: string, file: InspectedFile) => {
    const { shownName, isList = false } = file;
    const { crs = null, shapes = null, layers = {} } = file.said ?? {};
    const [main = '', ...others] = filesOfSet(file);
    // A drawing gives several things and is kept once.
    const isKeptBefore = keptBefore.has(main);
    keptBefore.add(main);
    const isSilent =
      file.kind === 'heights' && file.verticalDatum === null && !canopies.includes(file);
    const answers = { crs, shapes, verticalDatum: isSilent ? wishes.verticalDatum : null };
    const ofLayers = Object.entries(layers).map(([name, shown]) => ({ name, shapes: shown }));
    const isSaid = ofLayers.length > 0 || Object.values(answers).some((answer) => answer !== null);
    return {
      of,
      name: shownName,
      files: [main, ...others],
      isLeftOut: isList || isKeptBefore,
      ...(isSaid
        ? { said: { ...answers, ...(ofLayers.length > 0 ? { layers: ofLayers } : {}) } }
        : {}),
    };
  };
  const config = {
    kind: 'pack-build-config',
    schemaVersion: 1,
    id: idOf(name),
    name,
    description: others
      .map((file) =>
        isToSea(file)
          ? `Heights of ${file.shownName} were converted from the WGS 84 ellipsoid to the sea with EGM96.`
          : `Heights of ${file.shownName} are measured from ${file.verticalDatum ?? ''}, not from ${verticalDatum}.`,
      )
      .join(' ')
      .slice(0, 2000),
    fictional: false,
    ...(wishes.quality === undefined ? {} : { quality: wishes.quality }),
    builtOn: wishes.builtOn,
    extent,
    utmZone: 'auto',
    elevation,
    vector: { ...joined(featureFiles, 'No map features'), ...features.value },
    imagery:
      onTop === undefined
        ? null
        : {
            ...joined(pictures, ''),
            path: onTop,
            format: 'webp',
            ...(under.length > 0 ? { under } : {}),
          },
    contours: contoursFor(finest.cellMm),
    grid: {
      verticalErrorMm: isToSea(finest)
        ? convertedErrorMm(wishes.verticalErrorMm)
        : wishes.verticalErrorMm,
      verticalErrorBasis: wishes.verticalErrorBasis,
      ...(finest.cellMm < leastMm ? { frameCellMm: leastMm } : {}),
      ...rasterOf('dsm', [...ofHeights('surface'), ...withPoints], surfacePaths),
      ...rasterOf('canopy', ofHeights('canopy'), treePaths),
      ...(hasEstimates ? { objects } : {}),
    },
    licence: together(
      files.map(({ source }) => source.licence),
      200,
    ),
    originals: {
      isKept: wishes.isKeepingFiles ?? false,
      sets: [
        ...surveys.flatMap((survey, i) =>
          survey
            .flatMap((one) => one.files)
            .map((file) => setOf(`elevation-${String(i + 1)}`, file)),
        ),
        ...featureFiles.map(({ file }) => setOf('vector', file)),
        ...pictures.map(({ file }) => setOf('imagery', file)),
        ...surfaces.map((file) => setOf('dsm', file)),
        ...canopies.map((file) => setOf('canopy', file)),
      ],
    },
  };
  return parsePackBuildConfig(JSON.stringify(config), workDir);
}

/**
 * Builds the pack of `wishes` into `context.outDir`.
 *
 * @returns What was built. After a failure or a cancel nothing is left of the pack; the caller removes
 *   `context.workDir`.
 */
export async function makePack(
  wishes: PackWishes,
  context: BuildContext,
): Promise<Result<PackBuild, PackError>> {
  const { workDir, outDir, runner } = context;
  mkdirSync(workDir, { recursive: true });
  context.onStep?.('gather');
  let isWhole = false;
  try {
    const config = await configOf(wishes, context);
    if (!config.ok) return config;
    const built = await buildPack(config.value, {
      ...context,
      runner: forLargeAreas(runner),
      workDir: join(workDir, 'steps'),
    });
    isWhole = built.ok;
    return built;
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOSPC') {
      return err(new UserError('pack.no-space', { message: 'the disk is full', cause: error }));
    }
    throw error;
  } finally {
    if (!isWhole) rmSync(outDir, { recursive: true, force: true });
  }
}
