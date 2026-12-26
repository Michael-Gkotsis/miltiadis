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

/** Lines before the points that may be a header, and lines by which the layout is known. */
const HEAD_LINES = 20;
/** The part of the lines that may be no point. */
const MOST_BAD = 0.001;
const HEAD_BYTES = 64 * 1024;
const NUMBER = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i;
const BLANK = /[\s;]+/;
const ANY = /[\s;,]+/;

interface Layout {
  readonly columns: Columns;
  readonly names: readonly string[];
  readonly split: (line: string) => string[];
}

/** How the lines of `head` are laid out; null when they are no points. */
function layoutOf(head: string): Layout | null {
  const lines = head.split(/\r\n|\n|\r/).filter((line) => line.trim() !== '');
  const plain = (line: string): string => line.trim().replace(/^(?:\/\/|#)\s*/, '');
  // `1,5 2,5 3,5`: the commas are decimal, as something else parts the numbers.
  const withCommas = (line: string): string[] =>
    plain(line)
      .split(BLANK)
      .map((part) => part.replace(',', '.'));
  const withPoints = (line: string): string[] => plain(line).split(ANY);
  const isPoint = (parts: readonly string[]): boolean =>
    parts.length >= 3 && parts.slice(0, 3).every((part) => NUMBER.test(part));
  for (const split of [withCommas, withPoints]) {
    const first = lines.slice(0, HEAD_LINES).findIndex((line) => isPoint(split(line)));
    if (first < 0) continue;
    // The last line of the piece may be cut.
    const body = lines.slice(first, -1);
    if (body.some((line) => !isPoint(split(line)))) continue;
    const names = first === 0 ? [] : withPoints(lines[first - 1] ?? '');
    return { columns: columnsOf(names) ?? [0, 1, 2, -1], names, split };
  }
  return null;
}

const headOf = (file: Bytes): string =>
  file.read(0, Math.min(HEAD_BYTES, file.length)).toString('latin1');

/** Columns that only a cloud of points has: a list of measured points has no colours. */
const CLOUD = /^"?(?:r|g|b|red|green|blue|intensity|nx|ny|nz|class|classification|confidence)"?$/i;

/** Whether the table in `file` is a cloud of points, by the names of its columns. */
export function isCloudTable(file: Bytes): boolean {
  const names = layoutOf(headOf(file))?.names ?? [];
  return columnsOf(names) !== null && names.some((name) => CLOUD.test(name));
}

/** Reads the points of a text file. */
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
    const parts = split(line);
    const numbers = [x, y, z].map((column) => Number(parts[column] ?? 'none'));
    const [east = NaN, north = NaN, up = NaN] = numbers;
    if (Number.isNaN(east + north + up)) {
      if (seen > HEAD_LINES) bad += 1;
      return true;
    }
    read += 1;
    add(east, north, up, kind < 0 ? UNSORTED : Number(parts[kind]));
    return true;
  });
  if (bad > read * MOST_BAD) throw damaged('lines that are no points');
}
