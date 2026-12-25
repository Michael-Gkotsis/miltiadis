/**
 * One layer of the analysis grid: its tiles at the native level, then every coarser level through the
 * pyramid kernel (M2 plan 3.1, 4.12).
 *
 * @remarks
 * Owns: which tiles a layer has, their order, and which four tiles make a coarser one.
 * Does not own: what the cells of the native level hold (the caller), the file (`grid-file.ts`) or the
 * reduction (`tk_pyramid_reduce`).
 * Runs in: Node 24 and 26 only.
 *
 * Memory holds eight tiles, whatever the size of the grid: a coarser level reads its children back from
 * the file.
 */
import { cellsAtLevel, GRID_TILE_CELLS, tilesAtLevel, type GridFrame } from '@miltiadis/domain';
import { PLANE, tileKey, type GridTile } from '@miltiadis/terrain';
import { PYRAMID_RULE, type ChildTile } from '@miltiadis/terrain/kernels';
import { GridFileWriter, tileCells } from './grid-file.ts';
import type { GridKernels } from './kernels.ts';

/** Tiles made and compressed together: enough to keep the four threads of zlib busy. */
const BATCH = 8;

/** What a layer is, before its tiles. */
export interface GridLayerSpec {
  readonly key: 'elevation' | 'surface' | 'canopy' | 'landcover';
  readonly frame: GridFrame;
  readonly nativeLevel: number;
  /** Position of its source in the manifest. */
  readonly sourceIx: number;
  /** `TILE_FLAG` bits of every tile. */
  readonly flags: number;
  /** For a patch, the cells of the native level that it covers: only their tiles are written. */
  readonly area?: {
    readonly col0: number;
    readonly row0: number;
    readonly cols: number;
    readonly rows: number;
  };
}

/** A written layer. */
export interface GridLayerFile {
  readonly path: string;
  readonly planes: ('value' | 'max')[];
  readonly bytes: number;
  readonly contentHash: string;
}

/** Makes the native tile whose south-west cell is at `col0`, `row0`; cells outside have no data. */
export type NativeTile = (col0: number, row0: number) => ChildTile;

interface Level {
  readonly plane: keyof typeof PLANE;
  readonly level: number;
}

/** The levels of each plane, in the order of the file. */
function levelsOf({ key, frame, nativeLevel }: GridLayerSpec): Level[] {
  const above = Array.from(
    { length: frame.levelCount - nativeLevel - 1 },
    (_, i) => nativeLevel + 1 + i,
  );
  const native: Level = { plane: 'value', level: nativeLevel };
  const means = above.map((level): Level => ({ plane: 'value', level }));
  const highest = above.map((level): Level => ({ plane: 'max', level }));
  if (key === 'elevation') return [native, ...means, ...highest];
  return key === 'surface' ? [native, ...highest] : [native];
}

/** Writes the layer to `path`, asking `native` for each tile of the finest level, row by row. */
export async function writeGridLayer(
  path: string,
  spec: GridLayerSpec,
  native: NativeTile,
  kernels: GridKernels,
): Promise<GridLayerFile> {
  const { frame, nativeLevel, sourceIx, flags, area } = spec;
  const levels = levelsOf(spec);
  const sides = (level: number): [number, number] => [
    tilesAtLevel(frame.cols, level),
    tilesAtLevel(frame.rows, level),
  ];
  /** The tiles of a level that are written: the first and the last column and row. */
  const span = (level: number): [west: number, south: number, east: number, north: number] => {
    const [columns, rows] = sides(level);
    if (area === undefined) return [0, 0, columns - 1, rows - 1];
    const cells = GRID_TILE_CELLS * 2 ** (level - nativeLevel);
    const tile = (cell: number): number => Math.floor(cell / cells);
    const { col0, row0 } = area;
    return [tile(col0), tile(row0), tile(col0 + area.cols - 1), tile(row0 + area.rows - 1)];
  };
  const tileCount = levels.reduce((sum, { level }) => {
    const [west, south, east, north] = span(level);
    return sum + (east - west + 1) * (north - south + 1);
  }, 0);
  const planes = [...new Set(levels.map(({ plane }) => plane))];
  const cellBytes = spec.key === 'elevation' ? 2 : 1;
  const file = new GridFileWriter(path, { layer: spec.key, frame, planes, tileCount }, kernels);

  /** The tile `x`, `y` of a level above the native one, from the four below it. */
  const reduced = ({ plane, level }: Level, x: number, y: number): ChildTile => {
    const below = level - 1;
    // At the native level the highest cell and the only cell are the same.
    const from = PLANE[below === nativeLevel ? 'value' : plane];
    const [columns, rows] = sides(below);
    const children = [0, 1, 2, 3].map((i) => {
      const [cx, cy] = [2 * x + (i & 1), 2 * y + (i >> 1)];
      return cx < columns && cy < rows ? file.read(tileKey(from, below, cy * columns + cx)) : null;
    });
    const cells = tileCells(cellBytes);
    const { base, shift } = kernels.reduce(
      children,
      PYRAMID_RULE[plane === 'max' ? 'max' : 'mean'],
      cells,
    );
    return { cells, base, shift };
  };

  try {
    for (const at of levels) {
      const [columns] = sides(at.level);
      const [west, south, east, north] = span(at.level);
      let batch: GridTile[] = [];
      for (let index = south * columns + west; index <= north * columns + east; index += 1) {
        const x = index % columns;
        const y = (index - x) / columns;
        if (x < west || x > east) continue;
        const made =
          at.level === nativeLevel
            ? native(x * GRID_TILE_CELLS, y * GRID_TILE_CELLS)
            : reduced(at, x, y);
        batch.push({ ...made, key: tileKey(PLANE[at.plane], at.level, index), flags, sourceIx });
        if (batch.length === BATCH) {
          await file.add(batch);
          batch = [];
        }
      }
      // The next level reads the tiles of this one.
      await file.add(batch);
    }
    return { path, planes, ...file.finish() };
  } finally {
    file.close();
  }
}

/** The cells of a layer's native level, from west to east and from south to north. */
export const nativeSides = (frame: GridFrame, level: number): readonly [number, number] => [
  cellsAtLevel(frame.cols, level),
  cellsAtLevel(frame.rows, level),
];
