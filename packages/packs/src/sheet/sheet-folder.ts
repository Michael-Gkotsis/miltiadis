/**
 * Many files that are one map sheet: a folder of map tiles, and a sheet that was cut into pieces (M15-T11).
 *
 * @remarks
 * Owns: `findSheetFolder`: which files of a folder belong together, and where each stands.
 * Does not own: putting them together (`gather-sheet.ts`), or what a single file is (`recognise.ts`).
 * Runs in: Node 24 and 26, Electron main and an Electron utility process.
 *
 * A person chooses the folder, or one of the files in it: the dialog of the system offers files only.
 *
 * SECURITY: only names and sizes are read here. A link in the folder is passed over, so that nothing outside
 * it is read.
 */
import { readdir, stat } from 'node:fs/promises';
import { basename, dirname, extname, join } from 'node:path';

/** A map tile; its row counts from the north. */
export interface FolderTile {
  readonly path: string;
  readonly zoom: number;
  readonly column: number;
  readonly row: number;
}

/** A piece of a sheet that was cut, by the row and the column in its name; without them, both are null. */
export interface SheetPiece {
  readonly path: string;
  readonly column: number | null;
  readonly row: number | null;
}

/** What a folder holds, with a name for the person and the bytes of all its files. */
export type SheetFolder = { readonly name: string; readonly bytes: number } & (
  | {
      readonly kind: 'tiles';
      readonly tiles: readonly FolderTile[];
      /** Whether a file beside the tiles said that rows count from the south; else they are read from the north. */
      readonly isFromSouth: boolean;
    }
  | { readonly kind: 'pieces'; readonly pieces: readonly SheetPiece[] }
);

type TileFolder = Extract<SheetFolder, { kind: 'tiles' }>;
type Found = SheetFolder | 'too-many' | null;

/** More tiles than this are no map sheet: zoom 17 of 100 by 100 km has about 180,000 at latitude 40. */
export const MOST_TILES = 250_000;
/** More pieces than this are not read. */
export const MOST_PIECES = 1000;
/** The last zoom that GDAL reads, with pixels of 4 cm; deeper tiles are passed over. */
export const MOST_ZOOM = 22;
/** Fewer tiles than this around a chosen picture, and its name is a number by chance. */
const LEAST_TILES = 4;
/** How many files are asked for their size at a time. */
const AT_A_TIME = 64;

const TILE = /^(\d{1,8})\.(?:png|jpe?g|webp)$/i;
/** As `sheet_r03_c07.png`. */
const PIECE = /^(.*?)[ _.-]?r(\d{1,4})[ _.-]?c(\d{1,4})\.(?:png|jpe?g|tiff?|bmp|webp)$/i;
const PICTURE = /\.(?:png|jpe?g|tiff?|bmp|webp)$/i;

const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** The names in `folder` in a fixed order; links are left out. */
async function namesIn(folder: string, what: 'files' | 'folders'): Promise<string[]> {
  const found = await readdir(folder, { withFileTypes: true });
  return found
    .filter((entry) => (what === 'files' ? entry.isFile() : entry.isDirectory()))
    .map(({ name }) => name)
    .sort(compare);
}

const numbers = (names: readonly string[], below: number): number[] =>
  names
    .filter((name) => /^\d{1,8}$/.test(name) && String(Number(name)) === name)
    .map(Number)
    .filter((number) => number < below);

/** Tiles by zoom, column and row. */
export const inOrder = (a: FolderTile, b: FolderTile): number =>
  a.zoom - b.zoom || a.column - b.column || a.row - b.row;

