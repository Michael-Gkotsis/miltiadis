/**
 * The one door by which a terrain pack manifest is read: bytes in, a checked `PackManifest` or a
 * data error out (M1 plan 3.2, 7.1).
 *
 * @remarks
 * Owns: `parsePackManifest`, its byte limit, the newer-version outcome and the rules across fields
 * that a schema cannot hold.
 * Does not own: the shape of the fields (`../schemas/pack-manifest.ts`), reading the file (the
 * caller), or what needs the archives beside it: their sizes, digests and headers.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * SECURITY: a pack comes from another person's machine. The bytes are limited before they are
 * decoded, the schema refuses unknown keys and any file name with a folder in it, and an error
 * holds no text of the file (STD-SEC-09, STD-LOG-02).
 *
 * @see docs/formats/terrain-pack-manifest-v1.md
 */
import { DataError } from '../core/errors.ts';
import { err, ok, type Result } from '../core/result.ts';
import { frameExtentE7, packFrameOf } from '../geo/pack-frame.ts';
import { PackManifestV1, type PackManifest } from '../schemas/pack-manifest.ts';

/** `TextDecoder` is in every runtime, but not in the language library that `domain` compiles with. */
declare const TextDecoder: new (
  label: 'utf-8',
  options: { readonly fatal: true },
) => { decode(bytes: Uint8Array): string };

/** The largest `manifest.json` that is read, in bytes; a caller may refuse a larger file unread. */
export const PACK_MANIFEST_MAX_BYTES = 1_048_576;

const FILE = 'manifest.json';

/** Why a manifest is `pack.invalid`; it is the `reason` of the error's data. */
type Reason =
  | 'too-large'
  | 'not-utf8'
  | 'not-json'
  | 'schema'
  | 'duplicate-layer'
  | 'missing-layer'
  | 'zoom-order'
  | 'extent-order'
  | 'frame-place'
  | 'extent-frame';

function invalid(reason: Reason, field = ''): Result<never, DataError> {
  const where = field === '' ? { file: FILE } : { file: FILE, field };
  return err(new DataError('pack.invalid', where, { data: { reason } }));
}

/** The version of a pack manifest that a later application wrote, or undefined. */
function newerVersion(json: unknown): number | undefined {
  if (typeof json !== 'object' || json === null) return undefined;
  if (!('kind' in json) || !('schemaVersion' in json)) return undefined;
  const { kind, schemaVersion } = json;
  const isNewer =
    kind === 'terrain-pack' &&
    typeof schemaVersion === 'number' &&
    Number.isInteger(schemaVersion) &&
    schemaVersion > 1;
  return isNewer ? schemaVersion : undefined;
}

/** The first rule across fields that `manifest` breaks, or undefined. */
function brokenRule(manifest: PackManifest): Result<never, DataError> | undefined {
  const keys = new Set<string>();
  for (const [index, layer] of manifest.layers.entries()) {
    const at = `layers.${String(index)}`;
    if (keys.has(layer.key)) return invalid('duplicate-layer', `${at}.key`);
    keys.add(layer.key);
    if (layer.minZoom > layer.maxZoom) return invalid('zoom-order', `${at}.minZoom`);
  }
  if (!keys.has('basemap') || !keys.has('elevation')) return invalid('missing-layer', 'layers');
  const box = manifest.extentE7;
  const isOrdered = box.minLonE7 < box.maxLonE7 && box.minLatE7 < box.maxLatE7;
  if (!isOrdered) return invalid('extent-order', 'extentE7');
  const around = frameExtentE7(packFrameOf(manifest));
  if (!around.ok) return invalid('frame-place', 'frame');
  const isAround =
    box.minLonE7 <= around.value.minLonE7 &&
    box.minLatE7 <= around.value.minLatE7 &&
    box.maxLonE7 >= around.value.maxLonE7 &&
    box.maxLatE7 >= around.value.maxLatE7;
  return isAround ? undefined : invalid('extent-frame', 'extentE7');
}

/**
 * Reads the bytes of a `manifest.json`.
 *
 * @remarks
 * A `DataError` has the code `pack.newer-schema` for a manifest of a later version and
 * `pack.invalid` for every other refusal. Its `field` is a dotted path, when one field is at fault.
 */
export function parsePackManifest(bytes: Uint8Array): Result<PackManifest, DataError> {
  if (bytes.byteLength > PACK_MANIFEST_MAX_BYTES) return invalid('too-large');
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return invalid('not-utf8');
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return invalid('not-json');
  }
  const version = newerVersion(json);
  if (version !== undefined) {
    const where = { file: FILE, field: 'schemaVersion' };
    return err(new DataError('pack.newer-schema', where, { data: { schemaVersion: version } }));
  }
  const parsed = PackManifestV1.safeParse(json);
  // The path holds names of the schema and positions, never a key of the file.
  if (!parsed.success) return invalid('schema', parsed.error.issues[0]?.path.join('.'));
  return brokenRule(parsed.data) ?? ok(parsed.data);
}
