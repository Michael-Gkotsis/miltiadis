/**
 * A pack from a planner's own files: the build configuration made of what the files hold and of the few
 * things that the planner says, and the build.
 *
 * @remarks
 * Owns: `gatherFiles`, `makePack`, `packDatum`, `sourceTextOf`, the identifier of a pack from its name and the
 * distance of the contours.
 * Does not own: what a file holds (`inspect.ts`), the steps of the build (`../pipeline.ts`) or how the
 * result reaches the library (the application).
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * The packs of a large area read the files once: `gatherFiles` brings them into the form that a build takes, and
 * `makePack` is given that for each pack. Heights along a cut are worked out from the ground on both sides of it,
 * so the packs beside each other agree there. For the same reason laser points, lines and single heights become
 * one raster for all packs, although it takes more room.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import {
  DataError,
  err,
  ok,
  PACK_ATTRIBUTION_MAX,
  type PackManifest,
  type Result,
} from '@miltiadis/domain';
import { parsePackBuildConfig, type PackBuildConfig } from '../config.ts';
import { noSpace } from '../disk-room.ts';
import { latin } from '../latin.ts';
import { forLargeAreas } from '../large-areas.ts';
import { buildPack, type BuildContext, type PackBuild } from '../pipeline.ts';
import { PACK_NO_HEIGHTS } from '../steps/elevation.ts';
import { frame, type Frame } from '../steps/frame.ts';
import { leastGridCellMm } from '../steps/grid.ts';
import type { PackQuality } from '../quality.ts';
import type { PackError } from '../steps/validate.ts';
import { convertedErrorMm, EGM96 } from './above-sea.ts';
import { gatherFeatures, OUTLINES_SQL, type GatheredFeatures } from './gather-features.ts';
import { coarsestFirst, heightsInMetres, plainPictures } from './gather-rasters.ts';
import { ELLIPSOID } from './file-facts.ts';
import { readableHeights } from './height-shapes.ts';
import {
  partsOf,
  type Box,
  type CoverFile,
  type FeaturesFile,
  type HeightsFile,
  type InspectedFile,
  type PictureFile,
  type SingleFile,
} from './inspect.ts';
import { COVER_CLASSES, coverInCodes, coverSource } from './land-cover.ts';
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
  /** For one pack of a large area: which it is, and the zone that it is cut in. The box is that of its frame. */
  readonly part?: {
    readonly utmZone: number;
    readonly area: NonNullable<PackManifest['area']>;
  };
}

/** A raster that a build reads, and the parts of the files that it was made of, by their places in `partsIn`. */
interface GatheredRaster {
  readonly parts: readonly number[];
  readonly path: string;
}

/**
 * The files as a build reads them, the coarsest raster first; paths in the folder of whoever gathered them, or
 * the files themselves. Laser points are in `ground` and in `surface`.
 */
export interface GatheredFiles extends Readonly<
  Record<HeightsRole | 'pictures' | 'cover', readonly GatheredRaster[]>