/** The tiles `<zoom>/<column>/<row>` below `root`; at most one more than are taken. */
async function tilesIn(root: string): Promise<Pick<TileFolder, 'tiles' | 'isFromSouth'>> {
  // `gdal2tiles` writes this file beside tiles whose rows count from the south; other programs say nothing.
  const isFromSouth = (await namesIn(root, 'files')).includes('tilemapresource.xml');
  const tiles: FolderTile[] = [];
  for (const zoom of numbers(await namesIn(root, 'folders'), MOST_ZOOM + 1)) {
    const count = 2 ** zoom;
    const columns = join(root, String(zoom));
    for (const column of numbers(await namesIn(columns, 'folders'), count)) {
      const folder = join(columns, String(column));
      for (const name of await namesIn(folder, 'files')) {
        const row = Number(TILE.exec(name)?.[1] ?? count);
        if (row >= count) continue;
        if (tiles.length > MOST_TILES) return { tiles, isFromSouth };
        const path = join(folder, name);
        tiles.push({ path, zoom, column, row: isFromSouth ? count - 1 - row : row });
      }
    }
  }
  // In one order however the rows are counted: the digest of a set of tiles follows it.
  tiles.sort(inOrder);
  return { tiles, isFromSouth };
}

/**
 * The pieces in `folder`: those of the sheet `of`, or all pictures when they belong to one sheet. Empty for
 * what is no cut sheet.
 */
async function piecesIn(folder: string, of: string | null): Promise<SheetPiece[]> {
  const pictures = (await namesIn(folder, 'files')).filter((name) => PICTURE.test(name));
  const named = pictures.map((name) => {
    const [, sheet = null, row, column] = PIECE.exec(name) ?? [];
    const path = join(folder, name);
    return sheet === null
      ? { sheet, piece: { path, row: null, column: null } }
      : { sheet, piece: { path, row: Number(row), column: Number(column) } };
  });
  const mine = of === null ? named : named.filter(({ sheet }) => sheet === of);
  const isOne = new Set(mine.map(({ sheet }) => sheet)).size === 1;
  return isOne && mine.length > 1 ? mine.map(({ piece }) => piece) : [];
}

async function bytesOf(files: readonly { readonly path: string }[]): Promise<number> {
  let bytes = 0;
  for (let from = 0; from < files.length; from += AT_A_TIME) {
    const some = files.slice(from, from + AT_A_TIME);
    const sizes = await Promise.all(some.map(async ({ path }) => (await stat(path)).size));
    bytes += sizes.reduce((sum, size) => sum + size, 0);
  }
  return bytes;
}

async function tileSet(root: string, least: number): Promise<Found> {
  const { tiles, isFromSouth } = await tilesIn(root);
  if (tiles.length < least) return null;
  if (tiles.length > MOST_TILES) return 'too-many';
  return { kind: 'tiles', name: basename(root), bytes: await bytesOf(tiles), tiles, isFromSouth };
}

async function cutSheet(folder: string, of: string | null): Promise<Found> {
  const pieces = await piecesIn(folder, of);
  if (pieces.length === 0) return null;
  if (pieces.length > MOST_PIECES) return 'too-many';
  const name = of === null || of === '' ? basename(folder) : of;
  return { kind: 'pieces', name, bytes: await bytesOf(pieces), pieces };
}

/**
 * What belongs to `path`, a folder or one file of a set; null for a file that stands for itself, and for a
 * folder that holds no sheet; `too-many` for more files than a sheet is made from. A folder that cannot be read raises the error of the system.
 */
export async function findSheetFolder(path: string): Promise<Found> {
  if ((await stat(path)).isDirectory()) {
    return (await tileSet(path, 1)) ?? (await cutSheet(path, null));
  }
  const name = basename(path);
  if (TILE.test(name)) {
    const column = dirname(path);
    const zoom = dirname(column);
    const isTile = [column, zoom].every((folder) => /^\d+$/.test(basename(folder)));
    if (isTile) return tileSet(dirname(zoom), LEAST_TILES);
  }
  const of = extname(name) === '' ? undefined : PIECE.exec(name)?.[1];
  return of === undefined ? null : cutSheet(dirname(path), of);
}
