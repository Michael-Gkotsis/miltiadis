/**
 * What an area larger than one pack becomes: into how many packs it may be cut, and what they cost together
 * (M16 plan T13, T15).
 *
 * @remarks
 * Owns: `planArea`: the choices that a planner has, which packs have no heights, and the sums.
 * Does not own: where the cuts lie (`split-area.ts`) or the cost of one pack (`estimate.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 */
import { GRID_CELL_LADDER_MM, ok, type DataError, type Result } from '@miltiadis/domain';
import type { PackQuality } from '../quality.ts';
import { estimatePack, exactCell, type PackCost } from './estimate.ts';
import { leastGridCellMm } from '../steps/grid.ts';
import { partsOf, type Box, type HeightsFile, type InspectedFile } from './inspect.ts';
import { largestSideM, splitArea, type AreaPart } from './split-area.ts';

type Cell = (typeof GRID_CELL_LADDER_MM)[number];

/** One way to cut an area. */
export interface AreaCut {
  /** The longest side of a pack; the same area and side give the same packs (`splitArea`). */
  readonly sideM: number;
  /** Whether the packs have room for the cells of the files. */
  readonly isEveryCell: boolean;
  /** The packs that are built, without those that no file has heights in. */
  readonly parts: readonly AreaPart[];
  readonly emptyParts: number;
  /** Of all packs. They are built one after another, so the room to work is that of the largest one. */
  readonly cost: PackCost;
  /** What keeping the files adds, once for every pack that a file reaches into. */
  readonly originalBytes: number;
}

/** The choices for an area by quality, the one with the finest cells first; one or two for each. */
export type AreaPlan = Readonly<Record<PackQuality, readonly AreaCut[]>>;

/** The cell that the heights are worth in a pack of this quality, whatever zone it is in. */
function wantedCell(heights: readonly HeightsFile[], area: Box, zones: readonly number[]) {
  const finest = Math.min(...heights.map(({ cellMm }) => cellMm));
  const smaller = GRID_CELL_LADDER_MM.findLast((cell) => cell <= Math.max(1000, finest));
  const exact = Math.min(...zones.map((zone) => exactCell(heights, zone, area)));
  return { smaller: smaller ?? 1000, exact: exact as Cell } satisfies Record<PackQuality, Cell>;
}

/** Bytes for each cell of the rasters that laser points, lines and single points become: ground, surface, and one more. */
const SHAPE_CELL_BYTES = 12;

/**
 * The room for the rasters of `heights` that are points or lines. They are made once for all packs, each kind as
 * one raster around all of its files, in cells that the finest of `parts` can have.
 */
function shapeBytes(
  heights: readonly HeightsFile[],
  area: Box,
  parts: readonly AreaPart[],
): number {
  const leastMm = Math.min(...parts.map(({ frame }) => leastGridCellMm(frame)));
  const bytesOf = (files: readonly HeightsFile[]): number => {
    if (files.length === 0) return 0;
    const edge = (at: 0 | 1 | 2 | 3) => files.map(({ box }) => box[at]);
    const west = Math.max(area[0], Math.min(...edge(0)));
    const south = Math.max(area[1], Math.min(...edge(1)));
    const east = Math.min(area[2], Math.max(...edge(2)));
    const north = Math.min(area[3], Math.max(...edge(3)));
    if (east <= west || north <= south) return 0;
    const metres = 111_320;
    const alongM = (east - west) * metres * Math.cos((((south + north) / 2) * Math.PI) / 180);
    const cellM = Math.max(leastMm, Math.min(...files.map(({ cellMm }) => cellMm))) / 1000;
    return Math.round((alongM * (north - south) * metres * SHAPE_CELL_BYTES) / cellM ** 2);
  };
  return (
    bytesOf(heights.filter(({ points }) => points !== undefined)) +
    bytesOf(heights.filter(({ shapes }) => shapes !== undefined))
  );
}

/** The packs of a cut with what they cost; null for a cut in which no pack has heights. */
function costed(
  files: readonly InspectedFile[],
  area: Box,
  trees: readonly InspectedFile[],
  quality: PackQuality,
  all: readonly AreaPart[],
  sideM: number,
  isEveryCell: boolean,
): AreaCut | null {
  const sum = { packBytes: 0, seconds: 0, originalBytes: 0 };
  let roomBytes = 0;
  const parts = all.filter(({ box, frame }) => {
    const estimate = estimatePack(files, box, trees, frame.utmZone);
    if (estimate === null) return false;
    const { packBytes, workBytes, seconds } = estimate[quality];
    sum.packBytes += packBytes;
    sum.seconds += seconds;
    sum.originalBytes += estimate.originalBytes;
    roomBytes = Math.max(roomBytes, workBytes - packBytes);
    return true;
  });
  if (parts.length === 0) return null;
  const { packBytes, seconds, originalBytes } = sum;
  const heights = files.flatMap(partsOf).filter((file) => file.kind === 'heights');
  roomBytes += shapeBytes(heights, area, parts);
  return {
    sideM,
    isEveryCell,
    parts,
    emptyParts: all.length - parts.length,
    cost: { packBytes, workBytes: packBytes + roomBytes, seconds },
    originalBytes,
  };
}

/**
 * The ways to cut `area` for packs of `files`: into packs that have room for the cells of the files, and into
 * the fewest. Where the first would be more packs than an area can have, the next coarser cell takes its place.
 * `trees` say how high trees stand; they count in the costs.
 *
 * @returns Null when the area is one pack or no file has heights in it; an error of `splitArea` when it cannot
 *   be cut.
 */
export function planArea(
  files: readonly InspectedFile[],
  area: Box,
  trees: readonly InspectedFile[] = [],
): Result<AreaPlan | null, DataError> {
  const fewest = splitArea(area, largestSideM(64_000));
  if (!fewest.ok) return fewest;
  const heights = files
    .flatMap(partsOf)
    .filter((file): file is HeightsFile => file.kind === 'heights');
  if (fewest.value.length === 1 || heights.length === 0) return ok(null);
  const wanted = wantedCell(
    heights,
    area,
    fewest.value.map(({ frame }) => frame.utmZone),
  );
  const largest = largestSideM(64_000);
  const cutsFor = (quality: PackQuality): AreaCut[] => {
    const cuts: (AreaCut | null)[] = [];
    for (const cell of GRID_CELL_LADDER_MM.filter((each) => each >= wanted[quality])) {
      const side = largestSideM(cell);
      if (side === largest) break;
      const parts = splitArea(area, side);
      if (!parts.ok) continue;
      cuts.push(costed(files, area, trees, quality, parts.value, side, cell === wanted[quality]));
      break;
    }
    const isEveryCell = largestSideM(wanted[quality]) === largest;
    cuts.push(costed(files, area, trees, quality, fewest.value, largest, isEveryCell));
    return cuts.filter((cut) => cut !== null);
  };
  const plan = { exact: cutsFor('exact'), smaller: cutsFor('smaller') };
  return ok(plan.exact.length === 0 ? null : plan);
}
