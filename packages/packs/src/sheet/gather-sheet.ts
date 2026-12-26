/**
 * Puts the files of a map sheet together into one that GDAL reads (M15-T11).
 *
 * @remarks
 * Owns: `gatherSheet`: map tiles from a folder or a PMTiles archive into an MBTiles file, and the pieces of a
 * cut sheet into one picture.
 * Does not own: which files belong together (`sheet-folder.ts`), or reading what comes out (`read-sheet.ts`),
 * which then is as for any other file.
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * Tiles are copied as they are. MBTiles is the one container of map tiles that GDAL reads as a picture.
 *
 * SECURITY: a tile is taken only when it begins as a PNG, JPEG or WebP does. What an archive says of itself is
 * not believed: how many tiles it names, how large they are and what its directories unpack to have limits, so
 * that a small file fills neither the memory nor the disk.
 */
import { createHash } from 'node:crypto';
import { rmSync, statSync, writeFileSync } from 'node:fs';
import { open, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { gunzipSync } from 'node:zlib';
import {
  DataError,
  err,
  ok,
  UserError,
  type MapSheet,
  type PackManifest,
  type Result,
} from '@miltiadis/domain';
import {
  Compression,
  PMTiles,
  readVarint,
  SharedPromiseCache,
  tileIdToZxy,
  type DecompressFunc,
  type Header,
  type Source,
} from 'pmtiles';
import * as z from 'zod/mini';
import { plainPictures } from '../from-files/gather-rasters.ts';
import { pictureChanges } from '../from-files/inspect.ts';
import type { GdalRunner } from '../gdal/runner.ts';
import { NodeFileSource } from '../pmtiles/node-file-source.ts';
import { mercatorBounds } from '../raster/mercator.ts';
import { MOST_PIXELS } from './read-sheet.ts';
import { recogniseSheet, SHEET_DRIVERS, SHEET_HEAD_BYTES } from './recognise.ts';
import {
  findSheetFolder,
  inOrder,
  MOST_TILES,
  MOST_ZOOM,
  type FolderTile,
  type SheetPiece,
} from './sheet-folder.ts';
import { sheetVrt, type SheetPart, type VrtPlace } from './sheet-files.ts';

/** One file made of many. */
export interface GatheredSheet {
  readonly path: string;
  readonly format: 'tiles' | 'tiff';
  /** Its own size. */
  readonly bytes: number;
  /** For tiles: what they hold, however this version writes their container. Null: as the file itself. */
  readonly source: Pick<MapSheet['file'], 'bytes' | 'sha256'> | null;
}

/** The parallels between which the open pack lies. */
export type NearPack = Pick<PackManifest['extentE7'], 'minLatE7' | 'maxLatE7'>;

type Gathered = Promise<Result<GatheredSheet, UserError | DataError>>;

const invalid = (field: string): Result<never, DataError> =>
  err(new DataError('sheet.unusable', { field }));

/** How deep the directories of an archive may go, as in the reader. */
const MOST_DEPTH = 3;
/** A tile of 1,024 pixels without loss has at most 4 MiB. */
const MOST_TILE_BYTES = 8 * 1024 * 1024;
/** What all tiles have together: as many as are taken, of 32 KiB each. */
const MOST_SET_BYTES = 8 * 1024 ** 3;
/** The directories that are kept unpacked at a time: those on the way to a tile, and a few more. */
const MOST_DIRECTORIES = 8;
/** An entry of a directory has four numbers of at least a byte. */
const LEAST_ENTRY_BYTES = 4;
const TILE_FORMATS = new Set(['png', 'jpeg', 'webp']);

/** A tile with its bytes. */
interface ReadTile extends Omit<FolderTile, 'path'> {
  readonly bytes: Uint8Array;
}

async function* readFolder(tiles: readonly FolderTile[]): AsyncGenerator<ReadTile> {
  for (const { path, ...place } of tiles) yield { ...place, bytes: await readFile(path) };
}

const damaged = (): DataError => new DataError('sheet.unusable', { field: 'file' });

/** Unpacks `bytes`, to no more than a tile may have. */
const unpack: DecompressFunc = (bytes, compression) => {
  if (compression === Compression.None || compression === Compression.Unknown)
    return Promise.resolve(bytes);
  if (compression !== Compression.Gzip) return Promise.reject(damaged());
  const out = gunzipSync(new Uint8Array(bytes), { maxOutputLength: MOST_TILE_BYTES });
  return Promise.resolve(new Uint8Array(out).buffer);
};

/** Unpacks a directory. The reader believes the number of entries at its start, so it is held against its size. */
const unpackDirectory: DecompressFunc = async (bytes, compression) => {
  const out = await unpack(bytes, compression);
  const entries = readVarint({ buf: new Uint8Array(out), pos: 0 });
  if (entries * LEAST_ENTRY_BYTES > out.byteLength || entries > MOST_TILES) throw damaged();
  return out;
};

/** `file` for the reader, without ranges that are longer than any part of an archive. */
const limited = (file: NodeFileSource): Source => ({
  getKey: () => file.getKey(),
  getBytes: (offset, length, signal) =>
    length > MOST_TILE_BYTES ? Promise.reject(damaged()) : file.getBytes(offset, length, signal),
});

/** The ids that a directory of an archive names, with those of the directories below it. */
async function* idsIn(
  source: Source,
  cache: SharedPromiseCache,
  header: Header,
  at: { readonly offset: number; readonly length: number; readonly depth: number },
): AsyncGenerator<number> {
  if (at.depth > MOST_DEPTH) throw damaged();
  for (const entry of await cache.getDirectory(source, at.offset, at.length, header)) {
    const { tileId, runLength, offset, length } = entry;
    if (runLength === 0) {
      const below = { offset: header.leafDirectoryOffset + offset, length, depth: at.depth + 1 };
      yield* idsIn(source, cache, header, below);
    } else for (let id = tileId; id < tileId + runLength; id += 1) yield id;
  }
}

/** The tiles of the archive at `path` in the order of their ids. */
async function* readArchive(path: string): AsyncGenerator<ReadTile> {
  const file = await NodeFileSource.open(path);
  try {
    const source = limited(file);
    const cache = new SharedPromiseCache(MOST_DIRECTORIES, false, unpackDirectory);
    const archive = new PMTiles(source, cache, unpack);
    const header = await archive.getHeader();
    const root = { offset: header.rootDirectoryOffset, length: header.rootDirectoryLength };
    let last = -1;
    for await (const id of idsIn(source, cache, header, { ...root, depth: 0 })) {
      // Ids only grow, which also ends the walk of a damaged directory.
      if (id <= last) throw damaged();
      last = id;
      const [zoom, column, row] = tileIdToZxy(id);
      if (zoom > MOST_ZOOM) return;
      const tile = await archive.getZxy(zoom, column, row);
      if (tile === undefined) throw damaged();
      yield { zoom, column, row, bytes: new Uint8Array(tile.data) };
    }
  } catch {
    // The reader raises errors of many kinds for bytes that are no archive.
    throw damaged();
  } finally {
    await file.close();
  }
}

/** The radius of the sphere on which map tiles are cut. UNITS: metres. */
const EARTH_M = 6_378_137;

const NO_RANGE = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };

