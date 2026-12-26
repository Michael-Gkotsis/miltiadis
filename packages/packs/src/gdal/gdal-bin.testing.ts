/**
 * The GDAL with which the tests of the pack builder run.
 *
 * @remarks
 * Owns: `gdalBin`.
 * Does not own: building or installing one (`ci/gdal-app/`, `ci/gdal.sh`).
 * Runs in: Node 24 and 26 only, in tests.
 */
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

/**
 * The GDAL of `MILTIADIS_GDAL_BIN`, else the one that ships when this machine has built it, else the pinned one
 * of `ci/gdal.sh` when it is installed. The one that ships knows fewer formats and functions, so a test that
 * passes with it says more; its programs also start in a sixth of the time.
 */
export function gdalBin(): string | undefined {
  const named = process.env['MILTIADIS_GDAL_BIN'];
  if (named !== undefined) return named;
  const root = resolve(import.meta.dirname, '../../../..');
  for (const ask of [['ci/gdal-app/built.sh'], ['ci/gdal.sh', 'bin']]) {
    const asked = spawnSync('bash', ask, { cwd: root, encoding: 'utf8' });
    if (asked.status === 0) return asked.stdout.trim();
  }
  return undefined;
}
