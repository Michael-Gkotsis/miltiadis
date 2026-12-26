/**
 * What the terrain service says of a line and of a view, in the words of the tools (M2 plan 8).
 *
 * @remarks
 * Owns: the question for a sight line or a profile and its answer as a section; the parts of a viewshed as
 * rasters of the map, with what a finer part draws already left out of a coarser one.
 * Does not own: when something is asked (`terrain-tools.ts`, `kept.ts`) or the service
 * (`shared/worker-client`).
 * Runs in: Electron renderer.
 */
import { geodesicInverse, type Geodetic, type PackFrame } from '@miltiadis/domain';
import { hasEstimates } from '@/entities/terrain-pack/index.ts';
import type { AnalysisRaster } from '@/shared/map-adapter/index.ts';
import type { TerrainClient, TerrainLayer, TerrainState } from '@/shared/worker-client/index.ts';
import { gridPointOf, placeOf, type GridPlace } from '@/shared/lib/index.ts';
import { stationAt, type Section, type StandingObject } from '../lib/section.ts';
import { hasObjects, heightCellMm } from '../lib/sources.ts';
import type { AnalysisSettings } from './analysis-settings.ts';

export type Service = Pick<
  TerrainClient,
  'store' | 'lineOfSight' | 'profile' | 'heightsAt' | 'viewshed' | 'cancelStream'
>;
export type Ready = Extract<TerrainState, { readonly status: 'ready' }>;

type Sight = Extract<
  Awaited<ReturnType<TerrainClient['lineOfSight']>>,
  { readonly ok: true }
>['value'];

/** A sight line and a viewshed reach no farther: the engine counts the curve of the earth up to here. */
export const MOST_REACH_M = 30_000;

/** Why there is no answer. `far`: over `MOST_REACH_M`; `near`: both ends lie in one cell of the heights. */
export type Problem = 'outside' | 'failed' | 'memory' | 'far' | 'near';

/** What is known of the line. */
export interface LineAnswer {
  readonly kind: 'sight' | 'profile';
  readonly section: Section;
  readonly sight: Sight['fromA'] | null;
  /** The first thing in the way. */
  readonly blockedAt: Geodetic | null;
  /** What that is, where the pack estimates what stands on the ground; null for the ground. */
  readonly blockedBy: StandingObject | null;
  /** Whether each end lies in a cell with a building or trees: the eye and the target are on the ground there. */
  readonly isInside: { readonly a: boolean; readonly b: boolean };
  /** The place at a part of the length, 0 to 1. */
  readonly placeAt: (part: number) => Geodetic | null;
}

export interface LineQuestion extends Pick<
  AnalysisSettings,
  'observerMm' | 'targetMm' | 'blockMode' | 'isCurved'
> {
  readonly kind: 'sight' | 'profile';
  readonly a: Geodetic;
  readonly b: Geodetic;
}

/** Heights under this are marks for a height that is not known. */
const NO_HEIGHT_MM = -2_000_000_000;

/** Lower than this is grass, a car or the noise of a survey, and nobody is inside of it. */
const LEAST_OBJECT_MM = 2000;

/** Whether each of `points` lies in a cell with a building or trees, as far as those count. */
export async function areInside(
  terrain: Service,
  points: readonly GridPlace[],
  blockMode: AnalysisSettings['blockMode'],
): Promise<readonly boolean[]> {
  const state = terrain.store.getState();
  if (blockMode === 'bare' || state.status !== 'ready' || !hasObjects(state.manifest)) {
    return points.map(() => false);
  }
  const found = await terrain.heightsAt(points, { hasWoods: true });
  return points.map((_, i) => found.ok && (found.value.objectMm[i] ?? 0) >= LEAST_OBJECT_MM);
}

/** One station of heights of objects for each of `count` at equal distances. */
const spread = (heights: readonly (number | null)[], count: number): number[] =>
  Array.from({ length: count }, (_, i) => {
    const at = Math.round((i / Math.max(1, count - 1)) * (heights.length - 1));
    // The stations of two calculations lie up to one apart.
    return Math.max(...[at - 1, at, at + 1].map((near) => heights[near] ?? 0));
  });