type Range = typeof NO_RANGE;
const wider = (
  { minX, maxX, minY, maxY }: Range,
  { column, row }: Pick<ReadTile, 'column' | 'row'>,
) => ({
  minX: Math.min(minX, column),
  maxX: Math.max(maxX, column),
  minY: Math.min(minY, row),
  maxY: Math.max(maxY, row),
});

/** West, south, east and north of tiles. UNITS: degrees. */
function degreesOf(z: number, range: Range): [number, number, number, number] {
  const [west, south, east, north] = mercatorBounds({ z, ...range });
  const lon = (x: number): number => (x / EARTH_M) * (180 / Math.PI);
  const lat = (y: number): number => Math.atan(Math.sinh(y / EARTH_M)) * (180 / Math.PI);
  return [lon(west), lat(south), lon(east), lat(north)];
}

/**
 * `tiles` with rows from the north. Most programs do not say when rows count from the south, and read the
 * other way such tiles lie as far on the other side of the equator. So where only that puts them on the pack,
 * it is what was meant.
 */
function fromNorth(tiles: readonly FolderTile[], near: NearPack): readonly FolderTile[] {
  const zoom = tiles.at(-1)?.zoom ?? 0;
  const range = tiles.filter((tile) => tile.zoom === zoom).reduce(wider, NO_RANGE);
  const [, south, , north] = degreesOf(zoom, range);
  const isOnPack = (from: number, to: number): boolean =>
    from * 1e7 <= near.maxLatE7 && to * 1e7 >= near.minLatE7;
  if (isOnPack(south, north) || !isOnPack(-north, -south)) return tiles;
  return tiles.map((tile) => ({ ...tile, row: 2 ** tile.zoom - 1 - tile.row })).sort(inOrder);
}

