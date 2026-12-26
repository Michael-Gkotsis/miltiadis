/**
 * The points of a map sheet as a file of the QGIS georeferencer (`.points`), in and out (M15-T02).
 *
 * @remarks
 * Owns: `readQgisPoints` and `writeQgisPoints`.
 * Does not own: which grid the coordinates are in: a file names it in a form that is not read, so the
 * planner says it; reading the file (the caller).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * The first lines may be comments. The heads are `mapX,mapY,sourceX,sourceY,enable` and, since QGIS 3.26,
 * more after them; older files say `pixelX,pixelY`. Rows of the sheet are written as negative numbers.
 *
 * SECURITY: a file of another person: limited in size and in points, and nothing of it is in the answer but
 * numbers.
 */
import type { Place } from './fit.ts';

/** A point of a `.points` file. */
export interface QgisPoint {
  readonly sheet: Place;
  /** East and north in the units of the file: metres, or degrees with the longitude first. */
  readonly grid: Place;
  readonly isUsed: boolean;
}

/** The largest file that is read, in UTF-16 code units. */
const MAX_LENGTH = 1_000_000;
/** One more than a sheet may have, so that too many are seen as such. */
const MAX_POINTS = 201;

const NUMBER = /^[+-]?\d{1,12}(?:\.\d{1,20})?(?:e[+-]?\d{1,2})?$/i;

const numberOf = (cell: string | undefined): number | null => {
  const written = cell?.trim() ?? '';
  return NUMBER.test(written) ? Number(written) : null;
};

/** The points of a `.points` file; null when it is none. */
export function readQgisPoints(content: string): readonly QgisPoint[] | null {
  if (content.length > MAX_LENGTH) return null;
  const lines = content
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '' && !line.startsWith('#'));
  const heads = (lines[0] ?? '').split(',').map((head) => head.trim());
  const column = (...names: readonly string[]): number =>
    heads.findIndex((head) => names.includes(head));
  const [mapX, mapY] = [column('mapX'), column('mapY')];
  const [x, y] = [column('sourceX', 'pixelX'), column('sourceY', 'pixelY')];
  const enable = column('enable');
  if ([mapX, mapY, x, y].includes(-1) || lines.length > MAX_POINTS) return null;
  const points: QgisPoint[] = [];
  for (const line of lines.slice(1)) {
    const cells = line.split(',');
    const [e, n] = [numberOf(cells[mapX]), numberOf(cells[mapY])];
    const [col, row] = [numberOf(cells[x]), numberOf(cells[y])];
    if (e === null || n === null || col === null || row === null) return null;
    points.push({ sheet: [col, 0 - row], grid: [e, n], isUsed: cells[enable]?.trim() !== '0' });
  }
  return points;
}

/** `points` as a `.points` file. The coordinates are those of the grid of the sheet, which it cannot name. */
export function writeQgisPoints(points: readonly QgisPoint[]): string {
  const rows = points.map(({ sheet: [x, y], grid: [e, n], isUsed }) =>
    [String(e), String(n), String(x), String(-y), isUsed ? '1' : '0', '0', '0', '0'].join(','),
  );
  return ['mapX,mapY,sourceX,sourceY,enable,dX,dY,residual', ...rows, ''].join('\n');
}
