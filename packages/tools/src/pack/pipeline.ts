/**
 * The steps of a pack build, in their one order (M1 plan 4.9; STD-PAT-07).
 *
 * @remarks
 * Owns: the list of steps and what each hands to the next.
 * Does not own: what a step does (`steps/`). The display elevation, the imagery, the magnetic block,
 * the hashes, the manifest, the data card and the verification are not steps of this list yet.
 * Runs in: Node 24 and 26 only.
 */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { ok, type Result } from '@miltiadis/domain';
import type { PackBuildConfig } from './config.ts';
import type { GdalRunner } from './gdal/runner.ts';
import { basemap } from './steps/basemap.ts';
import { contours } from './steps/contours.ts';
import { demUtm, type UtmDem } from './steps/dem-utm.ts';
import { frame, type FrameGeodesy, type PackFraming } from './steps/frame.ts';
import type { VectorArchive } from './steps/pmtiles-archive.ts';
import { validate, type PackError, type Validated } from './steps/validate.ts';

/** What the pipeline needs besides the configuration. */
export interface BuildContext {
  readonly runner: GdalRunner;
  readonly geodesy: FrameGeodesy;
  /** The folder of intermediate files; no part of the pack. */
  readonly workDir: string;
  /** The `.tpack` folder. */
  readonly outDir: string;
}

/** What the steps made. */
export interface PackBuild {
  readonly validated: Validated;
  readonly framing: PackFraming;
  readonly dem: UtmDem;
  readonly contours: VectorArchive | null;
  readonly basemap: VectorArchive;
}

/** Runs the steps of one build; the first failure ends it. */
export async function buildPack(
  config: PackBuildConfig,
  context: BuildContext,
): Promise<Result<PackBuild, PackError>> {
  const { runner, geodesy } = context;
  const workDir = resolve(context.workDir);
  const outDir = resolve(context.outDir);

  const validated = await validate(config, runner);
  if (!validated.ok) return validated;
  const framing = frame(config, geodesy);
  if (!framing.ok) return framing;
  for (const folder of [workDir, outDir]) mkdirSync(folder, { recursive: true });
  const dem = await demUtm(config, validated.value, framing.value.frame, runner, workDir);
  if (!dem.ok) return dem;
  const lines = await contours(config, dem.value, runner, workDir, outDir);
  if (!lines.ok) return lines;
  const map = await basemap(config, validated.value, framing.value, runner, workDir, outDir);
  if (!map.ok) return map;

  return ok({
    validated: validated.value,
    framing: framing.value,
    dem: dem.value,
    contours: lines.value,
    basemap: map.value,
  });
}
