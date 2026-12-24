/**
 * The one door by which a terrain pack manifest is read: bytes in, a checked `PackManifest` in its
 * current version or a data error out (M1 plan 3.2, 7.1; M2 plan 3.3).
 *
 * @remarks
 * Owns: `parsePackManifest`, its byte limit, which versions are read, the newer-version outcome and the
 * rules across fields that a schema cannot hold.
 * Does not own: the shape of the fields (`../schemas/pack-manifest.ts`, `../schemas/pack-manifest-v2.ts`),
 * the step from version 1 (`migrations/`), reading the file (the caller), or what needs the files beside
 * it: their sizes, digests and headers.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * SECURITY: a pack comes from another person's machine. The bytes are limited before they are
 * decoded, the schema refuses unknown keys and any file name with a folder in it, and an error
 * holds no text of the file (STD-SEC-09, STD-LOG-02).
 *
 * @see docs/formats/terrain-pack-manifest-v2.md
 */
import { DataError } from '../core/errors.ts';
import { err, ok, type Result } from '../core/result.ts';
import { max } from '../det-math/exact.ts';
import { frameHashOf, gridFrameOf, type GridFrame } from '../geo/grid-frame.ts';
import { frameExtentE7, packFrameOf } from '../geo/pack-frame.ts';
import { PackManifestV2, type GridLayer, type PackManifest } from '../schemas/pack-manifest-v2.ts';
import { PackManifestV1 } from '../schemas/pack-manifest.ts';
import { packManifestV1ToV2 } from './migrations/pack-manifest-v1-to-v2.ts';
import { readJson, versionOf, type JsonFault } from './read-json.ts';

/** The largest `manifest.json` that is read, in bytes; a caller may refuse a larger file unread. */
export const PACK_MANIFEST_MAX_BYTES = 1_048_576;

/** The version that this application writes and works with. */
const CURRENT = 2;

const FILE = 'manifest.json';

/** Why a manifest is `pack.invalid`; it is the `reason` of the error's data. */
type Reason =
  | JsonFault
  | 'schema'
  | 'duplicate-layer'
  | 'missing-layer'
  | 'zoom-order'
  | 'extent-order'
  | 'frame-place'
  | 'extent-frame'
  | 'error-basis'
  | 'grid-frame'
  | 'grid-layer'
  | 'grid-source'
  | 'grid-classes';

function invalid(reason: Reason, field = ''): Result<never, DataError> {
  const where = field === '' ? { file: FILE } : { file: FILE, field };
  return err(new DataError('pack.invalid', where, { data: { reason } }));
}

/** Whether a stated error and what it rests on are both there or both null. */
export const isErrorStated = (source: PackManifest['sources'][number]): boolean =>
  (source.verticalErrorMm === null) === (source.verticalErrorBasis === null);

/** The field of `layer` that contradicts the others, or undefined. */
export function gridLayerFault(layer: GridLayer, levelCount: number): keyof GridLayer | undefined {
  if (layer.file !== `${layer.key}.tgs`) return 'file';
  if (layer.nativeLevel >= levelCount) return 'nativeLevel';
  if (new Set(layer.planes).size !== layer.planes.length) return 'planes';
  return layer.planes.includes('value') ? undefined : 'planes';
}

/** The first rule of the analysis grid that `manifest` breaks, or undefined. */
function brokenGridRule(manifest: PackManifest): Result<never, DataError> | undefined {
  const grid = manifest.analysisGrid;
  if (grid === null) return undefined;
  const { frameHash, ...stored } = grid.frame;
  const frame: GridFrame = gridFrameOf(packFrameOf(manifest), stored.cellMm);
  for (const name of Object.keys(frame) as (keyof GridFrame)[]) {
    if (frame[name] !== stored[name]) return invalid('grid-frame', `analysisGrid.frame.${name}`);
  }
  if (frameHashOf(frame) !== frameHash) {
    return invalid('grid-frame', 'analysisGrid.frame.frameHash');
  }
  const keys = new Set<string>();
  for (const [index, layer] of grid.layers.entries()) {
    const at = `analysisGrid.layers.${String(index)}`;
    if (keys.has(layer.key)) return invalid('duplicate-layer', `${at}.key`);
    keys.add(layer.key);
    const fault = gridLayerFault(layer, frame.levelCount);
    if (fault !== undefined) return invalid('grid-layer', `${at}.${fault}`);
    let largest = 0;
    for (const ix of layer.sourceIxs) {
      const source = manifest.sources[ix];
      if (source === undefined) return invalid('grid-source', `${at}.sourceIxs`);
      // Heights without a stated error would give a sight line no margin, and nobody would see it.
      if (layer.key === 'elevation' && source.verticalErrorMm === null) {
        return invalid('grid-source', `sources.${String(ix)}.verticalErrorMm`);
      }
      largest = max(largest, source.verticalErrorMm ?? 0);
    }
    if (layer.key === 'elevation' && layer.verticalErrorMm !== largest) {
      return invalid('grid-source', `${at}.verticalErrorMm`);
    }
  }
  if (!keys.has('elevation')) return invalid('missing-layer', 'analysisGrid.layers');
  const codes = new Set(grid.surfaceClasses.map(({ code }) => code));
  const names = new Set(grid.surfaceClasses.map(({ key }) => key));
  const isDistinct =
    codes.size === grid.surfaceClasses.length && names.size === grid.surfaceClasses.length;
  const isNamed = keys.has('landcover') === codes.size > 0 && !names.has('default');
  return isDistinct && isNamed ? undefined : invalid('grid-classes', 'analysisGrid.surfaceClasses');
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
  if (!isAround) return invalid('extent-frame', 'extentE7');
  const unstated = manifest.sources.findIndex((source) => !isErrorStated(source));
  if (unstated >= 0) {
    return invalid('error-basis', `sources.${String(unstated)}.verticalErrorBasis`);
  }
  return brokenGridRule(manifest);
}

/**
 * Reads the bytes of a `manifest.json` of version 1 or 2.
 *
 * @remarks
 * The answer is always in version 2; the file is left as it is. A `DataError` has the code
 * `pack.newer-schema` for a manifest of a later version and `pack.invalid` for every other refusal. Its
 * `field` is a dotted path, when one field is at fault.
 */
export function parsePackManifest(bytes: Uint8Array): Result<PackManifest, DataError> {
  const json = readJson(bytes, PACK_MANIFEST_MAX_BYTES);
  if (!json.ok) return invalid(json.error);
  const version = versionOf(json.value, 'terrain-pack');
  if (version !== undefined && version > CURRENT) {
    const where = { file: FILE, field: 'schemaVersion' };
    return err(new DataError('pack.newer-schema', where, { data: { schemaVersion: version } }));
  }
  // The path of an issue holds names of the schema and positions, never a key of the file.
  if (version === CURRENT) {
    const parsed = PackManifestV2.safeParse(json.value);
    if (!parsed.success) return invalid('schema', parsed.error.issues[0]?.path.join('.'));
    return brokenRule(parsed.data) ?? ok(parsed.data);
  }
  const parsed = PackManifestV1.safeParse(json.value);
  if (!parsed.success) return invalid('schema', parsed.error.issues[0]?.path.join('.'));
  const manifest = packManifestV1ToV2(parsed.data);
  return brokenRule(manifest) ?? ok(manifest);
}