> {
  readonly features: GatheredFeatures;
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
  if (file.kind === 'cover') return coverSource(file.map, file.shownName);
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

/**
 * The contours for heights whose finest cells are `cellMm`: fine data carries lines that lie closer. Lines of every
 * metre are only for a pack whose `coarsestMm` are that fine too: over coarser ground they would show detail that
 * nobody measured.
 */
export function contoursFor(cellMm: number, coarsestMm: number): PackBuildConfig['contours'] {
  if (coarsestMm < 1000) return { intervalM: 1, indexEvery: 5, fromCellM: 2 };
  if (cellMm <= 6000) return { intervalM: 5, indexEvery: 5, fromCellM: 10 };
  if (cellMm <= 15_000) return { intervalM: 10, indexEvery: 5, fromCellM: 15 };
  return { intervalM: 20, indexEvery: 5, fromCellM: 30 };
}

/** Texts one after another, each once, cut to what the manifest takes. */
export const together = (texts: readonly string[], most: number): string =>
  [...new Set(texts.filter((text) => text !== ''))].join('; ').slice(0, most).toWellFormed();

/** With more rasters of heights than this, sheets of one survey become one source: a manifest names 64 at most. */
const MOST_SINGLE = 32;

/** A raster of heights in metres, and the files that it was made of. */
interface GroundRaster {
  readonly own: readonly SinglePart[];
  readonly path: string;
}

/**
 * `ground` in the parts that become one source each: neighbours in the order of the build with the same cells,
 * system and notice, once there are many.
 */
export function inSurveys(ground: readonly GroundRaster[]): GroundRaster[][] {
  const surveys: GroundRaster[][] = [];
  let before = '';
  for (const one of ground) {
    const [first] = one.own;
    const file = first?.file;
    let survey = '';
    // Points and lines are a survey of their own.
    if (file?.kind === 'heights' && (file.points ?? file.shapes) === undefined) {
      const { crs, cellMm, verticalDatum } = file;
      const { licence, attribution } = first?.source ?? {};
      survey = JSON.stringify([crs, cellMm, verticalDatum, licence, attribution]);
    }
    const last = surveys.at(-1);
    if (ground.length > MOST_SINGLE && survey !== '' && last !== undefined && survey === before) {
      last.push(one);
    } else {
      surveys.push([one]);
    }
    before = survey;
  }
  return surveys;
}

/** Whether two boxes share ground. */
const meets = (own: Box, other: Box): boolean =>
  own[0] < other[2] && own[2] > other[0] && own[1] < other[3] && own[3] > other[1];

/** Whether a file has something in `box`. Those of other places may be on the planner's list too. */
const reaches = ({ file }: SinglePart, box: Box): boolean =>
  file.kind !== 'unusable' && meets(file.box, box);

function noHeightsHere(): Result<never, DataError> {
  const message = 'no file has heights in the area';
  return err(new DataError(PACK_NO_HEIGHTS, { field: 'elevation' }, { message }));
}

/** What `files` give to a pack: a drawing gives a part for each sort of thing in it. */
export const partsIn = (files: readonly PackFile[]): SinglePart[] =>
  files.flatMap((entry) => partsOf(entry.file).map((file) => ({ ...entry, file })));

type FileOf<K extends SingleFile['kind']> = Extract<SingleFile, { kind: K }>;

/** The parts of one kind. */
export const ofKind = <K extends SingleFile['kind']>(parts: readonly SinglePart[], kind: K) =>
  parts.filter((entry): entry is SinglePart & { file: FileOf<K> } => entry.file.kind === kind);

/** The parts with heights that show `role`. */
const ofRole = (parts: readonly SinglePart[], role: HeightsRole) =>
  ofKind(parts, 'heights').filter((entry) => (entry.role ?? 'ground') === role);

/** The heights that show `role`, the finest last. */
const heightsOf = (parts: readonly SinglePart[], role: HeightsRole): HeightsFile[] =>
  coarsestFirst(ofRole(parts, role).map(({ file }) => file satisfies HeightsFile));

/** Whether the heights of `file` count from the ellipsoid and have to be brought to the sea. */
const isToSea = (
  file: HeightsFile,
  { verticalDatum }: Pick<PackWishes, 'verticalDatum'>,
): boolean => (file.verticalDatum ?? verticalDatum) === ELLIPSOID;

type GatherContext = Pick<
  BuildContext,
  'runner' | 'workDir' | 'geoidFile' | 'decodersFile' | 'signal'
>;

/**
 * Brings the files of `wishes` into the form that a build reads. What has to be changed is written into
 * `context.workDir`; the other files are named as they are.
 *
 * @param wishes - What the planner decided; the files are read as far as they reach into the box.
 * @param context - Where it is written, and with what.
 * @param frames - Those of the packs of a large area. Left out, the box is that of one pack.
 */
export async function gatherFiles(
  wishes: PackWishes,
  context: GatherContext,
  frames?: readonly Frame[],
): Promise<Result<GatheredFiles, PackError>> {
  return orNoSpace(() => gathered(wishes, context, frames));
}

async function gathered(
  { files, box, ...said }: PackWishes,
  context: GatherContext,
  frames: readonly Frame[] | undefined,
): Promise<Result<GatheredFiles, PackError>> {
  const { runner, workDir } = context;
  const parts = partsIn(files);
  const near = parts.filter((entry) => reaches(entry, box));
  const [ground, surface] = [heightsOf(near, 'ground'), heightsOf(near, 'surface')];
  if (ofRole(parts, 'ground').length === 0) {
    return err(
      new DataError('pack.input-invalid', { field: 'elevation' }, { message: 'no heights' }),
    );
  }
  if (ground.length === 0) return noHeightsHere();
  let packs = frames;
  if (packs === undefined) {
    const own = framingOf(box, 'auto');
    if (!own.ok) return own;
    packs = [own.value.frame];
  }
  // Lines and points become cells no smaller than the grid of a pack can have.
  const detail = { leastCellMm: Math.min(...packs.map(leastGridCellMm)) };
  const placesOf = (own: readonly SingleFile[]): number[] =>
    own.map((file) => parts.findIndex((entry) => entry.file === file));

  mkdirSync(workDir, { recursive: true });
  const grounds = await readableHeights(ground, box, detail, context);
  if (!grounds.ok) return grounds;
  if (grounds.value.length === 0) return noHeightsHere();
  const above = await readableHeights(surface, box, detail, context);
  if (!above.ok) return above;
  // Laser points give the heights of trees and buildings too.
  const surfaces = [
    ...grounds.value.flatMap((one) =>
      one.surface === undefined ? [] : [{ files: one.files, raster: one.surface }],
    ),
    ...above.value.map((one) => ({ files: one.files, raster: one.surface ?? one.raster })),
  ];
  const tops = coarsestFirst(surfaces.map(({ raster }) => raster));
  const rasters = {
    heights: grounds.value,
    surface: tops.flatMap((raster) => surfaces.find((one) => one.raster === raster) ?? []),
    canopy: heightsOf(near, 'canopy').map((file) => ({ files: [file], raster: file })),
  };
  const inMetres = async (
    name: keyof typeof rasters,
  ): Promise<Result<GatheredRaster[], PackError>> => {
    const made: GatheredRaster[] = [];
    for (const [i, { files: own, raster }] of rasters[name].entries()) {
      // Trees count from the ground up.
      const isLow = name !== 'canopy' && isToSea(raster, said);
      const path = await heightsInMetres(raster, `${name}-${String(i)}`, isLow, context);
      if (!path.ok) return path;
      made.push({ parts: placesOf(own), path: path.value });
    }
    return ok(made);
  };
  const lowest = await inMetres('heights');
  if (!lowest.ok) return lowest;
  const highest = await inMetres('surface');
  if (!highest.ok) return highest;
  const canopy = await inMetres('canopy');
  if (!canopy.ok) return canopy;

  const features = await gatherFeatures(
    ofKind(near, 'features').map(({ file }) => file satisfies FeaturesFile),
    box,
    runner,
    workDir,
  );
  if (!features.ok) return features;
  const sheets = coarsestFirst(
    ofKind(near, 'picture').map(({ file }) => file satisfies PictureFile),
  );
  const unpacked = await unpackPictures(sheets, box, context);
  if (!unpacked.ok) return unpacked;
  const plain = await plainPictures(sheets, runner, workDir);
  if (!plain.ok) return plain;
  const covers = coarsestFirst(ofKind(near, 'cover').map(({ file }) => file satisfies CoverFile));
  const codes = await coverInCodes(covers, packs, runner, workDir);
  if (!codes.ok) return codes;
  return ok({
    ground: lowest.value,
    surface: highest.value,
    canopy: canopy.value,
    pictures: sheets.map((file, i) => ({
      parts: placesOf([file]),
      path: plain.value[i] ?? file.path,
    })),
    cover: codes.value.map((path, i) => ({ parts: placesOf(covers.slice(i, i + 1)), path })),
    features: features.value,
  });
}

/** The frame of a pack in `box`. */
function framingOf([minLon, minLat, maxLon, maxLat]: Box, utmZone: number | 'auto') {
  return frame({ extent: { minLon, minLat, maxLon, maxLat }, utmZone });
}

/** The configuration of `wishes` for files that were gathered. */
function configOf(
  wishes: PackWishes,
  gathered: GatheredFiles,
  workDir: string,
): Result<PackBuildConfig, PackError> {
  const { box, name, part } = wishes;
  const everyPart = partsIn(wishes.files);
  // A pack takes the files that reach into it, and no others are named or kept in it.
  const isHere = (entry: SinglePart): boolean => reaches(entry, box);
  const files = everyPart.filter(isHere);
  /** The rasters of files that are here, with those files. */
  const here = (rasters: readonly GatheredRaster[]) =>
    rasters.flatMap(({ parts, path }) => {
      const own = parts.flatMap((at) => everyPart[at] ?? []).filter(isHere);
      return own.length === 0 ? [] : [{ own, path }];
    });
  const heights = heightsOf(files, 'ground');
  const surfaces = heightsOf(files, 'surface');
  const canopies = heightsOf(files, 'canopy');
  const finest = heights.at(-1);
  if (finest === undefined) return noHeightsHere();

  const [west, south, east, north] = box;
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
  const verticalDatum = packDatum(heights, wishes.verticalDatum) ?? wishes.verticalDatum;
  const isFromEllipsoid = (file: HeightsFile): boolean => isToSea(file, wishes);
  const others = [...heights, ...surfaces].filter(
    (file) =>
      isFromEllipsoid(file) ||
      (file.verticalDatum !== null && file.verticalDatum !== verticalDatum),
  );
  const ground = inSurveys(here(gathered.ground));
  if (ground.length === 0) return noHeightsHere();
  const elevation: PackBuildConfig['elevation'] = ground.map((survey) => {
    const own = survey.flatMap((one) => one.own);
    const paths = survey.map(({ path }) => path);
    const under = paths.slice(0, -1);
    return {
      ...joined(own, ''),
      path: paths.at(-1) ?? '',
      ...(under.length > 0 ? { under } : {}),
      verticalDatum,
      acquiredOn: null,
      ...(own.some(({ file }) => file.kind === 'heights' && file.points?.isEstimate)
        ? { isEstimate: true }
        : {}),
    };
  });
  const featureFiles = ofKind(files, 'features');
  const pictures = ofKind(files, 'picture');
  const picturePaths = here(gathered.pictures).map(({ path }) => path);
  const under = picturePaths.slice(0, -1);
  const onTop = picturePaths.at(-1);

  // Very fine heights over a large area: the grid takes the finest cells that such a pack can have.
  const extent = { minLon: west, minLat: south, maxLon: east, maxLat: north };
  const utmZone = part?.utmZone ?? 'auto';
  const framed = framingOf(box, utmZone);
  if (!framed.ok) return framed;
  const leastMm = leastGridCellMm(framed.value.frame);

  /** The rasters that show `role`, from coarse to fine, as one source of the grid; nothing without any. */
  const rasterOf = (key: 'dsm' | 'canopy' | 'landcover', role: 'surface' | 'canopy' | 'cover') => {
    const rasters = here(gathered[role]);
    const paths = rasters.map(({ path }) => path);
    if (paths.length === 0) return {};
    // In the order of the files, not in that of their cells.
    const own = files.filter((entry) => rasters.some((raster) => raster.own.includes(entry)));
    return {
      [key]: {
        ...joined(own, ''),
        path: paths.at(-1),
        ...(paths.length > 1 ? { under: paths.slice(0, -1) } : {}),
      },
    };
  };
  const covers = ofKind(files, 'cover');
  const hasOutlines =
    gathered.features.layers['building'] !== undefined &&
    featureFiles.some(({ file }) => file.holds.includes('building'));
  // Where a surface was measured none of them is used; the builder finds its gaps.
  const hasEstimates = hasOutlines || canopies.length > 0;
  const objects = {
    buildings: hasOutlines
      ? {
          ...joined(
            featureFiles.filter(({ file }) => file.holds.includes('building')),
            '',
          ),
          path: gathered.features.path,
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
        isFromEllipsoid(file)
          ? `Heights of ${file.shownName} were converted from the WGS 84 ellipsoid to the sea with EGM96.`
          : `Heights of ${file.shownName} are measured from ${file.verticalDatum ?? ''}, not from ${verticalDatum}.`,
      )
      .join(' ')
      .slice(0, 2000),
    fictional: false,
    ...(wishes.quality === undefined ? {} : { quality: wishes.quality }),
    builtOn: wishes.builtOn,
    extent,
    utmZone,
    elevation,
    vector: { ...joined(featureFiles, 'No map features'), ...gathered.features },
    imagery:
      onTop === undefined
        ? null
        : {
            ...joined(pictures, ''),
            path: onTop,
            format: 'webp',
            ...(under.length > 0 ? { under } : {}),
          },
    contours: contoursFor(finest.cellMm, Math.max(...heights.map(({ cellMm }) => cellMm))),
    grid: {
      verticalErrorMm: isFromEllipsoid(finest)
        ? convertedErrorMm(wishes.verticalErrorMm)
        : wishes.verticalErrorMm,
      verticalErrorBasis: wishes.verticalErrorBasis,
      ...(finest.cellMm < leastMm ? { frameCellMm: leastMm } : {}),
      ...rasterOf('dsm', 'surface'),
      ...rasterOf('canopy', 'canopy'),
      ...rasterOf('landcover', 'cover'),
      ...(covers.length > 0 ? { classes: COVER_CLASSES } : {}),
      ...(hasEstimates ? { objects } : {}),
    },
    licence: together(
      files.map(({ source }) => source.licence),
      200,
    ),
    originals: {
      isKept: wishes.isKeepingFiles ?? false,
      sets: [
        ...ground.flatMap((survey, i) =>
          survey
            .flatMap(({ own }) => own)
            .map(({ file }) => setOf(`elevation-${String(i + 1)}`, file)),
        ),
        ...featureFiles.map(({ file }) => setOf('vector', file)),
        ...pictures.map(({ file }) => setOf('imagery', file)),
        ...surfaces.map((file) => setOf('dsm', file)),
        ...canopies.map((file) => setOf('canopy', file)),
        ...covers.map(({ file }) => setOf('landcover', file)),
      ],
    },
  };
  return parsePackBuildConfig(JSON.stringify(config), workDir);
}

/** What `work` gives, and `pack.no-space` when the disk is full. */
export async function orNoSpace<T>(
  work: () => Promise<Result<T, PackError>>,
): Promise<Result<T, PackError>> {
  try {
    return await work();
  } catch (error) {
    const full = noSpace(error);
    if (full === null) throw error;
    return err(full);
  }
}

/**
 * Builds the pack of `wishes` into `context.outDir`.
 *
 * @param wishes - What the planner decided.
 * @param context - Where it is built, and with what.
 * @param gathered - The files when `gatherFiles` was asked before, for a box that holds that of the pack.
 * @returns What was built. After a failure or a cancel nothing is left of the pack; the caller removes
 *   `context.workDir`.
 */
export async function makePack(
  wishes: PackWishes,
  context: BuildContext,
  gathered?: GatheredFiles,
): Promise<Result<PackBuild, PackError>> {
  const { workDir, outDir, runner } = context;
  mkdirSync(workDir, { recursive: true });
  context.onStep?.('gather');
  let made: Result<PackBuild, PackError> | null = null;
  try {
    made = await orNoSpace(async () => {
      const files = gathered === undefined ? await gatherFiles(wishes, context) : ok(gathered);
      if (!files.ok) return files;
      const config = configOf(wishes, files.value, workDir);
      if (!config.ok) return config;
      const { part } = wishes;
      return buildPack(config.value, {
        ...context,
        ...(part === undefined ? {} : { origin: { area: part.area } }),
        runner: forLargeAreas(runner),
        workDir: join(workDir, 'steps'),
      });
    });
    return made;
  } finally {
    if (made?.ok !== true) rmSync(outDir, { recursive: true, force: true });
  }
}
