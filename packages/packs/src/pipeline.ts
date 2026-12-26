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
import { contours } from './steps/contours.ts';
import { demUtm, type UtmDem } from './steps/dem-utm.ts';
import { elevation } from './steps/elevation.ts';
import { frame, type PackFraming } from './steps/frame.ts';
import { grid, type BuiltGrid } from './steps/grid.ts';
import { imagery } from './steps/imagery.ts';
import { magnetic } from './steps/magnetic.ts';
import { writeManifest, type Archives, type PackOrigin, type StepTime } from './steps/manifest.ts';
import type { VectorArchive } from './steps/pmtiles-archive.ts';
import { originals } from './steps/originals.ts';
import { validate, type PackError, type Validated } from './steps/validate.ts';
import { verifyPack } from './verify.ts';

/** What a build of joined packs takes from them instead of making it (`join/join-packs.ts`). */
export interface JoinedParts {
  /** The error of each elevation input, as its pack states it, in millimetres. */
  readonly errorsMm: readonly number[];
  /** The map of the packs; `outline` is the archive that the build made, with the outline of the new pack. */
  readonly map: (
    framing: PackFraming,
    outline: VectorArchive,
  ) => Promise<Result<Pick<Archives, 'basemap' | 'contours' | 'joinedPictures'>, PackError>>;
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
    const start = performance.now();
    const made = await run();
    times.push({ name, ms: Math.round(performance.now() - start) });
    return made;
  };

  const validated = await step('validate', () => validate(config, runner));
  if (!validated.ok) return validated;
  const framing = await step('frame', () => frame(config));
  if (!framing.ok) return framing;
  for (const folder of [workDir, outDir]) mkdirSync(folder, { recursive: true });
  const dem = await step('dem-utm', () =>
    demUtm(config, validated.value, framing.value.frame, runner, workDir, isCut),
  );
  if (!dem.ok) return dem;
  const analysis = await step('grid', () =>
    grid(
      config,
      validated.value,
      framing.value.frame,
      dem.value,
      runner,
      workDir,
      outDir,
      context.kernelsFile,
      isCut,
    ),
  );
  if (!analysis.ok) return analysis;
  if (joined !== undefined && config.grid !== null) {
    const verticalErrorMm = joinedErrorMm(joined.errorsMm, analysis.value?.differences ?? []);
    config = { ...config, grid: { ...config.grid, verticalErrorMm } };
  }
  // Joined packs bring their contours, which took most of the time of their builds.
  const lines = joined
    ? ok(null)
    : await step('contours', () =>
        contours(config, dem.value, runner, workDir, outDir, isCut ? framing.value.frame : null),
      );
  if (!lines.ok) return lines;
  const map = await step('basemap', () =>
    basemap(config, validated.value, framing.value, runner, workDir, outDir),
  );
  if (!map.ok) return map;
  const tiles = joined && (await step('join', () => joined.map(framing.value, map.value)));
  if (tiles?.ok === false) return tiles;
  const native = analysis.value?.layers.find(({ key }) => key === 'elevation')?.nativeLevel ?? 0;
  const gridCellMm = analysis.value === null ? null : analysis.value.frame.cellMm << native;
  const heights = await step('elevation', () =>
    elevation(
      ...([config, validated.value, framing.value, dem.value] as const),
      gridCellMm,
      ...([runner, workDir, outDir] as const),
    ),
  );
  if (!heights.ok) return heights;
  const pictures = await step('imagery', () =>
    imagery(config, validated.value, framing.value, runner, workDir, outDir),
  );
  if (!pictures.ok) return pictures;
  const files = await step('originals', () => originals(config, outDir));
  const north = await step('magnetic', () => magnetic(config, framing.value));
  if (!north.ok) return north;

  const archives: Archives = {
    basemap: tiles?.value.basemap ?? map.value,
    joinedPictures: tiles?.value.joinedPictures ?? null,
    contours: tiles?.value.contours ?? lines.value,
    elevation: heights.value,
    imagery: pictures.value,
    grid: analysis.value,
    originals: files,
  };
  const manifest = await step('manifest', () =>
    writeManifest(
      config,
      validated.value,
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
    validated: validated.value,
    framing: framing.value,
    dem: dem.value,
    archives,
    manifest: manifest.value,
    warnings: checked.warnings,
  });
}