/**
 * Writes `tiles`, of which the zooms only grow, into the MBTiles file `to`. The digest is of the tiles and
 * their places.
 */
async function writeTiles(
  tiles: AsyncIterable<ReadTile>,
  to: string,
  signal: AbortSignal,
): Gathered {
  rmSync(to, { force: true });
  const db = new DatabaseSync(to);
  const hash = createHash('sha256');
  let [count, bytes] = [0, 0];
  /** The deepest zoom so far: GDAL shows the box of its tiles. */
  let last = -1;
  let range = NO_RANGE;
  let format = '';
  try {
    // What a crash leaves half done is made again from the start.
    db.exec(`PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF; BEGIN;
      CREATE TABLE metadata (name TEXT, value TEXT);
      CREATE TABLE tiles (zoom_level INTEGER, tile_column INTEGER, tile_row INTEGER, tile_data BLOB);`);
    const add = db.prepare('INSERT INTO tiles VALUES (?, ?, ?, ?)');
    for await (const { zoom, column, row, bytes: tile } of tiles) {
      if (signal.aborted) return err(new UserError('pack.cancelled'));
      count += 1;
      bytes += tile.length;
      if (count > MOST_TILES || tile.length > MOST_TILE_BYTES || bytes > MOST_SET_BYTES)
        return invalid('size');
      const kind = recogniseSheet(tile.subarray(0, SHEET_HEAD_BYTES));
      if (!TILE_FORMATS.has(kind)) return invalid('file');
      if (zoom > last) {
        // GDAL takes a zoom that is not there for an empty one, and makes those above the last by itself.
        if (last >= 0 && zoom > last + 1) db.exec('DELETE FROM tiles');
        [last, format] = [zoom, kind];
        range = NO_RANGE;
      }
      range = wider(range, { column, row });
      hash.update(`${String(zoom)}/${String(column)}/${String(row)} ${String(tile.length)}\n`);
      hash.update(tile);
      // MBTiles counts rows from the south.
      add.run(zoom, column, 2 ** zoom - 1 - row, tile);
    }
    if (count === 0) return invalid('file');
    const say = db.prepare('INSERT INTO metadata VALUES (?, ?)');
    say.run('name', 'sheet');
    say.run('type', 'baselayer');
    say.run('version', '1');
    say.run('format', format === 'jpeg' ? 'jpg' : format);
    say.run('bounds', degreesOf(last, range).join(','));
    db.exec('CREATE UNIQUE INDEX place ON tiles (zoom_level, tile_column, tile_row); COMMIT');
  } finally {
    db.close();
  }
  const source = { bytes, sha256: hash.digest('hex') };
  return ok({ path: to, format: 'tiles', bytes: statSync(to).size, source });
}

const Info = z.object({
  size: z.tuple([z.number(), z.number()]),
  coordinateSystem: z.optional(
    z.object({ wkt: z.string(), dataAxisToSRSAxisMapping: z.optional(z.array(z.number())) }),
  ),
  geoTransform: z.optional(z.array(z.number()).check(z.length(6))),
  bands: z
    .array(z.object({ type: z.string(), colorInterpretation: z.optional(z.string()) }))
    .check(z.minLength(1)),
});

/** A piece as GDAL reads it. */
interface ReadPiece extends SheetPiece {
  readonly driver: string;
  readonly info: z.infer<typeof Info>;
}

async function readPiece(
  piece: SheetPiece,
  runner: GdalRunner,
): Promise<ReadPiece | UserError | null> {
  const file = await open(piece.path);
  const head = new Uint8Array(SHEET_HEAD_BYTES);
  try {
    await file.read(head, 0, head.length, 0);
  } finally {
    await file.close();
  }
  const kind = recogniseSheet(head);
  if (!(kind in SHEET_DRIVERS)) return null;
  // SAFETY: the line above.
  const driver = SHEET_DRIVERS[kind as keyof typeof SHEET_DRIVERS];
  const run = await runner.run('gdalinfo', ['-json', '-if', driver, piece.path]);
  if (!run.ok) return run.error.code === 'pack.gdal-failed' ? null : run.error;
  const parsed = Info.safeParse(JSON.parse(run.value.stdout));
  return parsed.success ? { ...piece, driver, info: parsed.data } : null;
}

