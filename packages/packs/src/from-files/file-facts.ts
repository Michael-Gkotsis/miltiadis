/**
 * What reading any of a planner's files needs: what GDAL says of it, the name and vertical reference of its
 * system, boxes in degrees, the files that belong to it, and the answer for one that a pack cannot use.
 *
 * @remarks
 * Owns: those small parts, which `inspect.ts`, `inspect-features.ts` and `drawing.ts` share.
 * Does not own: what a file holds.
 * Runs in: Node 24 and 26, and an Electron utility process.
 */
import { dirname, resolve } from 'node:path';
import * as z from 'zod/mini';
import type { GdalRunner } from '../gdal/runner.ts';
import type { ShapeAnswer } from './feature-rules.ts';
import type { Box, UnusableFile, UnusableReason } from './inspect.ts';
import { filesOfSet, type PlannerFile } from './planner-files.ts';

/** A place as GDAL writes it. */
export const Point = z.tuple([z.number(), z.number()]);

/** A coordinate system as GDAL writes it. */
export const Crs = z.object({ wkt: z.string() });

/** The name of a coordinate system: the first quoted text of its WKT. */
export const crsName = (wkt: string): string =>
  // The register renamed the Greek Grid; people know it by its older name.
  (/\["([^"]*)"/.exec(wkt)?.[1] ?? '').replace('GGRS87 / TM87', 'GGRS87 / Greek Grid');

/** The part of a compound system that says from where heights are measured. */
export const verticalPart = (wkt: string): string => /VERTCRS\[[^]*/.exec(wkt)?.[0] ?? '';

/** The vertical reference that the system `wkt` names, or null. */
export function statedDatum(wkt: string): string | null {
  const vertical = verticalPart(wkt);
  // Three axes on the ellipsoid: heights as a satellite receiver gives them.
  if (wkt.includes('ellipsoidal,3]') || /ellipsoid/i.test(crsName(vertical))) return ELLIPSOID;
  const code = [...vertical.matchAll(/ID\["EPSG",(\d+)\]/g)].at(-1)?.[1];
  return code === undefined ? null : `EPSG:${code}`;
}

/** The JSON that GDAL says about a file, or null when it cannot read it. */
export async function described<T extends z.ZodMiniType>(
  runner: GdalRunner,
  program: 'gdalinfo' | 'ogrinfo',
  args: readonly string[],
  schema: T,
): Promise<z.infer<T> | null> {
  const run = await runner.run(program, ['-json', ...args]);
  if (!run.ok) return null;
  try {
    const parsed = schema.safeParse(JSON.parse(run.value.stdout));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** The box around `points`; null without any. */
export function boxOf(points: readonly (readonly [number, number])[]): Box | null {
  const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
  const box: Box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  return box.every(Number.isFinite) ? box : null;
}

/** The box around `boxes`; null without any. */
export const joined = (boxes: readonly Box[]): Box | null =>
  boxOf(
    boxes.flatMap(([west, south, east, north]) => [[west, south] as const, [east, north] as const]),
  );

/** The vertical reference of heights above the ellipsoid of WGS 84, tens of metres from sea level. */
export const ELLIPSOID = 'WGS84-ellipsoid';

/** The formats of files that hold nothing themselves and name others. */
export const LISTS = new Set(['VRT', 'GTI', 'GDALG', 'OGR_VRT']);

/** What belongs to `file`, for which GDAL read `files` with the driver `driver`. */
export function setOf(
  file: PlannerFile,
  driver: string,
  files: readonly string[],
): Pick<PlannerFile, 'parts' | 'isList'> {
  // Of the copy that says where a file lies GDAL names the copy; the file itself was read before.
  if (file.ownPath !== undefined) return {};
  if (LISTS.has(driver)) return { isList: true };
  const known = new Set(filesOfSet(file));
  const parts = files.map((path) => resolve(path)).filter((path) => !known.has(path));
  if (parts.length === 0) return {};
  // Files that lie somewhere else would not be found again beside a copy.
  const isBeside = parts.every((path) => dirname(path) === dirname(resolve(file.path)));
  return isBeside ? { parts } : { isList: true };
}

/** `file` as one that a pack cannot use. */
export const unusableFor = (
  { path, shownName, ownPath }: PlannerFile,
  reason: UnusableReason,
  mayBe: readonly ShapeAnswer[] = [],
): UnusableFile => ({
  kind: 'unusable',
  path: ownPath ?? path,
  shownName,
  reason,
  mayBe,
});
