/**
 * What the pack says of the ground in a drawn area: its heights, its slopes and its kinds (M2 plan, T84).
 *
 * @remarks
 * Owns: asking for them and counting them up, and the shares of kinds of ground along a line.
 * Does not own: which cells lie in the area (`../lib/area-cells.ts`), what kind of ground is where
 * (`ground.ts`), the service (`shared/worker-client`) or words (`../ui/drawn-figures.tsx`).
 * Runs in: Electron renderer.
 */
import type { Geodetic } from '@miltiadis/domain';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import { cellsWithin, type AreaCells } from '../lib/area-cells.ts';
import type { GradeClass } from '../lib/grade.ts';
import type { GroundKind } from '../lib/ground-kinds.ts';
import { SLOPE_CLASSES } from '../lib/looks.ts';
import { placeOf } from '../lib/places.ts';
import type { Problem } from './answers.ts';
import type { GroundTeller } from './ground.ts';
import { TILE_CELLS } from './slope-tiles.ts';

/** A part of the whole, 0 to 1. */
export interface Share<K> {
  /** Null where no data says it. */
  readonly kind: K;
  readonly share: number;
}

export interface AreaFigures {
  readonly lowestMm: number;
  readonly highestMm: number;
  readonly meanMm: number;
  /** The largest first. */
  readonly slopes: readonly Share<GradeClass>[];
  readonly ground: readonly Share<GroundKind | null>[];
  /** From one place that was read to the next. */
  readonly everyMm: number;
  /** Some of it lies off the pack or where no height is known. */
  readonly hasGaps: boolean;
}

/** Places in one question; the service takes at most 990. */
const PLACES = 900;
/** More places than this change no share by a whole percent or two. */
const GROUND_PLACES = 400;
/** The band of a slope tile where no slope is known. */
const NO_BAND = 255;

/** The shares of what there is most of first; none of nothing. */
export function sharesOf<K>(all: readonly K[]): readonly Share<K>[] {
  const counts = new Map<K, number>();
  for (const each of all) counts.set(each, (counts.get(each) ?? 0) + 1);
  return Array.from(counts, ([kind, count]) => ({ kind, share: count / all.length })).sort(
    (a, b) => b.share - a.share,
  );
}

const classOf = (band: number): GradeClass =>
  SLOPE_CLASSES.findLast(({ fromBand }) => band >= fromBand)?.id ?? 'flat';

type Service = Pick<TerrainClient, 'store' | 'heightsAt' | 'slopeTiles'>;

/** The class of slope of each cell that has one; null where the service fails. */
async function slopesIn(
  terrain: Service,
  { level, cells }: AreaCells,
): Promise<readonly GradeClass[] | null> {
  const byTile = new Map<string, { col: number; row: number; inTile: number[] }>();
  for (const [x, y] of cells) {
    const [col, row] = [Math.floor(x / TILE_CELLS), Math.floor(y / TILE_CELLS)];
    const key = `${String(col)}/${String(row)}`;
    const tile = byTile.get(key) ?? { col, row, inTile: [] };
    tile.inTile.push((y % TILE_CELLS) * TILE_CELLS + (x % TILE_CELLS));
    byTile.set(key, tile);
  }
  const tiles = [...byTile.values()];
  const answer = await terrain.slopeTiles(tiles.map(({ col, row }) => ({ level, col, row })));
  if (!answer.ok) return null;
  return tiles.flatMap(({ inTile }, i) =>
    inTile.flatMap((at) => {
      const band = answer.value[i]?.[at] ?? NO_BAND;
      return band === NO_BAND ? [] : [classOf(band)];
    }),
  );
}

/**
 * The heights and slopes in `edges`, closed lines, and the kinds of ground that `teller` knows there.
 * Once `isWanted` says no, nobody waits for the answer, and nothing more is asked for.
 */
export async function areaFiguresOf(
  terrain: Service,
  teller: Pick<GroundTeller, 'kindsAt'>,
  edges: readonly (readonly Geodetic[])[],
  isWanted: () => boolean = () => true,
): Promise<AreaFigures | Problem> {
  const state = terrain.store.getState();
  if (state.status !== 'ready') return 'failed';
  const { frame, manifest } = state;
  const grid = manifest.analysisGrid;
  const area = cellsWithin(frame, edges, {
    cellMm: grid?.frame.cellMm ?? 1000,
    levelCount: grid?.frame.levelCount ?? 1,
    nativeLevel: grid?.layers.find(({ key }) => key === 'elevation')?.nativeLevel ?? 0,
  });
  if (area === null) return 'outside';
  const { cells, cellMm, everyMm, isCut } = area;
  const middles = cells.map(([col, row]) => ({
    xMm: Math.round((col + 0.5) * cellMm),
    yMm: Math.round((row + 0.5) * cellMm),
  }));

  let [lowestMm, highestMm, sumMm, known] = [Infinity, -Infinity, 0, 0];
  for (let i = 0; i < middles.length; i += PLACES) {
    const answer = await terrain.heightsAt(middles.slice(i, i + PLACES));
    if (!answer.ok || !isWanted()) return 'failed';
    for (const mm of answer.value.groundMm) {
      if (mm === null) continue;
      lowestMm = Math.min(lowestMm, mm);
      highestMm = Math.max(highestMm, mm);
      sumMm += mm;
      known += 1;
    }
  }
  if (known === 0) return 'outside';
  const slopes = await slopesIn(terrain, area);
  if (slopes === null || !isWanted()) return 'failed';

  const step = Math.max(1, cells.length / GROUND_PLACES);
  const asked = Array.from({ length: Math.ceil(cells.length / step) }, (_, i) => {
    const middle = middles[Math.floor(i * step)];
    return middle === undefined ? null : placeOf(frame, middle);
  }).filter((place) => place !== null);
  return {
    lowestMm,
    highestMm,
    meanMm: sumMm / known,
    slopes: sharesOf(slopes),
    ground: sharesOf(await teller.kindsAt(asked)),
    everyMm,
    hasGaps: isCut || known < cells.length,
  };
}