type Corner = readonly [number, number];

/** Where each piece begins by its own coordinates, in pixels; null when not all of them have the same kind. */
function byCoordinates(pieces: readonly ReadPiece[]): readonly Corner[] | null {
  const first = pieces[0]?.info;
  const [, across = 0, , , , down = 0] = first?.geoTransform ?? [];
  if (across <= 0 || down >= 0) return null;
  const system = first?.coordinateSystem?.wkt;
  const corners: Corner[] = [];
  for (const { info } of pieces) {
    const [x = 0, xc = 0, xr = 0, y = 0, yc = 0, yr = 0] = info.geoTransform ?? [];
    const isLike = (a: number, b: number): boolean => Math.abs(a - b) < Math.abs(b) * 1e-6;
    if (!isLike(xc, across) || !isLike(yr, down) || xr !== 0 || yc !== 0) return null;
    if (info.coordinateSystem?.wkt !== system) return null;
    corners.push([x / across, y / down]);
  }
  const west = Math.min(...corners.map(([x]) => x));
  const north = Math.min(...corners.map(([, y]) => y));
  return corners.map(([x, y]): Corner => [Math.round(x - west), Math.round(y - north)]);
}

/** Where each piece begins by the row and column in its name; null when the pieces make no whole sheet. */
function byNames(pieces: readonly ReadPiece[]): readonly Corner[] | null {
  /** Where each row, or each column, begins. */
  const starts = (key: 'row' | 'column', side: 0 | 1): ReadonlyMap<number, number> | null => {
    const sizes = new Map<number, number>();
    for (const { [key]: number, info } of pieces) {
      if (number === null) return null;
      const size = info.size[side];
      if ((sizes.get(number) ?? size) !== size) return null;
      sizes.set(number, size);
    }
    let at = 0;
    const found = new Map<number, number>();
    for (const [number, size] of [...sizes].sort(([a], [b]) => a - b)) {
      // A row or a column that is missing altogether would move all that follow.
      if (found.size > 0 && !found.has(number - 1)) return null;
      found.set(number, at);
      at += size;
    }
    return found;
  };
  const [columns, rows] = [starts('column', 0), starts('row', 1)];
  if (columns === null || rows === null || columns.size * rows.size !== pieces.length) return null;
  // As the same piece in two formats, in place of one that is missing.
  if (
    new Set(pieces.map(({ column, row }) => `${String(column)} ${String(row)}`)).size <
    pieces.length
  )
    return null;
  return pieces.map(({ column, row }) => [columns.get(column ?? 0) ?? 0, rows.get(row ?? 0) ?? 0]);
}

interface Rectangle {
  readonly from: Corner;
  readonly to: Corner;
}

/** Whether `parts` leave a place of `size` free. They may lie over each other. */
function hasHole(parts: readonly Rectangle[], [width, height]: Corner): boolean {
  const byColumn = parts.toSorted((a, b) => a.from[0] - b.from[0]);
  // Between two edges that follow each other the same parts lie in every row.
  const edges = [...new Set(parts.flatMap(({ from, to }) => [from[1], to[1]]))];
  return edges.some((row) => {
    if (row >= height) return false;
    let covered = 0;
    for (const { from, to } of byColumn) {
      if (from[1] > row || to[1] <= row) continue;
      if (from[0] > covered) return true;
      covered = Math.max(covered, to[0]);
    }
    return covered < width;
  });
}

