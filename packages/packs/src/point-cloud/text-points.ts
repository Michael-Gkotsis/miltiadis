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
import { columnsOf, damaged, eachLine, type Columns } from './records.ts';

/** Lines before the points that may be a header. */
const HEAD_LINES = 20;
/** The part of the lines that may be no point. */
const MOST_BAD = 0.001;
const HEAD_BYTES = 64 * 1024;
/** Lines that a file ending in `.txt` needs: a few numbers in a letter are no points. */
const LEAST_LINES = 20;
const NUMBER = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i;

interface Layout {
  readonly columns: Columns;
  readonly names: readonly string[];
  /** How many columns a line has. */
  readonly width: number;
  /** The lines of points in the piece that was looked at. */
  readonly lines: number;
  readonly split: (line: string) => string[];
}

/** Takes the signs of a comment from a header, and the separators that end a line. */
const plain = (line: string): string => line.trim().replace(/^(?:\/\/|#)\s*/, '');

/** Empty cells keep their place, but for those at the end of a line. */
function cellsBy(separator: string | RegExp, isComma: boolean): Layout['split'] {
  return (line) => {
    const cells = plain(line)
      .split(separator)
      .map((cell) => {
        const own = cell.trim().replace(/^"(.*)"$/, '$1');
        return isComma ? own.replace(',', '.') : own;
      });
    while (cells.length > 0 && cells.at(-1) === '') cells.pop();
    return cells;
  };
}

/** The ways to part a line, the surest first. A comma parts numbers only where nothing else does. */
const SPLITS = [
  cellsBy(';', true),
  cellsBy('\t', true),
  cellsBy(',', false),
  cellsBy(/\s+/, true),
] as const;

/** How the lines of `head` are laid out; null when they are no points, or when their columns are not known. */
function layoutOf(head: string): Layout | null {
  // The last line of the piece may be cut.
  const all = head.split(/\r\n|\n|\r/);
  const lines = all.slice(0, Math.max(1, all.length - 1)).filter((line) => line.trim() !== '');
  const isCell = (cell: string): boolean => cell === '' || NUMBER.test(cell);
  for (const split of SPLITS) {
    // A name may stand in a line of points, never only names: that is the header.
    const isPoint = (line: string): boolean => {
      const cells = split(line);
      return cells.length >= 3 && cells.filter((cell) => NUMBER.test(cell)).length >= 3;
    };
    const first = lines.slice(0, HEAD_LINES).findIndex(isPoint);
    if (first < 0) continue;
    const body = lines.slice(first).map(split);
    const width = Math.max(...body.map((cells) => cells.length));
    const names = first === 0 ? [] : split(lines[first - 1] ?? '');
    const isHeader = names.some((name) => /[a-z\u0370-\u03ff]/i.test(name));
    const known = columnsOf(names);
    const rest = { width, lines: body.length, split };
    if (isHeader && names.length === width) {
      // Names that say nothing of a height: any column could be it.
      return known === null ? null : { columns: known, names, ...rest };
    }
    // Names that do not fit the numbers below them cannot be told apart.
    if (known !== null && isHeader) return null;
    if (!body.every((cells) => cells.length === width && cells.every(isCell))) return null;
    return { columns: [0, 1, 2, -1], names: [], ...rest };
  }
  return null;
}

const headOf = (file: Bytes): string =>
  file.read(0, Math.min(HEAD_BYTES, file.length)).toString('latin1');

/** Columns that only a cloud of points has: a list of measured points has no colours. */
const CLOUD = /^(?:r|g|b|red|green|blue|intensity|nx|ny|nz|confidence)$/i;

/** Whether the table in `file` is a cloud of points, by the names of its columns. */
export function isCloudTable(file: Bytes): boolean {
  const names = layoutOf(headOf(file))?.names ?? [];
  return names.some((name) => CLOUD.test(name));
}

/** What `head`, the first bytes of a text file, holds: many points, and whether more is said of each than its place. */
export function pointsInText(head: string): 'plain' | 'described' | null {
  const layout = layoutOf(head);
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
