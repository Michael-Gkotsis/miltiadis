import { brotliDecompressSync } from 'node:zlib';

/*
 * The character map of a WOFF2 font, for the glyph-coverage test (WOFF 2.0, W3C; OpenType `cmap`).
 * The tables of a WOFF2 file are one Brotli stream, and `cmap` is stored in it untransformed.
 */

/** Indexes of the known table tags that matter here. */
const CMAP = 0;
const GLYF = 10;
const LOCA = 11;
const OTHER_TAG = 63;

/** The `cmap` table of a WOFF2 file that holds one font. */
function cmapTable(font: Buffer): Buffer {
  if (font.toString('latin1', 0, 4) !== 'wOF2' || font.toString('latin1', 4, 8) === 'ttcf') {
    throw new Error('not a WOFF2 file of one font');
  }
  let at = 48;
  const byte = (): number => font.readUInt8(at++);
  const base128 = (): number => {
    let value = 0;
    let part: number;
    do {
      part = byte();
      value = value * 128 + (part & 0x7f);
    } while (part >= 0x80);
    return value;
  };
  let offset = 0;
  let cmap: { offset: number; length: number } | undefined;
  for (let table = font.readUInt16BE(12); table > 0; table--) {
    const flags = byte();
    const tag = flags & 0x3f;
    if (tag === OTHER_TAG) at += 4;
    const version = flags >> 6;
    const originalLength = base128();
    // For `glyf` and `loca` version 3 means "as it was"; for every other table version 0 does.
    const isTransformed = tag === GLYF || tag === LOCA ? version !== 3 : version !== 0;
    const length = isTransformed ? base128() : originalLength;
    if (tag === CMAP) cmap = { offset, length };
    offset += length;
  }
  if (cmap === undefined) throw new Error('the font has no cmap table');
  const tables = brotliDecompressSync(font.subarray(at, at + font.readUInt32BE(20)));
  return tables.subarray(cmap.offset, cmap.offset + cmap.length);
}

/** Format 4: segments over the Basic Multilingual Plane. */
function addSegments(subtable: Buffer, found: Set<number>): void {
  const segments = subtable.readUInt16BE(6) / 2;
  const ends = 14;
  const starts = ends + segments * 2 + 2;
  const deltas = starts + segments * 2;
  const rangeOffsets = deltas + segments * 2;
  for (let i = 0; i < segments; i++) {
    const end = subtable.readUInt16BE(ends + i * 2);
    const start = subtable.readUInt16BE(starts + i * 2);
    const delta = subtable.readUInt16BE(deltas + i * 2);
    const rangeAt = rangeOffsets + i * 2;
    const rangeOffset = subtable.readUInt16BE(rangeAt);
    for (let code = start; code <= end && code !== 0xffff; code++) {
      const stored =
        rangeOffset === 0
          ? code
          : subtable.readUInt16BE(rangeAt + rangeOffset + (code - start) * 2);
      // Glyph 0 is "no glyph"; a zero in the glyph array stays zero whatever the delta.
      const glyph = rangeOffset !== 0 && stored === 0 ? 0 : (stored + delta) & 0xffff;
      if (glyph !== 0) found.add(code);
    }
  }
}

/** Format 12: groups of consecutive code points over all planes. */
function addGroups(subtable: Buffer, found: Set<number>): void {
  for (let i = 0; i < subtable.readUInt32BE(12); i++) {
    const at = 16 + i * 12;
    const start = subtable.readUInt32BE(at);
    const firstGlyph = subtable.readUInt32BE(at + 8);
    for (let code = start; code <= subtable.readUInt32BE(at + 4); code++) {
      if (firstGlyph + (code - start) !== 0) found.add(code);
    }
  }
}

/** The code points a WOFF2 font has a glyph for, by its Unicode subtables. */
export function codePointsOfWoff2(font: Buffer): Set<number> {
  const cmap = cmapTable(font);
  const found = new Set<number>();
  for (let i = 0; i < cmap.readUInt16BE(2); i++) {
    const subtable = cmap.subarray(cmap.readUInt32BE(4 + i * 8 + 4));
    const platform = cmap.readUInt16BE(4 + i * 8);
    // Unicode (0) and Windows (3) records name the same subtables; others are not Unicode.
    if (platform !== 0 && platform !== 3) continue;
    const format = subtable.readUInt16BE(0);
    if (format === 4) addSegments(subtable, found);
    else if (format === 12) addGroups(subtable, found);
  }
  return found;
}