/** Writes `pieces` into the picture `to`. */
async function joinPieces(
  pieces: readonly SheetPiece[],
  to: string,
  runner: GdalRunner,
  workDir: string,
): Gathered {
  const read: ReadPiece[] = [];
  for (const piece of pieces) {
    const one = await readPiece(piece, runner);
    if (one === null) return invalid('pieces');
    if (one instanceof UserError) return err(one);
    read.push(one);
  }
  const placed = byCoordinates(read);
  const corners = placed ?? byNames(read);
  if (corners === null) return invalid('pieces');
  const ends = read.map(({ info: { size } }, i): Corner => {
    const [x, y] = corners[i] ?? [0, 0];
    return [x + size[0], y + size[1]];
  });
  const size: Corner = [Math.max(...ends.map(([x]) => x)), Math.max(...ends.map(([, y]) => y))];
  const whole = size[0] * size[1];
  if (whole > MOST_PIXELS) return invalid('size');
  // A hole would be black.
  if (
    hasHole(
      ends.map((to, i) => ({ from: corners[i] ?? [0, 0], to })),
      size,
    )
  )
    return invalid('pieces');

  const changes = read.map(({ info }) => pictureChanges(info.bands));
  if (changes.some((each) => each.some(({ how }) => how === 'eight-bits')))
    return invalid('pieces');
  const pictures = read.map(({ path, info }, i) => ({
    kind: 'picture' as const,
    path,
    shownName: '',
    crs: '',
    cellMm: 1,
    box: [0, 0, 0, 0] as const,
    corners: [],
    size: info.size,
    isStraight: true,
    changes: changes[i] ?? [],
  }));
  const plain = await plainPictures(pictures, runner, workDir);
  if (!plain.ok) return plain;
  const parts = read.map(({ path, driver, info }, i): SheetPart => {
    const [x, y] = corners[i] ?? [0, 0];
    const [width, height] = info.size;
    const made = plain.value[i] ?? path;
    const isClear =
      changes[i]?.some(({ how }) => how === 'colour-table') === true ||
      info.bands.some(({ colorInterpretation }) => colorInterpretation === 'Alpha');
    const reader = made === path ? driver : null;
    return { path: made, driver: reader, x, y, width, height, isOpaque: !isClear };
  });
  // Where the driver of a part is named, GDAL takes the path to end at a question mark.
  if (parts.some(({ path, driver }) => driver !== null && path.includes('?')))
    return invalid('pieces');
  const first = corners.findIndex(([x]) => x === 0);
  let place: VrtPlace | null = null;
  const { geoTransform, coordinateSystem } = read[first]?.info ?? {};
  if (placed !== null && geoTransform !== undefined) {
    const down = corners[first]?.[1] ?? 0;
    const [x = 0, xc = 0, xr = 0, y = 0, yc = 0, yr = 0] = geoTransform;
    const { wkt = '', dataAxisToSRSAxisMapping: axes = [1, 2] } = coordinateSystem ?? {};
    const srs = wkt === '' ? null : { wkt, axes: axes.join(',') };
    place = { by: 'transform', srs, geoTransform: [x, xc, xr, y - down * yr, yc, yr] };
  }
  const list = join(workDir, 'pieces.vrt');
  const hasAlpha = parts.some(({ isOpaque }) => isOpaque === false);
  writeFileSync(list, sheetVrt({ size, parts, hasAlpha, alphaPath: null, place }));
  const run = await runner.run('gdal', [
    ...['raster', 'convert', '-q', '--overwrite', '--of', 'GTiff'],
    ...['--co', 'TILED=YES', '--co', 'COMPRESS=DEFLATE', '--co', 'PREDICTOR=2'],
    ...['--co', 'BIGTIFF=IF_SAFER', list, to],
  ]);
  return run.ok ? ok({ path: to, format: 'tiff', bytes: statSync(to).size, source: null }) : run;
}

/**
 * Puts what belongs to `path` into one file in `workDir`: a PMTiles archive (`isArchive`), or a folder or one
 * of its files that `findSheetFolder` knows. `near` tells which way the rows of tiles count.
 */
export async function gatherSheet(
  path: string,
  isArchive: boolean,
  near: NearPack,
  runner: GdalRunner,
  workDir: string,
  signal: AbortSignal,
): Gathered {
  const tiles = join(workDir, 'gathered.mbtiles');
  try {
    if (isArchive) return await writeTiles(readArchive(path), tiles, signal);
    const found = await findSheetFolder(path);
    if (found === null) return invalid('file');
    if (found === 'too-many') return invalid('size');
    if (found.kind === 'tiles') {
      const placed = found.isFromSouth ? found.tiles : fromNorth(found.tiles, near);
      return await writeTiles(readFolder(placed), tiles, signal);
    }
    return await joinPieces(found.pieces, join(workDir, 'gathered.tif'), runner, workDir);
  } catch (error) {
    if (error instanceof DataError) return err(error);
    // A folder that cannot be read, or a full disk.
    const message = error instanceof Error ? error.message : 'unknown';
    return err(new UserError('sheet.not-gathered', { message }));
  }
}
