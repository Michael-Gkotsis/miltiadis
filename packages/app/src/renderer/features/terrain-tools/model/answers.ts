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
import type { AnalysisRaster } from '@/shared/map-adapter/index.ts';
import type { TerrainClient, TerrainLayer, TerrainState } from '@/shared/worker-client/index.ts';
import { gridPointOf, placeOf, type GridPlace } from '@/shared/lib/index.ts';
import type { Section } from '../lib/section.ts';
import type { AnalysisSettings } from './analysis-settings.ts';

export type Service = Pick<
  TerrainClient,
  'store' | 'lineOfSight' | 'profile' | 'viewshed' | 'cancelStream'
>;
export type Ready = Extract<TerrainState, { readonly status: 'ready' }>;

type Sight = Extract<
  Awaited<ReturnType<TerrainClient['lineOfSight']>>,
  { readonly ok: true }
>['value'];

/** Why there is no answer. */
export type Problem = 'outside' | 'failed';

/** What is known of the line. */
export interface LineAnswer {
  readonly kind: 'sight' | 'profile';
  readonly section: Section;
  readonly sight: Sight['fromA'] | null;
  /** The first thing in the way. */
  readonly blockedAt: Geodetic | null;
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

const problemOf = ({ code }: { readonly code: string }): Problem =>
  code === 'terrain.outside' ? 'outside' : 'failed';

/** The places of the straight line on the grid from `a` to `b`. */
const between =
  (frame: PackFrame, a: GridPlace, b: GridPlace): LineAnswer['placeAt'] =>
  (part) =>
    placeOf(frame, {
      xMm: Math.round(a.xMm + (b.xMm - a.xMm) * part),
      yMm: Math.round(a.yMm + (b.yMm - a.yMm) * part),
    });

/** Asks the service about a line; the answer or the reason for none. */
export async function answerLine(
  terrain: Service,
  frame: PackFrame,
  question: LineQuestion,
): Promise<LineAnswer | Problem> {
  const [a, b] = [gridPointOf(frame, question.a), gridPointOf(frame, question.b)];
  if (a === null || b === null) return 'outside';
  // On the ground and between the places themselves, as a measured line: lengths on the grid differ by up to
  // 0.1 %, and a sight line runs between the middles of cells.
  const measured = geodesicInverse(question.a, question.b);
  const lengthMm = measured.ok ? measured.value.distanceM * 1000 : 0;
  if (question.kind === 'profile') {
    const found = await terrain.profile({ a, b });
    if (!found.ok) return problemOf(found.error);
    const { cellMm, groundMm } = found.value;
    const section = { lengthMm, cellMm, groundMm, lineMm: null };
    return {
      kind: 'profile',
      section,
      sight: null,
      blockedAt: null,
      placeAt: between(frame, a, b),
    };
  }
  const { observerMm, targetMm, blockMode, isCurved } = question;
  const heights = { observerHeightMm: observerMm, targetHeightMm: targetMm };
  const found = await terrain.lineOfSight({
    a,
    b,
    ...heights,
    blockMode,
    isCurved,
    hasProfile: true,
  });
  if (!found.ok) return problemOf(found.error);
  const { from, to, lengthMm: gridMm, cellMm, dropMm, fromA, profile } = found.value;
  const block = fromA.firstBlockDistMm;
  const part = block === null || gridMm === 0 ? null : block / gridMm;
  const placeAt = between(frame, from, to);
  const blockedAt = part === null ? null : placeAt(part);
  const groundMm = [...(profile?.blockMm ?? [])].map((mm) => (mm < NO_HEIGHT_MM ? null : mm));
  // Without the height of one end there is no line at all: every station then has the mark.
  const stations = [...(profile?.lineMm ?? [])];
  const lineMm = stations.some((mm) => mm < NO_HEIGHT_MM) ? null : stations;
  const section = { lengthMm, cellMm, groundMm, lineMm, dropMm };
  const firstBlockDistMm = part === null ? null : part * lengthMm;
  return { kind: 'sight', section, sight: { ...fromA, firstBlockDistMm }, blockedAt, placeAt };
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
  { cellMm, originCol, originRow, cols, rows, offset }: TerrainLayer,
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
    hidden: so.hidden + counts.hidden * times,
    unknown: so.unknown + counts.unknown * times,
  };
}
