/**
 * The files that a pack's manifest lists: the archives of the map and the grid files of the analysis
 * (M2 plan 3.6, 10).
 *
 * @remarks
 * Owns: `listedFiles`, the one list that opening, serving and indexing a pack go by; `isAsListed` and
 * `isPmtiles`, the checks that a file begins as its kind does.
 * Does not own: opening the files (`pack-file.ts`), their digests (`../storage/indexers/`) or the rest of
 * a grid file's header, which a terrain worker checks before it reads a tile.
 * Runs in: Electron main and the database thread.
 *
 * SECURITY: a path is a flat name of the manifest's schema, or `grid/` and one of the four fixed names
 * of a grid file. Nothing that this list does not hold is opened or served. A damaged tile of a grid
 * file is found where it is read: each has its own CRC-32.
 */
import { toHex } from '@miltiadis/domain';
import { PM_HEADER_BYTES } from '@miltiadis/domain/pmtiles';
import { readAt } from '../protocol/pack-range.ts';
import type { PackFile } from './pack-file.ts';
import { isOverview, type AnyManifest } from './shown-manifest.ts';

/** One file of a pack. */
export interface ListedFile {
  /** The row of the catalogue: the key of a map layer, or `grid.<key>`. */
  readonly key: string;
  readonly format: 'pmtiles' | 'gridstore';
  /** Below the pack folder, with `/`. */
  readonly path: string;
  readonly bytes: number;
  /** Side of the finest cell behind the layer, in millimetres; null for vector tiles. */
  readonly cellMm: number | null;
  readonly verticalErrorMm: number | null;
  readonly acquiredOn: string | null;
  readonly contentHash: string;
  /** SHA-256 of the whole file; null for a grid file, whose tiles carry their own checks. */
  readonly fileSha256: string | null;
}

/** Every file that `manifest` lists, the archives of the map first. */
export function listedFiles(manifest: AnyManifest): ListedFile[] {
  const { layers } = manifest;
  const analysisGrid = isOverview(manifest) ? null : manifest.analysisGrid;
  const grids = analysisGrid?.layers ?? [];
  const cellMm = analysisGrid?.frame.cellMm ?? 0;
  return [
    ...layers.map((layer) => ({
      key: layer.key,
      format: layer.format,
      path: layer.path,
      bytes: layer.bytes,
      cellMm: layer.sourceCellMm,
      verticalErrorMm: layer.verticalErrorMm,
      acquiredOn: layer.acquiredOn,
      contentHash: layer.contentHash,
      fileSha256: layer.fileSha256,
    })),
    ...grids.map((layer) => ({
      key: `grid.${layer.key}`,
      format: layer.format,
      path: `grid/${layer.file}`,
      bytes: layer.bytes,
      cellMm: cellMm * 2 ** layer.nativeLevel,
      verticalErrorMm: layer.verticalErrorMm,
      acquiredOn: layer.acquiredOn,
      contentHash: layer.contentHash,
      fileSha256: null,
    })),
  ];
}

/** The first 8 bytes of a PMTiles version 3 archive: `PMTiles` and the version. */
const PMTILES_V3 = [0x50, 0x4d, 0x54, 0x69, 0x6c, 0x65, 0x73, 3];

/** The first 4 bytes of a grid file. */
const GRID_MAGIC = [0x54, 0x47, 0x53, 0x31];

/** Where a grid file states its content hash: byte 80 of its header (`docs/formats/grid-store-v1.md`). */
const GRID_HASH_AT = 80;

/** Whether an open file begins as an archive of map tiles does. */
export async function isPmtiles({ handle, bytes }: PackFile): Promise<boolean> {
  const start = new Uint8Array(PM_HEADER_BYTES);
  if (bytes < start.length || (await readAt(handle, start, 0)) < start.length) return false;
  return PMTILES_V3.every((byte, i) => start[i] === byte);
}

/** Whether an open file begins as `file` has to: its kind and, for a grid file, its content hash. */
export async function isAsListed(file: ListedFile, open: PackFile): Promise<boolean> {
  if (file.format === 'pmtiles') return isPmtiles(open);
  const { handle, bytes } = open;
  const start = new Uint8Array(GRID_HASH_AT + 32);
  if (bytes < start.length || (await readAt(handle, start, 0)) < start.length) return false;
  if (!GRID_MAGIC.every((byte, i) => start[i] === byte)) return false;
  return toHex(start.subarray(GRID_HASH_AT)) === file.contentHash;
}