/** What stands at each station, `heightMm` of it, told apart by the heights of the buildings alone. */
function objectsOf(
  heightMm: readonly number[],
  buildings: { readonly objectMm: readonly (number | null)[]; readonly cellMm: number },
  isCoarse: boolean,
): (StandingObject | null)[] {
  const buildingMm = spread(buildings.objectMm, heightMm.length);
  return heightMm.map((height, i) => {
    if (height <= 0) return null;
    const isBuilding = 2 * (buildingMm[i] ?? 0) >= height;
    return { kind: isCoarse ? 'either' : isBuilding ? 'building' : 'trees', heightMm: height };
  });
}

/** `unfit`: the service takes no such line, one too long or too short, however often it is asked. */
type LineProblem = Problem | 'unfit';

const problemOf = ({ code }: { readonly code: string }): LineProblem =>
  code === 'terrain.outside' ? 'outside' : code === 'terrain.request' ? 'unfit' : 'failed';

/** The places of the straight line on the grid from `a` to `b`. */
const between =
  (frame: PackFrame, a: GridPlace, b: GridPlace): LineAnswer['placeAt'] =>
  (part) =>
    placeOf(frame, {
      xMm: Math.round(a.xMm + (b.xMm - a.xMm) * part),
      yMm: Math.round(a.yMm + (b.yMm - a.yMm) * part),
    });

/** Asks the service about a line; the answer or the reason for none. */
export async function askLine(
  terrain: Service,
  frame: PackFrame,
  question: LineQuestion,
): Promise<LineAnswer | LineProblem> {
  const [a, b] = [gridPointOf(frame, question.a), gridPointOf(frame, question.b)];
  if (a === null || b === null) return 'outside';
  // On the ground and between the places themselves, as a measured line: lengths on the grid differ by up to
  // 0.1 %, and a sight line runs between the middles of cells.
  const measured = geodesicInverse(question.a, question.b);
  const lengthMm = measured.ok ? measured.value.distanceM * 1000 : 0;
  const { observerMm, targetMm, blockMode, isCurved } = question;
  const state = terrain.store.getState();
  const hasBlocks =
    blockMode !== 'bare' && state.status === 'ready' && hasEstimates(state.manifest);
  const nativeMm = state.status === 'ready' ? heightCellMm(state.manifest) : 0;
  if (question.kind === 'profile') {
    const found = await terrain.profile({ a, b });
    if (!found.ok) return problemOf(found.error);
    const { cellMm, groundMm } = found.value;
    // Trees are left out of the first one.
    const all = hasBlocks ? await terrain.profile({ a, b }, { hasWoods: true }) : null;
    if (all?.ok === false) return problemOf(all.error);
    const heights = all?.value.objectMm.map((mm) => mm ?? 0) ?? [];
    const objects = objectsOf(heights, found.value, cellMm > nativeMm);
    const section = { lengthMm, cellMm, groundMm, lineMm: null, ...(hasBlocks && { objects }) };
    return {
      ...{ kind: 'profile', section, sight: null, blockedAt: null, blockedBy: null },
      isInside: { a: false, b: false },
      placeAt: between(frame, a, b),
    };
  }
  const heights = { observerHeightMm: observerMm, targetHeightMm: targetMm };
  const request = { a, b, ...heights, blockMode, isCurved, hasProfile: true };
  const found = await terrain.lineOfSight(request);
  if (!found.ok) return problemOf(found.error);
  const { from, to, lengthMm: gridMm, cellMm, dropMm, fromA, profile } = found.value;
  const block = fromA.firstBlockDistMm;
  const part = block === null || gridMm === 0 ? null : block / gridMm;
  const placeAt = between(frame, from, to);
  const blockedAt = part === null ? null : placeAt(part);
  // Without the height of one end there is no line at all: every station then has the mark.
  const stations = [...(profile?.lineMm ?? [])];
  const known = (mm: number): number | null => (mm < NO_HEIGHT_MM ? null : mm);
  const blockMm = [...(profile?.blockMm ?? [])];
  const bareMm = profile?.groundMm ?? null;
  const ground = {
    groundMm: [...(bareMm ?? blockMm)].map(known),
    lineMm: stations.some((mm) => mm < NO_HEIGHT_MM) ? null : stations,
  };
  let section: Section = { lengthMm, cellMm, dropMm, ...ground };
  if (bareMm !== null) {
    const buildings = await terrain.profile({ a: from, b: to });
    if (!buildings.ok) return problemOf(buildings.error);
    // Where the ground has no height, neither has what stands on it.
    const standing = blockMm.map((mm, i) => Math.max(0, mm - (bareMm[i] ?? mm)));
    const isCoarse = Math.max(cellMm, buildings.value.cellMm) > nativeMm;
    section = { ...section, objects: objectsOf(standing, buildings.value, isCoarse) };
  }
  const blockedBy = part === null ? null : (section.objects?.[stationAt(section, part)] ?? null);
  const [inA = false, inB = false] = await areInside(terrain, [a, b], blockMode);
  const onGround = (mm: number | null): number | null =>
    mm === null || gridMm === 0 ? null : (mm / gridMm) * lengthMm;
  const over = fromA.overGround;
  return {
    kind: 'sight',
    section,
    sight: {
      ...fromA,
      firstBlockDistMm: onGround(block),
      overGround: over && { ...over, firstBlockDistMm: onGround(over.firstBlockDistMm) },
    },
    ...{ blockedAt, blockedBy, isInside: { a: inA, b: inB }, placeAt },
  };
}

