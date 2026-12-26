/**
 * The steps of a pack build, in their one order (M1 plan 4.9; STD-PAT-07).
 *
 * @remarks
 * Owns: the list of steps, what each hands to the next, their timings, and that a build never writes
 * over a pack and never leaves a manifest that did not verify.
 * Does not own: what a step does (`steps/`, `verify.ts`).
 * Runs in: Node 24 and 26 only.
 */
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { err, ok, UserError, type PackManifest, type Result } from '@miltiadis/domain';
import type { PackBuildConfig } from './config.ts';
import type { GdalRunner } from './gdal/runner.ts';
import { basemap } from './steps/basemap.ts';
import { blocks } from './steps/blocks.ts';
import { contours } from './steps/contours.ts';
import { demUtm, type UtmDem } from './steps/dem-utm.ts';
import { elevation } from './steps/elevation.ts';
import { frame, type PackFraming } from './steps/frame.ts';
import { grid, type BuiltGrid, type JoinedEstimates } from './steps/grid.ts';
import { imagery } from './steps/imagery.ts';
import { magnetic } from './steps/magnetic.ts';
import { writeManifest, type Archives, type PackOrigin, type StepTime } from './steps/manifest.ts';
import type { VectorArchive } from './steps/pmtiles-archive.ts';
import { originals } from './steps/originals.ts';
import { validate, type PackError, type Validated } from './steps/validate.ts';
import { verifyPack } from './verify.ts';

type JoinedArchive = 'basemap' | 'contours' | 'objects' | 'joinedPictures';

/** What a build of joined packs takes from them instead of making it (`join/join-packs.ts`). */
export interface JoinedParts {
  /** The error of each elevation input, as its pack states it, in millimetres. */
  readonly errorsMm: readonly number[];
  /** The smallest cell that the heights of one of the packs are worth, in millimetres. */
  readonly finestCellMm: number;
  /** The buildings and woods whose heights nobody measured; null when no pack has any. */
  readonly estimates: JoinedEstimates | null;
  /**
   * The map of the packs; `outline` is the archive that the build made, with the outline of the new pack. There are
   * no blocks when the new grid has no estimates.
   */
  readonly map: (
    framing: PackFraming,
    outline: VectorArchive,
    hasEstimates: boolean,
  ) => Promise<Result<Pick<Archives, JoinedArchive>, PackError>>;
}

/** What the pipeline needs besides the configuration. */
export interface BuildContext {
  readonly runner: GdalRunner;
  /** The folder of intermediate files; no part of the pack. */
  readonly workDir: string;
  /** The `.tpack` folder. */
  readonly outDir: string;
  /** The kernel module; that of the repository when left out. */
  readonly kernelsFile?: string;
  /** The geoid EGM96; that of the repository when left out. Only files above the ellipsoid need it. */
  readonly geoidFile?: string;
  readonly joined?: JoinedParts;
  readonly origin?: PackOrigin;
  /** The module of the decoders; that of the repository when left out. Only JPEG 2000 pictures need it. */
  readonly decodersFile?: string;
  /** Stops the work that no program does; the runner has its own (`gdal/process-runner.ts`). */
  readonly signal?: AbortSignal;
  /** Told the name of each step as it starts. */
  readonly onStep?: (name: string) => void;
}

/** What the steps made. */
export interface PackBuild {
  readonly validated: Validated;
  readonly framing: PackFraming;
  readonly dem: UtmDem;
  readonly archives: Archives;
  readonly manifest: PackManifest;
  /** What `verify` found that does not stop a pack. */
  readonly warnings: readonly string[];
}

/** Runs the steps that the analysis grid needs, and no other; the pack gets no manifest. */
export async function buildGrid(
  config: PackBuildConfig,
  { runner, workDir, outDir, kernelsFile, onStep }: BuildContext,
): Promise<Result<BuiltGrid | null, PackError>> {
  onStep?.('validate');
  const validated = await validate(config, runner);
  if (!validated.ok) return validated;
  const framing = frame(config);
  if (!framing.ok) return framing;
  const [work, out] = [resolve(workDir), resolve(outDir)];
  for (const folder of [work, out]) mkdirSync(folder, { recursive: true });
  onStep?.('dem-utm');
  const dem = await demUtm(config, validated.value, framing.value.frame, runner, work);
  if (!dem.ok) return dem;
  onStep?.('grid');
  return grid(
    config,
    validated.value,
    framing.value.frame,
    dem.value,
    runner,
    work,
    out,
    kernelsFile,
  );
}

/**
 * The error of joined heights: the largest of the packs, each with what bringing it onto the new cells changed.
 * Heights that were copied changed by nothing and keep their error.
 */
function joinedErrorMm(errorsMm: readonly number[], differences: BuiltGrid['differences']): number {
  const errors = errorsMm.map((own, i) => Math.hypot(own, differences[i]?.rmsMm ?? 0));
  return Math.ceil(Math.max(1, ...errors));
}

/** `config` without its imagery, which showed nothing of the pack: no source and no kept file names it. */
function withoutImagery(config: PackBuildConfig): PackBuildConfig {
  const { originals: kept } = config;
  if (kept === undefined) return { ...config, imagery: null };
  const sets = kept.sets.filter(({ of }) => of !== 'imagery');
  return { ...config, imagery: null, originals: { ...kept, sets } };
}

