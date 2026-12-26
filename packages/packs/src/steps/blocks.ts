/**
 * Step `blocks`: estimated buildings and woods as areas with a height, which the map in 3D draws as plain
 * blocks, in `objects.pmtiles` (ADR-0094).
 *
 * @remarks
 * Owns: how cells of wood become areas, and the zooms and the fields of the archive.
 * Does not own: which cells are wood and how high a building is (`objects.ts`, `grid.ts`), or the look.
 * Runs in: Node 24 and 26 only.
 *
 * The layer `buildings` has every outline with `height_m` and `basis`, which says where the height came from:
 * `withHeight`, `withFloors` or `withTypical`. The layer `woods` has pieces with the mean `height_m` of
 * their trees, in steps of 4 m.
 *
 * The map puts a whole block at the height of the ground under its middle, so a wood on a slope is cut
 * into pieces of some 32 m, whose edges then stay near the ground.
 */
import { closeSync, openSync, rmSync, writeFileSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import { GRID_TILE_CELLS, ok, type Result } from '@miltiadis/domain';
import { ABOVE_GROUND_MAX } from '@miltiadis/terrain';
import type { GdalRunner } from '../gdal/runner.ts';
import type { Frame } from './frame.ts';
import { writeArchive, type VectorArchive } from './pmtiles-archive.ts';
import type { PackError } from './validate.ts';

/** The zooms of the archive: blocks are for a map seen from near by. */
export const BLOCK_ZOOMS = { min: 14, max: 15 } as const;

/** Heights of woods are rounded to this many metres. */
const WOOD_STEP_M = 4;
/** The side of a piece of wood, which has one height, in metres; at least one cell. */
const WOOD_PIECE_M = 32;
/** The cells of the shape of a piece, in metres; at least one cell of the grid. Single trees fall away. */
const WOOD_SHAPE_M = 8;
/** Added to the step in every other piece, as on a chessboard, so that no two neighbours are joined. */
const OTHER_PIECE = 32;

/** The files that the blocks are made of; null where nothing of the kind stands. */
export interface BlockInputs {
  /** The outlines that `drawOutlines` ranked. */
  readonly outlines: string | null;
  /** The raster that `writeWoodSteps` wrote. */
  readonly woods: string | null;
}

/**
 * Writes metres of wood as steps of height, in pieces, into a raster of bytes at `path` that GDAL reads.
 *
 * @param path - The raster; its header lies beside it.
 * @param frame - The rectangle of the pack.
 * @param cellM - The cell of the grid, in metres.
 * @param woods - The tile of the grid whose south-west cell is `col0`, `row0`.
 * @returns Whether there is any wood.
 */
export function writeWoodSteps(
  path: string,
  frame: Frame,
  cellM: number,
  woods: (col0: number, row0: number) => Float32Array,
): boolean {
  const [shape, piece] = [WOOD_SHAPE_M, WOOD_PIECE_M].map((side) =>
    Math.max(1, Math.round(side / cellM)),
  ) as [number, number];
  const shapeM = shape * cellM;
  const [cols, rows] = [Math.ceil(frame.widthM / shapeM), Math.ceil(frame.heightM / shapeM)];
  // A tile holds whole pieces: both are powers of two.
  const perTile = GRID_TILE_CELLS / shape;
  let isAny = false;
  const file = openSync(path, 'w');
  try {
    for (let row0 = 0; row0 < rows; row0 += perTile) {
      const count = Math.min(perTile, rows - row0);
      // The file begins at the north edge, tiles count from the south.
      const strip = new Uint8Array(count * cols);
      for (let col0 = 0; col0 < cols; col0 += perTile) {
        const steps = piecesOf(woods(col0 * shape, row0 * shape), shape, piece);
        for (let row = 0; row < count; row += 1) {
          const from = row * perTile;
          const line = steps.subarray(from, from + Math.min(perTile, cols - col0));
          isAny ||= line.some((step) => step > 0);
          strip.set(line, (count - 1 - row) * cols + col0);
        }
      }
      writeSync(file, strip, 0, strip.length, (rows - row0 - count) * cols);
    }
  } finally {
    closeSync(file);
  }
  const { originEastingM: west, originNorthingM: south, heightM, utmZone, hemisphere } = frame;
  const corner = [
    west,
    south + heightM,
    shapeM,
    shapeM,
    utmZone,
    hemisphere === 'S' ? 'South' : 'North',
  ];
  const header = [
    'ENVI',
    `samples = ${String(cols)}`,
    `lines = ${String(rows)}`,
    ...['bands = 1', 'header offset = 0', 'file type = ENVI Standard', 'data type = 1'],
    ...['interleave = bsq', 'byte order = 0', 'data ignore value = 0'],
    `map info = {UTM, 1, 1, ${corner.join(', ')}, WGS-84}`,
  ];
  writeFileSync(path.replace(/\.\w+$/, '.hdr'), `${header.join('\n')}\n`);
  return isAny;
}

/** The pieces of wood of one tile: a step of height for each cell of their shapes, 0 for none. */
function piecesOf(tile: Float32Array, shape: number, piece: number): Uint8Array {
  const [side, across] = [GRID_TILE_CELLS / shape, GRID_TILE_CELLS / piece];
  const [sums, counts] = [new Float64Array(across * across), new Uint32Array(across * across)];
  const wooded = new Uint16Array(side * side);
  const pieceAt = (x: number, y: number, by: number): number =>
    Math.floor(y / by) * across + Math.floor(x / by);
  tile.forEach((height, at) => {
    if (!(height > 0)) return;
    const [x, y] = [at % GRID_TILE_CELLS, Math.floor(at / GRID_TILE_CELLS)];
    const of = pieceAt(x, y, piece);
    sums[of] = (sums[of] ?? 0) + height;
    counts[of] = (counts[of] ?? 0) + 1;
    const cell = Math.floor(y / shape) * side + Math.floor(x / shape);
    wooded[cell] = (wooded[cell] ?? 0) + 1;
  });
  return Uint8Array.from(wooded, (count, at) => {
    if (count === 0 || count * 2 < shape * shape) return 0;
    const [x, y] = [at % side, Math.floor(at / side)];
    const of = pieceAt(x, y, piece / shape);
    const step = Math.round((sums[of] ?? 0) / (counts[of] ?? 1) / WOOD_STEP_M);
    const isOther = (Math.floor(of / across) + (of % across)) % 2 === 1;
    return Math.min(OTHER_PIECE - 1, Math.max(1, step)) + (isOther ? OTHER_PIECE : 0);
  });
}

/** Writes `objects.pmtiles` into `outDir`; null when nothing stands anywhere, since GDAL writes no empty archive. */
export async function blocks(
  { outlines, woods }: BlockInputs,
  runner: GdalRunner,
  workDir: string,
  outDir: string,
): Promise<Result<VectorArchive | null, PackError>> {
  const [areas, sorted] = [join(workDir, 'woods.gpkg'), join(workDir, 'blocks.gpkg')];
  for (const file of [areas, sorted]) rmSync(file, { force: true });
  const layers: { readonly name: string; readonly from: string; readonly sql: string }[] = [];
  if (woods !== null) {
    const polygonized = await runner.run('gdal', [
      ...['raster', 'polygonize', '--quiet', '--output-layer', 'areas', '--attribute-name', 'step'],
      ...[woods, areas],
    ]);
    if (!polygonized.ok) return polygonized;
    const height = `(step % ${String(OTHER_PIECE)}) * ${String(WOOD_STEP_M)}`;
    layers.push({
      name: 'woods',
      from: areas,
      sql: `SELECT CAST(${height} AS INTEGER) AS height_m, geom FROM areas ORDER BY fid`,
    });
  }
  if (outlines !== null) {
    layers.push({
      name: 'buildings',
      from: outlines,
      sql: `SELECT min(quarters, ${String(ABOVE_GROUND_MAX)}) / 4.0 AS height_m, basis, outline FROM ranked ORDER BY rowid`,
    });
  }
  if (layers.length === 0) return ok(null);
  for (const [i, { name, from, sql }] of layers.entries()) {
    const run = await runner.run('ogr2ogr', [
      ...['-f', 'GPKG', ...(i === 0 ? [] : ['-update', '-append']), sorted, from],
      ...['-nln', name, '-dialect', 'SQLite', '-sql', sql],
    ]);
    if (!run.ok) return run;
  }
  return writeArchive(runner, sorted, {
    path: join(outDir, 'objects.pmtiles'),
    name: 'objects',
    zooms: BLOCK_ZOOMS,
    layers: Object.fromEntries(layers.map(({ name }) => [name, BLOCK_ZOOMS.min])),
  });
}
