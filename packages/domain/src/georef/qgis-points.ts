/**
 * The points of a map sheet as a file of the QGIS georeferencer (`.points`), in and out (M15-T02).
 *
 * @remarks
 * Owns: `readQgisPoints` and `writeQgisPoints`.
 * Does not own: which grid a number of the EPSG register means, or what to do with a sheet of another size
 * (the caller); reading the file.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * The first line may name the system, as `#CRS: ` with WKT or `EPSG:32634`. The heads are `mapX,mapY,sourceX,sourceY,enable` and, since QGIS 3.26,
 * more after them; older files say `pixelX,pixelY`. Rows of the sheet are written as negative numbers.
 *
 * A place on the sheet is in pixels, and a page of a PDF has as many as it is drawn with: read on a drawing of
 * another sharpness the points would fit each other and lie kilometres off. So we write the size of the sheet
 * into two columns of our own at the end. QGIS reads the first five and passes over the others.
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

/** What a `.points` file holds. */
export interface QgisPoints {
  readonly points: readonly QgisPoint[];
  /** The number of its system in the EPSG register; null when it names none. */
  readonly epsg: number | null;
  /** Width and height of the sheet that the points were put on; null unless every row says the same. */
  readonly size: Place | null;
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

/** The number of the system that the comment names: the last one of WKT is that of the whole. */
function epsgOf(content: string): number | null {
  const line = /^\uFEFF?#CRS: ([^\r\n]*)/.exec(content)?.[1] ?? '';
  const named = [...line.matchAll(/"EPSG",\s*"?(\d{4,6})\b|^\s*EPSG:(\d{4,6})\s*$/g)].at(-1);
  return named === undefined ? null : Number(named[1] ?? named[2]);
}

/** The points of a `.points` file; null when it is none. */
export function readQgisPoints(content: string): QgisPoints | null {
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
  const [width, height] = [column('sheetWidth'), column('sheetHeight')];
  const sizes = new Map<string, Place | null>();
  const points: QgisPoint[] = [];
  for (const line of lines.slice(1)) {
    const cells = line.split(',');
    const [e, n] = [numberOf(cells[mapX]), numberOf(cells[mapY])];
    const [col, row] = [numberOf(cells[x]), numberOf(cells[y])];
    if (e === null || n === null || col === null || row === null) return null;
    const [w, h] = [numberOf(cells[width]), numberOf(cells[height])];
    const isSize = w !== null && h !== null && w > 0 && h > 0;
    sizes.set(`${String(w)} ${String(h)}`, isSize ? [w, h] : null);
    points.push({ sheet: [col, 0 - row], grid: [e, n], isUsed: cells[enable]?.trim() !== '0' });
  }
  const [size = null] = sizes.size === 1 ? sizes.values() : [];
  return { points, epsg: epsgOf(content), size };
}

/** A `.points` file that QGIS and `readQgisPoints` read. */
export function writeQgisPoints({ points, epsg, size }: QgisPoints): string {
  const ours = size === null ? [] : size.map(String);
  const rows = points.map(({ sheet: [x, y], grid: [e, n], isUsed }) =>
    [String(e), String(n), String(x), String(-y), isUsed ? '1' : '0', '0', '0', '0', ...ours].join(
      ',',
    ),
  );
  const heads = 'mapX,mapY,sourceX,sourceY,enable,dX,dY,residual';
  return [
    ...(epsg === null ? [] : [`#CRS: EPSG:${String(epsg)}`]),
    size === null ? heads : `${heads},sheetWidth,sheetHeight`,
    ...rows,
    '',
  ].join('\n');
}