/** Runs the steps of one build; the first failure ends it. */
export async function buildPack(
  wanted: PackBuildConfig,
  context: BuildContext,
): Promise<Result<PackBuild, PackError>> {
  let config = wanted;
  const isCut = (context.origin?.area ?? null) !== null;
  const { runner, joined } = context;
  const workDir = resolve(context.workDir);
  const outDir = resolve(context.outDir);
  const manifestFile = join(outDir, 'manifest.json');
  if (existsSync(manifestFile)) {
    const message = 'the folder already holds a pack: name a new folder';
    return err(new UserError('pack.output-exists', { message }));
  }

  const times: StepTime[] = [];
  const step = async <T>(name: string, run: () => T | Promise<T>): Promise<T> => {
    context.onStep?.(name);
    // Steps that run side by side keep the order in which they started.
    const at = times.push({ name, ms: 0 }) - 1;
    const start = performance.now();
    const made = await run();
    times[at] = { name, ms: Math.round(performance.now() - start) };
    return made;
  };

  const checkedInputs = await step('validate', () => validate(config, runner));
  if (!checkedInputs.ok) return checkedInputs;
  // The rasters of joined packs may have smaller cells than the heights are worth, for the sake of a house.
  const validated: Validated = {
    ...checkedInputs.value,
    finestCellMm: joined?.finestCellMm ?? checkedInputs.value.finestCellMm,
  };
  const framing = await step('frame', () => frame(config));
  if (!framing.ok) return framing;
  for (const folder of [workDir, outDir]) mkdirSync(folder, { recursive: true });
  const dem = await step('dem-utm', () =>
    demUtm(config, validated, framing.value.frame, runner, workDir, isCut),
  );
  if (!dem.ok) return dem;
  const analysis = await step('grid', () =>
    grid(
      config,
      validated,
      framing.value.frame,
      dem.value,
      runner,
      workDir,
      outDir,
      context.kernelsFile,
      isCut,
      joined?.estimates,
    ),
  );
  if (!analysis.ok) return analysis;
  if (joined !== undefined && config.grid !== null) {
    const verticalErrorMm = joinedErrorMm(joined.errorsMm, analysis.value?.differences ?? []);
    config = { ...config, grid: { ...config.grid, verticalErrorMm } };
  }
  const standing = analysis.value?.blocks ?? null;
  // Three archives of shapes, each made on one core from files of its own, so they are made side by side.
  // All three end before a fault is returned: no program is left writing into a folder that is removed.
  const [lines, objects, map] = await Promise.all([
    // Joined packs bring their contours, which took most of the time of their builds.
    joined
      ? ok(null)
      : step('contours', () =>
          contours(config, dem.value, runner, workDir, outDir, isCut ? framing.value.frame : null),
        ),
    step('blocks', () =>
      standing === null ? ok(null) : blocks(standing, runner, workDir, outDir),
    ),
    step('basemap', () => basemap(config, validated, framing.value, runner, workDir, outDir)),
  ]);
  if (!lines.ok) return lines;
  if (!objects.ok) return objects;
  if (!map.ok) return map;
  const tiles =
    joined &&
    (await step('join', () =>
      joined.map(framing.value, map.value, (analysis.value?.objects ?? null) !== null),
    ));
  if (tiles?.ok === false) return tiles;
  const native = analysis.value?.layers.find(({ key }) => key === 'elevation')?.nativeLevel ?? 0;
  const gridCellMm = analysis.value === null ? null : analysis.value.frame.cellMm << native;
  // In packs whose survey left gaps, only what stands on their ground counts, and not that ground.
  const estimates = joined?.estimates ?? null;
  const { dsm = null } = config.grid ?? {};
  const raised = analysis.value?.raised ?? null;
  const surfaces =
    estimates !== null && estimates.mixed.length > 0
      ? [...(raised === null ? [] : [raised]), ...estimates.surveys]
      : dsm === null
        ? []
        : [...(dsm.under ?? []), dsm.path];
  const heights = await step('elevation', () =>
    elevation(
      ...([config, validated, framing.value, dem.value] as const),
      gridCellMm,
      surfaces,
      ...([runner, workDir, outDir] as const),
    ),
  );
  if (!heights.ok) return heights;
  const pictures = await step('imagery', () =>
    imagery(config, validated, framing.value, runner, workDir, outDir),
  );
  if (!pictures.ok) return pictures;
  const isBlank = config.imagery !== null && pictures.value === null;
  const shown = isBlank ? withoutImagery(config) : config;
  const files = await step('originals', () => originals(shown, outDir));
  const north = await step('magnetic', () => magnetic(config, framing.value));
  if (!north.ok) return north;

  const archives: Archives = {
    basemap: tiles?.value.basemap ?? map.value,
    joinedPictures: tiles?.value.joinedPictures ?? null,
    contours: tiles?.value.contours ?? lines.value,
    elevation: heights.value,
    imagery: pictures.value,
    objects: tiles?.value.objects ?? objects.value,
    joinedBuildings: joined?.estimates?.outlines ?? null,
    grid: analysis.value,
    originals: files,
  };
  const manifest = await step('manifest', () =>
    writeManifest(
      shown,
      validated,
      framing.value,
      north.value,
      archives,
      times,
      context.origin ?? {},
      outDir,
    ),
  );
  if (!manifest.ok) return manifest;
  const checked = await step('verify', () => verifyPack(outDir, context.kernelsFile));
  if (checked.problems.length > 0) {
    // Without a manifest the folder is an unfinished build, which nothing opens.
    rmSync(manifestFile, { force: true });
    const message = `the pack does not verify:\n${checked.problems.join('\n')}`;
    return err(new UserError('pack.verify-failed', { message }));
  }

  return ok({
    validated,
    framing: framing.value,
    dem: dem.value,
    archives,
    manifest: manifest.value,
    warnings: [
      ...checked.warnings,
      ...(isBlank ? ['imagery: shows no ground of the pack, so it is left out'] : []),
    ],
  });
}
