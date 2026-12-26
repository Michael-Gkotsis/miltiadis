/**
 * A pack from a planner's own files: the build configuration made of what the files hold and of the few
 * things that the planner says, and the build.
 *
 * @remarks
 * Owns: `gatherFiles`, `makePack`, `packDatum`, `sourceTextOf`, the identifier of a pack from its name and the distance of
 * the contours.
 * Does not own: what a file holds (`inspect.ts`), the steps of the build (`../pipeline.ts`) or how the
 * result reaches the library (the application).
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * The packs of a large area read the files once: `gatherFiles` brings them into the form that a build takes, and
 * `makePack` is given that for each pack. Heights along a cut are worked out from the ground on both sides of it,
 * so the packs beside each other agree there.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, rmSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import {
  DataError,
  err,
  ok,
  PACK_ATTRIBUTION_MAX,
  UserError,
  type PackManifest,
  type Result,
} from '@miltiadis/domain';
import { parsePackBuildConfig, type PackBuildConfig } from '../config.ts';
import { latin } from '../latin.ts';
import { forLargeAreas } from '../large-areas.ts';
import { buildPack, type BuildContext, type PackBuild } from '../pipeline.ts';
import { PACK_NO_HEIGHTS } from '../steps/elevation.ts';
import { frame } from '../steps/frame.ts';
import { leastGridCellMm } from '../steps/grid.ts';
import type { PackQuality } from '../quality.ts';
import type { PackError } from '../steps/validate.ts';
import { convertedErrorMm, EGM96 } from './above-sea.ts';
import { gatherFeatures, OUTLINES_SQL, type GatheredFeatures } from './gather-features.ts';
import { coarsestFirst, heightsInMetres, plainPictures } from './gather-rasters.ts';
import {
  ELLIPSOID,
  type Box,
  type FeaturesFile,
  type HeightsFile,
  type InspectedFile,
  type PictureFile,
} from './inspect.ts';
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

/** The files as a build reads them; paths in the folder of whoever gathered them, or the files themselves. */
export interface GatheredFiles {
  /** For each file of the wishes, in their order: its raster in the form of the build; null for features. */
  readonly rasters: readonly (string | null)[];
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
export function contoursFor(cellMm: number): PackBuildConfig['contours'] {
  if (cellMm <= 6000) return { intervalM: 5, indexEvery: 5, fromCellM: 10 };
  if (cellMm <= 15_000) return { intervalM: 10, indexEvery: 5, fromCellM: 15 };
  return { intervalM: 20, indexEvery: 5, fromCellM: 30 };
}

/** Texts one after another, each once, cut to what the manifest takes. */
export const together = (texts: readonly string[], most: number): string =>
  [...new Set(texts.filter((text) => text !== ''))].join('; ').slice(0, most).toWellFormed();

/** Kept free of the disk that takes the pack, in bytes. */
const SPARE_BYTES = 512 * 1024 * 1024;

/** Whether `folder` has room for `bytes` and something to spare. */
export function hasRoom(folder: string, bytes: number): boolean {
  const { bavail, bsize } = statfsSync(folder);
  return bavail * bsize >= bytes + SPARE_BYTES;
}

/** Whether two boxes share ground. */
const meets = (own: Box, other: Box): boolean =>
  own[0] < other[2] && own[2] > other[0] && own[1] < other[3] && own[3] > other[1];

type FileOf<K extends InspectedFile['kind']> = Extract<InspectedFile, { kind: K }>;

/** The files of one kind. */
export const ofKind = <K extends InspectedFile['kind']>(files: readonly PackFile[], kind: K) =>
  files.filter((entry): entry is PackFile & { file: FileOf<K> } => entry.file.kind === kind);

/** The files with heights that show `role`. */
const ofRole = (files: readonly PackFile[], role: HeightsRole) =>
  ofKind(files, 'heights').filter((entry) => (entry.role ?? 'ground') === role);

/** The heights that show `role`, the finest last. */
export const heightsOf = (files: readonly PackFile[], role: HeightsRole): HeightsFile[] =>
  coarsestFirst(ofRole(files, role).map(({ file }) => file satisfies HeightsFile));

const picturesOf = (files: readonly PackFile[]): PictureFile[] =>
  coarsestFirst(ofKind(files, 'picture').map(({ file }) => file satisfies PictureFile));

/** Whether the heights of `file` count from the ellipsoid and have to be brought to the sea. */
const isToSea = (
  file: HeightsFile,
  { verticalDatum }: Pick<PackWishes, 'verticalDatum'>,
): boolean => (file.verticalDatum ?? verticalDatum) === ELLIPSOID;

/**
 * Brings the files of `wishes` into the form that a build reads. What has to be changed is written into
 * `context.workDir`; the other files are named as they are.
 */
export async function gatherFiles(
  wishes: PackWishes,
  context: Pick<BuildContext, 'runner' | 'workDir' | 'geoidFile'>,
): Promise<Result<GatheredFiles, PackError>> {
  return orNoSpace(() => gathered(wishes, context));
}

async function gathered(
  { files, box, ...said }: PackWishes,
  context: Pick<BuildContext, 'runner' | 'workDir' | 'geoidFile'>,
): Promise<Result<GatheredFiles, PackError>> {
  const { runner, workDir } = context;
  const [ground, surface] = [heightsOf(files, 'ground'), heightsOf(files, 'surface')];
  if (ground.length === 0) {
    return err(
      new DataError('pack.input-invalid', { field: 'elevation' }, { message: 'no heights' }),
    );
  }
  if (!ground.some((file) => meets(file.box, box))) {
    const message = 'no file has heights in the area';
    return err(new DataError(PACK_NO_HEIGHTS, { field: 'elevation' }, { message }));
  }
  mkdirSync(workDir, { recursive: true });
  const paths = new Map<InspectedFile, string>();
  for (const [name, heights] of [
    ['heights', ground],
    ['surface', surface],
    ['canopy', heightsOf(files, 'canopy')],
  ] as const) {
    for (const [i, file] of heights.entries()) {
      // Trees count from the ground up.
      const isLow = name !== 'canopy' && isToSea(file, said);
      const path = await heightsInMetres(file, `${name}-${String(i)}`, isLow, context);
      if (!path.ok) return path;
      paths.set(file, path.value);
    }
  }
  const features = await gatherFeatures(
    ofKind(files, 'features').map(({ file }) => file satisfies FeaturesFile),
    box,
    runner,
    workDir,
  );
  if (!features.ok) return features;
  const pictures = picturesOf(files);
  const plain = await plainPictures(pictures, runner, workDir);
  if (!plain.ok) return plain;
  for (const [i, file] of pictures.entries()) paths.set(file, plain.value[i] ?? file.path);
  return ok({
    rasters: files.map(({ file }) => paths.get(file) ?? null),
    features: features.value,
  });
}

/** The configuration of `wishes` for files that were gathered. */
function configOf(
  wishes: PackWishes,
  gathered: GatheredFiles,
  workDir: string,
): Result<PackBuildConfig, PackError> {
  const { box, name, part } = wishes;
  // A pack of a large area takes the files that reach into it, and no others are named in it.
  const files = wishes.files.filter(
    ({ file }) => part === undefined || (file.kind !== 'unusable' && meets(file.box, box)),
  );
  const pathOf = (file: InspectedFile): string =>
    gathered.rasters[wishes.files.findIndex((entry) => entry.file === file)] ?? file.path;
  const textOf = (file: InspectedFile): SourceText =>
    files.find((entry) => entry.file === file)?.source ?? sourceTextOf(file);
  const heights = heightsOf(files, 'ground');
  const surfaces = heightsOf(files, 'surface');
  const canopies = heightsOf(files, 'canopy');
  const finest = heights.at(-1);
  if (finest === undefined) {
    const message = 'no file has heights in the area';
    return err(new DataError(PACK_NO_HEIGHTS, { field: 'elevation' }, { message }));
  }

  const [west, south, east, north] = box;
  const verticalDatum = packDatum(heights, wishes.verticalDatum) ?? wishes.verticalDatum;
  const isFromEllipsoid = (file: HeightsFile): boolean => isToSea(file, wishes);
  const others = [...heights, ...surfaces].filter(
    (file) =>
      isFromEllipsoid(file) ||
      (file.verticalDatum !== null && file.verticalDatum !== verticalDatum),
  );
  const elevation: PackBuildConfig['elevation'] = heights.map((file) => ({
    ...textOf(file),
    path: pathOf(file),
    verticalDatum,
    acquiredOn: null,
  }));
  const surfacePaths = surfaces.map(pathOf);
  const treePaths = canopies.map(pathOf);
  const featureFiles = ofKind(files, 'features');
  const pictures = ofKind(files, 'picture');
  const picturePaths = picturesOf(files).map(pathOf);
  const under = picturePaths.slice(0, -1);
  const onTop = picturePaths.at(-1);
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

  // Very fine heights over a large area: the grid takes the finest cells that such a pack can have.
  const extent = { minLon: west, minLat: south, maxLon: east, maxLat: north };
  const utmZone = part?.utmZone ?? 'auto';
  const framed = frame({ extent, utmZone });
  if (!framed.ok) return framed;
  const leastMm = leastGridCellMm(framed.value.frame);

  /** The rasters at `paths`, from coarse to fine, as one source of the grid; nothing without any. */
  const rasterOf = (key: 'dsm' | 'canopy', role: HeightsRole, paths: readonly string[]) =>
    paths.length === 0
      ? {}
      : {
          [key]: {
            ...joined(ofRole(files, role), ''),
            path: paths.at(-1),
            ...(paths.length > 1 ? { under: paths.slice(0, -1) } : {}),
          },
        };
  const hasOutlines =
    gathered.features.layers['building'] !== undefined &&
    featureFiles.some(({ file }) => file.holds.includes('building'));
  // Where a surface was measured none of them is used; the builder finds its gaps.
  const hasEstimates = hasOutlines || treePaths.length > 0;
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

  const setOf = (of: string, file: InspectedFile) => {
    const { shownName, isList = false, said = { crs: null, shapes: null } } = file;
    const isSilent =
      file.kind === 'heights' && file.verticalDatum === null && !canopies.includes(file);
    const answers = { ...said, verticalDatum: isSilent ? wishes.verticalDatum : null };
    const isSaid = Object.values(answers).some((answer) => answer !== null);
    return {
      of,
      name: shownName,
      files: filesOfSet(file),
      isLeftOut: isList,
      ...(isSaid ? { said: answers } : {}),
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
    contours: contoursFor(finest.cellMm),
    grid: {
      verticalErrorMm: isFromEllipsoid(finest)
        ? convertedErrorMm(wishes.verticalErrorMm)
        : wishes.verticalErrorMm,
      verticalErrorBasis: wishes.verticalErrorBasis,
      ...(finest.cellMm < leastMm ? { frameCellMm: leastMm } : {}),
      ...rasterOf('dsm', 'surface', surfacePaths),
      ...rasterOf('canopy', 'canopy', treePaths),
      ...(hasEstimates ? { objects } : {}),
    },
    licence: together(
      files.map(({ source }) => source.licence),
      200,
    ),
    originals: {
      isKept: wishes.isKeepingFiles ?? false,
      sets: [
        ...heights.map((file, i) => setOf(`elevation-${String(i + 1)}`, file)),
        ...featureFiles.map(({ file }) => setOf('vector', file)),
        ...pictures.map(({ file }) => setOf('imagery', file)),
        ...surfaces.map((file) => setOf('dsm', file)),
        ...canopies.map((file) => setOf('canopy', file)),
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
    if (error instanceof Error && 'code' in error && error.code === 'ENOSPC') {
      return err(new UserError('pack.no-space', { message: 'the disk is full', cause: error }));
    }
    throw error;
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
