/**
 * The one door by which the record of a map sheet is read (M15-T02).
 *
 * @remarks
 * Owns: `parseMapSheet`, its byte limit, the newer-version outcome and the rules across fields.
 * Does not own: the shape of the fields (`../schemas/map-sheet.ts`), reading the file (the caller), or
 * whether the sheet belongs to the pack that is open.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * SECURITY: as `pack-manifest.ts`: limited, strict, and no text of the file in an error.
 *
 * @see docs/formats/map-sheet-v1.md
 */
import { DataError } from '../core/errors.ts';
import { err, ok, type Result } from '../core/result.ts';
import { MapSheetV1, type MapSheet } from '../schemas/map-sheet.ts';
import { readJson, versionOf, type JsonFault } from './read-json.ts';

/** The largest `sheet.json` that is read, in bytes. */
export const MAP_SHEET_MAX_BYTES = 262_144;

const FILE = 'sheet.json';

type Reason = JsonFault | 'schema' | 'file' | 'points' | 'zone' | 'margin' | 'zoom' | 'extent';

function invalid(reason: Reason, field = ''): Result<never, DataError> {
  const where = field === '' ? { file: FILE } : { file: FILE, field };
  return err(new DataError('sheet.invalid', where, { data: { reason } }));
}

/** The first rule across fields that `sheet` breaks, or undefined. */
function brokenRule(sheet: MapSheet): Result<never, DataError> | undefined {
  const { file, placed, margin, picture } = sheet;
  const isPdf = file.format === 'pdf';
  if ((file.page !== null) !== isPdf) return invalid('file', 'file.page');
  if ((file.dpi !== null) !== isPdf) return invalid('file', 'file.dpi');
  const { widthPx, heightPx } = file;
  const isOnSheet = ({ xMilli, yMilli }: { xMilli: number; yMilli: number }): boolean =>
    xMilli <= widthPx * 1000 && yMilli <= heightPx * 1000;
  if (placed.by === 'points') {
    const { grid, utmZone, points } = placed;
    const hasZones = grid !== 'ggrs87-tm87' && grid !== 'wgs84-geo';
    if ((utmZone !== null) !== hasZones) return invalid('zone', 'placed.utmZone');
    if (new Set(points.map(({ id }) => id)).size !== points.length) {
      return invalid('points', 'placed.points');
    }
    if (!points.every(({ at }) => isOnSheet(at))) return invalid('points', 'placed.points');
  }
  if (margin !== null && !margin.every(isOnSheet)) return invalid('margin', 'margin');
  if (picture.minZoom > picture.maxZoom) return invalid('zoom', 'picture.minZoom');
  const { minLonE7, minLatE7, maxLonE7, maxLatE7 } = picture.extentE7;
  if (minLonE7 >= maxLonE7 || minLatE7 >= maxLatE7) return invalid('extent', 'picture.extentE7');
  return undefined;
}

/**
 * Reads the bytes of a `sheet.json`.
 *
 * @remarks
 * A `DataError` has the code `sheet.newer-schema` for a record of a later version and `sheet.invalid` for
 * every other refusal.
 */
export function parseMapSheet(bytes: Uint8Array): Result<MapSheet, DataError> {
  const json = readJson(bytes, MAP_SHEET_MAX_BYTES);
  if (!json.ok) return invalid(json.error);
  const version = versionOf(json.value, 'map-sheet');
  if (version !== undefined && version > 1) {
    const where = { file: FILE, field: 'schemaVersion' };
    return err(new DataError('sheet.newer-schema', where, { data: { schemaVersion: version } }));
  }
  const parsed = MapSheetV1.safeParse(json.value);
  if (!parsed.success) return invalid('schema', parsed.error.issues[0]?.path.join('.'));
  return brokenRule(parsed.data) ?? ok(parsed.data);
}
