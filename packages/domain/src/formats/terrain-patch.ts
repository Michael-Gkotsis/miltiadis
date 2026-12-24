/**
 * The one door by which the manifest of a terrain patch is read (M2 plan 3.3).
 *
 * @remarks
 * Owns: `parseTerrainPatch`, its byte limit, the newer-version outcome and the rules across fields.
 * Does not own: the shape of the fields (`../schemas/terrain-patch.ts`), reading the file (the caller),
 * or whether the patch fits the pack that is open.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * SECURITY: as `pack-manifest.ts`: limited, strict, and no text of the file in an error.
 *
 * @see docs/formats/terrain-patch-v1.md
 */
import { DataError } from '../core/errors.ts';
import { err, ok, type Result } from '../core/result.ts';
import { GRID_MAX_CELLS } from '../schemas/pack-manifest-v2.ts';
import { TerrainPatchV1, type TerrainPatch } from '../schemas/terrain-patch.ts';
import { gridLayerFault, isErrorStated } from './pack-manifest.ts';
import { readJson, versionOf, type JsonFault } from './read-json.ts';

/** The largest `patch.json` that is read, in bytes. */
export const TERRAIN_PATCH_MAX_BYTES = 65_536;

const FILE = 'patch.json';

/** The most levels of a frame, which the patch itself does not state. */
const MAX_LEVELS = 8;

type Reason = JsonFault | 'schema' | 'error-basis' | 'footprint' | 'grid-layer' | 'content-hash';

function invalid(reason: Reason, field = ''): Result<never, DataError> {
  const where = field === '' ? { file: FILE } : { file: FILE, field };
  return err(new DataError('patch.invalid', where, { data: { reason } }));
}

/** The first rule across fields that `patch` breaks, or undefined. */
function brokenRule(patch: TerrainPatch): Result<never, DataError> | undefined {
  const { source, footprint, layers } = patch;
  if (source.verticalErrorMm === null || !isErrorStated(source)) {
    return invalid('error-basis', 'source.verticalErrorMm');
  }
  if (footprint.col0 + footprint.cols > GRID_MAX_CELLS)
    return invalid('footprint', 'footprint.cols');
  if (footprint.row0 + footprint.rows > GRID_MAX_CELLS)
    return invalid('footprint', 'footprint.rows');
  for (const layer of layers) {
    if (layer.key !== 'elevation') return invalid('grid-layer', 'layers.0.key');
    const fault = gridLayerFault(layer, MAX_LEVELS);
    if (fault !== undefined) return invalid('grid-layer', `layers.0.${fault}`);
    if (layer.sourceIxs.join() !== '0') return invalid('grid-layer', 'layers.0.sourceIxs');
    if (layer.verticalErrorMm !== source.verticalErrorMm) {
      return invalid('grid-layer', 'layers.0.verticalErrorMm');
    }
    if (layer.contentHash !== patch.contentHash) return invalid('content-hash', 'contentHash');
  }
  return undefined;
}

/**
 * Reads the bytes of a `patch.json`.
 *
 * @remarks
 * A `DataError` has the code `patch.newer-schema` for a manifest of a later version and `patch.invalid`
 * for every other refusal.
 */
export function parseTerrainPatch(bytes: Uint8Array): Result<TerrainPatch, DataError> {
  const json = readJson(bytes, TERRAIN_PATCH_MAX_BYTES);
  if (!json.ok) return invalid(json.error);
  const version = versionOf(json.value, 'terrain-patch');
  if (version !== undefined && version > 1) {
    const where = { file: FILE, field: 'schemaVersion' };
    return err(new DataError('patch.newer-schema', where, { data: { schemaVersion: version } }));
  }
  const parsed = TerrainPatchV1.safeParse(json.value);
  if (!parsed.success) return invalid('schema', parsed.error.issues[0]?.path.join('.'));
  return brokenRule(parsed.data) ?? ok(parsed.data);
}
