/**
 * Cuts the lines of a GeoPackage into short pieces, so that GDAL writes their tiles fast.
 *
 * @remarks
 * Owns: the pieces of a line, in the binary geometry of a GeoPackage, and the tables around them.
 * Does not own: which lines are cut (`large-areas.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * GDAL clips a whole line again for every tile it meets, and a contour of flat ground has tens of
 * thousands of points. Two pieces share the point between them, so the drawn line stays whole.
 */
import { copyFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { InvariantError } from '@miltiadis/domain';

/** The most points of a piece. */
const PIECE_POINTS = 256;

const WKB_LINE = 2;
const WKB_MULTI_LINE = 5;
/** The bytes of the bounding box in a geometry's header, by the code in its flags. */
const ENVELOPE_BYTES = [0, 32, 48, 48, 64];
/** Byte order, geometry type and number of points. */
const LINE_HEAD_BYTES = 9;

/** `"name"` for SQL. */
const quoted = (name: string): string => `"${name.replaceAll('"', '""')}"`;

/** The lines in the binary geometry `blob`, each cut into pieces that are geometries of their own. */
export function cutLine(blob: Uint8Array): Uint8Array[] {
  const view = new DataView(blob.buffer, blob.byteOffset, blob.byteLength);
  const flags = view.getUint8(3);
  const isLittle = (flags & 1) === 1;
  const srsId = view.getInt32(4, isLittle);
  let at = 8 + (ENVELOPE_BYTES[(flags >> 1) & 7] ?? 0);
  const pieces: Uint8Array[] = [];

  const readLine = (): void => {
    const little = view.getUint8(at) === 1;
    const type = view.getUint32(at + 1, little);
    const flat = type % 1000;
    const dimensions = 2 + ([0, 1, 1, 2][Math.floor(type / 1000)] ?? 0);
    if (flat === WKB_MULTI_LINE) {
      const parts = view.getUint32(at + 5, little);
      at += LINE_HEAD_BYTES;
      for (let i = 0; i < parts; i += 1) readLine();
      return;
    }
    if (flat !== WKB_LINE) throw new InvariantError('packs.not-a-line', { data: { type } });
    const points = view.getUint32(at + 5, little);
    const from = at + LINE_HEAD_BYTES;
    const pointBytes = dimensions * 8;
    for (let first = 0; first === 0 || first < points - 1; first += PIECE_POINTS - 1) {
      const count = Math.min(PIECE_POINTS, points - first);
      const piece = new Uint8Array(8 + LINE_HEAD_BYTES + count * pointBytes);
      const out = new DataView(piece.buffer);
      piece.set([0x47, 0x50, 0, isLittle ? 1 : 0]);
      out.setInt32(4, srsId, isLittle);
      out.setUint8(8, little ? 1 : 0);
      out.setUint32(9, type, little);
      out.setUint32(13, count, little);
      const start = from + first * pointBytes;
      piece.set(blob.subarray(start, start + count * pointBytes), 8 + LINE_HEAD_BYTES);
      pieces.push(piece);
    }
    at = from + points * pointBytes;
  };
  readLine();
  return pieces;
}

/** Writes `target`: the GeoPackage `source` with every line of `layers` in short pieces. */
export function cutLines(source: string, target: string, layers: readonly string[]): void {
  copyFileSync(source, target);
  const db = new DatabaseSync(target);
  try {
    // A copy that a crash leaves half done is made again from the start.
    db.exec('PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF; BEGIN');
    // The spatial index is kept by triggers that call functions of GDAL; nothing asks for it here.
    const triggers = db.prepare(`SELECT name FROM sqlite_master WHERE type = 'trigger'`).all();
    for (const { name } of triggers) db.exec(`DROP TRIGGER ${quoted(String(name))}`);
    db.exec(`DELETE FROM gpkg_extensions WHERE extension_name = 'gpkg_rtree_index'`);
    for (const layer of layers) {
      const table = quoted(layer);
      const last = Number(db.prepare(`SELECT max(fid) AS fid FROM ${table}`).get()?.['fid'] ?? 0);
      const insert = db.prepare(`INSERT INTO ${table} (elev_m, geom) VALUES (?, ?)`);
      const lines = db.prepare(
        `SELECT elev_m, geom FROM ${table} WHERE fid <= ? AND geom IS NOT NULL ORDER BY fid`,
      );
      for (const { elev_m: height, geom } of lines.iterate(last)) {
        if (!(geom instanceof Uint8Array)) throw new InvariantError('packs.no-geometry');
        for (const piece of cutLine(geom)) insert.run(height ?? null, piece);
      }
      db.prepare(`DELETE FROM ${table} WHERE fid <= ?`).run(last);
      db.prepare(
        `UPDATE gpkg_ogr_contents SET feature_count = (SELECT count(*) FROM ${table}) WHERE table_name = ?`,
      ).run(layer);
    }
    db.exec('COMMIT');
  } finally {
    db.close();
  }
}
