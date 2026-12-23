/**
 * The packaged end-to-end application that the Electron cases measure.
 *
 * @remarks
 * Owns: finding the unpacked folder (`MILTIADIS_E2E_APP`, else
 * `packages/app/out/package/e2e/<linux|win>-unpacked`) and saying when it was built from another
 * commit than the checkout.
 * Does not own: building it (`pnpm package:e2e`).
 * Runs in: Node 24 and 26 only.
 */
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { readCommit } from '../../release/build-manifest.ts';
import { packagedManifest } from '../../release/check-fuses.ts';
import type { MeasureContext } from '../registry.ts';

/** The commit without the mark of a changed tree; `null` where the folder is no checkout. */
function head(root: string): string | null {
  try {
    return readCommit(root).replace(/-dirty$/, '');
  } catch {
    return null;
  }
}

/**
 * Finds the unpacked build to measure and compares its commit with the checkout's.
 *
 * @throws When there is none, and on a reference run when it was built from another commit.
 */
export function applicationFolder({ root, note, isReference }: MeasureContext): string {
  const unpacked = process.platform === 'win32' ? 'win-unpacked' : 'linux-unpacked';
  const folder = resolve(
    process.env['MILTIADIS_E2E_APP'] ?? join(root, 'packages/app/out/package/e2e', unpacked),
  );
  if (!existsSync(folder))
    throw new Error('bench: no packaged application; run `pnpm package:e2e`');
  const built = packagedManifest(folder).commit.replace(/-dirty$/, '');
  const checkout = head(root);
  if (checkout !== null && built !== checkout) {
    const text = `the packaged application is of commit ${built.slice(0, 7)}, the checkout of ${checkout.slice(0, 7)}; run \`pnpm package:e2e\``;
    if (isReference) throw new Error(`bench --ref: ${text}`);
    note(`note: ${text}`);
  }
  return folder;
}
