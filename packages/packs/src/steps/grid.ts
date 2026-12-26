/**
 * Step `grid`: the heights that analysis reads, as grid files in the folder `grid/` of the pack
 * (M2 plan 3.1, 13.3).
 *
 * @remarks
 * Owns: the cell of the grid and of its native level, the warp of each raster onto the grid, and what a
 * cell of each layer is made of.
 * Does not own: cutting, reducing and writing tiles (`../grid/`), the rounding (`quantise.ts` in
 * `terrain`) or the manifest (`manifest.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * DETERMINISM: GDAL's floats become whole centimetres here by one rule; everything after is integers.
 * Test: `../gdal-build.test.ts`.
 */
import { mkdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import {
  DataError,
  err,
  GRID_CELL_LADDER_MM,
  GRID_TILE_CELLS,
  gridFrameOf,
  ok,
  packFrameOf,
  tileCountOf,
  type GridFrame,
  type PackManifest,
  type Result,
} from '@miltiadis/domain';
import {
  ABOVE_GROUND_MAX,
  aboveGroundOf,
  HEIGHT_MAX_CM,
  HEIGHT_MIN_CM,
  heightCmOf,
  heightTile,
  NO_ABOVE_GROUND,
  NO_HEIGHT_CM,
  TILE_FLAG,
} from '@miltiadis/terrain';
import type { TileCells } from '@miltiadis/terrain/kernels';
import { elevationFiles, filesOfInput, sourceIds, type PackBuildConfig } from '../config.ts';
import type { GdalRunner } from '../gdal/runner.ts';
import {
  heightDifferences,
  roundSurface,
  roundToCentimetres,
  worstOf,
  type HeightDifference,
} from '../grid/height-difference.ts';
import { NOT_WRITTEN, RawRaster, SparseRaster, tiffOfRaw, warpRaw } from '../grid/raw-raster.ts';
import { builtGridKernels } from '../grid/read-layer.ts';
import { nativeSides, writeGridLayer, type GridLayerFile } from '../grid/write-layer.ts';
import { writeWoodSteps, type BlockInputs } from './blocks.ts';
import { DEM_NO_DATA, type UtmDem } from './dem-utm.ts';
import { exactCellMm } from '../quality.ts';
import { isInside, utmEpsg, type Frame } from './frame.ts';
import {
  buildingsOf,
  drawOutlines,
  highestOf,
  objectCellMm,
  woodsBesideBuildings,
  woodsOf,
} from './objects.ts';
import type { PackError, Validated } from './validate.ts';

/** The folder of the grid files in a pack. */
export const GRID_FOLDER = 'grid';

/** Tiles of one plane that the page table of the terrain memory has room for (M2 plan 3.5). */
const MAX_TILES = 16_384;

/** The cell of level 0 where the data is coarser and the pack is small enough: that of a lidar patch. */
const FRAME_CELL_MM = 1000;

/**
 * How much coarser than its source the native cell may be: a source of 30 m is kept in cells of 32 m,
 * one of 25 m in cells of 16 m.
 */
export const CELL_TOLERANCE = 1.1;

type Cell = (typeof GRID_CELL_LADDER_MM)[number];

/** A layer as the step made it. */
export interface BuiltGridLayer extends GridLayerFile {
  readonly key: 'elevation' | 'surface' | 'canopy' | 'landcover';
  readonly nativeLevel: number;
  /** Positions in the sources of the manifest. */
  readonly sourceIxs: readonly number[];
  readonly saturatedCells: number;
}

/** What the step makes. */
export interface BuiltGrid {
  readonly frame: GridFrame;
  readonly layers: readonly BuiltGridLayer[];
  /** Where estimated heights of buildings came from; null for a pack without estimates. */
  readonly objects: NonNullable<PackManifest['analysisGrid']>['objects'];
  /** What the blocks of the map in 3D are made of; null without estimates, or where a surface is measured. */
  readonly blocks: BlockInputs | null;
  /** How far the heights are from those of each elevation input, in order. */
  readonly differences: readonly HeightDifference[];
  /**
   * Where a joined pack whose survey left gaps counts: the ground of this pack and what stands on it, as a raster in
   * the working folder; null without such packs.
   */
  readonly raised: string | null;
}

/** What is said of a source that comes from joined packs and not from the configuration. */
export type JoinedSource = Pick<
  PackManifest['sources'][number],
  'title' | 'licence' | 'attribution' | 'fileSha256' | 'fileCount'
>;

/** The estimated heights of packs that are joined, as those packs hold them (`../join/join-packs.ts`). */
export interface JoinedEstimates {
  /** Rasters of what a survey measured, trees and buildings included, the lowest first. They are in `dsm` too. */
  readonly surveys: readonly string[];
  /**
   * Rasters of packs whose survey left gaps that estimates fill, in metres above their own ground; `dsm` names them
   * by their heights above the sea. Such a pack does not say which cell is which, so all of it counts after the surveys,
   * and where several have a cell the highest counts: that nothing stands there in one of them does not hide what
   * another one measured. Above their own ground, since in the gaps the ground of two packs may lie metres apart.
   */
  readonly mixed: readonly string[];
  /** Rasters of estimated buildings and woods in metres above ground, the lowest first. */
  readonly above: readonly string[];
  /** The smallest cell of the grids of those packs. */
  readonly cellMm: number;
  /** What all of the packs say together of their buildings. */
  readonly objects: NonNullable<BuiltGrid['objects']>;
  /** The outlines behind the buildings; null when only woods are estimated. */
  readonly outlines: JoinedSource | null;
}

/** The source of the manifest that names estimated buildings. */
export const BUILDINGS_ID = 'buildings';

const metres = (cellMm: number): string => `${String(cellMm / 1000)} m`;

function refuse(field: string, message: string): Result<never, DataError> {
  return err(new DataError('pack.grid-cell', { field }, { message: `${field}: ${message}` }));
}

/** Whether the page table has room for a grid with cells of `cell` on `at`. */
const hasRoom = (at: ReturnType<typeof packFrameOf>, cell: Cell): boolean =>
  tileCountOf(gridFrameOf(at, cell)) <= MAX_TILES;

/** The smallest cell that the grid of a pack of this size can have, in millimetres. */
export function leastGridCellMm(frame: Frame): Cell {
  const at = packFrameOf({ frame });
  return GRID_CELL_LADDER_MM.find((cell) => hasRoom(at, cell)) ?? 64_000;
}

/**
 * The grid of a frame for data with cells of `finestCellMm`, and the level that holds the data.
 *
 * @param frame - The rectangle of the pack.
 * @param finestCellMm - The smallest cell among the elevation inputs.
 * @param wanted - The cell of level 0 that the configuration names, or auto.
 */
export function gridPlan(
  frame: Frame,
  finestCellMm: number,
  wanted: Cell | 'auto',
): Result<{ readonly frame: GridFrame; readonly nativeLevel: number }, DataError> {
  const at = packFrameOf({ frame });
  const fits = (cell: Cell): boolean => hasRoom(at, cell);
  const data =
    GRID_CELL_LADDER_MM.findLast((cell) => cell <= finestCellMm * CELL_TOLERANCE) ??
    GRID_CELL_LADDER_MM[0];
  const least = leastGridCellMm(frame);
  if (wanted === 'auto' && data < least) {
    return refuse(
      'elevation',
      `a pack of this size holds cells of ${metres(least)} or more, and the data has ${metres(data)}: ` +
        `take a smaller area, or set grid.frameCellMm to ${String(least)}`,
    );
  }
  if (wanted !== 'auto' && wanted < least) {
    return refuse(
      'grid.frameCellMm',
      `a pack of this size holds cells of ${metres(least)} or more`,
    );
  }
  // A cell that the configuration names may be coarser than the data, which is then averaged.
  const native = wanted === 'auto' || wanted < data ? data : wanted;
  const levelOf = (cell: Cell): number => Math.log2(native / cell);
  const holds = (cell: Cell): boolean =>
    cell <= native && fits(cell) && levelOf(cell) < gridFrameOf(at, cell).levelCount;
  const cell =
    wanted === 'auto'
      ? GRID_CELL_LADDER_MM.find((step) => step >= Math.min(FRAME_CELL_MM, native) && holds(step))
      : wanted;
  if (cell === undefined || !holds(cell)) {
    return refuse('grid.frameCellMm', `too fine for data of ${metres(native)} in so small a pack`);
  }
  return ok({ frame: gridFrameOf(at, cell), nativeLevel: levelOf(cell) });
}

/**
 * How GDAL brings heights of `sourcesMm` onto cells of `cellMm`. In a smaller pack finer heights are averaged.
 * An average leaves heights coarser than the cell as steps, so a fine survey inside such heights gets straight
 * lines or a curve: both widen to the cell by themselves where the source is finer.
 */
export function heightResampling(
  isExact: boolean,
  cellMm: number,
  sourcesMm: readonly number[],
): string {
  if (isExact) return 'cubic';
  const isAnyFiner = sourcesMm.some((sourceMm) => cellMm > sourceMm * CELL_TOLERANCE);
  const isAnyCoarser = sourcesMm.some((sourceMm) => sourceMm > cellMm);
  return isAnyFiner && !isAnyCoarser ? 'average' : 'bilinear';
}

/**
 * Builds the grid files of `config` into `outDir`; null when it has no `grid` block. With `isCut` the pack has
 * others of one area beside it, and every cell is placed by itself (`dem-utm.ts`). `estimates` are those of packs
 * that are joined; their buildings are the source after those of `config`.
 */
export async function grid(
  config: PackBuildConfig,
  validated: Validated,
  frame: Frame,
  dem: UtmDem,
  runner: GdalRunner,
  workDir: string,
  outDir: string,
  kernelsFile?: string,
  isCut = false,
  estimates: JoinedEstimates | null = null,
): Promise<Result<BuiltGrid | null, PackError>> {
  if (config.grid === null) return ok(null);
  const isExact = config.quality === 'exact';
  // The finest cell that the data is worth, as far as a pack of this size has room for it.
  const wantedMm = isExact
    ? Math.max(
        exactCellMm([...validated.heights, ...validated.surfaces], utmEpsg(frame)),
        leastGridCellMm(frame),
      )
    : validated.finestCellMm;
  // Coarser heights are drawn as a curve through the finer cells that a house needs (ADR-0094).
  const plan = gridPlan(
    frame,
    Math.min(
      wantedMm,
      config.grid.objects === undefined
        ? (estimates?.cellMm ?? Infinity)
        : objectCellMm(config.quality, frame),
    ),
    config.grid.frameCellMm,
  );
  if (!plan.ok) return plan;
  const { frame: cells, nativeLevel } = plan.value;
  const cellMm = cells.cellMm << nativeLevel;
  const isCurve =
    isExact ||
    (config.grid.objects !== undefined && cellMm * CELL_TOLERANCE < validated.finestCellMm);
  const [cols, rows] = nativeSides(cells, nativeLevel);
  const kernels = await builtGridKernels(kernelsFile);
  const [work, out] = [join(workDir, 'grid'), join(outDir, GRID_FOLDER)];
  for (const folder of [work, out]) mkdirSync(folder, { recursive: true });

  const { originEastingM: west, originNorthingM: south, widthM, heightM } = frame;
  const box = [west, south, west + widthM, south + heightM] as const;
  const open: (RawRaster | SparseRaster)[] = [];
  /** `inputs` on the cells of the native level. */
  const warped = async (
    name: string,
    inputs: readonly string[],
    resampling: string,
    more: {
      readonly sourceNoData?: number | 'none';
      readonly isFullDetail?: boolean;
      readonly isExact?: boolean;
    } = {},
  ): Promise<Result<RawRaster, PackError>> => {
    const raw = join(work, `${name}.bin`);
    const run = await warpRaw(runner, inputs, raw, {
      crs: utmEpsg(frame),
      box,
      cols,
      rows,
      resampling,
      isExact: isExact || isCut,
      ...more,
    });
    if (!run.ok) return run;
    const raster = new RawRaster(raw, cols, rows);
    open.push(raster);
    return ok(raster);
  };

  const layers: BuiltGridLayer[] = [];
  const write = async (
    key: BuiltGridLayer['key'],
    sourceIxs: readonly number[],
    native: (col0: number, row0: number) => { cells: TileCells; base: number; shift: number },
    saturated: () => number = () => 0,
  ): Promise<void> => {
    const spec = {
      key,
      frame: cells,
      nativeLevel,
      sourceIx: sourceIxs[0] ?? 0,
      flags: sourceIxs.length > 1 ? TILE_FLAG.mixedSources : 0,
    };
    const file = await writeGridLayer(join(out, `${key}.tgs`), spec, native, kernels);
    layers.push({ ...file, key, nativeLevel, sourceIxs, saturatedCells: saturated() });
  };

  try {
    // The working raster already has these cells: warping the inputs again would give the same heights.
    const isDem = dem.cellM * 1000 === cellMm;
    const ground = await warped(
      'elevation',
      isDem ? [dem.path] : elevationFiles(config),
      heightResampling(
        isCurve,
        cellMm,
        validated.heights.map((file) => file.cellMm),
      ),
      { isExact: isCurve || isCut },
    );
    if (!ground.ok) return ground;
    const elevationIxs = config.elevation.map((_, i) => i);
    await write('elevation', elevationIxs, (col0, row0) =>
      heightTile(heightsOf(ground.value.tile(col0, row0))),
    );

    const ids = [...sourceIds(config), ...(estimates?.outlines == null ? [] : [BUILDINGS_ID])];
    const { objects = null, dsm, canopy, landcover, classes } = config.grid;
    const place = { crs: utmEpsg(frame), box, cellM: cellMm / 1000 };
    /** The raster `input`, averaged where it holds trees that are to stand as blocks; null for none. */
    const heights = async (
      key: 'dsm' | 'canopy',
      input: typeof dsm,
      isBlocks: boolean,
    ): Promise<Result<RawRaster | null, PackError>> => {
      if (input === null) return ok(null);
      const how = isBlocks ? 'average' : heightResampling(isExact, cellMm, []);
      return warped(key, filesOfInput(input), how, { isFullDetail: isBlocks });
    };
    const measured = await heights('dsm', dsm, false);
    if (!measured.ok) return measured;
    const outlines = objects && (await drawOutlines(objects, place, runner, work));
    if (outlines?.ok === false) return outlines;
    const drawn = outlines?.value ?? null;
    const stacks = estimates === null || estimates.mixed.length === 0 ? null : estimates;
    /**
     * The grid of a pack in which nothing is an estimate: its cells are those of its data. Of joined packs only the
     * surveys count: where another one has gaps, its ground may lie apart from the one that counts here.
     */
    const withoutEstimates = () => {
      for (const raster of open.splice(0)) raster.close();
      const [top, ...under] = [...(stacks?.surveys ?? [])].reverse();
      const alone = dsm && top !== undefined ? { ...dsm, path: top, under: under.reverse() } : dsm;
      const bare = {
        ...config,
        grid: config.grid && { ...config.grid, objects: undefined, dsm: alone },
      };
      return grid(bare, validated, frame, dem, runner, workDir, outDir, kernelsFile, isCut);
    };
    const hasBuildings = Object.values(drawn?.counts ?? {}).some((count) => count > 0);
    // The files of a large area hold buildings somewhere, and this pack of it may have none.
    if (objects !== null && !hasBuildings && canopy === null) return await withoutEstimates();
    const trees = await heights('canopy', canopy, objects !== null);
    if (!trees.ok) return trees;
    const canopies = trees.value;
    const all =
      drawn && (await warped('outlines', [drawn.path], 'average', { sourceNoData: 'none' }));
    if (all?.ok === false) return all;
    const built = drawn && (await warped('built', [drawn.path], 'average', { sourceNoData: 0 }));
    if (built?.ok === false) return built;

    type Tile = (col0: number, row0: number) => Float32Array;
    const buildings: Tile | null =
      all && built && ((...at) => buildingsOf(all.value.tile(...at), built.value.tile(...at)));
    const woods: Tile | null = canopies && ((...at) => woodsOf(canopies.tile(...at)));
    /** Writes metres above ground, of which a cell has none where the ground has no height. */
    const writeAbove = async (key: 'surface' | 'canopy', sources: string[], tile: Tile) => {
      let saturated = 0;
      const native = (col0: number, row0: number) => {
        const made = aboveGround(tile(col0, row0));
        saturated += made.saturated;
        return flat(made.cells);
      };
      const ixs = sources.map((id) => ids.indexOf(id)).filter((ix) => ix >= 0);
      await write(key, ixs, native, () => saturated);
    };

    const taken =
      estimates !== null && estimates.above.length > 0
        ? await warped(
            'estimated',
            estimates.above,
            heightResampling(false, cellMm, [estimates.cellMm]),
          )
        : null;
    if (taken?.ok === false) return taken;
    const layered: RawRaster[] = [];
    let survey = measured.value;
    if (stacks !== null) {
      survey = null;
      const how = heightResampling(isExact, cellMm, []);
      if (stacks.surveys.length > 0) {
        const raster = await warped('surveys', stacks.surveys, how);
        if (!raster.ok) return raster;
        survey = raster.value;
      }
      for (const [i, path] of stacks.mixed.entries()) {
        const raster = await warped(`mixed-${String(i)}`, [path], how);
        if (!raster.ok) return raster;
        layered.push(raster.value);
      }
    }
    let raised: string | null = null;
    if (dsm !== null || objects !== null || taken !== null) {
      const estimated = objects === null && estimates === null ? [] : [BUILDINGS_ID, 'canopy'];
      const isWanted = isInside(config.extent, frame);
      let isEstimated = survey === null;
      const standing = stacks && new SparseRaster(join(work, 'raised.bin'), cols, rows);
      if (standing !== null) open.push(standing);
      await writeAbove('surface', ['dsm', ...estimated], (...at) => {
        const bare = ground.value.tile(...at);
        const surface = survey?.tile(...at);
        const partly = layered.map((raster) => raster.tile(...at));
        const guessed = objects
          ? highestOf(buildings?.(...at) ?? null, woods?.(...at) ?? null)
          : taken?.value.tile(...at);
        const own = new Float32Array(bare.length).fill(NaN);
        const above = bare.map((height, i) => {
          if (isNoData(height)) return NaN;
          const top = surface?.[i] ?? NaN;
          // What was measured comes before every estimate.
          if (!isNoData(top)) return top - height;
          const highest = Math.max(...partly.map((tile) => heightOr(tile[i], -Infinity)));
          const isPartly = highest > -Infinity;
          if (isPartly) own[i] = height + highest;
          const estimate = isPartly ? highest : (guessed?.[i] ?? NaN);
          if (!isEstimated && estimate > 0) {
            const [col, row] = [i % GRID_TILE_CELLS, Math.floor(i / GRID_TILE_CELLS)];
            const [x, y] = [at[0] + col + 0.5, at[1] + row + 0.5].map((cell) => cell * place.cellM);
            isEstimated = isWanted(x ?? 0, y ?? 0);
          }
          return estimate;
        });
        standing?.write(...at, own);
        return above;
      });
      // The survey left no building and no wood of the area out, so the pack is that of a survey alone.
      if ((objects !== null || estimates !== null) && !isEstimated) return await withoutEstimates();
      if (standing !== null) {
        raised = join(workDir, 'raised.tif');
        const shape = { crs: place.crs, box, cols, rows, noData: NOT_WRITTEN };
        const made = await tiffOfRaw(runner, standing.path, raised, shape);
        if (!made.ok) return made;
      }
    }
    const treesAlone: Tile | null =
      woods && ((...at) => woodsBesideBuildings(woods(...at), buildings?.(...at) ?? null));
    if (canopies !== null) {
      await writeAbove('canopy', ['canopy'], (...at) =>
        objects === null || treesAlone === null ? canopies.tile(...at) : treesAlone(...at),
      );
    }
    let blocks: BlockInputs | null = null;
    // A measured surface raises the map itself, and blocks on it would show each house twice.
    if (objects !== null && dsm === null) {
      const steps = join(workDir, 'woods.bin');
      const hasWoods = treesAlone !== null && writeWoodSteps(steps, frame, place.cellM, treesAlone);
      const outlines = drawn && hasBuildings ? join(workDir, 'buildings.gpkg') : null;
      if (drawn && outlines !== null) renameSync(drawn.outlines, outlines);
      blocks = { outlines, woods: hasWoods ? steps : null };
    }
    if (landcover !== null) {
      const raster = await warped('landcover', filesOfInput(landcover), 'mode');
      if (!raster.ok) return raster;
      const codes = new Set(classes.map(({ code }) => code));
      await write('landcover', [ids.indexOf('landcover')], (...at) =>
        flat(codesOf(raster.value.tile(...at), codes)),
      );
    }

    const compared = (pack: string, sources: readonly string[]) => {
      return heightDifferences({ pack, crs: utmEpsg(frame), box, sources }, runner, work);
    };
    const [bare, surface] = [join(work, 'elevation.bin'), join(work, 'dsm.bin')];
    if (dsm !== null) roundSurface(surface, bare);
    roundToCentimetres(bare);
    const ofGround = await compared(bare, elevationFiles(config));
    if (!ofGround.ok) return ofGround;
    let used = 0;
    const differences: HeightDifference[] = config.elevation.map((input) => {
      const from = used;
      used += filesOfInput(input).length;
      return worstOf(ofGround.value.slice(from, used));
    });
    if (dsm !== null) {
      const ofSurface = await compared(surface, filesOfInput(dsm));
      if (!ofSurface.ok) return ofSurface;
      differences[ids.indexOf('dsm')] = worstOf(ofSurface.value);
    }
    const none = { withHeight: 0, withFloors: 0, withTypical: 0 };
    return ok({
      frame: cells,
      layers,
      differences,
      raised,
      blocks,
      objects:
        objects === null
          ? (estimates?.objects ?? null)
          : {
              ...(drawn?.counts ?? none),
              floorMm: objects.floorMm,
              typicalMm: objects.typicalMm,
            },
    });
  } catch (error) {
    if (error instanceof DataError) return err(error);
    throw error;
  } finally {
    for (const raster of open) raster.close();
    rmSync(work, { recursive: true, force: true });
  }
}

/** A height, or `none` where the raster has none. */
const heightOr = (value: number | undefined, none: number): number =>
  value === undefined || isNoData(value) ? none : value;

const isNoData = (value: number): boolean => value === DEM_NO_DATA || Number.isNaN(value);

/** A tile whose values are what its cells hold. */
const flat = (cells: Uint8Array) => ({ cells, base: 0, shift: 0 });

/** Metres as whole centimetres. */
export function heightsOf(values: Float32Array): Int32Array {
  const heights = new Int32Array(GRID_TILE_CELLS * GRID_TILE_CELLS);
  values.forEach((value, at) => {
    const cm = isNoData(value) ? NO_HEIGHT_CM : heightCmOf(value);
    if (cm !== NO_HEIGHT_CM && !(cm >= HEIGHT_MIN_CM && cm <= HEIGHT_MAX_CM)) {
      const message = `the elevation holds ${String(value)}: a height is from -1,000 to 9,000 m`;
      throw new DataError('pack.input-invalid', { field: 'elevation' }, { message });
    }
    heights[at] = cm;
  });
  return heights;
}

/** Metres above ground as quarter metres, and how many cells were cut to 63.5 m. */
function aboveGround(values: Float32Array): { cells: Uint8Array; saturated: number } {
  const cells = new Uint8Array(values.length);
  let saturated = 0;
  values.forEach((value, at) => {
    const q = isNoData(value) ? NO_ABOVE_GROUND : aboveGroundOf(value);
    if (!isNoData(value) && q > ABOVE_GROUND_MAX) saturated += 1;
    cells[at] = isNoData(value) ? q : Math.min(q, ABOVE_GROUND_MAX);
  });
  return { cells, saturated };
}

/** The codes of the land cover; one that the configuration does not name is refused. */
function codesOf(values: Float32Array, named: ReadonlySet<number>): Uint8Array {
  return Uint8Array.from(values, (value) => {
    if (isNoData(value)) return 0xff;
    if (named.has(value)) return value;
    const message = `the land cover holds ${String(value)}, which grid.classes does not name`;
    throw new DataError('pack.input-invalid', { field: 'grid.landcover' }, { message });
  });
}
