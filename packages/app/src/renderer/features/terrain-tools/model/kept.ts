/**
 * Lines and views that were kept on the map, with a label and names of their own (M2 plan, T31).
 *
 * @remarks
 * Owns: what a kept one is, and working out anew those whose card is closed: after a close, another pack,
 * other heights or another way of reckoning. The rasters of closed views are copies outside the memory of
 * the service, so that they never take the room that the next question needs.
 * Does not own: the list and which one is open (`terrain-tools.ts`), or drawing the lines (`../lib/overlay.ts`).
 * Runs in: Electron renderer. The project saves them (`keep-in-project.ts`).
 *
 * INVARIANT: only a view that is shown and closed has rasters here, and none has while they are set aside.
 */
import type { Geodetic } from '@miltiadis/domain';
import type { AnalysisRaster, MapAdapter } from '@/shared/map-adapter/index.ts';
import type { TerrainLayer } from '@/shared/worker-client/index.ts';
import { viewLooks } from '../lib/looks.ts';
import { gridPointOf } from '@/shared/lib/index.ts';
import type { AnalysisSettings } from './analysis-settings.ts';
import {
  added,
  answerLine,
  rasterOf,
  reachOf,
  type LineAnswer,
  type Problem,
  type Ready,
  type Service,
} from './answers.ts';
import type { TerrainTool } from './tool-points.ts';

export interface Kept {
  readonly id: number;
  readonly kind: TerrainTool;
  /** Counts within its kind: names it while it has no label. */
  readonly number: number;
  /** As typed; empty for none. */
  readonly label: string;
  /** The names of the places as typed; empty for the usual ones. A view has only `a`. */
  readonly names: { readonly a: string; readonly b: string };
  /** The place of the eye, for a view the only one. */
  readonly a: Geodetic;
  readonly b: Geodetic | null;
  readonly observerMm: number;
  readonly targetMm: number;
  /** Used by a view only. */
  readonly radiusM: number;
  /** The group that it is listed and hidden with, by its id in the project; `null` for none. */
  readonly groupId: number | null;
  /** Hidden by the planner. */
  readonly isHidden: boolean;
  /** Off the map by its own word or that of its group, or since others alone are shown (`terrain-tools.ts`). */
  readonly isAway: boolean;
  /** Taken off the map to spare memory, until it is asked for again; this is not saved. */
  readonly isLeftOut: boolean;
  readonly line: LineAnswer | null;
  /** Of a view, in cells. */
  readonly counts: TerrainLayer['counts'] | null;
  /** Why the open pack gives no answer. */
  readonly problem: Problem | null;
}

/** The raster of a band of a closed view. */
const rasterIdOf = (id: number, band: number): string => `kept-${String(id)}-${String(band)}`;
/** The kept view that a raster is of; null for a raster of something else. */
export function keptIdOf(rasterId: string): number | null {
  const id = /^kept-(\d+)-\d+$/.exec(rasterId)?.[1];
  return id === undefined ? null : Number(id);
}

export const isOffMap = ({ isAway, isLeftOut }: Kept): boolean => isAway || isLeftOut;

/** The copies of closed views take no more than this; the oldest go first. */
const MAX_BYTES = 256 * 1_048_576;
/** The stream of their viewsheds, apart from the one of the open card. */
const KEPT_STREAM = 3;

export interface KeptDeps {
  readonly map: Pick<MapAdapter, 'analysis'>;
  readonly terrain: Service;
  readonly settings: () => AnalysisSettings;
  readonly list: () => readonly Kept[];
  readonly isOpen: (id: number) => boolean;
  readonly amend: (id: number, to: Partial<Kept>) => void;
}

export interface KeptWork {
  /** Works these out anew, one after another; open and hidden ones are left alone. */
  readonly refresh: (ids: readonly number[]) => void;
  /** Takes the rasters of a view off the map. */
  readonly drop: (id: number) => void;
  /** Takes the rasters of all views off the map while something else shows what they see together. */
  readonly setAside: (isAside: boolean) => void;
  /** Resolves once nothing is being worked out. */
  readonly settled: () => Promise<void>;
}

/** Whether two states of one ask the same question and lie on the map alike. */
export const isSameWork = (one: Kept, other: Kept | undefined): boolean =>
  other !== undefined &&
  (['kind', 'a', 'b', 'observerMm', 'targetMm', 'radiusM', 'isAway', 'isLeftOut'] as const).every(
    (key) => one[key] === other[key],
  );

