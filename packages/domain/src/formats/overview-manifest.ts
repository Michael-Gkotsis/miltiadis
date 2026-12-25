/**
 * The one door by which the manifest of an overview pack is read: bytes in, a checked `OverviewManifest` or a
 * data error out (M16 plan T07).
 *
 * @remarks
 * Owns: `parseOverviewManifest`, the newer-version outcome and the rules across fields.
 * Does not own: the shape of the fields (`../schemas/overview-manifest.ts`), reading the file (the caller), or
 * terrain packs, whose file has the same name and another kind (`pack-manifest.ts`).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * SECURITY: as for a terrain pack: the bytes are limited before they are decoded, the schema refuses unknown
 * keys, and an error holds no text of the file.
 *
 * @see docs/formats/overview-pack-manifest-v1.md
 */
import { DataError } from '../core/errors.ts';
import { err, ok, type Result } from '../core/result.ts';
import { OverviewManifestV1, type OverviewManifest } from '../schemas/overview-manifest.ts';
import { PACK_MANIFEST_MAX_BYTES } from './pack-manifest.ts';
import { readJson, versionOf } from './read-json.ts';

const FILE = 'manifest.json';
const KIND = 'overview-pack';

/** A Web Mercator map ends a little beyond this latitude. */
const MAP_LAT_E7 = 85e7;

function invalid(reason: string, field = ''): Result<never, DataError> {
  const where = field === '' ? { file: FILE } : { file: FILE, field };
  return err(new DataError('pack.invalid', where, { data: { reason } }));
}

/**
 * Reads the bytes of the `manifest.json` of an overview pack; `null` for a file of another kind, which is then
 * for `parsePackManifest` to read or refuse. The error codes are those of a terrain pack.
 */
export function parseOverviewManifest(
  bytes: Uint8Array,
): Result<OverviewManifest, DataError> | null {
  const json = readJson(bytes, PACK_MANIFEST_MAX_BYTES);
  if (!json.ok) return null;
  const { value } = json;
  if (typeof value !== 'object' || value === null || !('kind' in value) || value.kind !== KIND) {
    return null;
  }
  const version = versionOf(value, KIND);
  if (version !== undefined && version > 1) {
    const where = { file: FILE, field: 'schemaVersion' };
    return err(new DataError('pack.newer-schema', where, { data: { schemaVersion: version } }));
  }
  const parsed = OverviewManifestV1.safeParse(value);
  if (!parsed.success) return invalid('schema', parsed.error.issues[0]?.path.join('.'));
  const manifest = parsed.data;
  const { extentE7: box, layers } = manifest;
  if (layers[0]?.key === layers[1]?.key) return invalid('duplicate-layer', 'layers.1.key');
  const reversed = layers.findIndex(({ minZoom, maxZoom }) => minZoom > maxZoom);
  if (reversed >= 0) return invalid('zoom-order', `layers.${String(reversed)}.minZoom`);
  const isOrdered = box.minLonE7 < box.maxLonE7 && box.minLatE7 < box.maxLatE7;
  const isOnMap =
    box.minLonE7 >= -180e7 &&
    box.maxLonE7 <= 180e7 &&
    box.minLatE7 >= -MAP_LAT_E7 &&
    box.maxLatE7 <= MAP_LAT_E7;
  if (!isOrdered || !isOnMap) return invalid('extent-order', 'extentE7');
  return ok(manifest);
}