/** `askLine` for the cards, which say of an unfit line whether it is too long or too short. */
export async function answerLine(
  terrain: Service,
  frame: PackFrame,
  question: LineQuestion,
): Promise<LineAnswer | Problem> {
  const found = await askLine(terrain, frame, question);
  if (found !== 'unfit') return found;
  const measured = geodesicInverse(question.a, question.b);
  // Half of the reach tells the two apart: lengths on the grid differ a little from those on the ground.
  return measured.ok && measured.value.distanceM > MOST_REACH_M / 2 ? 'far' : 'near';
}

/** How far a part reaches from `place`; it may be cut at the edge of the grid on some sides. */
export function reachOf(layer: TerrainLayer, { xMm, yMm }: GridPlace): number {
  const { cellMm, originCol, originRow, cols, rows } = layer;
  return Math.max(
    xMm - originCol * cellMm,
    (originCol + cols) * cellMm - xMm,
    yMm - originRow * cellMm,
    (originRow + rows) * cellMm - yMm,
  );
}

/** A part as a raster of the map, less what finer parts draw within `reachMm` of `place`. */
export function rasterOf(
  { frame, engine }: Ready,
  { cellMm, originCol, originRow, cols, rows, offset, overGroundOffset }: TerrainLayer,
  place: GridPlace,
  reachMm: number,
): Omit<AnalysisRaster, 'id' | 'order' | 'release'> {
  return {
    kind: 'view',
    frame,
    cellMm,
    originCol,
    originRow,
    cols,
    rows,
    data: new Uint8Array(engine.memory.buffer, offset, cols * rows * 4),
    ...(overGroundOffset !== null && {
      overGround: new Uint8Array(engine.memory.buffer, overGroundOffset, cols * rows * 4),
    }),
    eye: place,
    ...(reachMm > 0 ? { hole: { ...place, radiusMm: reachMm } } : {}),
  };
}

/** Cells of all parts so far, in cells of the first one. */
export function added(
  so: TerrainLayer['counts'] | undefined,
  cellMm: number | undefined,
  { counts, cellMm: own }: TerrainLayer,
): TerrainLayer['counts'] {
  if (so === undefined || cellMm === undefined) return counts;
  const times = (own / cellMm) ** 2;
  return {
    seen: so.seen + counts.seen * times,
    marginal: so.marginal + counts.marginal * times,
    probablyHidden: so.probablyHidden + counts.probablyHidden * times,
    hidden: so.hidden + counts.hidden * times,
    unknown: so.unknown + counts.unknown * times,
  };
}

/** All cells that were looked at. */
export const cellsOf = (counts: TerrainLayer['counts']): number =>
  counts.seen + counts.marginal + counts.probablyHidden + counts.hidden + counts.unknown;