export function createKeptWork(deps: KeptDeps): KeptWork {
  const { map, terrain, settings, list, isOpen, amend } = deps;
  const due = new Set<number>();
  /** The rasters of each view, oldest view first. */
  const shown = new Map<number, { readonly ids: readonly string[]; readonly bytes: number }>();
  let underWay: Promise<void> | null = null;
  let areAside = false;

  const drop = (id: number): void => {
    for (const raster of shown.get(id)?.ids ?? []) map.analysis.remove(raster);
    shown.delete(id);
  };

  const put = (
    kept: Kept,
    parts: readonly Omit<AnalysisRaster, 'id' | 'order'>[],
    state: Ready,
  ) => {
    drop(kept.id);
    const bytes = parts.reduce(
      (sum, { data, overGround }) => sum + data.length + (overGround?.length ?? 0),
      0,
    );
    let all = bytes;
    for (const each of shown.values()) all += each.bytes;
    for (const [id, each] of [...shown]) {
      if (all <= MAX_BYTES) break;
      all -= each.bytes;
      drop(id);
      amend(id, { isLeftOut: true });
    }
    // Dead ground is left out: it would cover what another view shows as seen.
    const looks = viewLooks(false);
    const style = { looks, targetMm: kept.targetMm, marginsMm: state.marginsMm };
    const ids = parts.map((_, band) => rasterIdOf(kept.id, band));
    for (const [band, part] of parts.entries()) {
      map.analysis.upsert({ ...part, id: ids[band] ?? '', order: 0.5, style });
    }
    shown.set(kept.id, { ids, bytes });
  };

  const workOutView = async (kept: Kept, state: Ready, isCurrent: () => boolean) => {
    const { id, observerMm, targetMm, radiusM } = kept;
    const place = gridPointOf(state.frame, kept.a);
    if (place === null) {
      drop(id);
      amend(id, { counts: null, problem: 'outside' });
      return;
    }
    const { blockMode, isCurved } = settings();
    const radiusMm = radiusM * 1000;
    const parts: Omit<AnalysisRaster, 'id' | 'order'>[] = [];
    const so: { counts?: TerrainLayer['counts']; cellMm?: number } = {};
    let reachMm = 0;
    const onLayer = (layer: TerrainLayer): void => {
      if (!layer.isPreview && isCurrent()) {
        const raster = rasterOf(state, layer, place, reachMm);
        const { overGround } = raster;
        parts.push({
          ...raster,
          data: raster.data.slice(),
          ...(overGround && { overGround: overGround.slice() }),
        });
        reachMm = Math.min(reachOf(layer, place), radiusMm);
        so.counts = added(so.counts, so.cellMm, layer);
        so.cellMm ??= layer.cellMm;
      }
      layer.release();
    };
    const heights = { observerHeightMm: observerMm, targetHeightMm: targetMm };
    const request = { observer: place, radiusMm, ...heights, blockMode, isCurved };
    const ended = await terrain.viewshed(request, onLayer, { stream: KEPT_STREAM }).done;
    if (!isCurrent()) return;
    if (!ended.ok) {
      drop(id);
      amend(id, { counts: null, problem: 'failed' });
      return;
    }
    if (!areAside) put(kept, parts, state);
    amend(id, { counts: so.counts ?? null, problem: null });
  };

  const workOut = async (id: number): Promise<void> => {
    const state = terrain.store.getState();
    const find = (): Kept | undefined => list().find((each) => each.id === id);
    const kept = find();
    // Another pack asks for all of them again.
    if (kept === undefined || state.status !== 'ready' || isOpen(id)) return;
    const isCurrent = (): boolean =>
      terrain.store.getState() === state && !isOpen(id) && isSameWork(kept, find());
    if (kept.kind === 'view') {
      // Set aside, only its figures are wanted, once.
      const isWanted = !isOffMap(kept) && !(areAside && kept.counts !== null);
      if (isWanted) await workOutView(kept, state, isCurrent);
      return;
    }
    if (kept.b === null) return;
    const { kind, a, b, observerMm, targetMm } = kept;
    const { blockMode, isCurved } = settings();
    const question = { kind, a, b, observerMm, targetMm, blockMode, isCurved };
    const found = await answerLine(terrain, state.frame, question);
    if (!isCurrent()) return;
    if (typeof found === 'string') amend(id, { line: null, problem: found });
    else amend(id, { line: found, problem: null });
  };

  const go = async (): Promise<void> => {
    // A set hands out what is added to it on the way, too.
    try {
      for (const id of due) {
        due.delete(id);
        await workOut(id);
      }
    } finally {
      // Here, not once the promise is seen to be done: what is asked for in between would wait for the
      // next time.
      underWay = null;
    }
  };

  return {
    refresh(ids) {
      for (const id of ids) due.add(id);
      if (due.size === 0) return;
      underWay ??= go();
    },
    async settled() {
      await underWay;
    },
    drop,
    setAside(isAside) {
      areAside = isAside;
      if (isAside) for (const id of [...shown.keys()]) drop(id);
    },
  };
}
