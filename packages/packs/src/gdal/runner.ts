/**
 * The `GdalRunner` port: the one door through which the pack builder calls GDAL (M1 plan 2.4).
 *
 * @remarks
 * Owns: the port, the programs the builder may start, leaving formats out of a call, the oldest GDAL it takes and the version check.
 * Does not own: starting a program (`process-runner.ts`) or replaying one (`recorded-runner.ts`); the
 * arguments of a call (the steps).
 * Runs in: Node 24 and 26 only.
 *
 * The GDAL of a build is whatever the runner finds: the pinned one of `ci/gdal.sh`, or a planner's own.
 */
import { err, ok, UserError, type Result } from '@miltiadis/domain';

/** The GDAL programs of the builder. No other program is started. */
export type GdalProgram = 'gdalinfo' | 'ogrinfo' | 'gdalwarp' | 'gdal_contour' | 'ogr2ogr' | 'gdal';

/** What a program wrote, when it ended with status 0. */
export interface GdalOutput {
  readonly stdout: string;
  readonly stderr: string;
}

/** Runs GDAL programs. Calls may overlap when none reads or writes a file that another writes. */
export interface GdalRunner {
  /**
   * Runs `program` with `args`, each passed as one argument, never through a shell. A failure is
   * `pack.gdal-missing`, `pack.gdal-timeout`, `pack.no-space` or `pack.gdal-failed`. The formats `without` are unknown to it.
   */
  run(
    program: GdalProgram,
    args: readonly string[],
    without?: readonly string[],
  ): Promise<Result<GdalOutput, UserError>>;
}

/** The versions of the GDAL a runner starts, as the manifest records them. */
export interface GdalVersions {
  readonly gdal: string;
  readonly proj: string;
}

/** The PMTiles driver, which writes the two vector archives, is new in GDAL 3.8. */
export const MIN_GDAL = [3, 8] as const;

/** `gdal raster tile`, which cuts imagery, is new in GDAL 3.11. */
export const MIN_GDAL_IMAGERY = [3, 11] as const;

/**
 * Every format that the GDAL of `runner` knows but `only`, to be left out of a call.
 *
 * SECURITY: GDAL tells the format of a file by what is in it, and some formats name other files. So a file of
 * another person that should be a picture is opened by a GDAL that knows no more than pictures.
 */
export async function formatsBut(
  only: readonly string[],
  runner: GdalRunner,
): Promise<Result<readonly string[], UserError>> {
  const listed = await runner.run('gdalinfo', ['--formats']);
  if (!listed.ok) return listed;
  const names = [...listed.value.stdout.matchAll(/^ {2}(\S.*?) -[a-z, ]*raster[a-z, ]*- \(/gm)];
  return ok(names.flatMap(([, name = '']) => (only.includes(name) ? [] : [name])));
}

/** What each runner answered: a build asks several times, and every question starts two programs. */
const answered = new WeakMap<GdalRunner, GdalVersions>();

/** Reads the version of GDAL and of PROJ, and refuses a GDAL older than `minimum`. */
export async function probeGdal(
  runner: GdalRunner,
  minimum: readonly [number, number] = MIN_GDAL,
): Promise<Result<GdalVersions, UserError>> {
  const versions = await versionsOf(runner);
  if (!versions.ok) return versions;
  const { gdal } = versions.value;
  const [major, minor] = gdal.split('.');
  const [needMajor, needMinor] = minimum;
  if (Number(major) * 1000 + Number(minor) < needMajor * 1000 + needMinor) {
    const need = `${String(needMajor)}.${String(needMinor)}`;
    return err(
      new UserError('pack.gdal-too-old', {
        message: `GDAL ${gdal} is too old: this build needs GDAL ${need} or newer`,
        data: { found: gdal, need },
      }),
    );
  }
  return versions;
}

/** The versions as the programs of `runner` say them, asked once. */
async function versionsOf(runner: GdalRunner): Promise<Result<GdalVersions, UserError>> {
  const known = answered.get(runner);
  if (known !== undefined) return ok(known);
  const version = await runner.run('gdalinfo', ['--version']);
  if (!version.ok) return version;
  const gdal = /^GDAL (\d+\.\d+(?:\.\d+)?)/.exec(version.value.stdout)?.[1];
  if (gdal === undefined) {
    return err(
      new UserError('pack.gdal-failed', { message: 'gdalinfo --version names no GDAL version' }),
    );
  }
  const build = await runner.run('gdalinfo', ['--build']);
  if (!build.ok) return build;
  const proj = /^PROJ_RUNTIME_VERSION=(\S+)/m.exec(build.value.stdout)?.[1] ?? 'unknown';
  const versions = { gdal, proj };
  answered.set(runner, versions);
  return ok(versions);
}
