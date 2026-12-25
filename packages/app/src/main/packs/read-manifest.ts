/**
 * Reads the `manifest.json` of a pack folder, refusing one that is too large before it is read.
 *
 * @remarks
 * Owns: finding, size-limiting and reading the file.
 * Does not own: its format and the rules across its fields (`parsePackManifest` in
 * `@miltiadis/domain`), what the application can show (`shown-manifest.ts`) or the archives beside it
 * (`open-pack.ts`).
 * Runs in: Electron main.
 *
 * SECURITY: the size is taken from the open handle and checked against `PACK_MANIFEST_MAX_BYTES`
 * before a byte is read or a buffer is made, and a manifest that is a link out of the folder is not
 * opened. An error names the file by its base name only.
 */
import {
  DataError,
  err,
  PACK_MANIFEST_MAX_BYTES,
  type PackManifest,
  type Result,
} from '@miltiadis/domain';
import { readAt } from '../protocol/pack-range.ts';
import { openPackFile, type OpenFile } from './pack-file.ts';
import { parseShownManifest } from './shown-manifest.ts';

const FILE = 'manifest.json';

/**
 * The manifest of the pack in `realDir`, a folder whose symbolic links are resolved. The error codes
 * are `pack.missing`, `pack.invalid` and `pack.newer-schema`.
 */
export async function readPackManifest(
  realDir: string,
  openPath: OpenFile,
): Promise<Result<PackManifest, DataError>> {
  const file = await openPackFile(realDir, FILE, openPath);
  if (!file.ok) {
    const code = file.error === 'outside' ? 'pack.invalid' : 'pack.missing';
    return err(new DataError(code, { file: FILE }));
  }
  const { handle, bytes } = file.value;
  try {
    if (bytes > PACK_MANIFEST_MAX_BYTES) {
      return err(new DataError('pack.invalid', { file: FILE }, { data: { reason: 'too-large' } }));
    }
    const content = new Uint8Array(bytes);
    const length = await readAt(handle, content, 0);
    return parseShownManifest(content.subarray(0, length));
  } finally {
    await handle.close();
  }
}
