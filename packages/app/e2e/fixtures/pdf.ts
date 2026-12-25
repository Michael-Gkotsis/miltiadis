/**
 * The lines on the pages of a PDF that the application saved, in millimetres of paper.
 *
 * @remarks
 * Owns: unpacking the pages and following the few operators that place a line: `q`, `Q`, `cm`, `m`, `l`.
 * Does not own: what a journey expects of the lines.
 * Runs in: Node 24 (Playwright's runner).
 *
 * It reads what Chromium writes, not every PDF: pages in the order of the file, their content in one packed
 * stream each.
 */
import { inflateSync } from 'node:zlib';

const MM_PER_POINT = 25.4 / 72;

/** A path of straight lines. UNITS: mm from the left and the lower edge of the paper. */
export type PaperLine = readonly (readonly [x: number, y: number])[];

export interface PdfPage {
  /** UNITS: mm. */
  readonly width: number;
  readonly height: number;
  readonly lines: readonly PaperLine[];
}

type Matrix = readonly [number, number, number, number, number, number];
const START: Matrix = [MM_PER_POINT, 0, 0, MM_PER_POINT, 0, 0];

const times = ([a, b, c, d, e, f]: Matrix, [g, h, i, j, k, l]: Matrix): Matrix => [
  ...([a * g + b * i, a * h + b * j, c * g + d * i, c * h + d * j] as const),
  ...([e * g + f * i + k, e * h + f * j + l] as const),
];

function linesOf(content: string): PaperLine[] {
  const lines: (readonly [number, number])[][] = [];
  const kept: Matrix[] = [];
  let matrix = START;
  for (const row of content.split('\n')) {
    const words = row.split(' ');
    const operator = words.pop();
    const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0] = words.map(Number);
    if (operator === 'q') kept.push(matrix);
    else if (operator === 'Q') matrix = kept.pop() ?? START;
    else if (operator === 'cm') matrix = times([a, b, c, d, e, f], matrix);
    else if (operator === 'm' || operator === 'l') {
      const [, , , , x, y] = times([1, 0, 0, 1, a, b], matrix);
      if (operator === 'm') lines.push([]);
      lines.at(-1)?.push([x, y]);
    }
  }
  return lines;
}

export function pagesOf(pdf: Buffer): readonly PdfPage[] {
  const text = pdf.toString('latin1');
  const objectAt = (id: string): number => text.search(new RegExp(`(?<![0-9])${id} 0 obj`));
  return [...text.matchAll(/<<\/Type \/Page\b[\s\S]*?endobj/g)].map(([page]) => {
    const [, width = '', height = ''] = /\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(page) ?? [];
    const [, content = ''] = /\/Contents (\d+) 0 R/.exec(page) ?? [];
    const from = text.indexOf('stream\n', objectAt(content)) + 'stream\n'.length;
    const packed = pdf.subarray(from, text.indexOf('endstream', from));
    return {
      width: Number(width) * MM_PER_POINT,
      height: Number(height) * MM_PER_POINT,
      lines: linesOf(inflateSync(packed).toString('latin1')),
    };
  });
}
