/**
 * How many buildings of a planner's file have a height, only floors, or neither.
 *
 * @remarks
 * Owns: `countHeights` and `addedUp`, whose numbers the window shows before a pack is built.
 * Does not own: which columns hold a height (`feature-rules.ts`), or the heights in the pack
 * (`../steps/objects.ts`), which counts the buildings of its own area again.
 * Runs in: Node 24 and 26, and an Electron utility process.
 */
import { statSync } from 'node:fs';
import * as z from 'zod/mini';
import type { GdalRunner } from '../gdal/runner.ts';
import type { Selection } from './feature-rules.ts';

/** Buildings by what their file says of their height. */
export interface BuildingCounts {
  readonly withHeight: number;
  readonly withFloors: number;
  readonly withNeither: number;
}

/** A larger file is not counted: it would be read whole a second time before the planner can go on. */
const MOST_BYTES = 200 * 1024 * 1024;

const Count = z.nullable(z.number());
const Counted = z.object({
  layers: z.array(
    z.object({
      features: z.array(
        z.object({ properties: z.object({ high: Count, floored: Count, every: Count }) }),
      ),
    }),
  ),
});

/** The counts of several layers or files together; null when there are none, or one was not counted. */
export function addedUp(counts: readonly (BuildingCounts | null)[]): BuildingCounts | null {
  const known = counts.filter((count) => count !== null);
  if (known.length === 0 || known.length < counts.length) return null;
  const sum = (key: keyof BuildingCounts): number =>
    known.reduce((total, count) => total + count[key], 0);
  return {
    withHeight: sum('withHeight'),
    withFloors: sum('withFloors'),
    withNeither: sum('withNeither'),
  };
}

/** Counts the buildings that `selection` takes from `layer` of the file at `path`; null when it is not counted. */
export async function countHeights(
  { path, openWith }: { readonly path: string; readonly openWith: readonly string[] },
  layer: { readonly name: string; readonly geometry: string },
  { columns, where }: Pick<Selection, 'columns' | 'where'>,
  runner: GdalRunner,
): Promise<BuildingCounts | null> {
  if (statSync(path).size > MOST_BYTES) return null;
  const [from, shape] = [layer.name, layer.geometry].map(
    (name) => `"${name.replaceAll('"', '""')}"`,
  );
  // The selections are written for a GeoPackage, whose shapes are called `geom`. For other files the GDAL that
  // ships has no function that names the type of a shape; only an area can have a size.
  const own = where.replaceAll(
    'ST_GeometryType(geom)',
    `CASE WHEN ST_Area(${String(shape)}) > 0 THEN 'POLYGON' END`,
  );
  const sql = `SELECT count(*) AS every, count(height) AS high,
    sum(height IS NULL AND floors IS NOT NULL) AS floored
    FROM (SELECT ${columns} FROM ${String(from)} WHERE ${own})`;
  const run = await runner.run('ogrinfo', [
    ...['-ro', '-json', '-features', '-dialect', 'SQLite', '-sql', sql],
    ...openWith,
    path,
  ]);
  if (!run.ok) return null;
  const read = Counted.safeParse(JSON.parse(run.value.stdout));
  const found = read.success ? read.data.layers[0]?.features[0]?.properties : undefined;
  if (found === undefined) return null;
  const { every, high, floored } = found;
  const [withHeight, withFloors] = [high ?? 0, floored ?? 0];
  return { withHeight, withFloors, withNeither: (every ?? 0) - withHeight - withFloors };
}
