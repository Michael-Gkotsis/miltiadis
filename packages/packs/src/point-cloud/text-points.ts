/**
 * Points as lines of text, as Pix4D, Metashape and CloudCompare write them: `.xyz`, `.txt`, `.pts` and `.csv`.
 *
 * @remarks
 * Owns: how the columns, the separator and the decimal sign are found.
 * Does not own: heights in even rows, which GDAL reads as a raster, or tables of measured points
 * (`../from-files/inspect-features.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 */
import type { Bytes } from '../open-file.ts';
import { UNSORTED, type AddPoint } from './las-writer.ts';
import { columnsOf, hasPlace, heightsAmong, damaged, eachLine, type Columns } from './records.ts';

/** Lines before the points that may be a header. */
const HEAD_LINES = 20;
/** The part of the lines that may be no point. */
const MOST_BAD = 0.001;
const HEAD_BYTES = 64 * 1024;
/** Lines that a file ending in `.txt` needs: a few numbers in a letter are no points. */
const LEAST_LINES = 20;
const NUMBER = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i;
/** A cell of a line of points: a number, nothing, or what programs write for no value. */
const isCell = (cell: string): boolean => cell === '' || NUMBER.test(cell) || /^-?nan$/i.test(cell);
/** The byte order mark of UTF-8, also as it looks when its bytes are read one by one. */
const MARK = /^(?:\uFEFF|\u00EF\u00BB\u00BF)/;
/** The signs of a comment, which often stand before a header. */
const COMMENT = /^(?:\/\/|[#%])\s*/;
/** Columns of the places from which photographs were taken, and how the camera was turned: no ground. */
const CAMERA = /^(?:omega|phi|kappa|yaw|pitch|roll|label|image|imagename|filename|photo)$/i;
const FEET = /[^a-z](?:us)?[- ]?(?:survey[- ]?)?s?(?:ft|feet|foot)(?:[- ]?us)?(?![a-z])/i;
/** A line drawn under a header. */
const RULE = /^[-=+|_*#~\s]+$/;

interface Layout {
  readonly columns: Columns;
  readonly names: readonly string[];
  /** How many columns a line has. */
  readonly width: number;
  /** The lines of points in the piece that was looked at. */
  readonly lines: number;
  readonly split: (line: string) => string[];
}

const plain = (line: string): string => line.replace(MARK, '').trim().replace(COMMENT, '');

/** Parts a line. Empty cells keep their place. */
function cellsBy(separator: string | RegExp, isComma: boolean): Layout['split'] {
  return (line) =>
    plain(line)
      .split(separator)
      .map((cell) => {
        const own = cell.trim().replace(/^"(.*)"$/, '$1');
        return isComma ? own.replace(',', '.') : own;
      });
}

/** The ways to part a line, the surest first. A comma parts numbers only where nothing else does. */
const SPLITS = [
  cellsBy(';', true),
  cellsBy('\t', true),
  cellsBy(',', false),
  cellsBy(/\s+/, true),
] as const;

/** How many cells there are up to the last that is not empty. */
const filled = (cells: readonly string[]): number =>
  cells.reduce((count, cell, i) => (cell === '' ? count : i + 1), 0);

/**
 * How the lines of `head` are laid out; null when they are no points, or when nothing says surely which columns
 * are the coordinates: a wrong one would be a wrong ground without a word.
 */
function layoutOf(head: string): Layout | null {
  // The last line of the piece may be cut.
  const all = head.split(/\r\n|\n|\r/);
  const lines = all.slice(0, Math.max(1, all.length - 1)).filter((line) => line.trim() !== '');
  for (const split of SPLITS) {
    const isPoint = (line: string): boolean =>
      split(line).filter((cell) => NUMBER.test(cell)).length >= 3;
    const first = lines.slice(0, HEAD_LINES).findIndex(isPoint);
    if (first < 0) continue;
    const body = lines.slice(first).map(split);
    // Text among the points, as the name of a photograph or a code, is another kind of list.
    if (!body.every((cells) => cells.every(isCell))) return null;
    const width = Math.max(...body.map(filled));
    const widest = Math.max(...body.map((cells) => cells.length));
    // A line with the number of points may stand between the names and the points.
    const above = lines
      .slice(0, first)
      .filter(
        (line) =>
          !RULE.test(line.replace(MARK, '')) && plain(line) !== '' && !split(line).every(isCell),
      );
    const header = above.at(-1);
    // A line such as `units: feet` above the names.
    if (above.slice(0, -1).some((line) => FEET.test(line))) return null;
    const rest = { width, lines: body.length, split };
    if (header !== undefined) {
      const names = split(header);
      if (names.some((name) => CAMERA.test(name))) return null;
      const known = columnsOf(names);
      if (filled(names) === width || names.length === widest) {
        const height = known === null ? '' : (names[known[2]] ?? '');
        // The unit of the heights is that of the coordinate system everywhere else.
        if (known === null || FEET.test(height)) return null;
        return { columns: known, names, ...rest };
      }
      // Names that do not fit the numbers; only a title in a comment says nothing of them.
      const isNames = hasPlace(header.split(/[^\p{L}]+/u)) || FEET.test(header);
      if (isNames || (width > 3 && !COMMENT.test(header.replace(MARK, '').trim()))) return null;
    }
    if (body.some((cells) => filled(cells) !== width)) return null;
    return { columns: [0, 1, 2, -1], names: [], ...rest };
  }
  return null;
}

/** The names in a header, whatever parts them; a unit in brackets belongs to its name. */
const namesIn = (line: string): string[] => plain(line).split(/\s*[;,\t]\s*|\s+(?![([])/);

/** The text of the first bytes of a file: UTF-8, or the letters of Windows in Greece. */
function textOf(bytes: Buffer): string {
  // The end of the piece may cut a letter in two.
  const text = bytes.toString('utf8');
  return text.slice(0, -4).includes('\uFFFD')
    ? new TextDecoder('windows-1253').decode(bytes)
    : text;
}

const headOf = (file: Bytes): string => textOf(file.read(0, Math.min(HEAD_BYTES, file.length)));

/**
 * Whether the third column of the table in `file` is the height, in the unit of its system: GDAL takes it for one
 * in a table in even rows, whatever its header says.
 */
export function isThirdHeight(file: Bytes): boolean {
  const lines = headOf(file)
    .split(/\r\n|\n|\r/)
    .slice(0, HEAD_LINES);
  const header = lines.find((line) => hasPlace(namesIn(line)));
  if (header === undefined) return true;
  const heights = heightsAmong(namesIn(header));
  return heights.length === 1 && heights[0] === 2 && !FEET.test(header);
}

/** Columns that only a cloud of points has: a list of measured points has no colours. */
const CLOUD = /^(?:r|g|b|red|green|blue|intensity|nx|ny|nz|confidence)$/i;

/** Whether the table in `file` is a cloud of points, by the names of its columns. */
export function isCloudTable(file: Bytes): boolean {
  const names = layoutOf(headOf(file))?.names ?? [];
  return names.some((name) => CLOUD.test(name));
}

/** What `bytes`, the first of a text file, hold: many points, and whether more is said of each than its place. */
export function pointsInText(bytes: Buffer): 'plain' | 'described' | null {
  const layout = layoutOf(textOf(bytes));
  if (layout === null || layout.lines < LEAST_LINES) return null;
  return layout.width > 3 ? 'described' : 'plain';
}

/** Reads the points of a text file. A line with an empty coordinate is no point. */
export async function readTextPoints(file: Bytes, add: AddPoint): Promise<void> {
  const layout = layoutOf(headOf(file));
  if (layout === null) throw damaged('no points');
  const {
    columns: [x, y, z, kind],
    split,
  } = layout;
  let [read, bad, seen] = [0, 0, 0];
  await eachLine(file, 0, (line) => {
    seen += 1;
    if (line.trim() === '') return true;
    const cells = split(line);
    const [east = '', north = '', up = ''] = [x, y, z].map((column) => cells[column] ?? '');
    if (east === '' || north === '' || up === '') return true;
    const point = [Number(east), Number(north), Number(up)] as const;
    if (point.some(Number.isNaN)) {
      if (seen > HEAD_LINES && !/nan/i.test(line)) bad += 1;
      return true;
    }
    read += 1;
    add(...point, kind < 0 ? UNSORTED : Number(cells[kind] ?? ''));
    return true;
  });
  if (bad > read * MOST_BAD) throw damaged('lines that are no points');
}
