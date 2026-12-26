/**
 * The two large map sheets of `pnpm bench`, made anew for each run (M1 plan 5.6): a page of A0 full of lines
 * and words, and a picture of 64 megapixels. They show no real ground.
 *
 * @remarks
 * Owns: writing both files. The same bytes every time.
 * Does not own: what is measured of them (`../specs/bench/sheets.bench.ts`).
 * Runs in: Node 24 (Playwright's runner).
 */
import { writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

/** UNITS: points of 1/72 inch: 841 by 1189 mm. */
export const A0 = { width: 2384, height: 3370 } as const;
/** As many contours, each of so many short pieces, as a dense sheet at 1:50 000 has. */
const CONTOURS = 900;
const PIECES = 280;
const WORDS = 4000;

/** Writes a page of A0 with about 250,000 pieces of lines and 4,000 words. */
export function writeLargePdf(path: string): void {
  const rows: string[] = ['0.4 w'];
  for (let i = 0; i < CONTOURS; i += 1) {
    rows.push(`${(0.3 + (i % 5) / 10).toFixed(1)} 0.3 0.1 RG`);
    for (let j = 0; j <= PIECES; j += 1) {
      const x = (A0.width * j) / PIECES;
      const wave = 40 * Math.sin(j / 9 + i / 30) + 15 * Math.sin(j / 2.3 + i);
      const y = (A0.height * i) / CONTOURS + wave;
      rows.push(`${x.toFixed(1)} ${y.toFixed(1)} ${j === 0 ? 'm' : 'l'}`);
    }
    rows.push('S');
  }
  rows.push('BT /F1 7 Tf');
  for (let i = 0; i < WORDS; i += 1) {
    const [x, y] = [(i * 197) % A0.width, (i * 331) % A0.height];
    rows.push(`1 0 0 1 ${String(x)} ${String(y)} Tm (Height ${String(i)}) Tj`);
  }
  rows.push('ET');
  const content = deflateSync(rows.join('\n'));
  const box = `/MediaBox [0 0 ${String(A0.width)} ${String(A0.height)}]`;
  const objects = [
    '<</Type /Catalog /Pages 2 0 R>>',
    '<</Type /Pages /Kids [3 0 R] /Count 1>>',
    `<</Type /Page /Parent 2 0 R ${box} /Contents 4 0 R /Resources <</Font <</F1 5 0 R>>>>>>`,
    `<</Filter /FlateDecode /Length ${String(content.length)}>>\nstream\n${content.toString('latin1')}\nendstream`,
    '<</Type /Font /Subtype /Type1 /BaseFont /Helvetica>>',
  ];
  let text = '%PDF-1.7\n';
  const starts = objects.map((object, i) => {
    const start = text.length;
    text += `${String(i + 1)} 0 obj\n${object}\nendobj\n`;
    return `${String(start).padStart(10, '0')} 00000 n \n`;
  });
  const table = text.length;
  text += `xref\n0 ${String(objects.length + 1)}\n0000000000 65535 f \n${starts.join('')}`;
  text += `trailer\n<</Size ${String(objects.length + 1)} /Root 1 0 R>>\nstartxref\n${String(table)}\n%%EOF\n`;
  writeFileSync(path, Buffer.from(text, 'latin1'));
}

/** UNITS: pixels. */
const SIDE = 8000;

function chunk(kind: string, data: Uint8Array): Buffer {
  const body = Buffer.concat([Buffer.from(kind, 'latin1'), data]);
  const [size, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
  size.writeUInt32BE(data.length);
  sum.writeUInt32BE(crc32(body));
  return Buffer.concat([size, body, sum]);
}

/**
 * Writes a picture of 8000 by 8000 pixels with lines and shaded ground, and beside it a world file that puts
 * its upper left corner on `corner` with 5 m to a pixel.
 */
export function writeLargePng(path: string, [east, north]: readonly [number, number]): void {
  const row = SIDE * 3 + 1;
  const pixels = Buffer.alloc(row * SIDE);
  for (let y = 0; y < SIDE; y += 1) {
    for (let x = 0; x < SIDE; x += 1) {
      const height = Math.sin(x / 210) + Math.cos(y / 170) + Math.sin((x + y) / 90) / 3;
      const isLine = Math.abs(height * 12 - Math.round(height * 12)) < 0.06 || x % 200 === 0;
      const shade = isLine ? 90 : 200 + Math.round(18 * height);
      const at = y * row + 1 + x * 3;
      pixels[at] = shade;
      pixels[at + 1] = shade;
      pixels[at + 2] = shade - 30;
    }
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(SIDE, 0);
  head.writeUInt32BE(SIDE, 4);
  head.set([8, 2], 8);
  const mark = Buffer.from('\x89PNG\r\n\x1a\n', 'latin1');
  const parts = [chunk('IHDR', head), chunk('IDAT', deflateSync(pixels, { level: 1 }))];
  writeFileSync(path, Buffer.concat([mark, ...parts, chunk('IEND', new Uint8Array())]));
  const world = [5, 0, 0, -5, east + 2.5, north - 2.5].join('\n');
  writeFileSync(path.replace(/\.png$/, '.pgw'), `${world}\n`);
}
