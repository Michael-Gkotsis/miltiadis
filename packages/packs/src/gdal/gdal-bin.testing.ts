/**
 * The GDAL with which the tests of the pack builder run.
 *
 * @remarks
 * Owns: `gdalBin`.
 * Does not own: installing it (`ci/gdal.sh`).
 * Runs in: Node 24 and 26 only, in tests.
 */
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

/** The GDAL of `MILTIADIS_GDAL_BIN`, or else the pinned one of `ci/gdal.sh` when it is installed. */
export function gdalBin(): string | undefined {
  const named = process.env['MILTIADIS_GDAL_BIN'];
  if (named !== undefined) return named;
  const script = resolve(import.meta.dirname, '../../../..', 'ci/gdal.sh');
  const pinned = spawnSync('bash', [script, 'bin'], { encoding: 'utf8' });
  return pinned.status === 0 ? pinned.stdout.trim() : undefined;
}
