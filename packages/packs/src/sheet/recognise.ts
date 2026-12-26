/**
 * What a file that a planner offers as a map sheet is, by its first bytes (M15-T04).
 *
 * @remarks
 * Owns: `recogniseSheet`, and `SheetHead`, how many bytes it wants to see.
 * Does not own: reading the file, or what is said to the planner.
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * SECURITY: the name of a file is never believed. Its format decides which reader of GDAL opens it, and no
 * other one may, so a text file that is called `map.png` cannot make GDAL follow what stands in it.
 */
import type { MapSheet } from '@miltiadis/domain';

/** What a sheet can be made from. */
export type SheetFormat = MapSheet['file']['format'];

/** An archive of map tiles that GDAL cannot read as a picture: its tiles are copied first (`gather-sheet.ts`). */
export type TileArchiveFormat = 'pmtiles';

/** A drawing whose program has to save it as PDF first, or nothing that is known. */
export type NoSheet = 'coreldraw' | 'opendocument' | 'unknown';

/** The bytes from the start of a file that `recogniseSheet` looks at. */
export const SHEET_HEAD_BYTES = 1024;

/** The readers of GDAL that may open each format. A PDF is drawn by the application itself. */
export const SHEET_DRIVERS: Readonly<Record<Exclude<SheetFormat, 'pdf'>, string>> = {
  png: 'PNG',
  jpeg: 'JPEG',
  tiff: 'GTiff',
  bmp: 'BMP',
  webp: 'WEBP',
  tiles: 'MBTiles',
};

/** What `head`, the start of a file, belongs to. */
export function recogniseSheet(head: Uint8Array): SheetFormat | TileArchiveFormat | NoSheet {
  const text = Buffer.from(head.buffer, head.byteOffset, head.byteLength).toString('latin1');
  // Programs may write a few bytes before the mark of a PDF, and readers accept them.
  if (text.includes('%PDF-')) return 'pdf';
  if (text.startsWith('\x89PNG\r\n\x1a\n')) return 'png';
  if (text.startsWith('\xff\xd8\xff')) return 'jpeg';
  // TIFF and BigTIFF, in either order of bytes.
  if (/^(?:II[*+]\0|MM\0[*+])/.test(text)) return 'tiff';
  if (text.startsWith('RIFF')) {
    const form = text.slice(8, 12);
    if (form === 'WEBP') return 'webp';
    if (/^CDR/i.test(form)) return 'coreldraw';
  }
  if (text.startsWith('BM')) return 'bmp';
  if (text.startsWith('SQLite format 3\0')) return 'tiles';
  // Version 3 with tiles of PNG, JPEG or WebP; one with shapes has no picture.
  if (/^PMTiles\x03[^]{91}[\x02-\x04]/.test(text)) return 'pmtiles';
  if (text.startsWith('PK')) {
    if (/opendocument\.(?:graphics|image|presentation)/.test(text)) return 'opendocument';
    // CorelDRAW since version X4 writes a zip.
    if (/corel|riffdata\.cdr|content\/root\.dat/i.test(text)) return 'coreldraw';
  }
  return text.includes('urn:oasis:names:tc:opendocument') ? 'opendocument' : 'unknown';
}
